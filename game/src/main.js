// Duskwater: One Last Cast — browser shell: canvas scaling, keyboard+mouse
// input, fixed-step loop, autopilot demo (?auto=1) and screenshot staging
// (?shot=cover|bite|catch|end). Game rules live in engine.js.
import { Game, STEP, W, H, ROD_TIP } from './engine.js';
import { Renderer } from './render.js';
import { SoundBank } from './sound.js';
import { Autopilot } from './auto.js';
import { stageShot } from './shots.js';
import { seedFromQuery } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = seedFromQuery(location.search);
const game = new Game(seed);
const renderer = new Renderer(seed);
const sound = new SoundBank();
const pilot = new Autopilot();
let auto = params.get('auto') === '1';
let paused = false;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

let view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / W, canvas.height / H);
  view = { scale, ox: (canvas.width - W * scale) / 2, oy: (canvas.height - H * scale) / 2 };
}
window.addEventListener('resize', resize);
resize();

// ---- input -------------------------------------------------------------
const keys = new Set();
let mouseHold = false;
let pressedEdge = false;
let pendingAngle = null;
let ignoreHold = false; // the click that starts/restarts must not also charge a cast

function press() {
  sound.ensure();
  if (auto) auto = false;
  if (game.phase === 'title') {
    game.start();
    ignoreHold = true;
    return;
  }
  if (game.phase === 'end') {
    game.restart(seed);
    ignoreHold = true;
    return;
  }
  pressedEdge = true;
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const key = e.key.toLowerCase();
  if (key === ' ' || key.startsWith('arrow')) e.preventDefault();
  if (key === 'p' || key === 'escape') { paused = !paused; return; }
  if (key === 'm') { sound.ensure(); sound.toggleMute(); return; }
  if (key === 'r') { game.restart(seed); paused = false; return; }
  keys.add(key);
  if (key === ' ') press();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function toLogical(e) {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (canvas.width / rect.width);
  const py = (e.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
}
canvas.addEventListener('mousemove', (e) => {
  const p = toLogical(e);
  const deg = (Math.atan2(p.y - ROD_TIP.y, p.x - ROD_TIP.x) * 180) / Math.PI;
  pendingAngle = Math.min(-12, Math.max(-74, deg));
});
canvas.addEventListener('mousedown', () => { mouseHold = true; press(); });
window.addEventListener('mouseup', () => { mouseHold = false; });
canvas.addEventListener('touchstart', (e) => { e.preventDefault(); mouseHold = true; press(); }, { passive: false });
window.addEventListener('touchend', () => { mouseHold = false; });

function humanInput() {
  let angleDelta = 0;
  if (keys.has('arrowleft') || keys.has('a')) angleDelta += 46;
  if (keys.has('arrowright') || keys.has('d')) angleDelta -= 46;
  if (keys.has('arrowup') || keys.has('w')) angleDelta -= 30;
  if (keys.has('arrowdown') || keys.has('s')) angleDelta += 30;
  if (!mouseHold && !keys.has(' ')) ignoreHold = false;
  const input = {
    angle: pendingAngle,
    angleDelta,
    hold: (mouseHold || keys.has(' ')) && !ignoreHold,
    pressed: pressedEdge,
  };
  pendingAngle = null;
  pressedEdge = false;
  return input;
}

// ---- screenshot staging --------------------------------------------------
const shot = params.get('shot');
let shotInfo = null;
if (shot) {
  shotInfo = stageShot(shot, game, renderer);
  paused = true; // freeze the staged frame; draw loop still paints it
}

window.__game = () => ({
  ...game.snapshot(),
  screen: game.phase,
  paused,
  muted: sound.muted,
  auto,
  shot: shotInfo,
});

// ---- main loop -----------------------------------------------------------
let last = performance.now();
let accumulator = 0;
let statusTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 8) {
      const input = auto ? pilot.input(game, STEP) : humanInput();
      if (auto && game.phase === 'end') game.restart(seed + Math.floor(now / 1000) % 9973);
      game.step(STEP, input);
      renderer.handleEvents(game.events);
      for (const event of game.events) sound.play(event);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 8) accumulator = 0;
    renderer.update(dt);
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0e2a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  renderer.draw(ctx, game, { paused: paused && !shot, muted: sound.muted, auto });

  statusTimer -= dt;
  if (statusTimer <= 0) {
    statusTimer = 0.6;
    const s = game.snapshot();
    status.textContent = `Duskwater. Phase ${s.phase}. Score ${s.score} coins, ${s.caught} fish caught, ${s.timeLeft} seconds left.`;
  }
}
requestAnimationFrame(frame);
