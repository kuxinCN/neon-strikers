// Neon Strikers — stages each screenshot scene by simulating the real
// world forward from a seed. No scene is posed by hand: the title shows
// the kickoff formation, play is 47 simulated seconds in, goal freezes
// the celebration a beat after a goal, and end plays the match out.

import { createWorld, stepWorld, IDLE_INPUT } from './world.js';
import { STEPS_PER_SECOND } from './config.js';

function simulate(world, seconds) {
  const steps = Math.round(seconds * STEPS_PER_SECOND);
  for (let i = 0; i < steps; i++) stepWorld(world, IDLE_INPUT);
}

export function stageShot(scene, seed = 1) {
  const world = createWorld(seed, { demo: true });
  if (scene === 'start') {
    world.phase = 'title';
    world.phaseT = 0;
    return world;
  }
  // A fresh world waits on the title screen; the match only runs once
  // somebody kicks off, so start the clock here before simulating.
  world.phase = 'kickoff';
  world.phaseT = 0;
  if (scene === 'play') {
    simulate(world, 47);
    return world;
  }
  if (scene === 'goal') {
    let waited = 0;
    while (world.phase !== 'goal' && waited < 240) {
      stepWorld(world, IDLE_INPUT);
      waited += 1 / STEPS_PER_SECOND;
    }
    // A beat into the celebration, ball in the net, scorer's name up.
    simulate(world, 0.5);
    return world;
  }
  if (scene === 'end') {
    let waited = 0;
    while (world.phase !== 'fulltime' && waited < 420) {
      stepWorld(world, IDLE_INPUT);
      waited += 1 / STEPS_PER_SECOND;
    }
    return world;
  }
  return world;
}
