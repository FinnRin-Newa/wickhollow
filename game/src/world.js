// Emberfall Vale — the game's rules and state, with no drawing and no
// browser in it. step() advances one fixed step from an intent (steering,
// gather, attack, eat, craft) and returns what happened as bit flags, so
// the caller can react with sounds without the world knowing about them.
// Resources regrow, enemies hunt by the clock, and the day-night cycle is
// the whole game: daylight is for gathering and building, night is for
// holding the fire and surviving what it keeps back.
import { COSTS, DAY, ENEMY, FOOD, GOAL_DAYS, PLAYER, VIEW, WORLD } from './config.js';
import { pickInt, range } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BERRY = 'berry';
export const KIND_HERB = 'herb';
export const KIND_MUSHROOM = 'mushroom';

export const EVENT_GATHER = 1;
export const EVENT_HIT = 2;
export const EVENT_EAT = 4;
export const EVENT_CRAFT = 8;
export const EVENT_DENIED = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_WOLF = 128;
export const EVENT_KILL = 256;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createWorld(random) {
  const resources = [];
  const structures = [];
  const enemies = [];
  const particles = [];
  const state = {
    player: { x: WORLD.width / 2, y: WORLD.height / 2, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, facing: 1, attackTimer: 0, invulnerable: 0, gatherTarget: null, gatherProgress: 0, hasTorch: false },
    inventory: { wood: 0, stone: 0, berry: 0, herb: 0, mushroom: 0 },
    resources,
    structures,
    enemies,
    particles,
    day: 1,
    timeOfDay: 8,
    elapsed: 0,
    weather: 'clear',
    weatherTimer: 45,
    score: 0,
    kills: 0,
    gathered: 0,
    crafted: 0,
    won: false,
    over: false,
    message: '',
    messageTimer: 0,
    wolfTimer: 20,
    slimeTimer: 9,
    rainDrops: [],
  };

  function isNight() {
    return state.timeOfDay >= DAY.daylight;
  }

  function daylight() {
    // 1 at noon, 0 in deep night, easing through dawn and dusk.
    const t = state.timeOfDay;
    if (t < DAY.dawn) return 0.35 + (0.65 * t) / DAY.dawn;
    if (t < DAY.daylight - DAY.dusk) return 1;
    if (t < DAY.daylight) return 1 - (0.65 * (t - (DAY.daylight - DAY.dusk))) / DAY.dusk;
    const night = t - DAY.daylight;
    const nightLength = DAY.length - DAY.daylight;
    if (night < 6) return 0.35 - (0.25 * night) / 6;
    if (night > nightLength - 6) return 0.1 + (0.25 * (night - (nightLength - 6))) / 6;
    return 0.1;
  }

  function spawnResource(kind, x, y) {
    const amount = kind === KIND_TREE ? 3 : kind === KIND_ROCK ? 3 : 2;
    resources.push({ kind, x, y, amount, max: amount, respawn: 0 });
  }

  function scatterResources() {
    resources.length = 0;
    const spots = [
      [KIND_TREE, 26], [KIND_ROCK, 14], [KIND_BERRY, 12], [KIND_HERB, 10], [KIND_MUSHROOM, 8],
    ];
    for (const [kind, count] of spots) {
      for (let i = 0; i < count; i += 1) {
        let x = 0;
        let y = 0;
        let ok = false;
        for (let tries = 0; tries < 20 && !ok; tries += 1) {
          x = range(random, 90, WORLD.width - 90);
          y = range(random, 90, WORLD.height - 90);
          ok = dist(x, y, WORLD.width / 2, WORLD.height / 2) > 180;
          if (ok) for (const other of resources) if (dist(x, y, other.x, other.y) < 70) { ok = false; break; }
        }
        spawnResource(kind, x, y);
      }
    }
    // A pond in the south-west corner, for the map to read as a place.
    state.pond = { x: 330, y: 1290, radius: 150 };
  }

  function nearestResource(maxRange) {
    const p = state.player;
    let best = null;
    let bestDist = maxRange;
    for (const r of resources) {
      if (r.amount <= 0) continue;
      const d = dist(p.x, p.y, r.x, r.y);
      if (d < bestDist) { bestDist = d; best = r; }
    }
    return best;
  }

  function nearestEnemy(maxRange) {
    const p = state.player;
    let best = null;
    let bestDist = maxRange;
    for (const e of enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < bestDist) { bestDist = d; best = e; }
    }
    return best;
  }

  function nearFire(maxRange) {
    const p = state.player;
    for (const s of structures) {
      if (s.kind === 'campfire' && dist(p.x, p.y, s.x, s.y) < maxRange) return s;
    }
    return null;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const v = range(random, speed * 0.4, speed);
      particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, life: range(random, 0.3, 0.7), maxLife: 0.7, color, size: range(random, 2, 5) });
    }
    if (particles.length > 220) particles.splice(0, particles.length - 220);
  }

  function gatherYield(kind) {
    if (kind === KIND_TREE) return { wood: 3 };
    if (kind === KIND_ROCK) return { stone: 3 };
    if (kind === KIND_BERRY) return { berry: 2 };
    if (kind === KIND_HERB) return { herb: 2 };
    return { mushroom: 2 };
  }

  function tryGather(dt) {
    const p = state.player;
    const target = nearestResource(PLAYER.gatherRange);
    p.gatherTarget = target;
    if (!target) { p.gatherProgress = 0; return 0; }
    p.gatherProgress += dt / PLAYER.gatherTime;
    if (p.gatherProgress < 1) return 0;
    p.gatherProgress = 0;
    const yieldMap = gatherYield(target.kind);
    for (const key of Object.keys(yieldMap)) state.inventory[key] += yieldMap[key];
    target.amount -= 1;
    if (target.amount <= 0) target.respawn = 30;
    state.gathered += 1;
    state.score += 5;
    burst(target.x, target.y - 10, target.kind === KIND_TREE ? '#8a6b3d' : target.kind === KIND_ROCK ? '#b9bec6' : '#e87a9a', 8, 70);
    return EVENT_GATHER;
  }

  function tryAttack() {
    const p = state.player;
    if (p.attackTimer > 0) return 0;
    const enemy = nearestEnemy(PLAYER.attackRange + 14);
    if (!enemy) return 0;
    p.attackTimer = PLAYER.attackCooldown;
    enemy.health -= PLAYER.attackDamage;
    const angle = Math.atan2(enemy.y - p.y, enemy.x - p.x);
    enemy.x += Math.cos(angle) * 26;
    enemy.y += Math.sin(angle) * 26;
    burst(enemy.x, enemy.y, '#ffd166', 10, 110);
    if (enemy.health > 0) return EVENT_HIT;
    enemies.splice(enemies.indexOf(enemy), 1);
    state.kills += 1;
    state.score += enemy.kind === 'wolf' ? ENEMY.wolf.score : ENEMY.slime.score;
    if (random() < 0.5) state.inventory.berry += 1;
    burst(enemy.x, enemy.y, enemy.kind === 'wolf' ? '#8a8a9a' : '#7ed957', 16, 130);
    return EVENT_KILL;
  }

  function tryEat() {
    const p = state.player;
    if (state.inventory.berry > 0) {
      state.inventory.berry -= 1;
      p.hunger = clamp(p.hunger + FOOD.berryHunger, 0, PLAYER.maxHunger);
      p.health = clamp(p.health + FOOD.berryHealth, 0, PLAYER.maxHealth);
      state.message = 'Ate a berry. +hunger';
    } else if (state.inventory.mushroom > 0) {
      state.inventory.mushroom -= 1;
      p.hunger = clamp(p.hunger + FOOD.mushroomHunger, 0, PLAYER.maxHunger);
      p.health = clamp(p.health + FOOD.mushroomHealth, 0, PLAYER.maxHealth);
      state.message = 'Ate a mushroom. It bites back…';
    } else {
      state.message = 'Nothing to eat — gather berries first.';
      state.messageTimer = 2;
      return EVENT_DENIED;
    }
    state.messageTimer = 2;
    return EVENT_EAT;
  }

  function canAfford(cost) {
    for (const key of Object.keys(cost)) if (state.inventory[key] < cost[key]) return false;
    return true;
  }

  function tryCraft(kind) {
    const p = state.player;
    const cost = COSTS[kind];
    if (!cost) return 0;
    if (!canAfford(cost)) {
      const need = Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
      state.message = `Need ${need} to craft ${kind}.`;
      state.messageTimer = 2.5;
      return EVENT_DENIED;
    }
    for (const key of Object.keys(cost)) state.inventory[key] -= cost[key];
    if (kind === 'torch') {
      p.hasTorch = true;
      state.message = 'Torch lit — the dark is a little less dark.';
    } else {
      const angle = Math.atan2(0, p.facing);
      const x = clamp(p.x + Math.cos(angle) * 52, 40, WORLD.width - 40);
      const y = clamp(p.y + 30, 40, WORLD.height - 40);
      structures.push({ kind, x, y, health: kind === 'wall' ? 80 : 100, lit: kind === 'campfire' });
      state.message = kind === 'campfire' ? 'Campfire built — wolves keep their distance, and it heals you.' : kind === 'wall' ? 'Wooden wall raised.' : 'Snare set — it will hold the next creature that steps in.';
    }
    state.crafted += 1;
    state.score += 15;
    state.messageTimer = 2.5;
    burst(p.x, p.y - 10, '#ffb347', 12, 90);
    return EVENT_CRAFT;
  }

  function spawnEnemy(kind) {
    const p = state.player;
    const angle = random() * Math.PI * 2;
    const distance = range(random, 520, 680);
    const x = clamp(p.x + Math.cos(angle) * distance, 60, WORLD.width - 60);
    const y = clamp(p.y + Math.sin(angle) * distance, 60, WORLD.height - 60);
    const base = kind === 'wolf' ? ENEMY.wolf : ENEMY.slime;
    enemies.push({ kind, x, y, health: base.health, radius: base.radius, hitTimer: 0, attackTimer: 0, wander: random() * Math.PI * 2, stuck: 0 });
    return kind === 'wolf' ? EVENT_WOLF : 0;
  }

  function updateEnemies(dt) {
    const p = state.player;
    const fire = nearFire(150);
    let events = 0;
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const e = enemies[i];
      const base = e.kind === 'wolf' ? ENEMY.wolf : ENEMY.slime;
      if (e.hitTimer > 0) e.hitTimer -= dt;
      if (e.attackTimer > 0) e.attackTimer -= dt;
      if (e.stuck > 0) {
        e.stuck -= dt;
        continue;
      }
      const d = dist(e.x, e.y, p.x, p.y);
      // Wolves will not walk into a campfire's light.
      const fireDist = fire ? dist(e.x, e.y, fire.x, fire.y) : Infinity;
      let speed = base.speed * (isNight() && e.kind === 'wolf' ? 1.25 : 1);
      let tx = p.x;
      let ty = p.y;
      if (e.kind === 'wolf' && fire && fireDist < 130) {
        const away = Math.atan2(e.y - fire.y, e.x - fire.x);
        tx = e.x + Math.cos(away) * 200;
        ty = e.y + Math.sin(away) * 200;
        speed *= 0.9;
      } else if (e.kind === 'slime') {
        e.wander += (random() - 0.5) * 2.4 * dt;
        tx = p.x + Math.cos(e.wander) * 90;
        ty = p.y + Math.sin(e.wander) * 90;
      }
      const angle = Math.atan2(ty - e.y, tx - e.x);
      e.x = clamp(e.x + Math.cos(angle) * speed * dt, 20, WORLD.width - 20);
      e.y = clamp(e.y + Math.sin(angle) * speed * dt, 20, WORLD.height - 20);
      // A snare holds the first creature that steps in it.
      for (let s = structures.length - 1; s >= 0; s -= 1) {
        const st = structures[s];
        if (st.kind === 'snare' && dist(e.x, e.y, st.x, st.y) < 46) {
          structures.splice(s, 1);
          e.stuck = 2.5;
          e.health -= 20;
          burst(st.x, st.y, '#c9a86a', 12, 100);
          if (e.health <= 0) {
            enemies.splice(i, 1);
            state.kills += 1;
            state.score += base.score;
            events |= EVENT_KILL;
          }
          break;
        }
      }
      if (!enemies.includes(e)) continue;
      const after = dist(e.x, e.y, p.x, p.y);
      if (after < e.radius + PLAYER.radius + 4 && e.attackTimer <= 0 && p.invulnerable <= 0) {
        e.attackTimer = 1.0;
        p.invulnerable = 0.8;
        p.health -= base.damage;
        burst(p.x, p.y, '#ff6b57', 10, 120);
        events |= EVENT_HIT;
        if (p.health <= 0) {
          p.health = 0;
          state.over = true;
          events |= EVENT_OVER;
        }
      }
    }
    return events;
  }

  function updateWeather(dt) {
    state.weatherTimer -= dt;
    if (state.weatherTimer > 0) return;
    state.weatherTimer = range(random, 35, 65);
    const roll = random();
    state.weather = roll < 0.55 ? 'clear' : roll < 0.8 ? 'rain' : 'fog';
    if (state.weather === 'rain') {
      state.rainDrops = [];
      for (let i = 0; i < 90; i += 1) state.rainDrops.push({ x: random() * VIEW.width, y: random() * VIEW.height, speed: range(random, 420, 640) });
    }
  }

  function reset() {
    state.player.x = WORLD.width / 2;
    state.player.y = WORLD.height / 2;
    state.player.health = PLAYER.maxHealth;
    state.player.hunger = PLAYER.maxHunger;
    state.player.facing = 1;
    state.player.attackTimer = 0;
    state.player.invulnerable = 0;
    state.player.gatherTarget = null;
    state.player.gatherProgress = 0;
    state.player.hasTorch = false;
    state.inventory.wood = 0;
    state.inventory.stone = 0;
    state.inventory.berry = 0;
    state.inventory.herb = 0;
    state.inventory.mushroom = 0;
    structures.length = 0;
    enemies.length = 0;
    particles.length = 0;
    state.day = 1;
    state.timeOfDay = 8;
    state.elapsed = 0;
    state.weather = 'clear';
    state.weatherTimer = 45;
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.crafted = 0;
    state.won = false;
    state.over = false;
    state.message = '';
    state.messageTimer = 0;
    state.wolfTimer = 20;
    state.slimeTimer = 9;
    scatterResources();
  }

  /**
   * One fixed step. `intent` is { dx, dy, gather, attack, eat, craft } and
   * `harmless` runs the title-screen backdrop: the clock turns, nothing
   * hurts the player and nothing scores.
   */
  function step(dt, intent, harmless) {
    let events = 0;
    const p = state.player;
    state.elapsed += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (p.attackTimer > 0) p.attackTimer -= dt;
    if (p.invulnerable > 0) p.invulnerable = Math.max(0, p.invulnerable - dt);

    // The clock: a new day at dawn, and the win at the dawn of day four.
    state.timeOfDay += dt;
    if (state.timeOfDay >= DAY.length) {
      state.timeOfDay -= DAY.length;
      state.day += 1;
      if (state.day > GOAL_DAYS) {
        state.won = true;
        state.over = true;
        state.score += 300;
        return EVENT_WIN;
      }
      state.message = `Day ${state.day} — the vale wakes again.`;
      state.messageTimer = 3;
    }

    updateWeather(dt);

    // Movement, with a push out of trees, rocks, walls and the pond's edge.
    const dx = intent ? intent.dx || 0 : 0;
    const dy = intent ? intent.dy || 0 : 0;
    if (dx !== 0 || dy !== 0) {
      p.facing = dx !== 0 ? Math.sign(dx) : p.facing;
      const speed = PLAYER.speed * (state.weather === 'rain' ? 0.92 : 1);
      p.x = clamp(p.x + dx * speed * dt, 24, WORLD.width - 24);
      p.y = clamp(p.y + dy * speed * dt, 24, WORLD.height - 24);
    }
    for (const r of resources) {
      if (r.amount <= 0 || (r.kind !== KIND_TREE && r.kind !== KIND_ROCK)) continue;
      const d = dist(p.x, p.y, r.x, r.y);
      if (d < 34 && d > 0.01) {
        p.x = r.x + ((p.x - r.x) / d) * 34;
        p.y = r.y + ((p.y - r.y) / d) * 34;
      }
    }
    for (const s of structures) {
      if (s.kind !== 'wall') continue;
      const d = dist(p.x, p.y, s.x, s.y);
      if (d < 38 && d > 0.01) {
        p.x = s.x + ((p.x - s.x) / d) * 38;
        p.y = s.y + ((p.y - s.y) / d) * 38;
      }
    }
    if (state.pond) {
      const d = dist(p.x, p.y, state.pond.x, state.pond.y);
      if (d < state.pond.radius - 6 && d > 0.01) {
        p.x = state.pond.x + ((p.x - state.pond.x) / d) * (state.pond.radius - 6);
        p.y = state.pond.y + ((p.y - state.pond.y) / d) * (state.pond.radius - 6);
      }
    }

    // Hunger always falls; starvation bites; a campfire slowly mends you.
    if (!harmless) {
      const drain = PLAYER.hungerDrain * (state.weather === 'rain' ? 1.25 : 1);
      p.hunger = Math.max(0, p.hunger - drain * dt);
      if (p.hunger <= 0) {
        p.health -= PLAYER.starveDamage * dt;
        if (p.health <= 0) {
          p.health = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      } else if (nearFire(110) && p.health < PLAYER.maxHealth) {
        p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.healNearFire * dt);
      } else if (p.hunger > 70 && p.health < PLAYER.maxHealth) {
        p.health = Math.min(PLAYER.maxHealth, p.health + 0.7 * dt);
      }
    }

    // Regrowing resources.
    for (const r of resources) {
      if (r.amount <= 0 && r.respawn > 0) {
        r.respawn -= dt;
        if (r.respawn <= 0) r.amount = r.max;
      }
    }

    // Spawning follows the clock: slimes by day, wolves by night.
    if (!harmless) {
      state.slimeTimer -= dt;
      state.wolfTimer -= dt;
      const slimeCap = 2 + state.day;
      const wolfCap = 1 + state.day;
      const slimes = enemies.filter((e) => e.kind === 'slime').length;
      const wolves = enemies.filter((e) => e.kind === 'wolf').length;
      if (state.slimeTimer <= 0 && slimes < slimeCap) {
        state.slimeTimer = range(random, 11, 17);
        spawnEnemy('slime');
      }
      if (isNight() && state.wolfTimer <= 0 && wolves < wolfCap) {
        state.wolfTimer = range(random, 8, 13);
        events |= spawnEnemy('wolf');
      }
    }

    if (!harmless) {
      if (intent && intent.gather) events |= tryGather(dt);
      else p.gatherProgress = Math.max(0, p.gatherProgress - dt * 2);
      if (intent && intent.attack) events |= tryAttack();
      if (intent && intent.eat) events |= tryEat();
      if (intent && intent.craft) events |= tryCraft(intent.craft);
      events |= updateEnemies(dt);
    } else {
      // Title backdrop: a slime drifts through so the vale looks alive.
      if (enemies.length === 0) spawnEnemy('slime');
      for (const e of enemies) {
        e.wander += dt * 0.4;
        e.x = clamp(e.x + Math.cos(e.wander) * 30 * dt, 20, WORLD.width - 20);
        e.y = clamp(e.y + Math.sin(e.wander) * 30 * dt, 20, WORLD.height - 20);
      }
    }

    // Particles and campfire embers.
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (const s of structures) {
      if (s.kind === 'campfire' && random() < dt * 8) {
        particles.push({ x: s.x + range(random, -8, 8), y: s.y - 6, vx: range(random, -6, 6), vy: range(random, -50, -25), life: range(random, 0.4, 0.9), maxLife: 0.9, color: pickInt(random, 0, 1) ? '#ffb347' : '#ff7a3c', size: range(random, 2, 4) });
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, isNight, daylight };
}
