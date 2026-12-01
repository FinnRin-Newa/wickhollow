// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 view is scaled to fit the window and centred, the camera
// follows the player across the vale, and the light is painted last: a
// warm glow around every campfire and torch, darkness everywhere else at
// night, rain streaks and fog drifting over it all. The HUD is drawn in
// the same hand-painted style as the world — wooden panels, brass edges.
import { DAY, GOAL_DAYS, PLAYER, VIEW, WORLD, COSTS, FONT, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const fonts = new Map();
  let rainTick = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, fill, edge) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x - 2, y - 2, width + 4, height + 4);
    context.fillStyle = fill;
    context.fillRect(x, y, Math.max(0, width * Math.min(1, Math.max(0, fraction))), height);
    context.strokeStyle = edge;
    context.lineWidth = 1;
    context.strokeRect(x - 2, y - 2, width + 4, height + 4);
  }

  function updateCamera(state) {
    const p = state.player;
    const targetX = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
    const targetY = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
    camera.x += (targetX - camera.x) * 0.12;
    camera.y += (targetY - camera.y) * 0.12;
  }

  // Snap the camera straight onto the player, with no easing. Screenshot
  // staging paints only twice, so the eased camera would still be sitting
  // near the world origin while the player is hundreds of pixels away —
  // that is why the first screenshots showed an empty vale with no keeper,
  // no campfire and no threat in frame.
  function snapCamera(state) {
    const p = state.player;
    camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
    camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
  }

  /** Convert a screen point (CSS pixels on the canvas) to world coordinates. */
  function screenToWorld(sx, sy) {
    return {
      x: camera.x + (sx - view.x / (window.devicePixelRatio || 1)) / view.scale,
      y: camera.y + (sy - view.y / (window.devicePixelRatio || 1)) / view.scale,
    };
  }

  function drawGround(state, light) {
    // Grass with a checker of mown patches, so the vale reads as terrain.
    context.fillStyle = light > 0.6 ? PALETTE.grassDay : PALETTE.grassNight;
    context.fillRect(camera.x - 20, camera.y - 20, VIEW.width + 40, VIEW.height + 40);
    context.fillStyle = light > 0.6 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    const patch = 160;
    const startX = Math.floor((camera.x - 20) / patch) * patch;
    const startY = Math.floor((camera.y - 20) / patch) * patch;
    for (let x = startX; x < camera.x + VIEW.width + 20; x += patch) {
      for (let y = startY; y < camera.y + VIEW.height + 20; y += patch) {
        if (((x / patch) + (y / patch)) % 2 === 0) context.fillRect(x, y, patch, patch);
      }
    }
    // The pond.
    if (state.pond) {
      context.fillStyle = PALETTE.water;
      context.beginPath();
      context.arc(state.pond.x, state.pond.y, state.pond.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.18)';
      context.beginPath();
      context.arc(state.pond.x - 30, state.pond.y - 24, state.pond.radius * 0.55, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawResource(r, light) {
    if (r.amount <= 0) return;
    if (r.kind === 'tree') {
      context.fillStyle = PALETTE.trunk;
      context.fillRect(r.x - 5, r.y - 6, 10, 22);
      context.fillStyle = light > 0.6 ? PALETTE.pine : PALETTE.pineDark;
      context.beginPath();
      context.moveTo(r.x, r.y - 52);
      context.lineTo(r.x - 26, r.y - 4);
      context.lineTo(r.x + 26, r.y - 4);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(r.x, r.y - 66);
      context.lineTo(r.x - 18, r.y - 28);
      context.lineTo(r.x + 18, r.y - 28);
      context.closePath();
      context.fill();
    } else if (r.kind === 'rock') {
      context.fillStyle = PALETTE.stoneDark;
      context.beginPath();
      context.arc(r.x, r.y, 20, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.stone;
      context.beginPath();
      context.arc(r.x - 4, r.y - 4, 14, 0, Math.PI * 2);
      context.fill();
    } else if (r.kind === 'berry') {
      context.fillStyle = PALETTE.pineDark;
      context.beginPath();
      context.arc(r.x, r.y, 16, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.berry;
      for (const [ox, oy] of [[-7, -4], [6, -7], [0, 5], [8, 4]]) {
        context.beginPath();
        context.arc(r.x + ox, r.y + oy, 4.5, 0, Math.PI * 2);
        context.fill();
      }
    } else if (r.kind === 'herb') {
      context.strokeStyle = PALETTE.herb;
      context.lineWidth = 3;
      for (const ox of [-8, 0, 8]) {
        context.beginPath();
        context.moveTo(r.x + ox, r.y + 8);
        context.quadraticCurveTo(r.x + ox + 3, r.y - 8, r.x + ox + 6, r.y - 16);
        context.stroke();
      }
    } else {
      context.fillStyle = '#f2e6c9';
      context.fillRect(r.x - 3, r.y - 2, 6, 12);
      context.fillStyle = PALETTE.mushroom;
      context.beginPath();
      context.arc(r.x, r.y - 2, 11, Math.PI, 0);
      context.fill();
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(r.x - 4, r.y - 7, 2, 0, Math.PI * 2);
      context.arc(r.x + 4, r.y - 9, 2, 0, Math.PI * 2);
      context.fill();
    }
    // A fading ring while a resource is being gathered.
    if (r.amount < r.max) {
      context.strokeStyle = 'rgba(255,209,102,0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(r.x, r.y, 26, 0, Math.PI * 2 * (r.amount / r.max));
      context.stroke();
    }
  }

  function drawStructure(s) {
    if (s.kind === 'campfire') {
      context.fillStyle = PALETTE.stoneDark;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        context.beginPath();
        context.arc(s.x + Math.cos(a) * 16, s.y + Math.sin(a) * 10, 6, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = PALETTE.trunk;
      context.fillRect(s.x - 12, s.y - 4, 24, 5);
      context.fillRect(s.x - 12, s.y + 2, 24, 5);
      const flicker = 1 + Math.sin(Date.now() / 130) * 0.15;
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(s.x, s.y - 30 * flicker);
      context.quadraticCurveTo(s.x + 12, s.y - 8, s.x, s.y + 2);
      context.quadraticCurveTo(s.x - 12, s.y - 8, s.x, s.y - 30 * flicker);
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.arc(s.x, s.y - 8, 7 * flicker, 0, Math.PI * 2);
      context.fill();
    } else if (s.kind === 'wall') {
      context.fillStyle = '#7a5a34';
      context.fillRect(s.x - 26, s.y - 14, 52, 28);
      context.strokeStyle = '#5d4225';
      context.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(s.x + i * 17, s.y - 14);
        context.lineTo(s.x + i * 17, s.y + 14);
        context.stroke();
      }
    } else {
      // Snare: a rope loop staked to the ground.
      context.strokeStyle = '#c9a86a';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(s.x, s.y, 18, 10, 0, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = PALETTE.trunk;
      context.fillRect(s.x - 2, s.y - 14, 4, 12);
    }
  }

  function drawEnemy(e, light) {
    if (e.kind === 'wolf') {
      context.fillStyle = PALETTE.wolf;
      context.beginPath();
      context.ellipse(e.x, e.y, 20, 13, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(e.x + 16, e.y - 6, 9, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(e.x + 10, e.y - 13);
      context.lineTo(e.x + 13, e.y - 22);
      context.lineTo(e.x + 17, e.y - 13);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.wolfEye;
      context.beginPath();
      context.arc(e.x + 19, e.y - 8, 2.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = PALETTE.wolf;
      context.lineWidth = 4;
      for (const oy of [-6, 6]) {
        context.beginPath();
        context.moveTo(e.x - 14, e.y + oy);
        context.lineTo(e.x - 24, e.y + oy + 4);
        context.stroke();
      }
    } else {
      const wobble = Math.sin(Date.now() / 240 + e.x) * 2;
      context.fillStyle = PALETTE.slime;
      context.beginPath();
      context.ellipse(e.x, e.y, 20 + wobble, 15 - wobble / 2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.slimeCore;
      context.beginPath();
      context.arc(e.x, e.y - 2, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#12351a';
      context.beginPath();
      context.arc(e.x - 6, e.y - 4, 2.5, 0, Math.PI * 2);
      context.arc(e.x + 6, e.y - 4, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    if (e.health < (e.kind === 'wolf' ? 70 : 55)) {
      bar(e.x - 18, e.y - 30, 36, 5, e.health / (e.kind === 'wolf' ? 70 : 55), PALETTE.danger, '#000');
    }
    if (e.stuck > 0) {
      text('TRAPPED', e.x, e.y - 36, 13, PALETTE.gold, 'center');
    }
  }

  function drawPlayer(state, light) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0) return;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(p.x, p.y + 14, 15, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Cloak, hood, face and lantern.
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(p.x, p.y - 18);
    context.quadraticCurveTo(p.x + 15, p.y, p.x + 11, p.y + 14);
    context.lineTo(p.x - 11, p.y + 14);
    context.quadraticCurveTo(p.x - 15, p.y, p.x, p.y - 18);
    context.fill();
    context.fillStyle = PALETTE.playerHood;
    context.beginPath();
    context.arc(p.x, p.y - 14, 10, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a2a1a';
    context.beginPath();
    context.arc(p.x + p.facing * 3, p.y - 13, 5, 0, Math.PI * 2);
    context.fill();
    // The hand axe, raised while attacking.
    const arm = p.attackTimer > 0 ? -0.9 : 0.4;
    context.strokeStyle = '#8a6b3d';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(p.x + p.facing * 8, p.y + 2);
    context.lineTo(p.x + p.facing * 20, p.y + 2 + arm * 14);
    context.stroke();
    context.fillStyle = '#c9ced6';
    context.beginPath();
    context.arc(p.x + p.facing * 22, p.y + 2 + arm * 14, 5, 0, Math.PI * 2);
    context.fill();
    // Torch flame in the other hand.
    if (p.hasTorch) {
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.arc(p.x - p.facing * 14, p.y - 6, 6, 0, Math.PI * 2);
      context.fill();
    }
    // Gather progress ring.
    if (p.gatherProgress > 0 && p.gatherTarget) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(p.x, p.y - 28, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.gatherProgress);
      context.stroke();
    }
  }

  function drawLight(state, light) {
    // Night darkness as a translucent veil, with warm light pooled around
    // every campfire and the torch. (An earlier draft punched holes in the
    // veil with destination-out, which erased the ground underneath too —
    // the light must be painted on top, never cut out.)
    const darkness = Math.max(0, 0.62 - light * 0.62);
    if (darkness > 0.01) {
      context.fillStyle = `rgba(8, 12, 28, ${darkness})`;
      context.fillRect(camera.x - 20, camera.y - 20, VIEW.width + 40, VIEW.height + 40);
    }
    const glows = [];
    for (const s of state.structures) if (s.kind === 'campfire') glows.push([s.x, s.y, 200]);
    const p = state.player;
    if (p.hasTorch) glows.push([p.x, p.y, 140]);
    for (const [x, y, r] of glows) {
      const gradient = context.createRadialGradient(x, y, 8, x, y, r);
      gradient.addColorStop(0, 'rgba(255, 178, 80, 0.34)');
      gradient.addColorStop(0.6, 'rgba(255, 140, 50, 0.14)');
      gradient.addColorStop(1, 'rgba(255, 140, 50, 0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
    }
    if (state.weather === 'fog') {
      context.fillStyle = 'rgba(200, 210, 200, 0.14)';
      context.fillRect(camera.x - 20, camera.y - 20, VIEW.width + 40, VIEW.height + 40);
    }
  }

  function drawWeather(state) {
    if (state.weather === 'rain') {
      rainTick += 1;
      context.strokeStyle = 'rgba(180, 200, 230, 0.5)';
      context.lineWidth = 1.5;
      for (const drop of state.rainDrops) {
        const y = (drop.y + rainTick * drop.speed * 0.016) % VIEW.height;
        const x = camera.x + ((drop.x + rainTick * 2) % VIEW.width);
        context.beginPath();
        context.moveTo(x, camera.y + y);
        context.lineTo(x - 4, camera.y + y + 14);
        context.stroke();
      }
      text('RAIN — hunger falls faster', camera.x + VIEW.width / 2, camera.y + 108, 16, '#cfe0ff', 'center');
    } else if (state.weather === 'fog') {
      text('FOG — creatures could be close', camera.x + VIEW.width / 2, camera.y + 108, 16, '#dfe8d8', 'center');
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      context.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      context.fillStyle = pt.color;
      context.beginPath();
      context.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function clockLabel(state) {
    const total = state.timeOfDay;
    const hour = Math.floor(6 + (total / DAY.length) * 24) % 24;
    const minute = Math.floor(((6 + (total / DAY.length) * 24) % 1) * 60);
    return `Day ${state.day}/${GOAL_DAYS}  ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  function drawHud(state, best) {
    const p = state.player;
    const inv = state.inventory;
    // Top bar: day and clock, score, objective.
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, VIEW.width, 44);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, 44);
    context.lineTo(VIEW.width, 44);
    context.stroke();
    const night = state.timeOfDay >= DAY.daylight;
    text(`${night ? '🌙 NIGHT' : '☀️ DAY'}  ${clockLabel(state)}`, 18, 29, 20, night ? '#ffb347' : PALETTE.text);
    text(`Score ${state.score}   Best ${best}`, VIEW.width / 2, 29, 20, PALETTE.gold, 'center');
    text(`Survive ${GOAL_DAYS} days — Day ${state.day}`, VIEW.width - 18, 29, 18, PALETTE.muted, 'right');

    // Health and hunger, top left under the bar.
    context.fillStyle = PALETTE.panel;
    context.fillRect(14, 56, 250, 64);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(14, 56, 250, 64);
    text('❤ HEALTH', 24, 76, 15, '#ff8a7a');
    bar(24, 82, 190, 12, p.health / PLAYER.maxHealth, '#e5534b', '#000');
    text(String(Math.ceil(p.health)), 222, 94, 14, PALETTE.text);
    text('🍖 HUNGER', 24, 106, 15, '#ffb347');
    bar(24, 110, 190, 12, p.hunger / PLAYER.maxHunger, '#e8a33d', '#000');
    text(String(Math.ceil(p.hunger)), 222, 122, 14, PALETTE.text);

    // Inventory, bottom left: a small wooden rack of five slots.
    const slots = [
      ['🪵 Wood', inv.wood], ['🪨 Stone', inv.stone], ['🫐 Berry', inv.berry],
      ['🌿 Herb', inv.herb], ['🍄 Shroom', inv.mushroom],
    ];
    context.fillStyle = PALETTE.panel;
    context.fillRect(14, VIEW.height - 62, 600, 48);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(14, VIEW.height - 62, 600, 48);
    slots.forEach(([label, count], i) => {
      const x = 26 + i * 118;
      // The count goes right after the label's measured width, not at a
      // fixed offset: the emoji in the label is wide, and a fixed offset
      // drew the count on top of the label's last letters.
      text(label, x, VIEW.height - 32, 15, PALETTE.text);
      const labelWidth = context.measureText(label).width;
      text(`×${count}`, x + labelWidth + 6, VIEW.height - 32, 17, count > 0 ? PALETTE.gold : PALETTE.muted);
    });

    // Craft panel, bottom right.
    const crafts = [
      ['1 Campfire', `${COSTS.campfire.wood}🪵 ${COSTS.campfire.stone}🪨`, inv.wood >= COSTS.campfire.wood && inv.stone >= COSTS.campfire.stone],
      ['2 Wall', `${COSTS.wall.wood}🪵`, inv.wood >= COSTS.wall.wood],
      ['3 Torch', `${COSTS.torch.wood}🪵 ${COSTS.torch.herb}🌿`, inv.wood >= COSTS.torch.wood && inv.herb >= COSTS.torch.herb],
      ['4 Snare', `${COSTS.snare.wood}🪵 ${COSTS.snare.herb}🌿`, inv.wood >= COSTS.snare.wood && inv.herb >= COSTS.snare.herb],
    ];
    context.fillStyle = PALETTE.panel;
    context.fillRect(VIEW.width - 474, VIEW.height - 62, 460, 48);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(VIEW.width - 474, VIEW.height - 62, 460, 48);
    crafts.forEach(([label, cost, ok], i) => {
      const x = VIEW.width - 462 + i * 115;
      text(label, x, VIEW.height - 38, 14, ok ? PALETTE.gold : PALETTE.muted);
      text(cost, x, VIEW.height - 20, 13, ok ? PALETTE.text : PALETTE.muted);
    });
    text('WASD move · Click/E gather · Q eat · 1-4 craft · P pause · M mute', VIEW.width / 2, VIEW.height - 70, 14, PALETTE.muted, 'center');

    // Kills, gathered and built, top right under the bar.
    text(`⚔ ${state.kills} slain   🌲 ${state.gathered} gathered   🔨 ${state.crafted} built`, VIEW.width - 18, 76, 16, PALETTE.text, 'right');
    if (state.messageTimer > 0 && state.message) {
      context.font = `bold 16px ${FONT}`;
      const width = context.measureText(state.message).width + 36;
      context.fillStyle = PALETTE.panel;
      context.fillRect((VIEW.width - width) / 2, 56, width, 34);
      context.strokeStyle = PALETTE.panelEdge;
      context.strokeRect((VIEW.width - width) / 2, 56, width, 34);
      text(state.message, VIEW.width / 2, 79, 16, PALETTE.gold, 'center');
    }
  }

  function drawPanel(title, lines, prompt, best) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, VIEW.width / 2, y + 72, 46, PALETTE.gold, 'center');
    lines.forEach((line, i) => {
      text(line, VIEW.width / 2, y + PANEL.top + i * PANEL.line, 20, PALETTE.muted, 'center');
    });
    text(prompt, VIEW.width / 2, y + height - 36, 22, PALETTE.gold, 'center');
    if (best !== undefined) text(`Best score ${best}`, VIEW.width / 2, y + height - 64, 16, PALETTE.text, 'center');
  }

  function drawField(state, light) {
    drawGround(state, light);
    const sorted = [];
    for (const r of state.resources) sorted.push({ y: r.y, draw: () => drawResource(r, light) });
    for (const s of state.structures) sorted.push({ y: s.y, draw: () => drawStructure(s) });
    for (const e of state.enemies) sorted.push({ y: e.y, draw: () => drawEnemy(e, light) });
    sorted.push({ y: state.player.y, draw: () => drawPlayer(state, light) });
    sorted.sort((a, b) => a.y - b.y);
    for (const item of sorted) item.draw();
    drawParticles(state);
  }

  /** Paint one frame: the field under the camera, then light, weather and HUD. */
  function draw(state, screen, best, lightLevel) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#11141b';
    context.fillRect(0, 0, canvas.width, canvas.height);
    updateCamera(state);
    const light = lightLevel !== undefined ? lightLevel : 1;
    context.setTransform(view.scale, 0, 0, view.scale, view.x - camera.x * view.scale, view.y - camera.y * view.scale);
    drawField(state, light);
    drawLight(state, light);
    drawWeather(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawPanel('WICKHOLLOW', [
        'A keeper, a lantern, and three days in a hungry pine vale.',
        'Gather wood, stone, berries and herbs. Build a campfire before dark.',
        'Ember wolves hunt at night — fire keeps them back. Slimes drift by day.',
        'Eat berries (Q) when hunger falls, or starvation will take your health.',
        'Survive all 3 days to win. WASD move · Click / E gather · 1–4 craft.',
      ], 'Press Space or click to begin', best);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The vale waits. The wolves do too.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      drawPanel(state.won ? 'YOU SURVIVED' : 'The vale claims another keeper', [
        `You lasted ${state.day} day${state.day === 1 ? '' : 's'} · Score ${state.score}`,
        `${state.kills} creatures slain · ${state.gathered} gathered · ${state.crafted} built`,
        state.won ? 'Dawn breaks on day four. The fire never went out.' : 'Gather more, build sooner, keep the fire lit.',
      ], 'Press Space or click to try again', best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld, snapCamera };
}
