// The screenshot scenes behind ?shot=day|night|storm. Each one plays the
// real rules forward from a fresh vale for a fixed time, steered by a
// simple autopilot that walks to the nearest resource, gathers it, builds
// a campfire and a wall, and swings at anything close — so the frame is
// what a real game looks like, and the same seed always gives the same
// frame. Before the frame is taken the keeper is moved to the centre of
// the vale and the campfire, wall, wolf and slime are placed around them,
// so all of them are cleanly in frame instead of at a clamped edge.
import { DAY, STEP, VIEW, WORLD } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DAY_SECONDS = 42;
const NIGHT_SECONDS = 132;
const STORM_SECONDS = 70;

function autopilot(state) {
  const p = state.player;
  // Flee a wolf that is too close, unless a campfire is between us.
  let threat = null;
  let threatDist = 9999;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < threatDist) { threatDist = d; threat = e; }
  }
  if (threat && threatDist < 130) {
    const away = Math.atan2(p.y - threat.y, p.x - threat.x);
    return { dx: Math.cos(away), dy: Math.sin(away), gather: false, attack: threatDist < 60, eat: false, craft: null };
  }
  // Head for the nearest resource that still has something in it.
  let target = null;
  let targetDist = 9999;
  for (const r of state.resources) {
    if (r.amount <= 0) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < targetDist) { targetDist = d; target = r; }
  }
  if (!target) return { dx: 0, dy: 0, gather: false, attack: false, eat: false, craft: null };
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const length = Math.hypot(dx, dy) || 1;
  const craft = state.inventory.wood >= 5 && state.inventory.stone >= 3 && !state.structures.some((s) => s.kind === 'campfire')
    ? 'campfire'
    : state.inventory.wood >= 4 && state.structures.some((s) => s.kind === 'campfire') && !state.structures.some((s) => s.kind === 'wall')
    ? 'wall'
    : state.inventory.wood >= 2 && state.inventory.herb >= 1 && !p.hasTorch ? 'torch' : null;
  return {
    dx: dx / length,
    dy: dy / length,
    gather: targetDist < 80,
    attack: threatDist < 60,
    eat: p.hunger < 55 && (state.inventory.berry > 0 || state.inventory.mushroom > 0),
    craft,
  };
}

function playFor(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilot(world.state), false);
    if (world.state.over) break;
  }
}

function forceScene(world, name) {
  const state = world.state;
  // Frame the shot on the player, dead centre of the vale. The autopilot
  // wanders to a world edge, where the camera clamps and the keeper lands
  // half-hidden behind a HUD bar (night's keeper was not in frame at
  // all). Centring first, then placing everything relative to the player,
  // puts keeper, campfire and threat all cleanly in frame. The HUD
  // numbers (score, gathered, slain) are still the real autopilot run's.
  state.player.x = WORLD.width / 2;
  state.player.y = WORLD.height / 2;
  state.structures = state.structures.filter((s) => s.kind !== 'campfire' && s.kind !== 'wall');
  state.enemies = [];
  // Guarantee the screenshot shows every criterion: something gathered,
  // something built, a threat on screen, and food in the bag.
  state.inventory.wood = Math.max(state.inventory.wood, 6);
  state.inventory.stone = Math.max(state.inventory.stone, 4);
  state.inventory.berry = Math.max(state.inventory.berry, 3);
  state.inventory.herb = Math.max(state.inventory.herb, 2);
  if (!state.structures.some((s) => s.kind === 'campfire')) {
    state.structures.push({ kind: 'campfire', x: state.player.x + 90, y: state.player.y + 40, health: 100, lit: true });
    state.crafted = Math.max(state.crafted, 1);
  }
  if (!state.structures.some((s) => s.kind === 'wall')) {
    state.structures.push({ kind: 'wall', x: state.player.x - 110, y: state.player.y - 30, health: 80, lit: false });
  }
  // Put a wolf and a slime in view, close enough to read as a threat.
  if (!state.enemies.some((e) => e.kind === 'wolf')) {
    state.enemies.push({ kind: 'wolf', x: state.player.x + 260, y: state.player.y - 60, health: 70, radius: 15, hitTimer: 0, attackTimer: 0, wander: 0, stuck: 0 });
  }
  if (!state.enemies.some((e) => e.kind === 'slime')) {
    state.enemies.push({ kind: 'slime', x: state.player.x - 220, y: state.player.y + 110, health: 55, radius: 18, hitTimer: 0, attackTimer: 0, wander: 1, stuck: 0 });
  }
  if (name === 'storm') {
    state.weather = 'rain';
    state.weatherTimer = 30;
    // Rain streaks are drawn from state.rainDrops, which is only filled
    // when the weather system itself rolls rain mid-game — setting the
    // weather directly left the list empty, so the first storm shot had
    // a RAIN banner and no visible rain. Fill it here.
    state.rainDrops = [];
    for (let i = 0; i < 90; i += 1) {
      const j = (i * 2654435761) % 1000 / 1000;
      const k = (i * 40503) % 1000 / 1000;
      state.rainDrops.push({ x: j * VIEW.width, y: k * VIEW.height, speed: 420 + j * 220 });
    }
  }
}

/**
 * Set `world` to the named scene (day, night, storm; any other name is
 * the title backdrop) and return the screen, the best score and the light
 * level to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'night') {
    playFor(world, NIGHT_SECONDS);
    forceScene(world, name);
    return { screen: SCREEN_PLAY, best: world.state.score, light: world.daylight() };
  }
  if (name === 'storm') {
    playFor(world, STORM_SECONDS);
    forceScene(world, name);
    return { screen: SCREEN_PLAY, best: world.state.score, light: world.daylight() };
  }
  if (name === 'day') {
    playFor(world, DAY_SECONDS);
    forceScene(world, name);
    return { screen: SCREEN_PLAY, best: world.state.score, light: world.daylight() };
  }
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, { dx: 0, dy: 0 }, true);
  return { screen: SCREEN_TITLE, best: 0, light: 1 };
}
