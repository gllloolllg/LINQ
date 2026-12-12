async function connectRoom(config, hostId, code, onChange, onError) {
  if (!config.apiKey) throw new Error('Firebase Web API key is missing');
  const base = 'https://www.gstatic.com/firebasejs/11.10.0/';
  const [core, auth, database] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-database.js')
  ]);
  const app = core.initializeApp(config);
  const identity = auth.initializeAuth(app,{persistence:auth.browserSessionPersistence});
  await identity.authStateReady();
  const user = identity.currentUser || (await auth.signInAnonymously(identity)).user;
  const id = user.uid;
  const owner = hostId || id;
  const db = database.getDatabase(app);
  const room = 'rooms/' + owner + '/' + code;
  const ref = path => database.ref(db, path);
  const roomRef = path => ref(room + '/' + path);
  let publicRoom;
  let hand;
  let offset = 0;
  database.onValue(ref('.info/serverTimeOffset'), snapshot => { offset = snapshot.val() || 0; });
  const emit = () => {
    if (publicRoom !== undefined) onChange(publicRoom || {},hand);
  };
  database.onValue(roomRef('public'),snapshot => {
    publicRoom = snapshot.val();
    emit();
  },onError);
  database.onValue(roomRef('hands/' + id),snapshot => {
    hand = snapshot.val();
    emit();
  },onError);
  return {
    id,
    now: () => Date.now() + offset,
    async open() {
      await database.set(roomRef('public/opened'),true);
    },
    join(name) {
      return database.set(roomRef('public/players/' + id),{name,joinedAt:database.serverTimestamp()});
    },
    rename(name) {
      return database.set(roomRef('public/players/' + id + '/name'),name);
    },
    async lock() {
      if (!publicRoom?.locked) await database.set(roomRef('public/locked'),true);
      return (await database.get(roomRef('public'))).val();
    },
    async draw(state,hands) {
      const updates = {'public/state':state};
      for (const [uid,hand] of Object.entries(hands)) updates['hands/' + uid] = hand;
      await database.update(ref(room),updates);
    },
    phase(name) {
      return database.set(roomRef('public/state/phase'),name);
    },
    score(playerId) {
      return database.set(roomRef('public/scores/' + playerId),database.increment(1));
    }
  };
}
