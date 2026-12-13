// Duskwater painter: layered dusk lake, procedural fish, boat and angler,
// HUD pills, the day log, banners and overlays. Everything is drawn with
// canvas paths — no image assets — so the cover frame reads at thumbnail
// size: big fish on a line, sparkling water, score HUD, log with its worth.
import { W, H, SURFACE_Y, BED_Y, BOAT_X, ROD_TIP, depthToY } from './engine.js';
import { RARITIES, SPECIES } from './species.js';
import { makeRng } from './rng.js';

const FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(seed) {
    this.rng = makeRng((seed ^ 0x9e3779b9) >>> 0);
    this.particles = [];
    this.floaters = [];
    this.ripples = [];
    this.t = 0;
    this.stars = Array.from({ length: 90 }, () => ({
      x: this.rng() * W, y: this.rng() * 240, r: 0.7 + this.rng() * 1.6, tw: this.rng() * 6.28,
    }));
    this.sparkles = Array.from({ length: 130 }, () => ({
      x: this.rng() * W, y: SURFACE_Y + 4 + this.rng() * 46, len: 8 + this.rng() * 30, ph: this.rng() * 6.28,
    }));
    this.bubbles = Array.from({ length: 46 }, () => ({
      x: 360 + this.rng() * 880, y: SURFACE_Y + this.rng() * 270, r: 1.5 + this.rng() * 3.5, sp: 12 + this.rng() * 26,
    }));
    this.reeds = Array.from({ length: 26 }, (_, i) => ({
      x: 1210 + this.rng() * 62, h: 60 + this.rng() * 90, lean: (this.rng() - 0.5) * 18, i,
    }));
    this.plants = Array.from({ length: 22 }, () => ({
      x: 380 + this.rng() * 860, h: 34 + this.rng() * 74, ph: this.rng() * 6.28,
    }));
  }

  handleEvents(events) {
    for (const e of events) {
      if (e.type === 'splash') {
        this.ripples.push({ x: e.x, r: 6, alpha: 0.85, big: !!e.big });
        const n = e.big ? 42 : 20;
        for (let i = 0; i < n; i++) {
          this.particles.push({
            x: e.x + (this.rng() - 0.5) * 26, y: SURFACE_Y - 2,
            vx: (this.rng() - 0.5) * (e.big ? 260 : 150), vy: -(90 + this.rng() * (e.big ? 300 : 180)),
            life: 0.55 + this.rng() * 0.5, t: 0, r: 1.6 + this.rng() * 3.2, color: '#dff6ff',
          });
        }
      } else if (e.type === 'caught') {
        this.floaters.push({ x: 452, y: SURFACE_Y - 44, text: `+${e.coins} coins`, color: '#ffd94d', t: 0, size: 40 });
        for (let i = 0; i < 34; i++) {
          this.particles.push({
            x: 350 + (this.rng() - 0.5) * 60, y: SURFACE_Y - 70,
            vx: (this.rng() - 0.5) * 300, vy: -(60 + this.rng() * 260),
            life: 0.8 + this.rng() * 0.6, t: 0, r: 2 + this.rng() * 3.4,
            color: ['#ffd94d', '#7ee787', '#58c7f3', '#ff9ad5'][i % 4],
          });
        }
      } else if (e.type === 'bite') {
        this.ripples.push({ x: e.x, r: 4, alpha: 0.9, big: false });
      } else if (e.type === 'leap') {
        this.ripples.push({ x: e.x, r: 8, alpha: 0.8, big: true });
      }
    }
  }

  update(dt) {
    this.t += dt;
    for (const p of this.particles) {
      p.t += dt; p.vy += 640 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const f of this.floaters) { f.t += dt; f.y -= 42 * dt; }
    this.floaters = this.floaters.filter((f) => f.t < 1.9);
    for (const r of this.ripples) { r.r += (r.big ? 130 : 74) * dt; r.alpha -= dt * 0.85; }
    this.ripples = this.ripples.filter((r) => r.alpha > 0);
    for (const b of this.bubbles) {
      b.y -= b.sp * dt;
      if (b.y < SURFACE_Y + 8) { b.y = BED_Y - 12; b.x = 360 + this.rng() * 880; }
    }
  }

  draw(ctx, game, ui) {
    const t = this.t;
    this.drawSky(ctx, t);
    this.drawWater(ctx, game, t);
    // Ambient fish under the surface.
    for (const f of game.fish) {
      if (f.state === 'hooked') continue;
      this.drawFish(ctx, f.x, f.y, f.species, f.scale, f.dir, f.phase, 0.96);
    }
    this.drawBoatAndAngler(ctx, game, t);
    this.drawLineAndLure(ctx, game, t);
    if (game.hooked) {
      const f = game.hooked;
      const shake = game.surge.state === 'warn' ? Math.sin(t * 46) * 5 : 0;
      ctx.save();
      ctx.shadowColor = RARITIES[f.species.rarity].color;
      ctx.shadowBlur = 26;
      this.drawFish(ctx, f.x + shake, f.y, f.species, f.scale * 1.62, f.dir, f.phase * 2.4, 1);
      ctx.restore();
    }
    this.drawParticles(ctx);
    this.drawHud(ctx, game, ui);
    this.drawLogPanel(ctx, game);
    this.drawContext(ctx, game, t);
    for (const f of this.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.9);
      ctx.font = `800 ${f.size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,18,38,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
    if (game.phase === 'title') this.drawTitle(ctx, game, t);
    if (game.phase === 'end') this.drawEnd(ctx, game);
    if (ui && ui.paused) this.drawPause(ctx);
    // Vignette.
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 0.98);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4,6,20,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  drawSky(ctx, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, SURFACE_Y);
    sky.addColorStop(0, '#171b4d');
    sky.addColorStop(0.38, '#4b2a72');
    sky.addColorStop(0.68, '#b23a6e');
    sky.addColorStop(0.9, '#f07f4f');
    sky.addColorStop(1, '#ffb35c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, SURFACE_Y);

    for (const s of this.stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + s.tw));
      ctx.globalAlpha = a * Math.max(0, 1 - s.y / 260);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Low sun with halo, right of centre so the boat silhouettes against it.
    const sunX = 868, sunY = SURFACE_Y - 66;
    const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 300);
    halo.addColorStop(0, 'rgba(255,214,130,0.85)');
    halo.addColorStop(0.35, 'rgba(255,150,90,0.38)');
    halo.addColorStop(1, 'rgba(255,120,90,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 310, sunY - 310, 620, 620);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(sunX, sunY, 56, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, 6.29); ctx.fill();

    // Crescent moon, top left.
    ctx.fillStyle = '#f4f0ff';
    ctx.beginPath(); ctx.arc(96, 84, 27, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#232058';
    ctx.beginPath(); ctx.arc(110, 76, 24, 0, 6.29); ctx.fill();

    // Clouds: flat-bottomed dusk bands.
    ctx.fillStyle = 'rgba(46,26,84,0.55)';
    const clouds = [[210, 118, 240], [560, 82, 300], [1010, 140, 260], [720, 196, 200], [330, 226, 170]];
    for (const [cx, cy, cw] of clouds) {
      const drift = Math.sin(t * 0.05 + cx) * 9;
      ctx.beginPath();
      ctx.ellipse(cx + drift, cy, cw / 2, 17, 0, 0, 6.29);
      ctx.ellipse(cx + drift - cw * 0.22, cy - 13, cw / 3.4, 15, 0, 0, 6.29);
      ctx.ellipse(cx + drift + cw * 0.24, cy - 10, cw / 3.8, 13, 0, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,170,120,0.35)';
    for (const [cx, cy, cw] of clouds) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 15, cw / 2, 5, 0, 0, 6.29);
      ctx.fill();
    }

    // Mountain layers.
    this.ridge(ctx, [[0, 330], [150, 238], [300, 318], [470, 216], [640, 322], [810, 246], [980, 330], [1130, 262], [1280, 336]], '#3a2a68');
    this.ridge(ctx, [[0, 392], [180, 300], [360, 382], [560, 292], [760, 388], [950, 308], [1280, 396]], '#241a4e');

    // Pine shore silhouettes, far left and right.
    ctx.fillStyle = '#150f38';
    ctx.beginPath();
    ctx.moveTo(0, SURFACE_Y); ctx.lineTo(0, 356); ctx.lineTo(120, 378); ctx.lineTo(238, SURFACE_Y);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1280, SURFACE_Y); ctx.lineTo(1280, 340); ctx.lineTo(1150, 374); ctx.lineTo(1052, SURFACE_Y);
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 9; i++) this.pine(ctx, 18 + i * 24, 372 - (i % 3) * 7, 46 + (i % 4) * 9);
    for (let i = 0; i < 8; i++) this.pine(ctx, 1168 + i * 15, 366 - (i % 3) * 8, 52 + (i % 4) * 10);

    // Mist band on the waterline.
    const mist = ctx.createLinearGradient(0, SURFACE_Y - 34, 0, SURFACE_Y + 6);
    mist.addColorStop(0, 'rgba(255,200,170,0)');
    mist.addColorStop(1, 'rgba(255,200,170,0.28)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, SURFACE_Y - 34, W, 40);
  }

  ridge(ctx, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, SURFACE_Y);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(W, SURFACE_Y);
    ctx.closePath();
    ctx.fill();
  }

  pine(ctx, x, baseY, h) {
    ctx.fillStyle = '#100b30';
    ctx.fillRect(x - 2, baseY - h * 0.22, 4, h * 0.22);
    for (let i = 0; i < 3; i++) {
      const w = h * (0.42 - i * 0.1);
      const y = baseY - h * 0.16 - i * h * 0.27;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.lineTo(x + w / 2, y);
      ctx.lineTo(x, y - h * 0.36);
      ctx.closePath(); ctx.fill();
    }
  }

  drawWater(ctx, game, t) {
    // Underwater body.
    const deep = ctx.createLinearGradient(0, SURFACE_Y, 0, H);
    deep.addColorStop(0, '#1d7f8c');
    deep.addColorStop(0.35, '#14586e');
    deep.addColorStop(0.75, '#0b3350');
    deep.addColorStop(1, '#071f38');
    ctx.fillStyle = deep;
    ctx.fillRect(0, SURFACE_Y, W, H - SURFACE_Y);

    // Sun glitter column.
    const col = ctx.createLinearGradient(760, 0, 980, 0);
    col.addColorStop(0, 'rgba(255,180,90,0)');
    col.addColorStop(0.5, 'rgba(255,190,100,0.30)');
    col.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = col;
    ctx.fillRect(760, SURFACE_Y, 220, 120);

    // God rays slanting from the sun side.
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = '#bff3ff';
    for (let i = 0; i < 5; i++) {
      const x = 560 + i * 130 + Math.sin(t * 0.3 + i) * 12;
      ctx.beginPath();
      ctx.moveTo(x, SURFACE_Y);
      ctx.lineTo(x + 46, SURFACE_Y);
      ctx.lineTo(x - 90, H);
      ctx.lineTo(x - 170, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Lake bed, rocks, plants.
    ctx.fillStyle = '#06263e';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, BED_Y + 8);
    for (let x = 0; x <= W; x += 80) ctx.lineTo(x, BED_Y + Math.sin(x * 0.011) * 9);
    ctx.lineTo(W, H);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0a3a56';
    for (const [x, w, h] of [[470, 90, 26], [720, 130, 34], [1010, 100, 28], [600, 60, 18]]) {
      ctx.beginPath(); ctx.ellipse(x, BED_Y + 12, w / 2, h / 2, 0, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(46,196,150,0.75)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const p of this.plants) {
      const sway = Math.sin(t * 1.3 + p.ph) * 9;
      ctx.beginPath();
      ctx.moveTo(p.x, BED_Y + 10);
      ctx.quadraticCurveTo(p.x + sway * 0.4, BED_Y - p.h * 0.55, p.x + sway, BED_Y - p.h);
      ctx.stroke();
    }
    // Bubbles.
    ctx.fillStyle = 'rgba(210,245,255,0.5)';
    for (const b of this.bubbles) {
      ctx.beginPath(); ctx.arc(b.x + Math.sin(t * 2 + b.y * 0.05) * 3, b.y, b.r, 0, 6.29); ctx.fill();
    }

    // Surface skin + sparkles.
    const skin = ctx.createLinearGradient(0, SURFACE_Y - 3, 0, SURFACE_Y + 26);
    skin.addColorStop(0, 'rgba(255,205,150,0.95)');
    skin.addColorStop(0.25, 'rgba(90,200,205,0.75)');
    skin.addColorStop(1, 'rgba(30,140,160,0)');
    ctx.fillStyle = skin;
    ctx.fillRect(0, SURFACE_Y - 3, W, 30);
    ctx.lineCap = 'round';
    for (const s of this.sparkles) {
      const a = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.9 + s.ph));
      const nearSun = Math.max(0, 1 - Math.abs(s.x - 868) / 330);
      ctx.strokeStyle = nearSun > 0.35
        ? `rgba(255,214,140,${(0.35 + nearSun * 0.6) * a})`
        : `rgba(190,240,250,${0.4 * a})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + s.len * (0.5 + nearSun), s.y);
      ctx.stroke();
    }

    // Ripples.
    for (const r of this.ripples) {
      ctx.strokeStyle = `rgba(220,250,255,${Math.max(0, r.alpha)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(r.x, SURFACE_Y + 3, r.r, r.r * 0.22, 0, 0, 6.29); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(r.x, SURFACE_Y + 3, r.r * 0.62, r.r * 0.14, 0, 0, 6.29); ctx.stroke();
    }

    // Reeds at the right shore.
    ctx.strokeStyle = '#0e2c3a';
    ctx.lineWidth = 4;
    for (const reed of this.reeds) {
      const sway = Math.sin(t * 1.1 + reed.i) * 4;
      ctx.beginPath();
      ctx.moveTo(reed.x, SURFACE_Y + 26);
      ctx.quadraticCurveTo(reed.x + reed.lean * 0.4, SURFACE_Y - reed.h * 0.5, reed.x + reed.lean + sway, SURFACE_Y - reed.h);
      ctx.stroke();
    }
  }

  drawFish(ctx, x, y, species, scale, dir, phase, alpha) {
    const len = species.len * scale;
    const hgt = len * species.tall;
    const wag = Math.sin(phase * 3.1) * len * 0.07;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.globalAlpha = alpha;

    // Tail (forked), wagging.
    ctx.fillStyle = species.fin;
    ctx.beginPath();
    ctx.moveTo(-len * 0.40, 0);
    ctx.lineTo(-len * 0.62, -hgt * 0.62 + wag);
    ctx.lineTo(-len * 0.52, wag * 0.5);
    ctx.lineTo(-len * 0.62, hgt * 0.62 + wag);
    ctx.closePath(); ctx.fill();

    // Dorsal fin.
    ctx.beginPath();
    ctx.moveTo(-len * 0.22, -hgt * 0.42);
    ctx.quadraticCurveTo(len * 0.02, -hgt * 0.86, len * 0.24, -hgt * 0.40);
    ctx.quadraticCurveTo(0, -hgt * 0.30, -len * 0.22, -hgt * 0.42);
    ctx.fill();

    // Body.
    const bodyGrad = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
    bodyGrad.addColorStop(0, species.body);
    bodyGrad.addColorStop(0.62, species.body);
    bodyGrad.addColorStop(1, species.belly);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-len * 0.46, 0);
    ctx.quadraticCurveTo(-len * 0.18, -hgt * 0.58, len * 0.16, -hgt * 0.50);
    ctx.quadraticCurveTo(len * 0.44, -hgt * 0.30, len * 0.50, 0);
    ctx.quadraticCurveTo(len * 0.44, hgt * 0.30, len * 0.16, hgt * 0.50);
    ctx.quadraticCurveTo(-len * 0.18, hgt * 0.58, -len * 0.46, 0);
    ctx.closePath(); ctx.fill();

    // Pattern, clipped to the body.
    ctx.save();
    ctx.clip();
    this.fishPattern(ctx, species, len, hgt, phase);
    // Sheen along the back.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(len * 0.05, -hgt * 0.34, len * 0.34, hgt * 0.13, -0.06, 0, 6.29);
    ctx.fill();
    ctx.restore();

    // Pectoral fin.
    ctx.fillStyle = species.fin;
    ctx.globalAlpha = alpha * 0.9;
    ctx.beginPath();
    ctx.moveTo(len * 0.16, hgt * 0.10);
    ctx.quadraticCurveTo(len * 0.02, hgt * 0.52, -len * 0.10, hgt * 0.44);
    ctx.quadraticCurveTo(len * 0.04, hgt * 0.16, len * 0.16, hgt * 0.10);
    ctx.fill();
    ctx.globalAlpha = alpha;

    // Gill + eye + mouth.
    ctx.strokeStyle = 'rgba(10,20,40,0.35)';
    ctx.lineWidth = Math.max(2, len * 0.016);
    ctx.beginPath();
    ctx.arc(len * 0.24, 0, hgt * 0.34, -1.1, 1.1);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(len * 0.36, -hgt * 0.14, Math.max(3.4, len * 0.045), 0, 6.29); ctx.fill();
    ctx.fillStyle = '#10182e';
    ctx.beginPath(); ctx.arc(len * 0.375, -hgt * 0.14, Math.max(1.9, len * 0.026), 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(10,20,40,0.55)';
    ctx.lineWidth = Math.max(2, len * 0.014);
    ctx.beginPath();
    ctx.arc(len * 0.46, hgt * 0.06, len * 0.045, 0.4, 2.4);
    ctx.stroke();

    // Whiskers for the catfish, lantern glow included.
    if (species.pattern === 'glow') {
      ctx.strokeStyle = species.belly;
      ctx.lineWidth = 2.4;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(len * 0.46, hgt * 0.10);
        ctx.quadraticCurveTo(len * 0.62, hgt * 0.10 + s * hgt * 0.22, len * 0.70, hgt * 0.16 + s * hgt * 0.34);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  fishPattern(ctx, species, len, hgt, phase) {
    ctx.save();
    switch (species.pattern) {
      case 'stripe':
        ctx.fillStyle = 'rgba(160,50,20,0.55)';
        ctx.fillRect(-len * 0.5, -hgt * 0.10, len, hgt * 0.20);
        break;
      case 'spots':
        ctx.fillStyle = 'rgba(30,50,90,0.4)';
        for (let i = 0; i < 16; i++) {
          const px = -len * 0.4 + ((i * 37) % 80) / 100 * len;
          const py = -hgt * 0.36 + ((i * 53) % 70) / 100 * hgt;
          ctx.beginPath(); ctx.arc(px, py, len * 0.022, 0, 6.29); ctx.fill();
        }
        break;
      case 'patches':
        ctx.fillStyle = 'rgba(255,246,230,0.85)';
        for (const [px, py, r] of [[-0.28, -0.16, 0.13], [0.02, 0.14, 0.16], [0.28, -0.2, 0.11], [-0.05, -0.3, 0.09]]) {
          ctx.beginPath(); ctx.ellipse(px * len, py * hgt * 2, r * len, r * hgt * 1.5, 0.4, 0, 6.29); ctx.fill();
        }
        break;
      case 'bars':
        ctx.fillStyle = 'rgba(24,66,34,0.5)';
        for (let i = 0; i < 6; i++) ctx.fillRect(-len * 0.42 + i * len * 0.15, -hgt * 0.6, len * 0.06, hgt * 1.2);
        break;
      case 'scales':
        ctx.strokeStyle = 'rgba(150,90,10,0.55)';
        ctx.lineWidth = 2.2;
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 9; col++) {
            ctx.beginPath();
            ctx.arc(-len * 0.42 + col * len * 0.11 + (row % 2) * len * 0.05, -hgt * 0.36 + row * hgt * 0.24, len * 0.055, 0.15, Math.PI - 0.15);
            ctx.stroke();
          }
        }
        break;
      case 'glow': {
        const pulse = 0.65 + 0.35 * Math.sin(phase * 2.2);
        ctx.fillStyle = `rgba(140,240,255,${0.85 * pulse})`;
        for (let i = 0; i < 7; i++) {
          ctx.beginPath();
          ctx.arc(-len * 0.4 + i * len * 0.13, Math.sin(i * 1.4) * hgt * 0.2, len * 0.028, 0, 6.29);
          ctx.fill();
        }
        break;
      }
      case 'ridge':
        ctx.fillStyle = 'rgba(240,235,255,0.8)';
        for (let i = 0; i < 8; i++) {
          const px = -len * 0.4 + i * len * 0.11;
          ctx.beginPath();
          ctx.moveTo(px, -hgt * 0.34);
          ctx.lineTo(px + len * 0.035, -hgt * 0.58);
          ctx.lineTo(px + len * 0.07, -hgt * 0.34);
          ctx.closePath(); ctx.fill();
        }
        break;
      case 'ribbon':
        ctx.fillStyle = 'rgba(255,220,228,0.75)';
        ctx.fillRect(-len * 0.5, -hgt * 0.16, len, hgt * 0.14);
        ctx.fillStyle = 'rgba(140,20,50,0.5)';
        for (let i = 0; i < 10; i++) ctx.fillRect(-len * 0.46 + i * len * 0.095, -hgt * 0.5, len * 0.03, hgt);
        break;
      case 'aurora': {
        const bands = ['rgba(64,255,190,0.55)', 'rgba(90,180,255,0.5)', 'rgba(190,110,255,0.5)', 'rgba(255,140,220,0.45)'];
        bands.forEach((color, i) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(-len * 0.5, -hgt * 0.4 + i * hgt * 0.24);
          for (let x = -0.5; x <= 0.5; x += 0.1) {
            ctx.lineTo(x * len, -hgt * 0.4 + i * hgt * 0.24 + Math.sin(x * 9 + phase + i * 1.7) * hgt * 0.09);
          }
          ctx.lineTo(len * 0.5, -hgt * 0.4 + (i + 1) * hgt * 0.24);
          ctx.lineTo(-len * 0.5, -hgt * 0.4 + (i + 1) * hgt * 0.24);
          ctx.closePath(); ctx.fill();
        });
        break;
      }
      default: break;
    }
    ctx.restore();
  }

  rodTip(game) {
    const bend = game.phase === 'fight' ? game.tension / 100 : game.phase === 'charge' ? game.power * 0.4 : 0.08;
    return { x: ROD_TIP.x + bend * 26, y: ROD_TIP.y + bend * 44, bend };
  }

  drawBoatAndAngler(ctx, game, t) {
    const bob = Math.sin(t * 1.4) * 3.2;
    const x = BOAT_X;
    const y = SURFACE_Y + bob;

    // Reflection smear under the boat.
    ctx.fillStyle = 'rgba(20,40,80,0.35)';
    ctx.beginPath(); ctx.ellipse(x + 8, y + 34, 138, 15, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,110,0.25)';
    ctx.beginPath(); ctx.ellipse(x + 118, y + 30, 26, 7, 0, 0, 6.29); ctx.fill();

    // Hull.
    const hull = ctx.createLinearGradient(0, y - 26, 0, y + 30);
    hull.addColorStop(0, '#8a5636');
    hull.addColorStop(0.5, '#6e4026');
    hull.addColorStop(1, '#4c2a18');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(x - 132, y - 24);
    ctx.lineTo(x + 140, y - 24);
    ctx.quadraticCurveTo(x + 118, y + 22, x + 62, y + 30);
    ctx.lineTo(x - 72, y + 30);
    ctx.quadraticCurveTo(x - 118, y + 16, x - 132, y - 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a9713f';
    ctx.fillRect(x - 138, y - 32, 284, 11);
    ctx.strokeStyle = 'rgba(40,20,8,0.5)';
    ctx.lineWidth = 2.4;
    for (const dy of [-8, 6, 18]) {
      ctx.beginPath(); ctx.moveTo(x - 122, y + dy); ctx.lineTo(x + 126, y + dy - 2); ctx.stroke();
    }
    // Bench + bucket of the day's catch.
    ctx.fillStyle = '#7d4f2c';
    ctx.fillRect(x - 66, y - 40, 86, 9);
    ctx.fillStyle = '#31556e';
    ctx.beginPath();
    ctx.moveTo(x - 116, y - 58); ctx.lineTo(x - 82, y - 58); ctx.lineTo(x - 87, y - 30); ctx.lineTo(x - 111, y - 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#58c7f3';
    ctx.beginPath(); ctx.ellipse(x - 99, y - 58, 17, 4.5, 0, 0, 6.29); ctx.fill();
    if (game.caught > 0) {
      const tailWag = Math.sin(t * 7) * 4;
      ctx.fillStyle = '#f2c94c';
      ctx.beginPath();
      ctx.moveTo(x - 104, y - 58);
      ctx.lineTo(x - 118, y - 76 + tailWag);
      ctx.lineTo(x - 94, y - 72 - tailWag);
      ctx.closePath(); ctx.fill();
    }

    // Lantern at the bow.
    const lx = x + 126, ly = y - 62;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 74);
    glow.addColorStop(0, 'rgba(255,214,120,0.9)');
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 76, ly - 76, 152, 152);
    ctx.strokeStyle = '#2c1c10';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 132, y - 30); ctx.lineTo(lx, ly - 16); ctx.stroke();
    ctx.fillStyle = '#33241a';
    rr(ctx, lx - 11, ly - 17, 22, 32, 5); ctx.fill();
    ctx.fillStyle = '#ffd97a';
    rr(ctx, lx - 7, ly - 12, 14, 22, 4); ctx.fill();
    ctx.fillStyle = '#fff3c0';
    ctx.beginPath(); ctx.arc(lx, ly - 1, 4.6, 0, 6.29); ctx.fill();

    // Angler: seated, teal jacket, wide hat, leaning into the fight.
    const lean = game.phase === 'fight' ? -game.tension * 0.05 : Math.sin(t * 1.4) * 1.5;
    const ax = x - 6 + lean;
    const ay = y - 40;
    ctx.strokeStyle = '#274b63';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay - 6); ctx.lineTo(ax + 40, ay + 4); ctx.lineTo(ax + 44, ay + 26); ctx.stroke(); // leg
    const jacket = ctx.createLinearGradient(ax - 20, ay - 84, ax + 24, ay);
    jacket.addColorStop(0, '#1f8a8c');
    jacket.addColorStop(1, '#14666e');
    ctx.fillStyle = jacket;
    ctx.beginPath();
    ctx.moveTo(ax - 22, ay + 2);
    ctx.quadraticCurveTo(ax - 26, ay - 52, ax - 6, ay - 76);
    ctx.quadraticCurveTo(ax + 16, ay - 84, ax + 24, ay - 58);
    ctx.quadraticCurveTo(ax + 28, ay - 24, ax + 18, ay + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2b98a'; // head
    ctx.beginPath(); ctx.arc(ax + 8, ay - 92, 16, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#5a3a22'; // beard
    ctx.beginPath(); ctx.arc(ax + 14, ay - 84, 10, 0.2, 2.6); ctx.fill();
    ctx.fillStyle = '#e8b64c'; // hat
    ctx.beginPath(); ctx.ellipse(ax + 6, ay - 104, 30, 7.5, -0.08, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(ax + 6, ay - 110, 17, 11, 0, Math.PI, 6.29); ctx.fill();
    ctx.fillStyle = '#b23a6e';
    ctx.fillRect(ax - 11, ay - 108, 34, 5);

    // Arms to the rod grip + the rod itself, bending with tension.
    const tip = this.rodTip(game);
    const grip = { x: ax + 42, y: ay - 48 };
    ctx.strokeStyle = '#1f8a8c';
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(ax + 14, ay - 62); ctx.lineTo(grip.x, grip.y); ctx.stroke();
    ctx.strokeStyle = '#f2b98a';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(grip.x - 8, grip.y + 3); ctx.lineTo(grip.x + 4, grip.y - 2); ctx.stroke();
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(grip.x - 26, grip.y + 16);
    ctx.quadraticCurveTo(
      grip.x + (tip.x - grip.x) * 0.55, grip.y + (tip.y - grip.y) * 0.55 - 26 + tip.bend * 52,
      tip.x, tip.y + bob * 0.4,
    );
    ctx.stroke();
    ctx.fillStyle = '#c9d4e0'; // reel
    ctx.beginPath(); ctx.arc(grip.x + 2, grip.y + 10, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#5a6b7d';
    ctx.beginPath(); ctx.arc(grip.x + 2, grip.y + 10, 3.6, 0, 6.29); ctx.fill();
  }

  drawLineAndLure(ctx, game, t) {
    const tip = this.rodTip(game);
    const lure = game.lure;

    if (game.phase === 'aim' || game.phase === 'charge') {
      // Dotted trajectory preview.
      const power = game.phase === 'charge' ? Math.max(0.16, game.power) : 0.55;
      const rad = (game.angle * Math.PI) / 180;
      const speed = 430 + power * 590;
      let px = ROD_TIP.x, py = ROD_TIP.y;
      let vx = Math.cos(rad) * speed, vy = Math.sin(rad) * speed;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 64; i++) {
        const dt = 1 / 40;
        vy += 920 * dt; px += vx * dt; py += vy * dt;
        if (py >= SURFACE_Y) break;
        if (i % 2 === 0) {
          ctx.globalAlpha = 0.9 - i / 80;
          ctx.beginPath(); ctx.arc(px, py, 4.2, 0, 6.29); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // Lure dangling from the rod tip.
      const sway = Math.sin(t * 2.2) * 7;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x + 12 + sway, tip.y + 44); ctx.stroke();
      this.drawLure(ctx, tip.x + 12 + sway, tip.y + 50, t);
      return;
    }

    if (game.phase === 'banner' || game.phase === 'title' || game.phase === 'end') return;

    // The line: sags when slack, straightens and reddens under tension.
    const tension = game.phase === 'fight' ? game.tension : 12;
    const sag = Math.max(2, 54 - tension * 0.55);
    const midX = (tip.x + lure.x) / 2;
    const midY = (tip.y + lure.y) / 2 + sag;
    ctx.strokeStyle = tension > 74 ? '#ff5a4d' : tension > 48 ? '#ffd94d' : 'rgba(255,255,255,0.88)';
    ctx.lineWidth = tension > 74 ? 3.4 : 2.4;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(midX, midY, lure.x, lure.y);
    ctx.stroke();
    if (game.phase !== 'fight') this.drawLure(ctx, lure.x, lure.y, t);
  }

  drawLure(ctx, x, y, t) {
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 26);
    glow.addColorStop(0, 'rgba(255,120,160,0.75)');
    glow.addColorStop(1, 'rgba(255,120,160,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 27, y - 27, 54, 54);
    ctx.fillStyle = '#ff4d7e';
    ctx.beginPath(); ctx.ellipse(x, y, 11, 6.5, 0.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(x - 3, y - 2, 4.6, 2.8, 0.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#e8eef4';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x + 8, y + 8, 6, 0.4, 4.4); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(x + Math.sin(t * 5) * 3, y - 12, 2.2, 0, 6.29); ctx.fill();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  pill(ctx, x, y, w, label, value, accent) {
    ctx.fillStyle = 'rgba(10,16,40,0.72)';
    rr(ctx, x, y, w, 58, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.6;
    rr(ctx, x, y, w, 58, 14); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillRect(x + 14, y + 12, 5, 34);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(220,235,255,0.85)';
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(label, x + 28, y + 23);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 29px ${FONT}`;
    ctx.fillText(value, x + 27, y + 50);
  }

  drawHud(ctx, game, ui) {
    if (game.phase === 'title') return;
    const mins = Math.floor(game.timeLeft / 60);
    const secs = Math.floor(game.timeLeft % 60);
    const timeText = `${mins}:${String(secs).padStart(2, '0')}`;
    this.pill(ctx, 18, 16, 196, 'SCORE · COINS', String(game.score), '#ffd94d');
    this.pill(ctx, 226, 16, 150, 'TIME LEFT', timeText, game.timeLeft < 20 ? '#ff5a4d' : '#58c7f3');
    this.pill(ctx, 388, 16, 150, 'CAUGHT', String(game.caught), '#7ee787');
    const bestText = game.best ? `${game.best.kg} kg` : '—';
    this.pill(ctx, 550, 16, 196, game.best ? `BEST · ${game.best.species.name.toUpperCase()}` : 'BEST CATCH', bestText, '#ff9ad5');
    if (ui && ui.muted) {
      ctx.fillStyle = 'rgba(10,16,40,0.72)';
      rr(ctx, 758, 16, 104, 34, 10); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('MUTED (M)', 810, 38);
    }
    if (ui && ui.auto) {
      ctx.fillStyle = 'rgba(10,16,40,0.72)';
      rr(ctx, 758, 16, 118, 34, 10); ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.font = `800 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('AUTOPILOT', 817, 38);
    }
  }

  drawLogPanel(ctx, game) {
    if (game.phase === 'title' || game.phase === 'end') return;
    const rows = game.logRows();
    const x = 1002, y = 16, w = 262;
    const shown = rows.slice(0, 6);
    const h = 118 + Math.max(1, shown.length) * 31;
    ctx.fillStyle = 'rgba(12,18,44,0.78)';
    rr(ctx, x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,77,0.55)';
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 16); ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 21px ${FONT}`;
    ctx.fillText('📖 DAY LOG', x + 18, y + 34);
    ctx.fillStyle = 'rgba(220,235,255,0.8)';
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('what the day is worth', x + 18, y + 54);

    let ry = y + 86;
    if (shown.length === 0) {
      ctx.fillStyle = 'rgba(230,240,255,0.9)';
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText('No catches yet —', x + 18, ry);
      ctx.fillText('the lake is waiting.', x + 18, ry + 22);
      ry += 31;
    } else {
      for (const row of shown) {
        ctx.fillStyle = row.species.body;
        ctx.beginPath(); ctx.ellipse(x + 26, ry - 6, 13, 6.5, 0, 0, 6.29); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x + 14, ry - 6); ctx.lineTo(x + 5, ry - 13); ctx.lineTo(x + 5, ry + 1);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 15px ${FONT}`;
        const name = row.species.name.length > 17 ? `${row.species.name.slice(0, 16)}…` : row.species.name;
        ctx.fillText(`${name} ×${row.count}`, x + 48, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffd94d';
        ctx.fillText(`${row.coins}c`, x + w - 16, ry);
        ctx.textAlign = 'left';
        ry += 31;
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 16, ry - 18); ctx.lineTo(x + w - 16, ry - 18); ctx.stroke();
    ctx.fillStyle = 'rgba(220,235,255,0.9)';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText('TOTAL', x + 18, ry + 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 25px ${FONT}`;
    ctx.fillText(`${game.score} coins`, x + w - 16, ry + 14);
    ctx.textAlign = 'left';
  }

  drawContext(ctx, game, t) {
    const hint = (text) => {
      ctx.font = `700 19px ${FONT}`;
      const w = ctx.measureText(text).width + 36;
      ctx.fillStyle = 'rgba(10,16,40,0.72)';
      rr(ctx, 18, H - 56, w, 40, 12); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(text, 36, H - 29);
    };

    if (game.phase === 'aim') {
      hint('Mouse / ← → aim · HOLD Space or mouse to charge the cast');
    } else if (game.phase === 'charge') {
      // Power bar.
      const x = 18, y = H - 92, w = 330;
      ctx.fillStyle = 'rgba(10,16,40,0.78)';
      rr(ctx, x, y, w, 46, 12); ctx.fill();
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#7ee787'); grad.addColorStop(0.65, '#ffd94d'); grad.addColorStop(1, '#ff5a4d');
      ctx.fillStyle = grad;
      rr(ctx, x + 8, y + 22, (w - 16) * game.power, 15, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 15px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('CAST POWER — release to throw!', x + 12, y + 17);
    } else if (game.phase === 'wait') {
      hint('HOLD to wind the lure up · release to let it sink to the fish');
      this.drawDepthGauge(ctx, game);
    } else if (game.phase === 'bite') {
      const { x, y } = game.lure;
      const bounce = Math.abs(Math.sin(t * 10)) * 12;
      ctx.save();
      ctx.shadowColor = '#ffd94d';
      ctx.shadowBlur = 30;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(x, y - 86 - bounce, 40, 0, 6.29); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#7a2c10';
      ctx.font = `900 58px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 66 - bounce);
      // Shrinking hook window ring.
      const frac = Math.max(0, game.biteTimer / game.biteWindow);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(x, y - 86 - bounce, 50, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.font = `900 34px ${FONT}`;
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(10,18,38,0.9)';
      ctx.strokeText('HOOK IT!  SPACE / CLICK', x, y - 150 - bounce);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('HOOK IT!  SPACE / CLICK', x, y - 150 - bounce);
      this.drawDepthGauge(ctx, game);
    } else if (game.phase === 'fight') {
      this.drawTension(ctx, game, t);
    } else if (game.phase === 'banner' && game.banner) {
      this.drawBanner(ctx, game, t);
    }
  }

  drawDepthGauge(ctx, game) {
    const x = 958, y0 = SURFACE_Y + 26, y1 = BED_Y - 20;
    ctx.fillStyle = 'rgba(10,16,40,0.66)';
    rr(ctx, x - 14, y0 - 26, 34, y1 - y0 + 44, 10); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('DEEP', x + 3, y0 - 10);
    for (const s of SPECIES) {
      const y = y0 + s.depth * (y1 - y0);
      ctx.fillStyle = s.body;
      ctx.beginPath(); ctx.ellipse(x + 3, y, 8, 4, 0, 0, 6.29); ctx.fill();
    }
    const lureY = y0 + ((game.lure.y - SURFACE_Y - 30) / (BED_Y - SURFACE_Y - 86)) * (y1 - y0);
    ctx.fillStyle = '#ff4d7e';
    ctx.beginPath();
    ctx.moveTo(x - 12, lureY); ctx.lineTo(x - 2, lureY - 7); ctx.lineTo(x - 2, lureY + 7);
    ctx.closePath(); ctx.fill();
  }

  drawTension(ctx, game, t) {
    const w = 540, x = (W - w) / 2, y = H - 104;
    ctx.fillStyle = 'rgba(10,16,40,0.82)';
    rr(ctx, x - 18, y - 44, w + 36, 96, 16); ctx.fill();
    ctx.strokeStyle = game.surge.state === 'surge' ? '#ff5a4d' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2.4;
    rr(ctx, x - 18, y - 44, w + 36, 96, 16); ctx.stroke();

    ctx.textAlign = 'center';
    if (game.surge.state === 'warn') {
      ctx.fillStyle = Math.sin(t * 16) > 0 ? '#ffd94d' : '#ffffff';
      ctx.font = `900 27px ${FONT}`;
      ctx.fillText('⚠ IT IS ABOUT TO SURGE…', W / 2, y - 14);
    } else if (game.surge.state === 'surge') {
      ctx.fillStyle = '#ff5a4d';
      ctx.font = `900 29px ${FONT}`;
      ctx.fillText('SURGE! RELEASE OR THE LINE SNAPS!', W / 2, y - 14);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 22px ${FONT}`;
      ctx.fillText(`REEL IT IN!  ${game.hooked.species.name} · ${game.hooked.kg} kg`, W / 2, y - 14);
    }

    // Zones: slack / sweet / danger.
    const zones = [[0, 0.12, '#58c7f3'], [0.12, 0.72, '#7ee787'], [0.72, 0.9, '#ffd94d'], [0.9, 1, '#ff5a4d']];
    for (const [a, b, color] of zones) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x + a * w, y + 4, (b - a) * w, 24);
    }
    ctx.globalAlpha = 1;
    const nx = x + (game.tension / 100) * w;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(nx, y - 2); ctx.lineTo(nx - 10, y - 16); ctx.lineTo(nx + 10, y - 16);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(nx - 2.5, y + 2, 5, 28);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = 'rgba(230,240,255,0.95)';
    ctx.fillText('LINE TENSION — hold to reel · release through surges', W / 2, y + 48);
  }

  drawBanner(ctx, game, t) {
    const b = game.banner;
    const rarity = RARITIES[b.species.rarity];
    const w = 620, h = 196, x = (W - w) / 2 - 60, y = 104;
    const pop = 1 + Math.max(0, 0.12 - Math.abs(2.4 - b.timer)) * 0.4;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(pop, pop);
    ctx.translate(-w / 2, -h / 2);
    ctx.fillStyle = 'rgba(12,18,44,0.88)';
    rr(ctx, 0, 0, w, h, 20); ctx.fill();
    ctx.strokeStyle = b.kind === 'caught' ? rarity.color : '#ff5a4d';
    ctx.lineWidth = 3.4;
    rr(ctx, 0, 0, w, h, 20); ctx.stroke();

    if (b.kind === 'caught') {
      ctx.save();
      ctx.shadowColor = rarity.color;
      ctx.shadowBlur = 22;
      this.drawFish(ctx, 168, h / 2 + 8, b.species, 1.18, 1, t * 3, 1);
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.fillStyle = rarity.color;
      ctx.font = `900 19px ${FONT}`;
      ctx.fillText(`★ ${rarity.name.toUpperCase()} CATCH!`, 316, 52);
      ctx.fillStyle = '#ffffff';
      let nameSize = 40;
      ctx.font = `900 ${nameSize}px ${FONT}`;
      while (ctx.measureText(b.species.name).width > w - 338 && nameSize > 24) {
        nameSize -= 2;
        ctx.font = `900 ${nameSize}px ${FONT}`;
      }
      ctx.fillText(b.species.name, 314, 98);
      ctx.font = `800 27px ${FONT}`;
      ctx.fillStyle = '#ffd94d';
      ctx.fillText(`${b.kg} kg  ·  +${b.coins} coins`, 316, 140);
      ctx.font = `600 16px ${FONT}`;
      ctx.fillStyle = 'rgba(220,235,255,0.9)';
      ctx.fillText('written into the day log →', 316, 168);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff8a7a';
      ctx.font = `900 42px ${FONT}`;
      ctx.fillText(b.kind === 'snapped' ? '💥 THE LINE SNAPPED!' : '🌊 IT SHAKES FREE!', w / 2, 86);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 25px ${FONT}`;
      ctx.fillText(`The ${b.species.name} (${b.kg} kg) is gone…`, w / 2, 132);
      ctx.font = `600 17px ${FONT}`;
      ctx.fillStyle = 'rgba(220,235,255,0.9)';
      ctx.fillText(b.kind === 'snapped' ? 'Release the reel when it surges.' : 'Keep some tension on the line.', w / 2, 164);
    }
    ctx.restore();
  }

  drawTitle(ctx, game, t) {
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(8,10,36,0.42)');
    shade.addColorStop(0.55, 'rgba(8,10,36,0.10)');
    shade.addColorStop(1, 'rgba(8,10,36,0.55)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.save();
    ctx.shadowColor = 'rgba(255,150,80,0.9)';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#fff3d6';
    ctx.font = `italic 900 108px ${SERIF}`;
    ctx.fillText('Duskwater', W / 2, 168);
    ctx.restore();
    ctx.fillStyle = '#ffd94d';
    ctx.font = `800 31px ${FONT}`;
    ctx.fillText('· ONE LAST CAST ·', W / 2, 216);
    ctx.fillStyle = 'rgba(240,246,255,0.95)';
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText('Two minutes of dusk. Ten kinds of fish. One golden rumour.', W / 2, 254);

    const lines = [
      ['🎯 AIM & CAST', 'Mouse / ← → aim — hold Space or mouse, release to throw'],
      ['🪝 FIND THE DEPTH', 'Hold to wind the lure up, release to sink it to the fish'],
      ['❗ HOOK THE FLASH', 'Strike the instant the “!” appears'],
      ['🎣 WIN THE FIGHT', 'Hold to reel, release through surges — mind the tension!'],
    ];
    const px = W / 2 - 430, py = 452;
    ctx.fillStyle = 'rgba(10,16,40,0.78)';
    rr(ctx, px, py, 860, 178, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,77,0.5)';
    ctx.lineWidth = 2;
    rr(ctx, px, py, 860, 178, 18); ctx.stroke();
    lines.forEach(([head, body], i) => {
      const y = py + 40 + i * 38;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd94d';
      ctx.font = `800 19px ${FONT}`;
      ctx.fillText(head, px + 30, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 19px ${FONT}`;
      ctx.fillText(body, px + 248, y);
    });

    const pulse = 0.75 + 0.25 * Math.sin(t * 3.4);
    ctx.globalAlpha = pulse;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 30px ${FONT}`;
    ctx.fillText('CLICK or press SPACE to start the day', W / 2, 684);
    ctx.globalAlpha = 1;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = 'rgba(220,235,255,0.85)';
    ctx.fillText('P pause · R restart · M mute', W / 2, 290);
  }

  drawEnd(ctx, game) {
    ctx.fillStyle = 'rgba(6,8,30,0.58)';
    ctx.fillRect(0, 0, W, H);
    const rows = game.logRows();
    const w = 700;
    const h = 272 + Math.max(1, rows.length) * 46;
    const x = (W - w) / 2;
    const y = Math.max(36, (H - h) / 2);
    ctx.fillStyle = 'rgba(12,18,44,0.94)';
    rr(ctx, x, y, w, h, 22); ctx.fill();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    rr(ctx, x, y, w, h, 22); ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6';
    ctx.font = `italic 900 52px ${SERIF}`;
    ctx.fillText('The Day Is Done', W / 2, y + 66);
    ctx.fillStyle = 'rgba(220,235,255,0.9)';
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText('— WHAT THE DAY WAS WORTH —', W / 2, y + 96);
    ctx.fillStyle = '#ffd94d';
    ctx.font = `900 64px ${FONT}`;
    ctx.fillText(`${game.score} coins`, W / 2, y + 162);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 21px ${FONT}`;
    const bestText = game.best ? `Best: ${game.best.species.name} · ${game.best.kg} kg · ${game.best.coins}c` : 'Best: —';
    ctx.fillText(`${game.caught} fish caught  ·  ${bestText}`, W / 2, y + 198);

    let ry = y + 244;
    if (rows.length === 0) {
      ctx.font = `600 20px ${FONT}`;
      ctx.fillStyle = 'rgba(230,240,255,0.9)';
      ctx.fillText('An empty log. The golden rumour keeps its secret…', W / 2, ry + 10);
      ry += 40;
    } else {
      for (const row of rows) {
        const rarity = RARITIES[row.species.rarity];
        this.drawFish(ctx, x + 86, ry - 8, row.species, 0.52, 1, 1.2, 1);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 21px ${FONT}`;
        ctx.fillText(`${row.species.name} ×${row.count}`, x + 150, ry);
        ctx.fillStyle = rarity.color;
        ctx.font = `700 15px ${FONT}`;
        ctx.fillText(rarity.name.toUpperCase(), x + 150, ry + 20);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(220,235,255,0.9)';
        ctx.font = `600 19px ${FONT}`;
        ctx.fillText(`${row.kg} kg`, x + w - 150, ry);
        ctx.fillStyle = '#ffd94d';
        ctx.font = `800 23px ${FONT}`;
        ctx.fillText(`${row.coins}c`, x + w - 44, ry);
        ry += 46;
      }
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 25px ${FONT}`;
    ctx.fillText('Press R or CLICK to fish another dusk', W / 2, y + h - 30);
  }

  drawPause(ctx) {
    ctx.fillStyle = 'rgba(6,8,30,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 64px ${FONT}`;
    ctx.fillText('PAUSED', W / 2, H / 2 - 8);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('P / Esc to resume · R restart · M mute', W / 2, H / 2 + 36);
  }
}
