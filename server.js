'use strict';
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const PLACES = require('./places');

const PORT = Number(process.env.PORT) || 8087;
const MAX_PLAYERS = 12;
// Optional: require ?key=... (or a prompt) to open the TV/host page. Set HOST_KEY in docker-compose.yml.
const HOST_KEY = process.env.HOST_KEY || '';
const CATEGORIES = {
  world: 'Notable Cities',
  us: 'Around the USA',
  landmarks: 'Landmarks & Wonders',
  stories: 'History & Mysteries',
  asia: 'Asia',
  africa: 'Africa',
  europe: 'Europe',
  namerica: 'North America',
  samerica: 'South America',
  oceania: 'Oceania',
  rivers: 'Rivers',
};
const COLORS = ['#ff4d6d', '#4cc9f0', '#ffd60a', '#80ed99', '#c77dff', '#ff9f1c',
  '#f72585', '#06d6a0', '#3a86ff', '#fb5607', '#a0c4ff', '#e9ff70'];
const ALLOWED = {
  rounds: [5, 8, 10, 12, 15],
  timer: [15, 20, 30, 45, 60],
  difficulty: ['easy', 'medium', 'hard', 'mixed'],
  units: ['mi', 'km'],
  autoNext: [0, 10, 15, 25],
};

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/leaflet', express.static(path.join(__dirname, 'node_modules/leaflet/dist')));
app.get('/host', (req, res) => res.sendFile(path.join(__dirname, 'public', 'host.html')));
app.get('/api/qr', async (req, res) => {
  const url = String(req.query.url || '').slice(0, 300);
  if (!/^https?:\/\//.test(url)) return res.status(400).end();
  try {
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, color: { dark: '#1b1035', light: '#ffffff' } });
    res.type('image/svg+xml').send(svg);
  } catch (e) { res.status(500).end(); }
});

// ---------------- game state ----------------
const game = {
  phase: 'lobby', // lobby | question | reveal | final
  players: new Map(),
  settings: { rounds: 8, timer: 30, categories: Object.keys(CATEGORIES), difficulty: 'mixed', units: 'mi', autoNext: 0 },
  round: 0,
  questions: [],
  current: null,
  deadline: 0,
  startedAt: 0,
  guesses: new Map(),
  drafts: new Map(), // pins dropped but not locked in yet
  results: null,
  awards: null,
  timer: null,
  autoTimer: null,
  used: new Set(),
};

