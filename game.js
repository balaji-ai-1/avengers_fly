'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const W = 360, H = 640;          // logical size (9:16)
const GROUND_Y = 550;
const GRAVITY = 1400;            // px/s²
const FLAP = -420;               // px/s
const MAX_FALL = 600;
const SPEED = 140;               // scroll speed, px/s
const PIPE_W = 64, GAP = 160, SPACING = 220;
const STEP = 1 / 120;            // fixed physics step

// Sharp pixels on high-density screens
const dpr = Math.min(window.devicePixelRatio || 1, 3);
canvas.width = W * dpr;
canvas.height = H * dpr;
ctx.scale(dpr, dpr);

let state, bird, pipes, score, scroll, time, overAt;
let best = loadBest();

let angle = 0;

function loadBest() {
  try { return Number(localStorage.getItem('skyflap-best')) || 0; }
  catch { return 0; }
}

function saveBest() {
  try { localStorage.setItem('skyflap-best', best); }
  catch { /* storage blocked: keep it for this session */ }
}

function spawnPipe() {
  const min = 60, max = GROUND_Y - GAP - 60;
  pipes.push({ x: W, top: min + Math.random() * (max - min), passed: false });
}

function hits(rx, ry, rw, rh) {
  const dx = bird.x - Math.max(rx, Math.min(bird.x, rx + rw));
  const dy = bird.y - Math.max(ry, Math.min(bird.y, ry + rh));
  return dx * dx + dy * dy < bird.r * bird.r;
}

function gameOver() {
  state = 'over';
  overAt = performance.now();
  if (score > best) { best = score; saveBest(); }
}

function update(dt) {
  time += dt;

  // Ease toward a tilt based on velocity: up after a tap, down when falling
  const target = state === 'ready' ? 0 : Math.max(-0.35, Math.min(bird.vy / 600, 0.7));
  angle += (target - angle) * Math.min(1, dt * 14);

  if (state === 'ready' || state === 'menu') {
    scroll += SPEED * dt;
    bird.y = 280 + Math.sin(time * 4) * 8;
    return;
  }

  // The bird keeps falling after a crash until it lands
  bird.vy = Math.min(bird.vy + GRAVITY * dt, MAX_FALL);
  bird.y += bird.vy * dt;

  if (bird.y < bird.r) { bird.y = bird.r; bird.vy = 0; }   // ceiling

  if (bird.y + bird.r >= GROUND_Y) {
    bird.y = GROUND_Y - bird.r;
    bird.vy = 0;
    if (state === 'play') gameOver();
  }

  if (state !== 'play') return;

  scroll += SPEED * dt;

  const last = pipes[pipes.length - 1];
  if (!last || last.x <= W - SPACING) spawnPipe();

  for (const p of pipes) {
    p.x -= SPEED * dt;

    if (hits(p.x, -50, PIPE_W, p.top + 50) ||
        hits(p.x, p.top + GAP, PIPE_W, GROUND_Y - p.top - GAP)) {
      gameOver();
      return;
    }

    if (!p.passed && p.x + PIPE_W < bird.x - bird.r) {
      p.passed = true;
      score++;
    }
  }

  pipes = pipes.filter(p => p.x + PIPE_W > -10);
}

/* ---------- Heroes and themes ---------- */
// sky: top, middle, horizon | pipe: outline, body, shine
const T = (name, file, sky, far, near, pipe, ground, spark, city, fx) =>
  ({ name, file, c: [...sky, far, near, ...pipe, ...ground], spark, city, fx });
