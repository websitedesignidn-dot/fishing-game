// Screenshot staging: each shot plays the real game forward with the
// autopilot (same inputs a human has) until the named moment genuinely
// happens, then freezes that frame. No fake state is painted in.
import { STEP } from './engine.js';
import { Autopilot } from './auto.js';

function runUntil(game, renderer, predicate, maxDays) {
  const pilot = new Autopilot();
  let day = 0;
  game.restart(game.seed);
  for (let step = 0; step < 60 * 130 * maxDays; step++) {
    const input = pilot.input(game, STEP);
    game.step(STEP, input);
    if (renderer) {
      renderer.handleEvents(game.events);
      renderer.update(STEP);
    }
    if (predicate(game)) return { found: true, day, steps: step };
    if (game.phase === 'end') {
      day += 1;
      if (day >= maxDays) break;
      game.restart(game.seed + day * 7919);
    }
  }
  return { found: false, day, steps: 0 };
}

export function stageShot(name, game, renderer) {
  if (name === 'cover') {
    // The money shot: a big epic-or-better fish leaping on the line, log
    // already holding catches, HUD up. Prefer a leap; accept a hard fight.
    let result = runUntil(game, renderer, (g) =>
      g.phase === 'fight' && g.hooked && g.hooked.species.rarity >= 3 &&
      g.leap.active && g.leap.t > 0.32 && g.leap.t < 0.68 &&
      g.caught >= 2 && g.tension > 34 && g.tension < 92, 6);
    if (!result.found) {
      result = runUntil(game, renderer, (g) =>
        g.phase === 'fight' && g.hooked && g.hooked.species.rarity >= 2 && g.caught >= 1, 4);
    }
    return result;
  }
  if (name === 'bite') {
    return runUntil(game, renderer, (g) =>
      g.phase === 'bite' && g.biteTimer > g.biteWindow * 0.72 && g.caught >= 1, 4);
  }
  if (name === 'catch') {
    return runUntil(game, renderer, (g) =>
      g.phase === 'banner' && g.banner && g.banner.kind === 'caught' &&
      g.banner.species.rarity >= 2 && g.banner.timer > 1.9, 6);
  }
  if (name === 'end') {
    return runUntil(game, renderer, (g) => g.phase === 'end' && g.caught >= 3, 4);
  }
  return { found: false, day: 0, steps: 0 };
}