const newStats = () => ({ dist: [], times: [], wins: 0 });
const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function haversineKm(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

// ----- shapes: islands/lakes (area), rivers (line), small places (r) -----
function unwrapLng(lng, ref) {
  while (lng - ref > 180) lng -= 360;
  while (lng - ref < -180) lng += 360;
  return lng;
}
// Nearest point on segment AB to G, using a flat projection centered on G (fine at these scales).
function nearestOnSegment(g, a, b) {
  const k = Math.cos((g.lat * Math.PI) / 180);
  const ax = (unwrapLng(a[1], g.lng) - g.lng) * k, ay = a[0] - g.lat;
  const bx = (unwrapLng(b[1], g.lng) - g.lng) * k, by = b[0] - g.lat;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return { lat: g.lat + ay + t * dy, lng: g.lng + (ax + t * dx) / k };
}
function insideRing(g, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i][0], xi = unwrapLng(ring[i][1], g.lng);
    const yj = ring[j][0], xj = unwrapLng(ring[j][1], g.lng);
    if ((yi > g.lat) !== (yj > g.lat) && g.lng < ((xj - xi) * (g.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// Returns { km, lat, lng }: distance from the guess to the target and the nearest target point.
function measure(g, q) {
  const s = q.shape;
  if (!s) return { km: haversineKm(g, q), lat: q.lat, lng: q.lng };
  if (s.r) {
    const d = haversineKm(g, q);
    if (d <= s.r) return { km: 0, lat: g.lat, lng: g.lng };
    const f = s.r / d; // step from the center toward the guess to reach the edge
    return { km: d - s.r, lat: q.lat + (g.lat - q.lat) * f, lng: q.lng + (unwrapLng(g.lng, q.lng) - q.lng) * f };
  }
  if (s.area && s.area.some((ring) => insideRing(g, ring))) return { km: 0, lat: g.lat, lng: g.lng };
  let best = null;
  for (const path of s.area || s.line) {
    const pts = s.area ? [...path, path[0]] : path;
    for (let i = 0; i < pts.length - 1; i++) {
      const p = nearestOnSegment(g, pts[i], pts[i + 1]);
      const km = haversineKm(g, p);
      if (!best || km < best.km) best = { km, lat: p.lat, lng: ((((p.lng + 180) % 360) + 360) % 360) - 180 };
    }
  }
  return best;
}

// 100 points for a near-perfect tap, decaying with distance. US rounds are scored tighter.
function distanceScore(km, cat, shaped) {
  const scale = cat === 'us' ? 500 : 1500;
  // Point targets get some slack. Islands, lakes and rivers already measure to the nearest edge.
  const grace = shaped ? 5 : cat === 'us' ? 10 : 25;
  if (km <= grace) return 100;
  return Math.max(0, Math.round(100 * Math.exp(-(km - grace) / scale)));
}

function difficultyOk(p, diff) {
  if (diff === 'easy') return p.d === 1;
  if (diff === 'medium') return p.d <= 2;
  if (diff === 'hard') return p.d >= 2;
  return true;
}

function pickQuestions() {
  const { categories, difficulty, rounds } = game.settings;
  let pool = PLACES.filter((p) => categories.includes(p.cat) && difficultyOk(p, difficulty));
  if (pool.length < rounds) pool = PLACES.filter((p) => categories.includes(p.cat));
  if (pool.length < rounds) pool = PLACES.slice();
  let fresh = pool.filter((p) => !game.used.has(p.id));
  if (fresh.length < rounds) { pool.forEach((p) => game.used.delete(p.id)); fresh = pool.slice(); }
  shuffle(fresh);
  // Some cities appear in more than one category; never ask two spots within 30 km in one game.
  const chosen = [];
  for (const p of fresh) {
    if (chosen.length >= rounds) break;
    if (chosen.some((c) => haversineKm(c, p) < 30)) continue;
    chosen.push(p);
  }
  if (difficulty === 'mixed' || difficulty === 'hard') chosen.sort((a, b) => a.d - b.d); // ramp up
  chosen.forEach((p) => game.used.add(p.id));
  return chosen;
}

function vipId() {
  for (const p of game.players.values()) if (p.connected) return p.id;
  return null;
}

const isFinal = () => game.questions.length > 1 && game.round === game.questions.length;

function clearTimers() {
  clearTimeout(game.timer); clearTimeout(game.autoTimer);
  game.timer = game.autoTimer = null;
}

function startGame() {
  if (!game.players.size) return;
  clearTimers();
  game.questions = pickQuestions();
  game.round = 0;
  game.awards = null;
  for (const p of game.players.values()) { p.score = 0; p.lastPoints = 0; p.stats = newStats(); }
  nextRound();
}

function nextRound() {
  clearTimers();
  if (game.round >= game.questions.length) return finish();
  game.current = game.questions[game.round];
  game.round++;
  game.guesses = new Map();
  game.drafts = new Map();
  game.results = null;
  game.phase = 'question';
  game.startedAt = Date.now();
  game.deadline = game.startedAt + game.settings.timer * 1000;
  game.timer = setTimeout(endRound, game.settings.timer * 1000 + 400);
  broadcast();
}

function maybeEndEarly() {
  if (game.phase !== 'question') return;
  const active = [...game.players.values()].filter((p) => p.connected);
  if (active.length && active.every((p) => game.guesses.has(p.id))) {
    clearTimeout(game.timer);
    game.timer = setTimeout(endRound, 1200);
  }
}

function endRound() {
  if (game.phase !== 'question') return;
  clearTimers();
  const q = game.current;
  const mult = isFinal() ? 2 : 1;
  const rows = [];
  for (const p of game.players.values()) {
    // A pin that was dropped but never locked in still counts when time runs out.
    const locked = game.guesses.get(p.id);
    const g = locked || game.drafts.get(p.id);
    if (g) {
      const m = measure(g, q);
      rows.push({ id: p.id, lat: g.lat, lng: g.lng, km: m.km, nlat: m.lat, nlng: m.lng,
        base: distanceScore(m.km, q.cat, !!(q.shape && !q.shape.r)), time: locked ? g.t : null, auto: !locked });
    } else {
      rows.push({ id: p.id, km: null, base: 0 });
    }
  }
  const best = Math.min(...rows.filter((r) => r.km != null).map((r) => r.km));
  for (const r of rows) {
    r.closest = r.km != null && r.km === best && rows.length > 1;
    r.bonus = r.closest ? 10 : 0;
    r.points = (r.base + r.bonus) * mult;
    const p = game.players.get(r.id);
    p.score += r.points;
    p.lastPoints = r.points;
    if (r.km != null) { p.stats.dist.push(r.km); if (r.time != null) p.stats.times.push(r.time); }
    if (r.closest) p.stats.wins++;
  }
  rows.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
  game.results = { rows, mult };
  game.phase = 'reveal';
  if (game.settings.autoNext) game.autoTimer = setTimeout(advance, game.settings.autoNext * 1000);
  broadcast();
}

function advance() {
  if (game.phase === 'question') endRound();
  else if (game.phase === 'reveal') nextRound();
}

function computeAwards() {
  const ps = [...game.players.values()];
  const out = [];
  let best = null, worst = null;
  for (const p of ps) for (const km of p.stats.dist) {
    if (!best || km < best.km) best = { pid: p.id, km };
    if (!worst || km > worst.km) worst = { pid: p.id, km };
  }
  if (best) out.push({ emoji: '🎯', title: 'Sharpshooter', desc: 'Closest single guess', pid: best.pid, km: best.km });
  const wins = ps.filter((p) => p.stats.wins > 0).sort((a, b) => b.stats.wins - a.stats.wins)[0];
  if (wins) out.push({ emoji: '👑', title: 'Bullseye Boss', desc: 'Most rounds won', pid: wins.id, count: wins.stats.wins });
  const need = Math.max(1, Math.ceil(game.questions.length / 2));
  const quick = ps.filter((p) => p.stats.times.length >= need)
    .map((p) => ({ p, a: avg(p.stats.times) })).sort((a, b) => a.a - b.a)[0];
  if (quick) out.push({ emoji: '⚡', title: 'Quick Draw', desc: 'Fastest average lock-in', pid: quick.p.id, secs: quick.a / 1000 });
  if (worst && ps.length > 1) out.push({ emoji: '🧳', title: 'Lost Tourist', desc: 'Biggest miss of the night', pid: worst.pid, km: worst.km });
  return out;
}

function finish() {
  clearTimers();
  game.phase = 'final';
  game.awards = computeAwards();
  broadcast();
}

function backToLobby() {
  clearTimers();
  game.phase = 'lobby';
  game.round = 0; game.questions = []; game.current = null; game.results = null; game.awards = null;
  for (const p of game.players.values()) { p.score = 0; p.lastPoints = 0; p.stats = newStats(); }
  // drop players who left
  for (const [id, p] of game.players) if (!p.connected) game.players.delete(id);
  broadcast();
}

function applySettings(s = {}) {
  for (const k of Object.keys(ALLOWED)) {
    if (s[k] !== undefined && ALLOWED[k].includes(s[k])) game.settings[k] = s[k];
  }
  if (Array.isArray(s.categories)) {
    const c = [...new Set(s.categories.filter((x) => CATEGORIES[x]))];
    if (c.length) game.settings.categories = c;
  }
}

function publicState() {
  const q = game.current;
  const vip = vipId();
  return {
    phase: game.phase,
    settings: game.settings,
    categories: CATEGORIES,
    round: game.round,
    total: game.questions.length,
    final: isFinal(),
    now: Date.now(),
    deadline: game.deadline,
    players: [...game.players.values()].map((p) => ({
      id: p.id, name: p.name, emoji: p.emoji, color: p.color, score: p.score, lastPoints: p.lastPoints,
      connected: p.connected, vip: p.id === vip, answered: game.phase === 'question' && game.guesses.has(p.id),
    })),
    question: q && game.phase !== 'lobby' ? { prompt: q.p, cat: q.cat, catName: CATEGORIES[q.cat], d: q.d } : null,
    reveal: game.phase === 'reveal' ? { lat: q.lat, lng: q.lng, fact: q.fact, shape: q.shape, ...game.results } : null,
    awards: game.phase === 'final' ? game.awards : null,
  };
}

function broadcast() { io.emit('state', publicState()); }

// ---------------- sockets ----------------
io.on('connection', (socket) => {
  const fn = (ack) => (typeof ack === 'function' ? ack : () => {});
  const canControl = () => socket.data.host || (socket.data.pid && socket.data.pid === vipId());

  socket.on('host:hello', (msg = {}) => {
    if (HOST_KEY && String(msg.key || '') !== HOST_KEY) { socket.emit('host:denied'); return; }
    socket.data.host = true;
    socket.emit('state', publicState());
  });

  socket.on('player:join', (msg = {}, ack) => {
    ack = fn(ack);
    const pid = String(msg.pid || '');
    if (!/^[a-z0-9-]{8,40}$/i.test(pid)) return ack({ error: 'Bad player id' });
    let name = String(msg.name || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!name) return ack({ error: 'Pick a name first' });
    const emoji = [...String(msg.emoji || '🧭')].slice(0, 2).join('') || '🧭';
    let p = game.players.get(pid);
    if (!p) {
      if (!msg.fresh) return ack({ error: 'gone' });
      if (game.players.size >= MAX_PLAYERS) return ack({ error: `Game is full (${MAX_PLAYERS} players)` });
      const taken = new Set([...game.players.values()].map((x) => x.name.toLowerCase()));
      const base = name.slice(0, 12); let n = 2;
      while (taken.has(name.toLowerCase())) name = `${base}${n++}`;
      const used = new Set([...game.players.values()].map((x) => x.color));
      const color = COLORS.find((c) => !used.has(c)) || COLORS[game.players.size % COLORS.length];
      p = { id: pid, name, emoji, color, score: 0, lastPoints: 0, connected: true, stats: newStats() };
      game.players.set(pid, p);
    }
    p.connected = true;
    p.socketId = socket.id;
    socket.data.pid = pid;
    ack({ ok: true, id: pid, name: p.name, emoji: p.emoji, color: p.color });
    broadcast();
  });

  // Unlocked pin position, so it can be used if time runs out.
  socket.on('player:draft', (msg = {}) => {
    const p = game.players.get(socket.data.pid);
    if (!p || game.phase !== 'question' || game.guesses.has(p.id)) return;
    let lat = Number(msg.lat), lng = Number(msg.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    lat = Math.max(-85, Math.min(85, lat));
    lng = ((((lng + 180) % 360) + 360) % 360) - 180;
    game.drafts.set(p.id, { lat, lng });
  });

  socket.on('player:guess', (msg = {}, ack) => {
    ack = fn(ack);
    const p = game.players.get(socket.data.pid);
    if (!p || game.phase !== 'question') return ack({ error: 'Too late!' });
    if (game.guesses.has(p.id)) return ack({ ok: true });
    let lat = Number(msg.lat), lng = Number(msg.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return ack({ error: 'Bad guess' });
    lat = Math.max(-85, Math.min(85, lat));
    lng = ((((lng + 180) % 360) + 360) % 360) - 180;
    game.guesses.set(p.id, { lat, lng, t: Date.now() - game.startedAt });
    ack({ ok: true });
    broadcast();
    maybeEndEarly();
  });

  socket.on('ctl', (msg = {}) => {
    if (!canControl()) return;
    const hostOnly = !socket.data.host;
    switch (msg.action) {
      case 'start': if (game.phase === 'lobby' || game.phase === 'final') startGame(); break;
      case 'next': advance(); break;
      case 'restart': backToLobby(); break;
      case 'end': if (game.phase === 'question' || game.phase === 'reveal') finish(); break;
      case 'settings': if (!hostOnly) { applySettings(msg.settings); broadcast(); } break;
      case 'kick': {
        if (hostOnly) break;
        const p = game.players.get(String(msg.pid));
        if (p) {
          game.players.delete(p.id);
          if (p.socketId) io.to(p.socketId).emit('kicked');
          broadcast();
          maybeEndEarly();
        }
        break;
      }
      default: break;
    }
  });

  socket.on('disconnect', () => {
    const p = game.players.get(socket.data.pid);
    if (p && p.socketId === socket.id) {
      p.connected = false;
      broadcast();
      maybeEndEarly();
    }
  });
});

server.listen(PORT, () => console.log(`Pin Panic on :${PORT}  (TV: /host   phones: /)`));
module.exports = { measure, haversineKm }; // used by tests