const HEROES = [
  T('Spider-Man','spiderman',['#1c2461','#8a3a72','#ff8a4c'],'#57305f','#1d1c45',['#4a0610','#d62839','#ff7b7b'],['#a4202c','#232a55'],'#ffd0a0','towers','clouds webs'),
  T('Hulk','hulk',['#0d2b16','#1f6b2e','#9bdc5a'],'#2f6b3a','#12361d',['#0b2a10','#35a12f','#a8f06a'],['#4caf35','#2b3d22'],'#d6ffa8','towers','shake'),
  T('Captain America','captain',['#1557b0','#4ea3e8','#eaf6ff'],'#8fb6dc','#3a5f94',['#10264f','#2d67c4','#e4ecf5'],['#c8323c','#eef2f8'],'#ffffff','towers','clouds stars'),
  T('Wanda','wanda',['#08020a','#3b0619','#a1123a'],'#4a0c24','#16040d',['#2a0010','#9d0b32','#ff4d6d'],['#b3123b','#1d0710'],'#ff5c7a','castle','rings'),
  T('Loki','loki',['#04261f','#0f6b4f','#e6c65a'],'#1d6b50','#0b3a2c',['#3a2c05','#178a5a','#ffd75e'],['#d4af37','#12402f'],'#ffe27a','palace','rings'),
  T('Black Widow','blackwidow',['#050507','#17161c','#4a1218'],'#2a272f','#0e0d12',['#1a0406','#6e1219','#c4474f'],['#7a1520','#1b1a1f'],'#ff3b47','towers','lights'),
  T('Shang-Chi','shangchi',['#6b1d2a','#e2572b','#ffcf5c'],'#a83a2a','#541b1e',['#4a1204','#c62f1e','#ffd04a'],['#d99a1e','#6e2a16'],'#ffe08a','pagoda','rings'),
  T('Thor','thor',['#0b0a2a','#2e2a78','#6f7fd8'],'#38407a','#171a3c',['#141c3a','#3f6fd0','#dce6f5'],['#8fa6d8','#1f2448'],'#8ff0ff','castle','clouds lightning'),
  T('Doctor Doom','doom',['#020805','#0c2a1a','#3c7a4a'],'#1c3b2a','#07140d',['#04130a','#2c6b45','#d5ded8'],['#7f9188','#0f1d15'],'#7dff9b','castle','mist rings')
];
// Thor's artwork is a full page, so only the figure is drawn (the file is untouched)
const CROP = { thor: [75, 1040, 1470, 1020] };

const overlay = document.getElementById('overlay');
const panel = document.getElementById('panel');
const gear = document.getElementById('gear');

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* session only */ }
}
const prefs = load('avf-prefs', { sound: true, music: true });
let tutorialSeen = load('avf-tutorial', false);

let loaded = false;
const images = HEROES.map(h => new Image());
Promise.all(images.map((img, i) => new Promise(done => {
  img.onload = img.onerror = done;
  img.src = `assets/${HEROES[i].file}.png`;
}))).then(() => { loaded = true; if (state === 'menu') show('menu'); });

/* ---------- Audio (synthesised, no files) ---------- */
let audio, note = 0;
function tone(freq, length, type = 'square', volume = 0.05, delay = 0) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  const t = audio.currentTime + delay;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g); g.connect(audio.destination);
  o.start(t); o.stop(t + length);
}
const sfx = (...a) => { if (prefs.sound) tone(...a); };
function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!audio && AC) audio = new AC();
  if (audio && audio.state === 'suspended') audio.resume();
}
setInterval(() => {
  if (prefs.music && state === 'play' && !paused) {
    tone([220, 277, 330, 440, 196, 247, 294, 392][note++ % 8], 0.22, 'triangle', 0.035);
  }
}, 240);

/* ---------- Game flow ---------- */
let paused = false, level, previousLevel, fade, pop, lastScore, lastState;

function reset(next = 'ready') {
  state = next;
  bird = { x: 100, y: 280, vy: 0, r: 13 };
  pipes = [];
  score = scroll = time = angle = pop = lastScore = 0;
  level = previousLevel = 0;
  fade = 1;
  paused = false;
  lastState = next;
}

// Watches the game after each physics step; never changes position or velocity
function tick(dt) {
  if (score !== lastScore) {
    lastScore = score;
    pop = 1;
    sfx(880, 0.1);
    const next = Math.min(HEROES.length - 1, Math.floor(score / 10));
    if (next !== level) {
      previousLevel = level; level = next; fade = 0;
      [523, 659, 784].forEach((f, i) => sfx(f, 0.2, 'sawtooth', 0.04, i * 0.1));
    }
  }
  pop = Math.max(0, pop - dt * 4);
  fade = Math.min(1, fade + dt / 1.6);
  if (state === 'over' && lastState === 'play') {
    sfx(110, 0.4, 'sawtooth', 0.1);
    setTimeout(() => { if (state === 'over' && overlay.hidden) show('over'); }, 600);
  }
  lastState = state;
}

