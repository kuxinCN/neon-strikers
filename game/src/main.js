// Neon Strikers — the loop: fixed-step simulation, input, sound, drawing.
// Query parameters: ?test=1 runs the self-test, ?shot=<scene>&seed=1
// stages one screenshot scene, ?demo=1 lets the AI steer both teams.

import { STEP } from './config.js';
import { createWorld, stepWorld, IDLE_INPUT } from './world.js';
import { drawWorld } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { runSelfTest } from './selftest.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') || '1', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 1;
const view = { w: canvas.width, h: canvas.height };
const audio = createAudio();

function playEvents(world) {
  for (const e of world.events) {
    if (e.type === 'kick') audio.kick(e.power ?? 1);
    else if (e.type === 'whistle') audio.whistle(e.long === true);
    else if (e.type === 'goal') audio.goal();
  }
  world.events.length = 0;
}

if (params.get('test') === '1') {
  const result = runSelfTest(seed);
  window.__testResult = result;
  document.title = result.pass ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.fillStyle = result.pass ? '#a3e635' : '#f87171';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(result.pass ? 'SELFTEST PASS' : 'SELFTEST FAIL', view.w / 2, 90);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 19px system-ui, sans-serif';
  result.checks.forEach((c, i) => {
    ctx.fillText(`${c.pass ? 'PASS' : 'FAIL'}  ${c.name} — ${c.detail}`, view.w / 2, 150 + i * 32);
  });
} else if (params.get('shot')) {
  const world = stageShot(params.get('shot'), seed);
  drawWorld(ctx, world, view);
  window.__shotReady = true;
  document.title = 'READY';
} else {
  const demo = params.get('demo') === '1';
  const startSeed = params.get('seed') ? seed : Math.floor(Math.random() * 1000000);
  const world = createWorld(startSeed, { demo });
  const input = createInput(canvas);
  let paused = false;
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    const frameInput = input.read();
    if (frameInput.pause) paused = !paused;
    if (world.phase === 'title') {
      if (frameInput.anyKey) {
        world.phase = 'kickoff';
        world.phaseT = 0;
      }
      drawWorld(ctx, world, view);
      return;
    }
    if (paused) {
      drawWorld(ctx, world, view);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
      ctx.fillRect(0, 0, view.w, view.h);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', view.w / 2, view.h / 2);
      return;
    }
    acc += elapsed;
    let n = 0;
    while (acc >= STEP && n < 5) {
      stepWorld(world, frameInput.mx || frameInput.my || frameInput.shoot || frameInput.pass || frameInput.switchPlayer ? frameInput : IDLE_INPUT);
      acc -= STEP;
      n += 1;
    }
    if (n === 5) acc = 0;
    playEvents(world);
    drawWorld(ctx, world, view);
  }
  requestAnimationFrame(frame);
}
