// Neon Strikers — the engine's own check, runnable in a browser and in
// Node. It plays whole demo matches inside the real engine and proves the
// match ends, goals happen, replays agree exactly, and human input works.
// The verdict is returned; main.js also writes it to window.__testResult
// and the page title so a headless browser can read it with no framework.

import { createWorld, stepWorld, serializeWorld, IDLE_INPUT } from './world.js';
import { MATCH_SECONDS, STEPS_PER_SECOND } from './config.js';

const MAX_STEPS = 420 * STEPS_PER_SECOND;

function playDemo(seed) {
  const world = createWorld(seed, { demo: true });
  world.phase = 'kickoff';
  let steps = 0;
  while (world.phase !== 'fulltime' && steps < MAX_STEPS) {
    stepWorld(world, IDLE_INPUT);
    steps += 1;
  }
  return { world, steps };
}

export function runSelfTest(seed = 1) {
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, pass: !!ok, detail: String(detail ?? '') });

  const first = playDemo(seed);
  const second = playDemo(seed);
  const goals = first.world.score[0] + first.world.score[1];

  check('match reaches full time', first.world.phase === 'fulltime', `phase=${first.world.phase} after ${first.steps} steps`);
  check('goals are scored', goals > 0, `final score ${first.world.score[0]}-${first.world.score[1]}`);
  check('match length is sane', first.world.time >= MATCH_SECONDS - 0.01, `time=${first.world.time.toFixed(2)}s`);
  check(
    'deterministic replay agrees exactly',
    serializeWorld(first.world) === serializeWorld(second.world),
    'serialised final states compared',
  );
  check('scorers are recorded', first.world.scorers.length === goals, `${first.world.scorers.length} scorers for ${goals} goals`);

  // Human control: steer the ball carrier right, then shoot.
  const human = createWorld(seed, { demo: false });
  human.phase = 'play';
  human.phaseT = 0;
  const steered = human.players[human.humanTeam * 5 + human.controlled];
  const startX = steered.x;
  const startOwner = human.ball.owner;
  const hadBall = startOwner === steered;
  for (let i = 0; i < 30; i++) {
    stepWorld(human, { mx: 1, my: 0, sprint: false, shoot: false, pass: false, switchPlayer: false });
  }
  check('human input moves the steered player', steered.x > startX + 20, `x ${startX.toFixed(1)} -> ${steered.x.toFixed(1)}`);
  check('steered player starts with the ball', hadBall, `owner=${startOwner ? startOwner.name : 'none'}`);
  // Put the ball back at the steered player's feet: the move above may
  // have ended in a tackle, and this check is about shooting, not luck.
  human.ball.owner = steered;
  human.ball.lastTouch = steered;
  human.ball.receiver = null;
  human.ball.shot = false;
  human.ball.vx = 0;
  human.ball.vy = 0;
  stepWorld(human, { mx: 0, my: 0, sprint: false, shoot: true, pass: false, switchPlayer: false });
  const ballSpeed = Math.hypot(human.ball.vx, human.ball.vy);
  check('shooting releases the ball', human.ball.owner === null && ballSpeed > 300, `owner=${human.ball.owner ? 'kept' : 'none'} speed=${ballSpeed.toFixed(0)}`);

  const passed = checks.filter((c) => c.pass).length;
  return {
    pass: checks.every((c) => c.pass),
    seed,
    checks,
    summary: `${passed}/${checks.length} checks passed`,
    score: `${first.world.score[0]}-${first.world.score[1]}`,
  };
}
