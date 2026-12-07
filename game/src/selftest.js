// The self-test behind ?test=1: it plays two whole demo matches from the same seed inside the
// real engine and checks that (a) both run to full time, (b) goals are scored, (c) the two runs
// agree exactly (the engine is deterministic), and (d) a human-style control input drives the
// steered player and can shoot. The verdict is written to window.__testResult and the page
// title, so a headless browser can read it without any test framework.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE_FULLTIME } from './world.js';

const DEMO = { active: false };
const LIMIT = Math.round(420 / STEP);

function playMatch(seed) {
  const world = createWorld(createRandom(seed));
  let goals = 0;
  for (let i = 0; i < LIMIT; i += 1) {
    world.step(STEP, DEMO);
    if (world.state.phase === PHASE_FULLTIME) break;
  }
  goals = world.state.score[0] + world.state.score[1];
  const s = world.state;
  const hash = [
    s.score.join('-'), s.scorers.length,
    Math.round(s.ball.x), Math.round(s.ball.y),
    ...s.players.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`),
  ].join('|');
  return { phase: s.phase, goals, score: [...s.score], hash, result: s.result };
}

export function runSelfTest() {
  const checks = [];
  const a = playMatch(7);
  const b = playMatch(7);
  checks.push(['match reaches full time', a.phase === PHASE_FULLTIME]);
  checks.push(['goals are scored', a.goals >= 1]);
  checks.push(['deterministic replay', a.hash === b.hash]);

  // Human control: steer right for a second from kickoff; the carrier must move and a shot
  // input must release the ball.
  const world = createWorld(createRandom(11));
  for (let i = 0; i < 70; i += 1) world.step(STEP, DEMO); // through kickoff into play
  world.state.ball.owner = 4; // hand the ball to the steered forward (YOU player index 4)
  const carrier = world.state.players[world.state.ball.owner];
  const startX = carrier ? carrier.x : 0;
  const control = { active: true, move: { x: 1, y: 0 }, sprint: false, shoot: false, pass: false, switch: false, actions: 0 };
  for (let i = 0; i < 30; i += 1) world.step(STEP, control);
  const moved = carrier && carrier.x > startX + 20;
  checks.push(['human steering moves the carrier', Boolean(moved)]);
  world.state.ball.owner = 4;
  control.shoot = true;
  world.step(STEP, control);
  checks.push(['shoot input releases the ball', world.state.ball.owner === -1]);

  const passed = checks.every(([, ok]) => ok);
  const detail = checks.map(([name, ok]) => `${ok ? 'PASS' : 'FAIL'} ${name}`).join('; ')
    + ` | demo match seed 7: YOU ${a.score[0]} — ${a.score[1]} CPU (${a.result})`;
  window.__testResult = { passed, detail };
  document.title = passed ? 'TEST PASS' : 'TEST FAIL';
  const status = document.getElementById('status');
  if (status) status.textContent = detail;
  return passed;
}
