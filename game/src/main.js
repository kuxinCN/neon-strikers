// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between title, play, paused and full-time screens.
//
// ?seed=N fixes the match's randomness. ?shot=start|play|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?test=1 runs the engine self-test (see selftest.js) and reports on the title.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_FULLTIME, EVENT_GOAL_CPU, EVENT_GOAL_YOU, EVENT_KICK, EVENT_WHISTLE,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { runSelfTest } from './selftest.js';
import { sfxGoal, sfxKick, sfxWhistle } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick off. You are the cyan team, attacking right.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const control = input.control();
    if (control.actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startMatch();
    else if (control.actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (control.actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        const events = world.step(STEP, control);
        accumulator -= STEP;
        if (events & EVENT_KICK) sfxKick();
        if (events & (EVENT_GOAL_YOU | EVENT_GOAL_CPU)) sfxGoal();
        if (events & EVENT_WHISTLE) sfxWhistle(1);
        if (events & EVENT_FULLTIME) {
          screen = SCREEN_OVER;
          sfxWhistle(3);
          const s = world.state;
          announce(`Full time. You ${s.score[0]}, CPU ${s.score[1]}. ${s.result}.`);
          break;
        }
        // One-shot inputs apply to the first step of the frame only.
        control.shoot = false; control.pass = false; control.switch = false;
      }
    } else if (screen === SCREEN_TITLE) {
      // The title sits over a live demo match.
      while (accumulator >= STEP) {
        world.step(STEP, { active: false });
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Neon Strikers. Press Enter or tap to kick off.');
  requestAnimationFrame(frame);
}

if (params.get('test') === '1') runSelfTest();
else if (shot) runShot(shot);
else runGame();
