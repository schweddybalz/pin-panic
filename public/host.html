<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pin Panic · TV</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/vendor/leaflet/leaflet.css">
<link rel="stylesheet" href="/style.css">
<style>
  body { font-size: clamp(14px, 1.15vw, 26px); }
  .screen { padding: 3vh 3vw; }

  /* controls */
  #controls { position: fixed; top: 1.2vh; right: 1.2vw; z-index: 2000; display: flex; gap: 8px; opacity: .35; transition: opacity .2s; }
  #controls:hover { opacity: 1; }
  #controls button { background: rgba(0,0,0,.45); color: #fff; border: 2px solid var(--line); border-radius: 999px; padding: .35em .9em; font-size: .85rem; }

  /* lobby */
  #lobby { display: grid; grid-template-columns: 1fr 1.25fr; gap: 3vw; align-items: center; }
  #lobby .logo { font-size: 7.5rem; }
  .joinbox { margin-top: 3vh; display: flex; gap: 1.6vw; align-items: center; }
  .joinbox img { width: 13vw; min-width: 150px; border-radius: 16px; background: #fff; padding: 8px; box-shadow: 0 10px 30px rgba(0,0,0,.4); }
  .joinbox .url { font-family: var(--display); font-size: 2rem; color: var(--accent); word-break: break-all; }
  .joinbox .sub { color: var(--muted); font-size: 1.1rem; }
  .panel { background: var(--card); border: 2px solid var(--line); border-radius: 24px; padding: 2.2vh 1.6vw; }
  .panel h3 { font-size: 1.5rem; margin-bottom: 1.2vh; color: var(--muted); }
  .players { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; min-height: 18vh; align-content: start; }
  .ptile { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 16px; background: rgba(0,0,0,.25);
    font-size: 1.2rem; animation: pop .35s cubic-bezier(.3,1.6,.5,1) both; cursor: pointer; }
  .ptile .avatar { font-size: 1.3rem; }
  .ptile.off { opacity: .4; }
  .ptile .vip { font-size: .75rem; color: var(--accent); display: block; }
  @keyframes pop { from { transform: scale(.4); opacity: 0; } }
  .empty { color: var(--muted); grid-column: 1 / -1; font-size: 1.2rem; }
  .settings { margin-top: 2vh; display: grid; grid-template-columns: auto 1fr; gap: 1.1vh 1vw; align-items: center; }
  .settings label { color: var(--muted); font-size: 1rem; }
  .seg { display: flex; flex-wrap: wrap; gap: 6px; }
  .seg button { background: rgba(0,0,0,.3); color: #fff; border: 2px solid var(--line); border-radius: 999px; padding: .3em .85em; font-size: .95rem; }
  .seg button.on { background: var(--accent); color: #1b1035; border-color: var(--accent); }
  .startrow { margin-top: 2.4vh; display: flex; gap: 1vw; align-items: center; }
  .startrow .btn { font-size: 1.8rem; }
  .startrow small { color: var(--muted); }

  /* question */
  #question { align-items: center; justify-content: center; text-align: center; gap: 3vh; }
  .qtop { display: flex; gap: 1vw; font-size: 1.4rem; }
  .finalbanner { font-family: var(--display); font-size: 2.6rem; color: var(--accent); animation: pulse 1s ease-in-out infinite; }
  @keyframes pulse { 50% { transform: scale(1.06); } }
  .qlabel { font-size: 1.8rem; color: var(--muted); }
  .qprompt { font-family: var(--display); font-size: 6.2rem; line-height: 1; max-width: 85vw; text-shadow: 0 8px 0 rgba(0,0,0,.35); animation: pop .5s cubic-bezier(.3,1.6,.5,1) both; }
  .ring { position: relative; width: 11vw; height: 11vw; min-width: 120px; min-height: 120px; }
  .ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
  .ring circle { fill: none; stroke-width: 10; }
  .ring .bg { stroke: rgba(255,255,255,.15); }
  .ring .fg { stroke: var(--green); stroke-linecap: round; transition: stroke .3s; }
  .ring .fg.warn { stroke: var(--pink); }
  .ring .num { position: absolute; inset: 0; display: grid; place-items: center; font-family: var(--display); font-size: 3.6rem; }
  .answered { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; max-width: 80vw; }
  .answered .who { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 1rem; opacity: .35; transition: .3s; }
  .answered .who.in { opacity: 1; transform: translateY(-6px); }
  .answered .who .avatar { font-size: 1.9rem; }
  .answered .who.in .avatar { box-shadow: 0 0 0 4px var(--green), 0 0 18px var(--green); }

  /* reveal */
  #reveal { padding: 0; display: grid; grid-template-columns: 1fr 30vw; }
  #revealMap { height: 100vh; }
  .side { padding: 7vh 1.6vw 3vh; display: flex; flex-direction: column; gap: 1.6vh; background: rgba(27,16,53,.96); overflow: hidden; }
  .side .where { font-family: var(--display); font-size: 2.6rem; line-height: 1; color: var(--accent); }
  .side .fact { font-weight: 600; font-size: 1.1rem; line-height: 1.35; color: #eee; }
  .rows { display: flex; flex-direction: column; gap: 6px; }
  .row { display: grid; grid-template-columns: auto 1fr auto auto; gap: 10px; align-items: center; padding: 7px 10px; border-radius: 12px;
    background: rgba(255,255,255,.06); opacity: 0; animation: slide .4s ease-out forwards; }
  .row .avatar { font-size: 1.05rem; }
  .row .d { color: var(--muted); font-size: .95rem; }
  .row .p { font-family: var(--display); font-size: 1.5rem; color: var(--accent); min-width: 3ch; text-align: right; }
  .row.best { background: rgba(255,214,10,.18); box-shadow: 0 0 0 2px var(--accent) inset; }
  @keyframes slide { from { opacity: 0; transform: translateX(30px); } to { opacity: 1; transform: none; } }
  .standings { margin-top: auto; }
  .standings h3 { color: var(--muted); font-size: 1.2rem; margin-bottom: 6px; }
  .stand { display: flex; align-items: center; gap: 8px; font-size: 1.05rem; padding: 3px 0; }
  .stand .s { margin-left: auto; font-family: var(--display); font-size: 1.3rem; }
  .stand .gain { color: var(--green); font-size: .9rem; }

  /* final */
  #final { align-items: center; justify-content: center; gap: 3vh; text-align: center; }
  #final .logo { font-size: 5rem; }
  .podium { display: flex; align-items: flex-end; gap: 2vw; }
  .step { display: flex; flex-direction: column; align-items: center; gap: 8px; animation: pop .6s cubic-bezier(.3,1.6,.5,1) both; }
  .step .avatar { font-size: 3rem; }
  .step .nm { font-size: 1.5rem; }
  .step .block { width: 13vw; border-radius: 18px 18px 0 0; display: grid; place-items: center; font-family: var(--display); font-size: 3rem; color: #1b1035; }
  .step.s1 .block { height: 26vh; background: var(--accent); }
  .step.s2 .block { height: 18vh; background: #d9d9e8; }
  .step.s3 .block { height: 12vh; background: #e3a16b; }
  .step .sc { font-family: var(--display); font-size: 1.8rem; }
  .awards { display: flex; gap: 1.4vw; flex-wrap: wrap; justify-content: center; }
  .award { background: var(--card); border: 2px solid var(--line); border-radius: 20px; padding: 1.4vh 1.4vw; min-width: 14vw; animation: pop .5s both; }
  .award .e { font-size: 2.6rem; }
  .award .t { font-family: var(--display); font-size: 1.5rem; color: var(--accent); }
  .award .w { font-size: 1.2rem; }
  .award .x { color: var(--muted); font-size: .95rem; }
  .rest { color: var(--muted); font-size: 1.1rem; }
</style>
</head>
<body>

<div id="controls">
  <button id="cNext">Next ▶</button>
  <button id="cEnd">End game</button>
  <button id="cLobby">Lobby</button>
  <button id="cSound">🔊</button>
  <button id="cFull">⛶</button>
</div>

<section id="lobby" class="screen hidden">
  <div>
    <div class="logo"><span class="a">PIN</span> <span class="pin">📍</span><br><span class="b">PANIC</span></div>
    <div class="joinbox">
      <img id="qr" alt="Join QR code">
      <div>
        <div class="sub">Scan or go to</div>
        <div class="url" id="joinUrl"></div>
        <div class="sub" style="margin-top:8px">Drop a pin on your phone. Closest to the real spot wins.</div>
      </div>
    </div>
  </div>
  <div class="panel">
    <h3 id="pCount">Players</h3>
    <div class="players" id="players"></div>
    <div class="settings" id="settings"></div>
    <div class="startrow">
      <button class="btn pink" id="startBtn">Start game</button>
      <small>…or the VIP (first player) can start from their phone.</small>
    </div>
  </div>
</section>

<section id="question" class="screen hidden">
  <div class="qtop"><span class="chip" id="qRound"></span><span class="chip" id="qCat"></span></div>
  <div class="finalbanner hidden" id="qFinal">★ FINAL ROUND · DOUBLE POINTS ★</div>
  <div class="qlabel">Find…</div>
  <div class="qprompt" id="qPrompt"></div>
  <div class="ring">
    <svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="52"/><circle class="fg" id="ringFg" cx="60" cy="60" r="52"/></svg>
    <div class="num" id="ringNum"></div>
  </div>
  <div class="answered" id="answered"></div>
</section>

<section id="reveal" class="screen hidden">
  <div id="revealMap"></div>
  <div class="side">
    <div class="where" id="rWhere"></div>
    <div class="fact" id="rFact"></div>
    <div class="rows" id="rRows"></div>
    <div class="standings"><h3>Standings</h3><div id="rStand"></div></div>
  </div>
</section>

<section id="final" class="screen hidden">
  <div class="logo"><span class="a">FINAL</span> <span class="b">SCORES</span></div>
  <div class="podium" id="podium"></div>
  <div class="rest" id="rest"></div>
  <div class="awards" id="awards"></div>
  <div style="display:flex;gap:1vw"><button class="btn pink" id="againBtn">Play again</button><button class="btn ghost" id="lobbyBtn">Back to lobby</button></div>
</section>

<script src="/socket.io/socket.io.js"></script>
<script src="/vendor/leaflet/leaflet.js"></script>
<script src="/shared.js"></script>
<script src="/host.js"></script>
</body>
</html>