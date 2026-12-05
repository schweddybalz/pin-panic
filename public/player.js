(() => {
  const { esc, fmtDist, TILE_ATTR, TILES_NOLABELS, pinIcon, WORLD, USA, ordinal } = PP;
  const $ = (s) => document.querySelector(s);
  const BASE = location.pathname.replace(/[^/]*$/, ''); // '/' or '/pinpanic/' behind PraulBox
  const socket = io({ path: BASE + 'socket.io' });
  const EMOJIS = ['🦊', '🐼', '🐸', '🦁', '🐙', '🦄', '🐧', '🐢', '🦖', '🐝', '🦉', '🐳',
    '🐯', '🦩', '🐨', '🌵', '🍕', '🚀', '👽', '🤠', '🧭', '🌋', '🛸', '🐈'];
  const KEY = 'pinpanic.me';

  let me = null;
  try { me = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { me = null; }
  if (!me || !me.pid) me = { pid: 'p-' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36), name: '', emoji: EMOJIS[Math.floor(Math.random() * EMOJIS.length)] };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch (e) { /* private mode */ } };

  let joined = false, state = null, offset = 0;
  let map = null, marker = null, guess = null, qKey = null, locked = false;

  // ---------- join screen ----------
  const emojiBox = $('#emojis');
  EMOJIS.forEach((e) => {
    const b = document.createElement('button');
    b.textContent = e;
    b.onclick = () => { me.emoji = e; paintEmojis(); };
    emojiBox.appendChild(b);
  });
  function paintEmojis() { [...emojiBox.children].forEach((b) => b.classList.toggle('on', b.textContent === me.emoji)); }
  $('#name').value = me.name || '';
  paintEmojis();

  function join(fresh) {
    const name = $('#name').value.trim() || me.name;
    if (!name) { $('#joinErr').textContent = 'Type a name first'; return; }
    me.name = name;
    socket.emit('player:join', { pid: me.pid, name, emoji: me.emoji, fresh }, (res) => {
      if (res && res.ok) {
        joined = true; me.name = res.name; save();
        $('#joinErr').textContent = '';
        render();
      } else if (res && res.error === 'gone') {
        joined = false; render(); // server restarted, rejoin manually
      } else {
        $('#joinErr').textContent = (res && res.error) || 'Could not join';
      }
    });
  }
  $('#joinBtn').onclick = () => join(true);
  $('#name').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(true); });

  socket.on('connect', () => { if (me.name) join(false); else render(); });
  socket.on('state', (s) => { state = s; offset = s.now - Date.now(); render(); });
  socket.on('kicked', () => { joined = false; me.pid = 'p-' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); save(); $('#joinErr').textContent = 'The host removed you. Join again?'; render(); });

  const ctl = (action) => socket.emit('ctl', { action });
  $('#startBtn').onclick = () => ctl('start');
  $('#nextBtn').onclick = () => ctl('next');
  $('#againBtn').onclick = () => ctl('start');

  // ---------- rendering ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('hidden', el.id !== id));
  }
  const mine = () => state && state.players.find((p) => p.id === me.pid);

  function render() {
    if (!joined || !state) return show('join');
    const p = mine();
    if (!p) return show('join');
    switch (state.phase) {
      case 'lobby': return renderLobby(p);
      case 'question': return renderQuestion(p);
      case 'reveal': return renderResult(p);
      case 'final': return renderFinal(p);
      default: return show('join');
    }
  }

  function renderLobby(p) {
    show('lobby');
    const av = $('#lobbyAvatar');
    av.textContent = p.emoji; av.style.setProperty('--c', p.color);
    $('#lobbyName').textContent = p.name;
    const n = state.players.filter((x) => x.connected).length;
    $('#lobbyHint').textContent = `You're in! ${n} player${n === 1 ? '' : 's'} so far. Watch the TV.`;
    $('#lobbyVip').classList.toggle('hidden', !p.vip);
  }

  function ensureMap() {
    if (map) return;
    map = L.map('map', { zoomControl: false, worldCopyJump: true, minZoom: 1, maxZoom: 12, attributionControl: true, tapTolerance: 20 });
    L.tileLayer(TILES_NOLABELS, { maxZoom: 19, maxNativeZoom: 13, attribution: TILE_ATTR }).addTo(map);
    map.on('click', (e) => {
      if (locked || state.phase !== 'question') return;
      const ll = e.latlng;
      guess = { lat: ll.lat, lng: ll.lng };
      const p = mine();
      if (!marker) marker = L.marker(ll, { icon: pinIcon(p.color, p.emoji, null, true), interactive: false }).addTo(map);
      else marker.setLatLng(ll);
      $('#lockBtn').disabled = false;
      $('#lockBtn').textContent = 'Lock it in 📍';
      socket.emit('player:draft', guess);
      if (navigator.vibrate) navigator.vibrate(15);
    });
  }

  function renderQuestion(p) {
    show('play');
    const q = state.question;
    $('#qRound').innerHTML = state.final
      ? '<span class="dbl">★ FINAL ROUND · DOUBLE POINTS ★</span>'
      : `Round ${state.round} of ${state.total}`;
    $('#qCat').textContent = q.catName;
    $('#qPrompt').textContent = q.prompt;
    ensureMap();
    const key = `${state.round}|${q.prompt}`;
    if (key !== qKey) {
      qKey = key; guess = null; locked = false;
      if (marker) { marker.remove(); marker = null; }
      $('#lockBtn').disabled = true;
      $('#lockBtn').textContent = 'Tap the map to drop your pin';
      setTimeout(() => { map.invalidateSize(); map.fitBounds(q.cat === 'us' ? USA : WORLD); }, 30);
    }
    if (p.answered) locked = true;
    $('#lockRow').classList.toggle('hidden', locked);
    $('#lockedBox').classList.toggle('hidden', !locked);
    if (locked) {
      const waiting = state.players.filter((x) => x.connected && !x.answered).length;
      $('#lockedHint').textContent = waiting ? `Waiting on ${waiting} slowpoke${waiting === 1 ? '' : 's'}…` : 'Everyone\'s in! Eyes on the TV…';
    }
  }

  $('#lockBtn').onclick = () => {
    if (!guess || locked) return;
    $('#lockBtn').disabled = true;
    socket.emit('player:guess', guess, (res) => {
      if (res && res.ok) { locked = true; if (navigator.vibrate) navigator.vibrate([20, 40, 20]); render(); }
      else { $('#lockBtn').disabled = false; alert((res && res.error) || 'Could not lock in'); }
    });
  };

  // timer bar
  setInterval(() => {
    if (!state || state.phase !== 'question') return;
    const total = state.settings.timer * 1000;
    const left = Math.max(0, state.deadline - (Date.now() + offset));
    const f = $('#tFill');
    f.style.transform = `scaleX(${left / total})`;
    f.classList.toggle('warn', left < 5000);
  }, 100);

  // Hold the phone result until the TV has finished dropping pins (same timing as host.js).
  let resKey = null, resAt = 0;
  function renderResult(p) {
    show('result');
    const r = state.reveal;
    const key = `${state.round}|${state.question.prompt}`;
    if (key !== resKey) {
      resKey = key;
      const n = r.rows.filter((x) => x.km != null).length;
      const delay = 900 + n * Math.min(700, 4200 / Math.max(1, n));
      resAt = Date.now() + delay;
      setTimeout(render, delay + 50);
    }
    const waiting = Date.now() < resAt;
    $('#resFact').classList.toggle('hidden', waiting);
    if (waiting) {
      $('#resWhere').textContent = state.question.prompt;
      $('#resPts').textContent = '👀';
      $('#resLine').textContent = 'Watch the TV…';
      $('#resVip').classList.add('hidden');
      return;
    }
    const row = r.rows.find((x) => x.id === me.pid);
    const units = state.settings.units;
    $('#resWhere').textContent = state.question.prompt;
    if (!row || row.km == null) {
      $('#resPts').textContent = '0';
      $('#resLine').textContent = 'No pin dropped 😬';
    } else {
      $('#resPts').textContent = `+${row.points}`;
      const place = r.rows.filter((x) => x.km != null).indexOf(row) + 1;
      const where = row.km === 0 ? 'Right on it!' : `${esc(fmtDist(row.km, units))} away`;
      $('#resLine').innerHTML = `${where} · ${row.closest ? '🎯 Closest!' : ordinal(place) + ' closest'}${r.mult > 1 ? ' · ×2' : ''}${row.auto ? '<br><small>Time ran out, so your pin was locked in for you</small>' : ''}`;
    }
    $('#resFact').textContent = r.fact;
    $('#resVip').classList.toggle('hidden', !p.vip);
  }

  function renderFinal(p) {
    show('final');
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    const place = sorted.findIndex((x) => x.id === p.id) + 1;
    $('#finPlace').textContent = place === 1 ? '🏆 1st!' : ordinal(place);
    $('#finScore').textContent = `${p.score} points`;
    const mineAwards = (state.awards || []).filter((a) => a.pid === p.id);
    $('#finAwards').innerHTML = mineAwards.map((a) => `${a.emoji} <b>${esc(a.title)}</b>`).join('<br>');
    $('#finVip').classList.toggle('hidden', !p.vip);
  }

  render();
})();