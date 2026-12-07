// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules forward
// from a fresh world in demo mode (both teams AI-steered, no human control), so the frame is
// what a real match looks like and the same seed always gives the same frame: start is the
// title over the kickoff formation, play is a mid-match moment, goal freezes the celebration
// just after a goal goes in, and end plays the match out to the full-time screen.
import { STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_CPU, EVENT_GOAL_YOU, PHASE_FULLTIME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DEMO = { active: false };
const PLAY_SECONDS = 47;
const GOAL_LIMIT_SECONDS = 240;
const END_LIMIT_SECONDS = 420;

function sim(world, seconds) {
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) events |= world.step(STEP, DEMO);
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    sim(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    let events = 0;
    const limit = Math.round(GOAL_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      events = world.step(STEP, DEMO);
      if (events & (EVENT_GOAL_YOU | EVENT_GOAL_CPU)) break;
    }
    // A beat into the celebration, with the ball in the net and the scorer's name up.
    sim(world, 0.4);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    const limit = Math.round(END_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      const events = world.step(STEP, DEMO);
      if ((events & EVENT_FULLTIME) || world.state.phase === PHASE_FULLTIME) break;
    }
    return { screen: SCREEN_OVER };
  }
  return { screen: SCREEN_TITLE };
}
