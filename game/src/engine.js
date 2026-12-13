// Duskwater: One Last Cast — pure game logic. No DOM, no canvas: the same
// module runs in the browser, in the screenshot stager and in Node tests.
//
// One day is 120 seconds. Aim a cast, charge its power, drop the lure to the
// depth where the fish you want cruise, wait for the "!", hook on the flash,
// then win the reel fight: hold to reel, release through the surges or the
// line snaps; leave it slack too long and the fish shakes free. Every catch
// is weighed, priced in coins and written into the day log.
import { SPECIES, pickSpecies, rollWeight, coinValue } from './species.js';
import { makeRng } from './rng.js';

export const W = 1280;
export const H = 720;
export const SURFACE_Y = 408;
export const BED_Y = 696;
export const BOAT_X = 218;
export const ROD_TIP = { x: 318, y: 292 };
export const DAY_SECONDS = 120;
export const STEP = 1 / 60;

export function depthToY(depth) {
  return SURFACE_Y + 30 + depth * (BED_Y - SURFACE_Y - 86);
}
export function yToDepth(y) {
  return Math.min(1, Math.max(0, (y - SURFACE_Y - 30) / (BED_Y - SURFACE_Y - 86)));
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Game {
  constructor(seed) {
    this.reset(seed);
  }

  reset(seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.phase = 'title'; // title | aim | charge | flight | wait | bite | fight | banner | end
    this.timeLeft = DAY_SECONDS;
    this.elapsed = 0;
    this.score = 0;
    this.caught = 0;
    this.best = null; // {species, kg, coins}
    this.log = {}; // speciesId -> {count, kg, coins}
    this.angle = -40; // degrees, up-right
    this.power = 0;
    this.lure = { x: ROD_TIP.x, y: ROD_TIP.y, vx: 0, vy: 0, inWater: false };
    this.fish = [];
    this.hooked = null;
    this.biter = null;
    this.biteTimer = 0;
    this.biteWindow = 0;
    this.nibbleTimer = 0;
    this.approachCooldown = 0;
    this.tension = 0;
    this.distance = 0;
    this.slackTimer = 0;
    this.surge = { state: 'calm', timer: 2.0 }; // calm | warn | surge
    this.leap = { active: false, t: 0, timer: 1.6 };
    this.banner = null; // {kind:'caught'|'escaped'|'snapped', species, kg, coins, timer}
    this.events = [];
    this.casts = 0;
    this.hooks = 0;
    this.escapes = 0;
    this.snaps = 0;
    for (let i = 0; i < 13; i++) this.spawnFish(true);
    // One golden rumour is always cruising the middle water at dawn.
    const arowana = SPECIES.find((s) => s.id === 'gilded-arowana');
    this.fish.push(this.makeFish(arowana, 760, depthToY(arowana.depth)));
  }

  makeFish(species, x, y) {
    return {
      species,
      kg: rollWeight(this.rng, species),
      x, y,
      homeY: y,
      dir: this.rng() < 0.5 ? -1 : 1,
      speed: species.speed * (0.8 + this.rng() * 0.45),
      phase: this.rng() * Math.PI * 2,
      state: 'cruise', // cruise | approach | hooked | flee
      fleeTimer: 0,
      scale: 0.8 + this.rng() * 0.35,
    };
  }

  spawnFish(scatter) {
    const species = pickSpecies(this.rng, null);
    const x = scatter ? 400 + this.rng() * 820 : (this.rng() < 0.5 ? 360 : 1250);
    const y = depthToY(clamp(species.depth + (this.rng() - 0.5) * 0.12, 0.04, 0.97));
    const fish = this.makeFish(species, x, y);
    if (!scatter) fish.dir = x < 600 ? 1 : -1;
    this.fish.push(fish);
    return fish;
  }

  start() {
    if (this.phase === 'title') this.phase = 'aim';
  }

  restart(seed) {
    this.reset(seed == null ? this.seed : seed);
    this.phase = 'aim';
  }

  emit(type, data) {
    this.events.push(Object.assign({ type }, data || {}));
  }

  // input: {angle:number|null, angleDelta:number, hold:boolean, pressed:boolean}
  step(dt, input) {
    this.events.length = 0;
    const inp = input || {};
    if (this.phase === 'title' || this.phase === 'end') {
      this.updateCruising(dt);
      return;
    }
    this.elapsed += dt;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.phase = 'end';
      this.emit('day-end');
      return;
    }

    if (inp.angle != null && (this.phase === 'aim' || this.phase === 'charge')) {
      this.angle = clamp(inp.angle, -74, -12);
    }
    if (inp.angleDelta && (this.phase === 'aim' || this.phase === 'charge')) {
      this.angle = clamp(this.angle + inp.angleDelta * dt, -74, -12);
    }

    switch (this.phase) {
      case 'aim':
        if (inp.pressed || inp.hold) {
          this.phase = 'charge';
          this.power = 0;
        }
        break;
      case 'charge':
        if (inp.hold) {
          this.power = clamp(this.power + dt / 1.15, 0, 1);
        } else {
          this.cast();
        }
        break;
      case 'flight': this.updateFlight(dt); break;
      case 'wait': this.updateWait(dt, inp); break;
      case 'bite': this.updateBite(dt, inp); break;
      case 'fight': this.updateFight(dt, inp); break;
      case 'banner':
        this.banner.timer -= dt;
        if (this.banner.timer <= 0) {
          this.banner = null;
          this.phase = 'aim';
          this.lure.inWater = false;
        }
        break;
      default: break;
    }
    this.updateCruising(dt);
  }

  cast() {
    const rad = (this.angle * Math.PI) / 180;
    const speed = 430 + Math.max(0.16, this.power) * 590;
    this.lure.x = ROD_TIP.x;
    this.lure.y = ROD_TIP.y;
    this.lure.vx = Math.cos(rad) * speed;
    this.lure.vy = Math.sin(rad) * speed;
    this.lure.inWater = false;
    this.casts += 1;
    this.phase = 'flight';
    this.emit('cast', { power: this.power });
  }

  updateFlight(dt) {
    const lure = this.lure;
    lure.vy += 920 * dt;
    lure.x += lure.vx * dt;
    lure.y += lure.vy * dt;
    if (lure.x > 1246) { lure.x = 1246; lure.vx = 0; }
    if (lure.y >= SURFACE_Y && lure.vy > 0) {
      lure.y = SURFACE_Y + 6;
      lure.vx = 0; lure.vy = 0;
      lure.inWater = true;
      this.phase = 'wait';
      this.approachCooldown = 0.35;
      this.emit('splash', { x: lure.x, y: SURFACE_Y, big: false });
    }
  }

  updateWait(dt, inp) {
    const lure = this.lure;
    // Hold to wind the lure up toward the surface; release and it sinks.
    lure.y += (inp.hold ? -175 : 82) * dt;
    lure.y = clamp(lure.y, SURFACE_Y + 14, BED_Y - 16);
    lure.x += Math.sin(this.elapsed * 1.7) * 4 * dt;
    lure.x = clamp(lure.x, 372, 1246);
    this.approachCooldown -= dt;

    if (inp.pressed) {
      // Striking at nothing scares whatever was drifting in.
      if (this.biter) {
        this.biter.state = 'flee';
        this.biter.fleeTimer = 2.2;
        this.biter = null;
        this.emit('scare', { x: lure.x, y: lure.y });
      }
      this.approachCooldown = Math.max(this.approachCooldown, 0.9);
    }

    if (!this.biter && this.approachCooldown <= 0) {
      let bestFish = null;
      let bestScore = Infinity;
      for (const f of this.fish) {
        if (f.state !== 'cruise') continue;
        const dy = Math.abs(f.y - lure.y);
        const dx = Math.abs(f.x - lure.x);
        if (dy < 104 && dx < 470) {
          const score = dy * 2.2 + dx - f.species.rarity * 26;
          if (score < bestScore) { bestScore = score; bestFish = f; }
        }
      }
      if (bestFish) {
        this.biter = bestFish;
        bestFish.state = 'approach';
        this.nibbleTimer = 0.32 + this.rng() * 0.55;
      }
    }

    if (this.biter) {
      const f = this.biter;
      const tx = lure.x - f.dir * 34;
      const ty = lure.y + 4;
      const dx = tx - f.x;
      const dy = ty - f.y;
      const dist = Math.hypot(dx, dy);
      const swim = (f.speed + 128) * dt;
      if (dist > 6) {
        f.x += (dx / dist) * Math.min(swim, dist);
        f.y += (dy / dist) * Math.min(swim, dist);
        f.dir = dx >= 0 ? 1 : -1;
      }
      if (Math.abs(f.y - lure.y) > 150) {
        // The lure left its depth: it loses interest.
        f.state = 'cruise';
        this.biter = null;
        this.approachCooldown = 0.6;
      } else if (dist < 52) {
        this.nibbleTimer -= dt;
        if (this.nibbleTimer <= 0) {
          this.phase = 'bite';
          this.biteWindow = Math.max(0.52, 0.98 - f.species.rarity * 0.1);
          this.biteTimer = this.biteWindow;
          this.emit('bite', { x: lure.x, y: lure.y });
        }
      }
    }
  }

  updateBite(dt, inp) {
    this.biteTimer -= dt;
    if (inp.pressed) {
      const f = this.biter;
      this.biter = null;
      this.hooked = f;
      f.state = 'hooked';
      this.hooks += 1;
      this.tension = 26;
      this.slackTimer = 0;
      this.distance = Math.max(180, Math.hypot(f.x - 336, f.y - SURFACE_Y));
      this.surge = { state: 'calm', timer: 1.7 + this.rng() * 1.1 };
      this.leap = { active: false, t: 0, timer: 1.1 + this.rng() * 0.9 };
      this.phase = 'fight';
      this.emit('hook', { x: f.x, y: f.y });
      return;
    }
    if (this.biteTimer <= 0) {
      if (this.biter) {
        this.biter.state = 'flee';
        this.biter.fleeTimer = 2.4;
        this.biter = null;
      }
      this.approachCooldown = 1.1;
      this.phase = 'wait';
      this.emit('missed-bite', { x: this.lure.x, y: this.lure.y });
    }
  }

  updateFight(dt, inp) {
    const f = this.hooked;
    const s = f.species.strength;

    // Surge cycle: calm -> telegraphed warn -> surge.
    this.surge.timer -= dt;
    if (this.surge.timer <= 0) {
      if (this.surge.state === 'calm') {
        this.surge = { state: 'warn', timer: 0.48 };
        this.emit('surge-warn', { x: f.x, y: f.y });
      } else if (this.surge.state === 'warn') {
        this.surge = { state: 'surge', timer: 0.75 + this.rng() * 0.45 };
        this.emit('surge', { x: f.x, y: f.y });
      } else {
        this.surge = { state: 'calm', timer: 2.1 + this.rng() * 1.5 };
      }
    }
    const surging = this.surge.state === 'surge';

    if (inp.hold) {
      const reelRate = Math.max(58, 158 - s * 32) * (surging ? 0.35 : 1);
      this.distance -= reelRate * dt;
      this.tension += (13 + s * 12 + (surging ? 52 : 0)) * dt;
      this.slackTimer = Math.max(0, this.slackTimer - dt * 2);
      this.emit('reel', { tension: this.tension });
    } else {
      this.tension -= 40 * dt;
      this.distance += (16 + s * 17 + (surging ? 74 : 0)) * dt;
      if (this.tension < 9) {
        this.slackTimer += dt;
      } else {
        this.slackTimer = Math.max(0, this.slackTimer - dt);
      }
    }
    this.tension = clamp(this.tension, 0, 104);
    this.distance = clamp(this.distance, 0, 980);

    // Leap: the fish throws itself clear of the water as it nears the boat.
    this.leap.timer -= dt;
    if (!this.leap.active && this.leap.timer <= 0 && this.distance < 520) {
      this.leap.active = true;
      this.leap.t = 0;
      this.emit('leap', { x: f.x, y: SURFACE_Y });
    }
    if (this.leap.active) {
      this.leap.t += dt / 0.92;
      if (this.leap.t >= 1) {
        this.leap.active = false;
        this.leap.timer = 2.3 + this.rng() * 1.4;
        this.emit('splash', { x: f.x, y: SURFACE_Y, big: true });
      }
    }

    // Position the fish along the line from the boat.
    const depthY = depthToY(f.species.depth);
    f.x = 336 + this.distance * 0.94;
    const baseY = SURFACE_Y + 34 + (depthY - SURFACE_Y - 34) * clamp(this.distance / 640, 0.25, 1);
    if (this.leap.active) {
      const t = this.leap.t;
      f.y = SURFACE_Y - Math.sin(t * Math.PI) * 168 + 10;
      f.dir = -1;
    } else {
      f.y = baseY + Math.sin(this.elapsed * 6.2 + f.phase) * 7;
      f.dir = surging ? 1 : -1;
    }
    this.lure.x = f.x - f.species.len * f.scale * 0.82;
    this.lure.y = f.y - 4;

    if (this.tension >= 100) return this.loseFish('snapped');
    if (this.slackTimer >= 2.6) return this.loseFish('escaped');
    if (this.distance <= 72) return this.landFish();
  }

  loseFish(kind) {
    const f = this.hooked;
    if (kind === 'snapped') this.snaps += 1; else this.escapes += 1;
    this.banner = { kind, species: f.species, kg: f.kg, coins: 0, timer: 1.7 };
    f.state = 'flee';
    f.fleeTimer = 3;
    this.hooked = null;
    this.tension = 0;
    this.phase = 'banner';
    this.emit(kind, { x: f.x, y: f.y });
  }

  landFish() {
    const f = this.hooked;
    const coins = coinValue(f.species, f.kg);
    this.score += coins;
    this.caught += 1;
    const entry = this.log[f.species.id] || { count: 0, kg: 0, coins: 0 };
    entry.count += 1;
    entry.kg = Math.round((entry.kg + f.kg) * 10) / 10;
    entry.coins += coins;
    this.log[f.species.id] = entry;
    if (!this.best || coins > this.best.coins) {
      this.best = { species: f.species, kg: f.kg, coins };
    }
    this.banner = { kind: 'caught', species: f.species, kg: f.kg, coins, timer: 2.0 };
    this.fish = this.fish.filter((other) => other !== f);
    this.hooked = null;
    this.tension = 0;
    this.phase = 'banner';
    this.spawnFish(false);
    this.emit('caught', { x: 336, y: SURFACE_Y - 60, coins, species: f.species });
  }

  updateCruising(dt) {
    for (const f of this.fish) {
      f.phase += dt * (2.2 + f.speed / 40);
      if (f.state === 'cruise') {
        f.x += f.dir * f.speed * dt;
        f.y += (f.homeY + Math.sin(f.phase * 0.7) * 12 - f.y) * dt * 1.6;
        if (f.x > 1262) f.dir = -1;
        if (f.x < 356) f.dir = 1;
      } else if (f.state === 'flee') {
        f.fleeTimer -= dt;
        f.x += f.dir * f.speed * 2.6 * dt;
        f.y += (f.homeY - f.y) * dt * 2;
        if (f.x > 1270) f.dir = -1;
        if (f.x < 348) f.dir = 1;
        if (f.fleeTimer <= 0) f.state = 'cruise';
      }
    }
  }

  logRows() {
    return SPECIES
      .filter((s) => this.log[s.id])
      .map((s) => ({ species: s, ...this.log[s.id] }))
      .sort((a, b) => b.coins - a.coins);
  }

  snapshot() {
    return {
      phase: this.phase,
      timeLeft: Math.ceil(this.timeLeft),
      score: this.score,
      caught: this.caught,
      casts: this.casts,
      hooks: this.hooks,
      escapes: this.escapes,
      snaps: this.snaps,
      tension: Math.round(this.tension),
      angle: Math.round(this.angle),
      power: Math.round(this.power * 100),
      hooked: this.hooked ? this.hooked.species.name : null,
      best: this.best ? `${this.best.species.name} ${this.best.kg}kg` : null,
      logSpecies: Object.keys(this.log).length,
    };
  }
}
