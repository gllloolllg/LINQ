const app = document.querySelector('#app');
const url = new URL(location.href);
const guest = url.searchParams.has('join');
const token = () => crypto.randomUUID();
const stored = (key, create) => {
  if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, create());
  return sessionStorage.getItem(key);
};
const randomCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
const code = guest ? url.searchParams.get('join') : stored('spy-code',randomCode);
const hostId = guest ? url.searchParams.get('host') : null;
const validInvite = !guest || (/^\d{6}$/.test(code) && /^[a-zA-Z0-9_-]{1,128}$/.test(hostId || ''));
let id, store, hand;
let publicRoom = {};
let connecting = false;
let hostJoining = false;
let error = '';
function connectionError(cause) {
  console.error(cause);
  error = '接続できませんでした';
  render();
}
async function connect() {
  if (connecting || store) return;
  connecting = true;
  error = '';
  render();
  try {
    store = await connectRoom(firebaseConfig,hostId,code,(room,privateHand) => {
      publicRoom = room;
      hand = privateHand;
      syncLobby();
      render();
    },connectionError);
    id = store.id;
    if (guest) await store.open();
    else sessionStorage.setItem('linq-listening',code);
    syncLobby();
  } catch (cause) {
    store = undefined;
    connectionError(cause);
  } finally {
    connecting = false;
    render();
  }
}
function syncLobby() {
  if (!guest && store && publicRoom.opened && !publicRoom.players?.[id] && !hostJoining) {
    hostJoining = true;
    store.join(hostName()).catch(connectionError).finally(() => { hostJoining = false; });
  }
}
const hostName = () => sessionStorage.getItem('spy-name') || 'ホスト';
const normalMessage = 'スパイではありません';
const palette = ['#d0ff35','#ff78c8','#63f9ff','#ffab5c','#bd9cff','#52ffad','#ff7585','#fff45c'];
function playerColor(p, players) {
  const index = p?.host ? 0 : players.filter(item => !item.host).findIndex(item => item.id === p?.id) + 1;
  return palette[index] || 'hsl(' + (index * 137.508 % 360) + ' 100% 74%)';
}
function showTopic(bubble, topic) {
  const role = document.createElement('span');
  role.className = 'spy-role';
  role.textContent = 'あなたはスパイです。';
  const title = document.createElement('strong');
  title.className = 'spy-topic';
  title.textContent = '「' + topic + '」';
  bubble.replaceChildren(role,title);
}
const paths = {
  help:'M9.2 8.6a3 3 0 1 1 5.1 2.2c-1.1 1-2.3 1.4-2.3 3.2m0 3.5v.2',
  edit:'M13 6l5 5M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 5z',
  crown:'M3 7l4 4 5-7 5 7 4-4-2 12H5L3 7z',
  people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-4-12a4 4 0 0 1 0 8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  play:'M8 5l12 7-12 7z',
  shuffle:'M3 6h2c6 0 8 12 14 12h2m-4-4 4 4-4 4M3 18h2c2 0 4-2 5-4m4-4c1-2 3-4 5-4h2m-4-4 4 4-4 4',
  flag:'M5 22V3m0 1c5-4 9 4 15 0v11c-6 4-10-4-15 0',
  eye:'M2 12S6 5 12 5s10 7 10 7-4 7-10 7-10-7-10-7zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'
};
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>';
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const player = (id, name) => ({id, name, score:0});
function read(snapshot = publicRoom) {
  const owner = guest ? hostId : id;
  const players = Object.entries(snapshot.players || {})
    .sort(([a,first],[b,second]) => a === owner ? -1 : b === owner ? 1 : first.joinedAt - second.joinedAt || a.localeCompare(b))
    .map(([uid,p]) => ({id:uid,name:p.name,host:uid === owner,score:snapshot.scores?.[uid] || 0}));
  return {phase:'lobby',...snapshot.state,players};
}
const action = (label, onClick, options = {}) => {
  const button = document.createElement('button');
  button.className = options.className || 'action';
  button.innerHTML = options.icon ? icon(options.icon) + (options.iconOnly ? '' : escape(label)) : escape(label);
  button.setAttribute('aria-label', label);
  button.disabled = !!options.disabled;
  button.onclick = onClick;
  return button;
};
let drawing = false;
async function draw() {
  if (guest || !store || drawing || !publicRoom.players?.[id] || read().players.length < 2) return;
  drawing = true;
  try {
    const latest = await store.lock();
    await publishRound(read(latest));
  } catch (cause) {
    connectionError(cause);
  } finally {
    drawing = false;
  }
}
function publishRound(room) {
  const pool = room.players.map(p => p.id);
  const spies = Array.from({length:2}, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  if (room.players.length >= 7) {
    for (let index = pool.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [pool[index],pool[other]] = [pool[other],pool[index]];
    }
  }
  const {genre,topic} = chooseTopic(room.genre);
  const round = token();
  const names = new Map(room.players.map(p => [p.id,p.name]));
  const hands = Object.fromEntries(spies.map(uid => [uid,{round,topic}]));
  for (const [index,uid] of pool.entries()) {
    hands[uid] = {round};
    if (room.players.length >= 7) hands[uid].hint = names.get(pool[(index + 1) % pool.length]);
  }
  return store.draw({phase:'play',round,genre,revealAt:store.now()+1250},hands);
}
function phase(name) {
  if (!guest && store) store.phase(name).catch(connectionError);
}
function confirmResult() {
  const dialog = document.createElement('dialog');
  dialog.className = 'result-dialog';
  dialog.setAttribute('aria-label','結果発表');
  const cancel = action('キャンセル',() => dialog.close(),{className:'action secondary'});
  cancel.autofocus = true;
  dialog.append(action('結果を見る',() => { dialog.close(); phase('result'); }),cancel);
  dialog.addEventListener('close',() => dialog.remove(),{once:true});
  app.append(dialog);
  dialog.showModal();
}
function openScoreRules() {
  const dialog = document.createElement('dialog');
  dialog.className = 'result-dialog score-rules';
  dialog.setAttribute('aria-labelledby','score-rules-title');
  dialog.innerHTML = `
    <h2 id="score-rules-title">得点ルール</h2>
    <section>
      <h3>スパイ2人を当てた捜査員がいる</h3>
      <p>正解した捜査員に <strong>各＋2点</strong></p>
    </section>
    <section>
      <h3>スパイ2人を当てた捜査員がいない</h3>
      <ul>
        <li>スパイ同士がつながったら、スパイ2人に <strong>各＋2点</strong></li>
        <li>スパイ同士がつながれなかったら、捜査員全員に <strong>各＋1点</strong></li>
      </ul>
    </section>`;
  const close = action('閉じる',() => dialog.close());
  close.autofocus = true;
  dialog.append(close);
  dialog.addEventListener('close',() => dialog.remove(),{once:true});
  app.append(dialog);
  dialog.showModal();
}
function scoreRulesButton() {
  return action('得点ルール',openScoreRules,{icon:'help',iconOnly:true,className:'icon rules-button'});
}
function list(players, scoring, host) {
  const ul = document.createElement('ul');
  ul.className = 'list';
  for (const p of players) {
    const li = document.createElement('li');
    const row = document.createElement(scoring && host ? 'button' : 'div');
    row.className = 'row';
    row.style.setProperty('--player-color',playerColor(p,players));
    row.innerHTML = '<span class="avatar">' + (p.host ? icon('crown') : escape([...p.name][0] || '・')) + '</span><span>' + escape(p.name) + '</span>' + (scoring ? '<strong class="points">' + p.score + '</strong>' : '');
    if (p.host && host && !scoring) {
      const name = document.createElement('label');
      const input = document.createElement('input');
      input.className = 'host-name';
      input.setAttribute('aria-label','ホストプレイヤー名');
      input.maxLength = 16;
      input.value = p.name;
      input.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) input.blur();
      };
      input.onchange = () => {
        const name = input.value.trim() || 'ホスト';
        sessionStorage.setItem('spy-name',name);
        if (publicRoom.players?.[id]) store.rename(name).catch(connectionError);
        else input.value = name;
      };
      name.className = 'host-editor';
      name.innerHTML = icon('edit');
      name.prepend(input);
      row.replaceChild(name,row.children[1]);
    }
    if (scoring && host) {
      row.setAttribute('aria-label', p.name + 'に1点加算（現在' + p.score + '点）');
      row.onclick = () => {
        if (store && read().phase === 'score') store.score(p.id).catch(connectionError);
      };
    }
    li.append(row);
    ul.append(li);
  }
  return ul;
}
let draftName = '';
let drawTimer, release = () => {};
function render() {
  clearTimeout(drawTimer);
  release();
  app.replaceChildren();
  const room = read();
  const host = !guest;
  const self = room?.players.find(p => p.id === id);
  if (!validInvite) {
    app.innerHTML = '<div class="center" role="status">参加リンクが無効です</div>';
    return;
  }
  if (error) {
    const status = document.createElement('div');
    status.className = 'connection-status';
    status.setAttribute('role','status');
    status.textContent = error;
    app.append(status);
  }
  if (guest && !self) {
    const form = document.createElement('form');
    form.className = 'center';
    form.innerHTML = '<div class="room" style="justify-content:center">' + escape(code) + '</div><input class="field" name="name" placeholder="プレイヤー名" aria-label="プレイヤー名" maxlength="16" required><button class="action">参加</button>';
    form.elements.name.value = draftName;
    form.elements.name.oninput = e => { draftName = e.target.value; };
    const submit = form.querySelector('button');
    submit.disabled = !store || connecting;
    if (error && !store) {
      submit.type = 'button';
      submit.textContent = '再接続';
      submit.disabled = false;
      submit.onclick = connect;
    }
    if (publicRoom.locked || room.phase !== 'lobby') {
      form.querySelector('input').disabled = true;
      form.querySelector('button').disabled = true;
      form.querySelector('button').textContent = 'ゲーム中';
    }
    form.onsubmit = e => {
      e.preventDefault();
      const name = form.elements.name.value.trim();
      if (!name || !store || connecting || publicRoom.locked || read().phase !== 'lobby') return;
      submit.disabled = true;
      store.join(name).catch(connectionError);
    };
    app.append(form);
    return;
  }
  const owner = {...player(id,hostName()), host:true};
  const players = host && !self ? [owner,...room.players] : room.players;
  app.style.setProperty('--view-color',playerColor(self || owner,players));
  const bottom = document.createElement('div');
  bottom.className = 'bottom';
  const top = document.createElement('div');
  top.className = 'top';
  if (room.phase === 'lobby') {
    if (host) {
      top.append(scoreRulesButton());
      app.append(top);
      if (store) {
        const share = new URL(location.pathname,location.origin);
        share.searchParams.set('join',code);
        share.searchParams.set('host',id);
        const qr = qrcode(0,'M');
        qr.addData(share.href);
        qr.make();
        const invite = document.createElement('a');
        invite.className = 'invite';
        invite.href = share.href;
        invite.target = '_blank';
        invite.rel = 'noopener';
        invite.setAttribute('aria-label','参加用QRコード');
        invite.innerHTML = qr.createSvgTag(4,20).replace('<svg ','<svg aria-hidden="true" ');
        app.append(invite);
      } else {
        app.append(action(connecting ? '接続中' : 'QRコード',connect,{disabled:connecting}));
      }
    } else {
      top.innerHTML = '<span class="guest-name">' + escape(self?.name || '') + '</span><span class="room">' + escape(code) + '</span>';
      app.append(top);
    }
    const roster = document.createElement('section');
    roster.innerHTML = '<div class="label"><span>参加者</span><span>' + players.length + '人</span></div>';
    roster.append(list(players,false,host));
    app.append(roster);
    if (host) bottom.append(action('スタート',draw,{icon:'play',disabled:!self || players.length<2}));
  } else if (room.phase === 'play') {
    const remaining = room.revealAt - store.now();
    if (remaining > 0) {
      app.innerHTML = '<div class="center" role="status" aria-label="抽選中"><div class="draw"><i></i><i></i><i></i></div></div>';
      drawTimer = setTimeout(render, remaining);
      return;
    }
    if (hand?.round !== room.round) return;
    if (host) {
      top.append(action('再抽選',draw,{icon:'shuffle',iconOnly:true,className:'icon'}), action('結果発表',confirmResult,{icon:'flag',iconOnly:true,className:'icon'}));
      app.append(top);
    }
    const topic = hand.topic;
    const bubble = document.createElement('div');
    bubble.className = 'bubble secret';
    bubble.classList.toggle('instant',Boolean(topic));
    bubble.setAttribute('aria-hidden','true');

    app.append(bubble);
    const hold = action('お題を見る',null,{className:'action hold',icon:'eye',iconOnly:true});
    let timer, active = null;
    const reveal = () => {
      if (topic) {
        showTopic(bubble,topic);
      } else {
        bubble.textContent = normalMessage;
        if (hand.hint) {
          const hint = document.createElement('span');
          hint.className = 'investigator-hint';
          hint.textContent = hand.hint + 'はスパイではない';
          bubble.append(hint);
        }
      }
      bubble.classList.add('ready');
      bubble.setAttribute('aria-hidden','false');
    };
    const start = source => {
      if (active !== null) return;
      active = source;
      bubble.classList.add('open');
      if (topic) reveal();
      else timer = setTimeout(reveal,500);
    };
    release = () => {
      clearTimeout(timer);
      active = null;
      bubble.classList.remove('ready','open');
      bubble.replaceChildren();
      bubble.setAttribute('aria-hidden','true');
    };
    hold.onpointerdown = e => {
      if (e.button !== 0 || active !== null) return;
      hold.setPointerCapture(e.pointerId);
      start(e.pointerId);
    };
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      hold.addEventListener(event,e => {if(active === e.pointerId) release();});
    }
    hold.oncontextmenu = e => e.preventDefault();
    hold.onkeydown = e => {if (e.key === ' ' || e.key === 'Enter') {e.preventDefault();start('keyboard');}};
    hold.onkeyup = e => {if (active === 'keyboard' && (e.key === ' ' || e.key === 'Enter')) release();};
    hold.onblur = () => release();
    bottom.append(hold);
  } else if (room.phase === 'result') {
    if (hand?.round === room.round && hand.topic) {
      const bubble = document.createElement('div');
      bubble.className = 'bubble result';
      showTopic(bubble,hand.topic);
      app.append(bubble);
    }
    if (host) bottom.append(action('得点へ',()=>phase('score')));
  } else if (room.phase === 'score' || room.phase === 'ended') {
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = '得点';
    if (host && room.phase === 'score') {
      top.append(label,scoreRulesButton());
      app.append(top);
    } else {
      app.append(label);
    }
    app.append(list(players,true,host && room.phase === 'score'));
    if (host && room.phase === 'score') {
      bottom.append(action('次の抽選へ',draw,{icon:'shuffle'}),action('ゲーム終了',()=>phase('ended'),{className:'action secondary'}));
    } else if (host) {
      bottom.append(action('新しいゲーム',() => {
        sessionStorage.removeItem('spy-code');
        location.reload();
      }));
    }
  }
  if (bottom.childElementCount) app.append(bottom);
}
window.addEventListener('blur', () => release());
document.addEventListener('visibilitychange', () => { if(document.hidden) release(); });
render();
if (validInvite && (guest || sessionStorage.getItem('linq-listening') === code)) connect();
