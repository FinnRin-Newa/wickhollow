// Boot and the one loop for Wickhollow: input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between title, play, paused, game over and win.
// ?seed=N fixes the vale. ?shot=day|night|storm (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. Add &dl=1-day.jpg (etc.) and a
// Download button appears; clicking it saves the staged frame as a
// 1280x800 JPEG, straight from the canvas — the shot the entry ships is
// the game's own render, unedited.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRAFT, EVENT_DENIED, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_WIN, EVENT_WOLF } from './world.js';
import { createAudio } from './audio.js';
import {
  ACTION_ATTACK, ACTION_CONFIRM, ACTION_CRAFT_FIRE, ACTION_CRAFT_SNARE,
  ACTION_CRAFT_TORCH, ACTION_CRAFT_WALL, ACTION_EAT, ACTION_GATHER,
  ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function playEventSound(events) {
  if (events & EVENT_GATHER) audio.pickup();
  if (events & EVENT_KILL) audio.hit();
  else if (events & EVENT_HIT) audio.hurt();
  if (events & EVENT_EAT) audio.eat();
  if (events & EVENT_CRAFT) audio.craft();
  if (events & EVENT_DENIED) audio.denied();
  if (events & EVENT_WOLF) audio.wolf();
  if (events & EVENT_WIN) audio.win();
  if (events & EVENT_OVER) audio.lose();
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Snap the camera onto the keeper before the first paint, so the frame
  // is centred on the player, the campfire and the threats — not on the
  // empty world origin the eased camera starts at.
  renderer.snapCamera(world.state);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.light);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      // ?dl=<name>.jpg adds a "Download <name>" button on the page: a real
      // click on it saves this exact frame as a 1280x800 JPEG, drawn down
      // from the canvas — the shot the entry ships is the game's own
      // render, unedited. (An automatic download on load is silently
      // swallowed by browsers with no user gesture, so it is a button.)
      const dl = params.get('dl');
      if (dl && /^[A-Za-z0-9][A-Za-z0-9._-]*\.jpe?g$/i.test(dl)) {
        const btn = document.createElement('button');
        btn.id = 'shot-download';
        btn.textContent = `Download ${dl}`;
        btn.style.cssText = 'position:fixed;top:12px;right:12px;z-index:10;padding:10px 16px;font:16px sans-serif;cursor:pointer';
        btn.addEventListener('click', () => {
          const shotCanvas = document.createElement('canvas');
          shotCanvas.width = 1280;
          shotCanvas.height = 800;
          shotCanvas.getContext('2d').drawImage(canvas, 0, 0, 1280, 800);
          shotCanvas.toBlob((blob) => {
            if (!blob) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = dl;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }, 'image/jpeg', 0.85);
        });
        document.body.appendChild(btn);
      }
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => renderer.screenToWorld(sx, sy));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive three days in Wickhollow.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won ? `You survived. Score ${world.state.score}.` : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  // Actions are taken exactly once per frame, in frame(), and handed to
  // step() — an earlier draft took them in handleActions() and again in
  // step(), so every gather, attack, eat and craft press was silently
  // swallowed before the world ever saw it.
  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return true;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return false;
  }

  function intentFromInput(actions) {
    const dir = input.direction();
    const pointer = input.pointer();
    return {
      dx: dir.x,
      dy: dir.y,
      gather: Boolean(actions & (ACTION_GATHER | ACTION_ATTACK)),
      attack: Boolean(actions & ACTION_ATTACK),
      eat: Boolean(actions & ACTION_EAT),
      craft: actions & ACTION_CRAFT_FIRE ? 'campfire'
        : actions & ACTION_CRAFT_WALL ? 'wall'
        : actions & ACTION_CRAFT_TORCH ? 'torch'
        : actions & ACTION_CRAFT_SNARE ? 'snare'
        : null,
      pointer,
    };
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dx: 0, dy: 0 }, true);
      return;
    }
    const events = world.step(STEP, intentFromInput(actions), false);
    window.__wickhollowNight = world.isNight();
    playEventSound(events);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_HIT) announce(`Hit. Health ${Math.ceil(world.state.player.health)}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.daylight());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Wickhollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
