(() => {
  const { esc, fmtDist, TILE_ATTR, TILES_LABELS, pinIcon, starIcon, unwrap, ordinal } = PP;
  const $ = (s) => document.querySelector(s);
  const BASE = location.pathname.replace(/[^/]*$/, ''); // '/' or '/pinpanic/' behind PraulBox
  const socket = io({ path: BASE + 'socket.io' });
  let state = null, offset = 0, lastPhase = null;
  let revealMap = null, revealLayer = null, revealKey = null, revealTimers = [];
  let lastTick = null, soundOn = true, audio = null;

  // Host key (only needed when HOST_KEY is set on the server). Remembered on this device.
  const urlKey = new URLSearchParams(location.search).get('key');
  if (urlKey) { try { localStorage.setItem('pinpanic.hostkey', urlKey); } catch (e) { /* ignore */ } }
  const hostKey = () => { try { return localStorage.getItem('pinpanic.hostkey') || ''; } catch (e) { return urlKey || ''; } };
  socket.on('connect', () => socket.emit('host:hello', { key: hostKey() }));
  socket.on('host:denied', () => {
    const k = prompt('Host key for this TV screen:');
    if (k) { try { localStorage.setItem('pinpanic.hostkey', k.trim()); } catch (e) { /* ignore */ } socket.emit('host:hello', { key: k.trim() }); }
  });
  socket.on('state', (s) => { state = s; offset = s.now - Date.now(); render(); });
  const ctl = (action, extra = {}) => socket.emit('ctl', { action, ...extra });

  // ---------- sound ----------
  function tone(f, d = 0.12, type = 'sine', vol = 0.12, when = 0) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + when;
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) { /* no audio */ }
  }
  const sfx = {
    join: () => { tone(660, 0.08, 'triangle'); tone(990, 0.12, 'triangle', 0.12, 0.08); },
    tick: () => tone(1200, 0.05, 'square', 0.05),
    start: () => [523, 659, 784].forEach((f, i) => tone(f, 0.15, 'triangle', 0.12, i * 0.1)),
    pin: () => { tone(300, 0.08, 'sine', 0.15); tone(180, 0.15, 'sine', 0.1, 0.05); },
    star: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'triangle', 0.1, i * 0.08)),
    fanfare: () => [523, 523, 523, 698, 880, 784, 1047].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.06, i * 0.14)),
  };

  // ---------- controls ----------
  $('#cNext').onclick = () => ctl('next');
  $('#cEnd').onclick = () => { if (confirm('End the game now and show final scores?')) ctl('end'); };
  $('#cLobby').onclick = () => { if (state.phase === 'lobby' || confirm('Go back to the lobby? Scores will reset.')) ctl('restart'); };
  $('#cSound').onclick = () => { soundOn = !soundOn; $('#cSound').textContent = soundOn ? '🔊' : '🔇'; };
  $('#cFull').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
  $('#startBtn').onclick = () => { sfx.start(); ctl('start'); };
  $('#againBtn').onclick = () => ctl('start');
  $('#lobbyBtn').onclick = () => ctl('restart');
  document.addEventListener('keydown', (e) => {
    if (!state || e.target.tagName === 'INPUT') return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (state.phase === 'lobby' || state.phase === 'final') ctl('start'); else ctl('next');
    }
  });

  function show(id) { document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('hidden', el.id !== id)); }

  function render() {
    if (state.phase !== lastPhase) {
      if (state.phase === 'final') sfx.fanfare();
      lastPhase = state.phase;
    }
    $('#cNext').textContent = state.phase === 'question' ? 'Skip timer ⏭' : 'Next ▶';
    $('#cNext').classList.toggle('hidden', !(state.phase === 'question' || state.phase === 'reveal'));
    $('#cEnd').classList.toggle('hidden', !(state.phase === 'question' || state.phase === 'reveal'));
    if (state.phase === 'lobby') renderLobby();
    else if (state.phase === 'question') renderQuestion();
    else if (state.phase === 'reveal') renderReveal();
    else if (state.phase === 'final') renderFinal();
  }

  // ---------- lobby ----------
  const joinUrl = `${location.protocol}//${location.host}${BASE}`;
  $('#joinUrl').textContent = joinUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  $('#qr').src = `${BASE}api/qr?url=${encodeURIComponent(joinUrl)}`;
  let knownPlayers = new Set();

  const SETTINGS = [
    ['rounds', 'Rounds', [5, 8, 10, 12, 15]],
    ['timer', 'Timer', [15, 20, 30, 45, 60], (v) => `${v}s`],
    ['difficulty', 'Difficulty', ['easy', 'medium', 'hard', 'mixed'], (v) => v[0].toUpperCase() + v.slice(1)],
    ['units', 'Distance', ['mi', 'km'], (v) => (v === 'mi' ? 'Miles' : 'Km')],
    ['autoNext', 'Auto-advance', [0, 10, 15, 25], (v) => (v ? `${v}s` : 'Off')],
  ];

  function renderLobby() {
    show('lobby');
    const ps = state.players;
    const fresh = ps.filter((p) => !knownPlayers.has(p.id));
    if (fresh.length && knownPlayers.size) sfx.join();
    knownPlayers = new Set(ps.map((p) => p.id));
    $('#pCount').textContent = `Players (${ps.length}/12)`;
    $('#players').innerHTML = ps.length
      ? ps.map((p) => `<div class="ptile ${p.connected ? '' : 'off'}" data-id="${esc(p.id)}" title="Click to remove">
          <span class="avatar" style="--c:${esc(p.color)}">${esc(p.emoji)}</span>
          <span>${esc(p.name)}${p.vip ? '<span class="vip">★ VIP</span>' : ''}</span></div>`).join('')
      : '<div class="empty">Waiting for players to join…</div>';
    document.querySelectorAll('.ptile').forEach((el) => {
      el.onclick = () => { const p = ps.find((x) => x.id === el.dataset.id); if (p && confirm(`Remove ${p.name}?`)) ctl('kick', { pid: p.id }); };
    });
    $('#startBtn').disabled = !ps.some((p) => p.connected);

    const s = state.settings;
    let html = '<label>Categories</label><div class="seg">' + Object.entries(state.categories)
      .map(([k, v]) => `<button data-cat="${k}" class="${s.categories.includes(k) ? 'on' : ''}">${esc(v)}</button>`).join('') + '</div>';
    for (const [key, label, opts, fmt] of SETTINGS) {
      html += `<label>${label}</label><div class="seg">` + opts.map((o) =>
        `<button data-k="${key}" data-v="${o}" class="${s[key] === o ? 'on' : ''}">${esc(fmt ? fmt(o) : o)}</button>`).join('') + '</div>';
    }
    $('#settings').innerHTML = html;
    document.querySelectorAll('#settings [data-cat]').forEach((b) => {
      b.onclick = () => {
        const set = new Set(s.categories);
        set.has(b.dataset.cat) ? set.delete(b.dataset.cat) : set.add(b.dataset.cat);
        if (set.size) ctl('settings', { settings: { categories: [...set] } });
      };
    });
    document.querySelectorAll('#settings [data-k]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.k, raw = b.dataset.v;
        const v = typeof s[k] === 'number' ? Number(raw) : raw;
        ctl('settings', { settings: { [k]: v } });
      };
    });
  }

  // ---------- question ----------
  let lastQ = null;
  function renderQuestion() {
    show('question');
    const q = state.question;
    const key = `${state.round}|${q.prompt}`;
    if (key !== lastQ) { lastQ = key; sfx.start(); lastTick = null; }
    $('#qRound').textContent = `Round ${state.round} of ${state.total}`;
    $('#qCat').textContent = q.catName;
    $('#qFinal').classList.toggle('hidden', !state.final);
    $('#qPrompt').textContent = q.prompt;
    $('#answered').innerHTML = state.players.filter((p) => p.connected).map((p) =>
      `<div class="who ${p.answered ? 'in' : ''}"><span class="avatar" style="--c:${esc(p.color)}">${esc(p.emoji)}</span>${esc(p.name)}</div>`).join('');
  }

  const C = 2 * Math.PI * 52;
  $('#ringFg').style.strokeDasharray = C;
  (function tickLoop() {
    if (state && state.phase === 'question') {
      const total = state.settings.timer * 1000;
      const left = Math.max(0, state.deadline - (Date.now() + offset));
      const secs = Math.ceil(left / 1000);
      $('#ringNum').textContent = secs;
      $('#ringFg').style.strokeDashoffset = C * (1 - left / total);
      $('#ringFg').classList.toggle('warn', left < 5000);
      if (secs <= 5 && secs > 0 && secs !== lastTick) { lastTick = secs; sfx.tick(); }
    }
    requestAnimationFrame(tickLoop);
  })();

  // ---------- reveal ----------
  function renderReveal() {
    show('reveal');
    const r = state.reveal;
    const key = `${state.round}|${state.question.prompt}`;
    const byId = Object.fromEntries(state.players.map((p) => [p.id, p]));
    const units = state.settings.units;
    if (key === revealKey) { renderStandings(byId); return; }
    revealKey = key;
    revealTimers.forEach(clearTimeout); revealTimers = [];

    if (!revealMap) {
      revealMap = L.map('revealMap', { zoomControl: false, worldCopyJump: false, minZoom: 1 });
      L.tileLayer(TILES_LABELS, { maxZoom: 19, maxNativeZoom: 18, attribution: TILE_ATTR }).addTo(revealMap);
    }
    revealMap.invalidateSize();
    if (revealLayer) revealLayer.remove();
    revealLayer = L.layerGroup().addTo(revealMap);

    const guesses = r.rows.filter((x) => x.km != null).map((x) => ({ ...x, lng: unwrap(x.lng, r.lng), nlng: unwrap(x.nlng ?? r.lng, r.lng), nlat: x.nlat ?? r.lat }));
    // Islands/lakes/rivers: draw the whole target, and measure each pin to its nearest point.
    const sh = r.shape;
    const shapePaths = sh && (sh.area || sh.line) ? (sh.area || sh.line).map((path) => path.map(([a, b]) => [a, unwrap(b, r.lng)])) : null;
    const pts = [[r.lat, r.lng], ...guesses.map((g) => [g.lat, g.lng]), ...(shapePaths ? shapePaths.flat() : [])];
    const maxZoom = state.question.cat === 'us' ? 8 : 7;
    revealMap.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom, animate: false });

    $('#rWhere').textContent = state.question.prompt;
    $('#rFact').textContent = '';
    $('#rRows').innerHTML = '';
    $('#rStand').innerHTML = '';

    // drama: farthest pin drops first, the answer star last
    const order = [...guesses].reverse();
    const step = Math.min(700, 4200 / Math.max(1, order.length));
    order.forEach((g, i) => {
      revealTimers.push(setTimeout(() => {
        const p = byId[g.id] || { color: '#999', emoji: '?', name: '?' };
        L.marker([g.lat, g.lng], { icon: pinIcon(p.color, p.emoji, `${esc(p.name)} · ${esc(fmtDist(g.km, units))}`, true), interactive: false }).addTo(revealLayer);
        sfx.pin();
      }, 500 + i * step));
    });
    const tStar = 700 + order.length * step;
    revealTimers.push(setTimeout(() => {
      guesses.forEach((g) => {
        const p = byId[g.id] || { color: '#999' };
        if (g.km > 0) L.polyline([[g.lat, g.lng], [g.nlat, g.nlng]], { color: p.color, weight: 4, opacity: 0.9, dashArray: '8 8' }).addTo(revealLayer);
      });
      const gold = { color: '#ffd60a', weight: 3, fillColor: '#ffd60a', fillOpacity: 0.35 };
      if (sh && sh.area) L.polygon(shapePaths, gold).addTo(revealLayer).bringToBack();
      else if (sh && sh.line) {
        L.polyline(shapePaths, { color: '#1b1035', weight: 9, opacity: 0.55 }).addTo(revealLayer).bringToBack();
        L.polyline(shapePaths, { color: '#ffd60a', weight: 5 }).addTo(revealLayer);
      } else {
        if (sh && sh.r) L.circle([r.lat, r.lng], { ...gold, radius: sh.r * 1000 }).addTo(revealLayer);
        L.marker([r.lat, r.lng], { icon: starIcon(), interactive: false, zIndexOffset: 1000 }).addTo(revealLayer);
      }
      sfx.star();
      $('#rFact').textContent = r.fact;
      $('#rRows').innerHTML = r.rows.map((x, i) => {
        const p = byId[x.id] || { color: '#999', emoji: '?', name: '(left)' };
        return `<div class="row ${x.closest ? 'best' : ''}" style="animation-delay:${i * 0.12}s">
          <span class="avatar" style="--c:${esc(p.color)}">${esc(p.emoji)}</span>
          <span>${esc(p.name)}${x.closest ? ' 🎯' : ''}${x.auto ? ' <small class="d">(not locked)</small>' : ''}</span>
          <span class="d">${x.km == null ? 'no pin' : x.km === 0 ? 'on it!' : esc(fmtDist(x.km, units))}</span>
          <span class="p">+${x.points}</span></div>`;
      }).join('') + (r.mult > 1 ? '<div class="d" style="text-align:right">Final round: points ×2</div>' : '');
      renderStandings(byId);
    }, tStar));
  }

  function renderStandings() {
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    $('#rStand').innerHTML = sorted.slice(0, 8).map((p, i) =>
      `<div class="stand"><b>${i + 1}.</b><span class="avatar" style="--c:${esc(p.color)};font-size:.8rem">${esc(p.emoji)}</span>${esc(p.name)}
       <span class="gain">+${p.lastPoints}</span><span class="s">${p.score}</span></div>`).join('');
  }

  // ---------- final ----------
  function renderFinal() {
    show('final');
    revealKey = null;
    const units = state.settings.units;
    const sorted = [...state.players].sort((a, b) => b.score - a.score);
    const byId = Object.fromEntries(state.players.map((p) => [p.id, p]));
    const podiumOrder = [[sorted[1], 2], [sorted[0], 1], [sorted[2], 3]].filter(([p]) => p);
    $('#podium').innerHTML = podiumOrder.map(([p, n], i) =>
      `<div class="step s${n}" style="animation-delay:${(3 - n) * 0.4}s">
        <span class="avatar" style="--c:${esc(p.color)}">${esc(p.emoji)}</span>
        <div class="nm">${esc(p.name)}</div><div class="sc">${p.score}</div>
        <div class="block">${n}</div></div>`).join('');
    $('#rest').innerHTML = sorted.slice(3).map((p, i) => `${ordinal(i + 4)} ${esc(p.emoji)} ${esc(p.name)} · ${p.score}`).join(' &nbsp;·&nbsp; ');
    $('#awards').innerHTML = (state.awards || []).map((a, i) => {
      const p = byId[a.pid]; if (!p) return '';
      const x = a.km != null ? fmtDist(a.km, units) + ' off'
        : a.secs != null ? `${a.secs.toFixed(1)}s average` : a.count != null ? `${a.count} round${a.count === 1 ? '' : 's'}` : '';
      return `<div class="award" style="animation-delay:${1.4 + i * 0.25}s"><div class="e">${a.emoji}</div><div class="t">${esc(a.title)}</div>
        <div class="w">${esc(p.emoji)} ${esc(p.name)}</div><div class="x">${esc(a.desc)} · ${esc(x)}</div></div>`;
    }).join('');
  }
})();