// Autopilot: plays Duskwater by the same inputs a human has (angle, hold,
// press). Used for ?auto=1 demo mode, screenshot staging and logic tests.
import { ROD_TIP, SURFACE_Y, depthToY } from './engine.js';

function rangeForSpeed(angleDeg, speed) {
  const rad = (angleDeg * Math.PI) / 180;
  let x = ROD_TIP.x, y = ROD_TIP.y;
  let vx = Math.cos(rad) * speed, vy = Math.sin(rad) * speed;
  const dt = 1 / 240;
  for (let i = 0; i < 240 * 4; i++) {
    vy += 920 * dt; x += vx * dt; y += vy * dt;
    if (y >= SURFACE_Y && vy > 0) return x;
  }
  return x;
}

function powerForTargetX(angleDeg, targetX) {
  let lo = 430, hi = 1020;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (rangeForSpeed(angleDeg, mid) < targetX) lo = mid; else hi = mid;
  }
  return Math.min(0.98, Math.max(0.2, ((lo + hi) / 2 - 430) / 590));
}

export class Autopilot {
  constructor() {
    this.targetPower = 0.6;
    this.targetDepthY = depthToY(0.4);
    this.thinkTimer = 0;
  }

  pickTarget(game) {
    let best = null;
    let bestValue = -Infinity;
    for (const f of game.fish) {
      if (f.state !== 'cruise' && f.state !== 'approach') continue;
      const value = f.species.rarity * 100 + f.kg * 4 - Math.abs(f.x - 820) * 0.05;
      if (value > bestValue) { bestValue = value; best = f; }
    }
    return best;
  }

  input(game, dt) {
    const out = { angle: null, angleDelta: 0, hold: false, pressed: false };
    switch (game.phase) {
      case 'title':
        out.pressed = true;
        game.start();
        break;
      case 'aim': {
        const target = this.pickTarget(game);
        const angle = -42;
        out.angle = angle;
        if (target) {
          this.targetPower = powerForTargetX(angle, Math.min(1180, Math.max(520, target.x)));
          this.targetDepthY = depthToY(target.species.depth);
        }
        out.hold = true;
        out.pressed = true;
        break;
      }
      case 'charge':
        out.hold = game.power < this.targetPower;
        break;
      case 'wait': {
        const focusY = game.biter ? game.biter.y : this.targetDepthY;
        out.hold = game.lure.y > focusY + 6;
        break;
      }
      case 'bite':
        out.pressed = true;
        break;
      case 'fight': {
        const danger = game.surge.state !== 'calm';
        if (game.tension > 88) out.hold = false;
        else if (danger && game.tension > 42) out.hold = false;
        else if (game.tension > 74) out.hold = false;
        else out.hold = true;
        if (game.slackTimer > 1.4 && game.tension < 70) out.hold = true;
        break;
      }
      default:
        break;
    }
    return out;
  }
}