function act() {
  if (!overlay.hidden || state === 'over' || state === 'menu') return;
  unlockAudio();
  paused = false;
  state = lastState = 'play';
  bird.vy = FLAP;
  sfx(420, 0.07);
}

window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && !overlay.hidden && state !== 'menu' && state !== 'over') return close();
  if (e.code !== 'Space' || !overlay.hidden || e.target === gear) return;
  e.preventDefault();
  if (!e.repeat) act();
});
canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (e.button === 0) act();
});

/* ---------- Panels ---------- */
const btn = (action, label, off) => `<button data-a="${action}" ${off ? 'disabled' : ''}>${label}</button>`;
const list = items => `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
const onOff = v => v ? 'ON' : 'OFF';

const VIEWS = {
  menu: () => `<h1>Avengers Flight</h1>${btn('play', loaded ? 'Play' : 'Loading…', !loaded)}${btn('help', 'How to play')}${btn('settings', 'Settings')}`,
  settings: () => `<h1>Settings</h1>${btn('sound', 'Sound: ' + onOff(prefs.sound))}${btn('music', 'Music: ' + onOff(prefs.music))}${btn('restart', 'Restart game')}${btn('home', 'Main menu')}${btn('help', 'How to play')}${btn('heroes', 'Character progression')}${btn('info', 'Game information')}${btn('close', 'Close')}`,
  help: () => `<h1>How to play</h1><div class="demo"><i></i><b></b><s></s></div>${list(['Tap or click to fly upward.', 'On desktop, press Space.', 'Gravity pulls you down.', 'Avoid pipes and the ground.', 'Pass through gaps to score.', 'A new hero appears every 10 points.', 'Doctor Doom unlocks at 80.', 'The game is endless.'])}${btn(tutorialSeen ? 'back' : 'ready', 'Got it')}`,
  heroes: () => `<h1>Heroes</h1>${list(HEROES.map((h, i) => `${i < 8 ? i * 10 + '–' + (i * 10 + 9) : '80+'}: ${h.name}`))}${btn('back', 'Back')}`,
  info: () => `<h1>About</h1><p>An endless arcade flyer built with HTML5 Canvas. Your best score and sound choices are saved in this browser.</p>${btn('back', 'Back')}`,
  over: () => `<h1>Game over</h1><p>Final score: ${score}</p><p>Best score: ${best}</p><p>Hero reached: ${HEROES[level].name}</p>${btn('restart', 'Play again')}${btn('home', 'Main menu')}`
};

function show(view) {
  if (state === 'play') paused = true;
  panel.innerHTML = VIEWS[view]();
  overlay.hidden = false;
  const first = panel.querySelector('button');
  if (first) first.focus();
}
function close() {
  overlay.hidden = true;        // a paused run waits for the next tap
  canvas.focus();
}
function back() {
  if (state === 'menu') show('menu');
  else if (state === 'over') show('over');
  else show('settings');
}

panel.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  const a = button.dataset.a;
  unlockAudio();
  if (a === 'sound' || a === 'music') { prefs[a] = !prefs[a]; store('avf-prefs', prefs); show('settings'); }
  else if (a === 'play' && !tutorialSeen) show('help');
  else if (a === 'ready') { tutorialSeen = true; store('avf-tutorial', true); reset(); close(); }
  else if (a === 'play' || a === 'restart') { reset(); close(); }
  else if (a === 'home') { reset('menu'); show('menu'); }
  else if (a === 'back') back();
  else if (a === 'close') { if (state === 'menu' || state === 'over') back(); else close(); }
  else show(a);
});
gear.addEventListener('click', () => show('settings'));

/* ---------- Drawing ---------- */
function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
function circle(x, y, r, color, line) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (line) { ctx.strokeStyle = color; ctx.lineWidth = line; ctx.stroke(); }
  else { ctx.fillStyle = color; ctx.fill(); }
}
function mix(a, b, t) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
  const part = s => Math.round((p >> s & 255) * (1 - t) + (q >> s & 255) * t);
  return `rgb(${part(16)},${part(8)},${part(0)})`;
}
const wrap = (v, size) => (v % size + size) % size;

function skyline(style, offset, color, base, lit) {
  for (let i = 0; i < 10; i++) {
    const x = wrap(i * 50 - offset, 500) - 70;
    const h = base + (i * 47) % 80, y = GROUND_Y - h;
    rect(x, y, 42, h, color);
    ctx.fillStyle = color;
    if (style === 'palace') { circle(x + 21, y, 17, color); rect(x + 19, y - 30, 4, 18, color); }
    else if (style === 'castle') {
      for (let k = 0; k < 3; k++) rect(x + k * 16, y - 9, 10, 9, color);
      if (i % 3 === 0) { ctx.beginPath(); ctx.moveTo(x + 4, y); ctx.lineTo(x + 21, y - 45); ctx.lineTo(x + 38, y); ctx.fill(); }
    } else if (style === 'pagoda') {
      for (let k = 0; k < 3; k++) {
        const ry = y + k * 28;
        ctx.beginPath(); ctx.moveTo(x - 9, ry); ctx.lineTo(x + 21, ry - 17); ctx.lineTo(x + 51, ry); ctx.fill();
      }
    } else rect(x + 13, y - 10, 14, 10, color);
    if (lit) for (let wy = 12; wy < h - 12; wy += 18) for (let wx = 8; wx < 34; wx += 12) {
      if ((i + wx + wy + Math.floor(time * (lit === 'fast' ? 2 : 0.2))) % 4 === 0) rect(x + wx, y + wy, 5, 7, '#ffe08a');
    }
  }
}

function scenery(h, alpha) {
  const has = f => h.fx.includes(f);
  ctx.save();
  ctx.globalAlpha = alpha;
  circle(270, 200, 46, h.c[2]);                       // low sun or moon glow
  if (has('stars')) for (let i = 0; i < 18; i++) {
    ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif';
    ctx.fillText('★', (i * 83) % W, 130 + (i * 59) % 160);
  }
  if (has('clouds')) for (let i = 0; i < 4; i++) {
    const x = wrap(i * 130 - scroll * 0.15 - time * 6, 480) - 60, y = 60 + i * 55;
    const color = has('lightning') ? '#4a4d86' : '#ffffffaa';
    rect(x, y, 70, 14, color); rect(x + 14, y - 10, 36, 10, color);
  }
  if (has('webs')) {
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      ctx.beginPath(); ctx.arc(0, 0, i * 24, 0, Math.PI / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(130 * Math.cos(i * 0.26), 130 * Math.sin(i * 0.26)); ctx.stroke();
    }
    const swing = Math.sin(time) * 45;
    ctx.beginPath(); ctx.moveTo(250, 0); ctx.quadraticCurveTo(250, 100, 250 + swing, 180); ctx.stroke();
  }
  if (has('rings')) for (let i = 0; i < 3; i++) {
    const r = wrap(time * 14 + i * 30, 90);
    ctx.globalAlpha = alpha * (1 - r / 90) * 0.7;
    circle(270, 200, r, h.spark, 2);
  }
  ctx.globalAlpha = alpha;
  if (has('lightning') && time % 5 < 0.15) {
    rect(0, 0, W, GROUND_Y, '#ffffff22');
    ctx.strokeStyle = '#dff6ff'; ctx.lineWidth = 2; ctx.beginPath();
    [[290, 60], [270, 130], [295, 165], [265, 260]].forEach(p => ctx.lineTo(...p));
    ctx.stroke();
  }
  skyline(h.city, scroll * 0.25, h.c[3], 105, null);
  skyline(h.city, scroll * 0.45, h.c[4], 45, has('lights') ? 'fast' : 'slow');
  if (has('mist')) for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = alpha * 0.14;
    circle(wrap(i * 85 + time * 9, 480) - 60, GROUND_Y - 15, 55, h.spark);
  }
  ctx.globalAlpha = alpha * 0.75;
  for (let i = 0; i < 24; i++) {
    rect(wrap(i * 97 - scroll * 0.3, W), wrap(i * 53 - time * (10 + i % 5 * 4), GROUND_Y), 3, 3, h.spark);
  }
  ctx.restore();
}

function drawPipe(p, c) {
  const bottom = p.top + GAP;
  const body = (x, y, w, h) => {
    rect(x, y, w, h, c[5]); rect(x + 3, y, w - 6, h, c[6]); rect(x + 10, y, 8, h, c[7]);
  };
  body(p.x, 0, PIPE_W, p.top);
  body(p.x, bottom, PIPE_W, GROUND_Y - bottom);
  for (const y of [p.top - 24, bottom]) {
    body(p.x, y, PIPE_W, 24);
    rect(p.x, y, PIPE_W, 3, c[5]); rect(p.x, y + 21, PIPE_W, 3, c[5]);
  }
}

function drawHero() {
  const hero = images[level], h = HEROES[level];
  const float = state === 'over' ? 0 : Math.sin(time * 5) * 1.5;
  ctx.save();
  ctx.translate(bird.x, bird.y + float);
  if (fade < 1) {                                   // hero-coloured burst
    ctx.globalAlpha = 1 - fade;
    circle(0, 0, 20 + fade * 60, h.spark, 4);
    ctx.globalAlpha = 1;
  }
  ctx.rotate(angle);
  if (hero.complete && hero.naturalWidth) {
    const [sx, sy, sw, sh] = CROP[h.file] || [0, 0, hero.naturalWidth, hero.naturalHeight];
    const k = Math.min(64 / sw, 54 / sh);           // fit without stretching
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(hero, sx, sy, sw, sh, -sw * k / 2, -sh * k / 2, sw * k, sh * k);
  } else {                                          // missing file
    circle(0, 0, bird.r, h.c[6]);
    text(h.name[0], 0, 0, 16);
  }
  ctx.restore();
}

function text(str, x, y, size, color = '#fff', align = 'center') {
  ctx.font = `bold ${size}px "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1a1030';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function draw() {
  const h = HEROES[level], old = HEROES[previousLevel];
  const c = h.c.map((color, i) => mix(old.c[i], color, fade));
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, c[0]); sky.addColorStop(0.6, c[1]); sky.addColorStop(1, c[2]);
  rect(0, 0, W, H, sky);
  if (fade < 1) scenery(old, 1 - fade);
  scenery(h, fade);
  pipes.forEach(p => drawPipe(p, c));

  rect(0, GROUND_Y, W, H - GROUND_Y, c[9]);
  rect(0, GROUND_Y, W, 16, c[8]);
  const shake = h.fx.includes('shake') && time % 3 < 0.4 ? Math.sin(time * 60) * 2 : 0;
  for (let x = -(scroll % 24); x < W + 24; x += 24) {
    rect(x + shake, GROUND_Y + 4, 10, 8, '#0004');
    rect(x + shake, GROUND_Y + 44, 8, 5, '#fff2');
  }
  if (state === 'menu') return;
  drawHero();

  text('SCORE', 14, 20, 14, '#fff', 'left');
  text(score, 14, 48, Math.round(32 + pop * 10), '#ffd23f', 'left');
  text('BEST', W - 62, 20, 14, '#fff', 'right');
  text(best, W - 62, 45, 24, '#fff', 'right');
  if (fade < 1) {
    ctx.globalAlpha = Math.min(1, (1 - fade) * 3, fade * 8);
    text('NEW HERO', W / 2, 105, 20, '#ffd23f');
    text(h.name, W / 2, 133, 28);
    ctx.globalAlpha = 1;
  }
  if (state === 'ready') text('Tap or press Space', W / 2, 370, 19);
  if (paused && overlay.hidden) text('Tap to resume', W / 2, 370, 22);
}

/* ---------- Main loop ---------- */
let previous = performance.now();
let pending = 0;
function loop(now) {
  pending += Math.min((now - previous) / 1000, 0.1);
  previous = now;
  while (pending >= STEP) {
    if (!paused) { update(STEP); tick(STEP); }
    pending -= STEP;
  }
  draw();
  requestAnimationFrame(loop);
}
reset('menu');
show('menu');
requestAnimationFrame(loop);
