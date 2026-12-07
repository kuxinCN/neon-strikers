// Neon Strikers — the match itself: state, fixed-step simulation, phases,
// AI for both teams, and the events the sound and the screens react to.
//
// Nothing here reads the wall clock or Math.random. Given a seed and the
// same inputs, stepWorld produces the same match bit for bit.

import {
  STEP, PITCH_W, PITCH_H, GOAL_HALF, GOAL_DEPTH, MATCH_SECONDS, MATCH_MINUTES,
  PLAYER_R, BALL_R, WALK_SPEED, SPRINT_SPEED, DRIBBLE_SPEED, KEEPER_SPEED,
  KEEPER_DIVE_SPEED, SHOT_SPEED, PASS_SPEED, BALL_FRICTION, CAPTURE_DIST,
  CAPTURE_MAX_SPEED, TACKLE_DIST, TACKLE_CHANCE, TACKLE_COOLDOWN,
  SHOOT_RANGE, SHOOT_CHANCE, PASS_CHANCE, PRESSURE_DIST, KEEPER_PARRY_DIST,
  KEEPER_REACT_DIST, KICKOFF_WAIT, CELEBRATION, HOME, AWAY, ROLES, HOME_SPOTS,
} from './config.js';
import { makeRng } from './random.js';

export const IDLE_INPUT = Object.freeze({
  mx: 0, my: 0, sprint: false, shoot: false, pass: false, switchPlayer: false,
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const centreY = PITCH_H / 2;

function makePlayer(team, idx) {
  const side = team === 0 ? HOME : AWAY;
  return {
    team, idx, role: ROLES[idx], name: side.names[idx],
    x: 0, y: 0, vx: 0, vy: 0, fx: team === 0 ? 1 : -1, fy: 0,
    tackleCd: 0,
  };
}

function spotFor(team, idx) {
  const s = HOME_SPOTS[idx];
  if (team === 0) return { x: s.x, y: s.y };
  return { x: PITCH_W - s.x, y: s.y };
}

export function createWorld(seed, opts = {}) {
  const rng = makeRng(seed);
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let idx = 0; idx < 5; idx++) players.push(makePlayer(team, idx));
  }
  const world = {
    seed,
    rng,
    demo: opts.demo === true,
    humanTeam: 0,
    time: 0,
    phase: 'title',
    phaseT: 0,
    golden: false,
    score: [0, 0],
    scorers: [],
    players,
    ball: { x: PITCH_W / 2, y: centreY, vx: 0, vy: 0, owner: null, receiver: null, shot: false, lastTouch: null },
    controlled: 3,
    kickoffTeam: 0,
    goalFlash: null,
    winner: null,
    events: [],
  };
  resetKickoff(world, 0);
  world.phase = 'title';
  world.phaseT = 0;
  return world;
}

export function resetKickoff(world, team) {
  for (const p of world.players) {
    const s = spotFor(p.team, p.idx);
    p.x = s.x;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.fx = p.team === 0 ? 1 : -1;
    p.fy = 0;
    p.tackleCd = 0;
  }
  const kicker = world.players[team * 5 + 3];
  world.ball.x = PITCH_W / 2;
  world.ball.y = centreY;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = kicker;
  world.ball.receiver = null;
  world.ball.shot = false;
  world.ball.lastTouch = kicker;
  kicker.fx = team === 0 ? 1 : -1;
  world.kickoffTeam = team;
  world.phase = 'kickoff';
  world.phaseT = 0;
  if (team === world.humanTeam && !world.demo) world.controlled = 3;
}

export function playerOf(world, team, idx) {
  return world.players[team * 5 + idx];
}

export function controlledPlayer(world) {
  return playerOf(world, world.humanTeam, world.controlled);
}

export function goalXFor(team) {
  return team === 0 ? PITCH_W : 0;
}

export function ownGoalX(team) {
  return team === 0 ? 0 : PITCH_W;
}

export function matchClock(world) {
  const total = (world.time / MATCH_SECONDS) * MATCH_MINUTES * 60;
  const capped = world.golden ? MATCH_MINUTES * 60 : Math.min(total, MATCH_MINUTES * 60);
  const mm = Math.floor(capped / 60);
  const ss = Math.floor(capped % 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function minuteOf(world) {
  return Math.min(MATCH_MINUTES, Math.floor((world.time / MATCH_SECONDS) * MATCH_MINUTES) + 1);
}

function pushEvent(world, type, data = {}) {
  world.events.push({ type, ...data });
  if (world.events.length > 200) world.events.splice(0, world.events.length - 200);
}

function moveToward(world, p, tx, ty, speed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 3) {
    p.vx *= 0.7;
    p.vy *= 0.7;
    return;
  }
  const s = Math.min(speed, d / STEP);
  p.vx = (dx / d) * s;
  p.vy = (dy / d) * s;
  p.fx = dx / d;
  p.fy = dy / d;
}

function integratePlayer(p) {
  p.x = clamp(p.x + p.vx * STEP, PLAYER_R, PITCH_W - PLAYER_R);
  p.y = clamp(p.y + p.vy * STEP, PLAYER_R, PITCH_H - PLAYER_R);
}

function nearestOpponent(world, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return { player: best, d: bestD };
}

function nearestTeammateToBall(world, team) {
  const b = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team !== team) continue;
    const d = dist(q.x, q.y, b.x, b.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

function shootBall(world, p) {
  const gx = goalXFor(p.team);
  const aimY = centreY + world.rng.range(-62, 62);
  const dx = gx - p.x;
  const dy = aimY - p.y;
  const d = Math.hypot(dx, dy) || 1;
  world.ball.vx = (dx / d) * SHOT_SPEED;
  world.ball.vy = (dy / d) * SHOT_SPEED;
  world.ball.owner = null;
  world.ball.receiver = null;
  world.ball.shot = true;
  world.ball.lastTouch = p;
  pushEvent(world, 'kick', { power: 1 });
}

function passBall(world, p) {
  const gx = goalXFor(p.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== p.team || mate === p) continue;
    const forward = (mate.x - p.x) * (p.team === 0 ? 1 : -1);
    const near = nearestOpponent(world, mate).d;
    const d = dist(p.x, p.y, mate.x, mate.y);
    const score = forward * 1.4 + Math.min(near, 120) - d * 0.55;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return;
  const leadX = best.x + best.vx * 0.25;
  const leadY = best.y + best.vy * 0.25;
  const dx = leadX - p.x;
  const dy = leadY - p.y;
  const d = Math.hypot(dx, dy) || 1;
  world.ball.vx = (dx / d) * PASS_SPEED;
  world.ball.vy = (dy / d) * PASS_SPEED;
  world.ball.owner = null;
  world.ball.receiver = best;
  world.ball.shot = false;
  world.ball.lastTouch = p;
  pushEvent(world, 'kick', { power: 0.5 });
}

function keeperTarget(world, keeper) {
  const b = world.ball;
  const gx = ownGoalX(keeper.team);
  const inward = keeper.team === 0 ? 1 : -1;
  const diving =
    b.shot &&
    ((keeper.team === 0 && b.vx < 0) || (keeper.team === 1 && b.vx > 0)) &&
    Math.abs(b.x - gx) < KEEPER_REACT_DIST;
  if (diving) {
    const t = clamp(Math.abs(b.x - gx) / Math.max(1, Math.abs(b.vx)), 0, 0.3);
    // The keeper guesses: he dives at the ball's line with a real error,
    // so a well-placed shot to the corner beats him.
    return { x: b.x + b.vx * t, y: b.y + b.vy * t + world.rng.range(-38, 38), speed: KEEPER_DIVE_SPEED };
  }
  const nearOwnHalf =
    (keeper.team === 0 && b.x < PITCH_W * 0.45) || (keeper.team === 1 && b.x > PITCH_W * 0.55);
  const y = nearOwnHalf
    ? clamp(centreY + (b.y - centreY) * 0.35, centreY - 40, centreY + 40)
    : centreY;
  return { x: gx + inward * 30, y, speed: KEEPER_SPEED };
}

function aiControl(world, p) {
  const b = world.ball;
  const rng = world.rng;
  const gx = goalXFor(p.team);
  const hasBall = b.owner === p;
  const mateHas = b.owner !== null && b.owner.team === p.team;
  const spot = spotFor(p.team, p.idx);

  if (p.role === 'GK') {
    const t = keeperTarget(world, p);
    moveToward(world, p, t.x, t.y, t.speed);
    return;
  }

  if (hasBall) {
    const dGoal = dist(p.x, p.y, gx, centreY);
    const press = nearestOpponent(world, p);
    if (dGoal < SHOOT_RANGE && rng.chance(SHOOT_CHANCE)) {
      shootBall(world, p);
      return;
    }
    if (press.d < PRESSURE_DIST && rng.chance(PASS_CHANCE)) {
      passBall(world, p);
      return;
    }
    const foe = press.player;
    let tx = gx;
    let ty = centreY + (p.y < centreY ? -26 : 26);
    if (foe && press.d < 70) {
      const away = p.y <= foe.y ? -1 : 1;
      ty = clamp(p.y + away * 60, 60, PITCH_H - 60);
    }
    moveToward(world, p, tx, ty, DRIBBLE_SPEED);
    return;
  }

  if (mateHas) {
    const shift = (b.x - PITCH_W / 2) * 0.28;
    const spread = p.idx % 2 === 0 ? -46 : 46;
    moveToward(world, p, clamp(spot.x + shift, 40, PITCH_W - 40), clamp(spot.y + spread * 0.4, 50, PITCH_H - 50), WALK_SPEED);
    return;
  }

  if (b.owner === null) {
    const nearest = nearestTeammateToBall(world, p.team);
    if (nearest === p) {
      moveToward(world, p, b.x, b.y, SPRINT_SPEED);
    } else {
      const gxOwn = ownGoalX(p.team);
      const tx = clamp(spot.x + (b.x - PITCH_W / 2) * 0.3, 40, PITCH_W - 40);
      const ty = clamp(spot.y + (b.y - centreY) * 0.25, 50, PITCH_H - 50);
      void gxOwn;
      moveToward(world, p, tx, ty, WALK_SPEED);
    }
    return;
  }

  // Opponent has the ball.
  const nearest = nearestTeammateToBall(world, p.team);
  if (nearest === p) {
    moveToward(world, p, b.owner.x, b.owner.y, SPRINT_SPEED);
  } else {
    const midX = (b.owner.x + ownGoalX(p.team)) / 2;
    moveToward(world, p, clamp(midX, 60, PITCH_W - 60), clamp(b.owner.y, 60, PITCH_H - 60), WALK_SPEED);
  }
}

function humanControl(world, p, input) {
  const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
  const mx = clamp(input.mx || 0, -1, 1);
  const my = clamp(input.my || 0, -1, 1);
  const len = Math.hypot(mx, my);
  if (len > 0.05) {
    const nx = mx / Math.max(1, len);
    const ny = my / Math.max(1, len);
    const hasBall = world.ball.owner === p;
    const s = hasBall ? DRIBBLE_SPEED * (input.sprint ? 1.25 : 1) : speed;
    p.vx = nx * s;
    p.vy = ny * s;
    p.fx = nx;
    p.fy = ny;
  } else {
    p.vx *= 0.6;
    p.vy *= 0.6;
  }
  if (input.shoot && world.ball.owner === p) shootBall(world, p);
  else if (input.pass && world.ball.owner === p) passBall(world, p);
  if (input.switchPlayer) {
    const next = nearestTeammateToBall(world, world.humanTeam);
    if (next) world.controlled = next.idx;
  }
}

function stepBall(world) {
  const b = world.ball;
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + o.fx * (PLAYER_R + BALL_R + 2);
    b.y = o.y + o.fy * (PLAYER_R + BALL_R + 2);
    b.vx = o.vx;
    b.vy = o.vy;
    return;
  }
  b.vx *= BALL_FRICTION;
  b.vy *= BALL_FRICTION;
  b.x += b.vx * STEP;
  b.y += b.vy * STEP;

  if (b.y - BALL_R < 0) {
    b.y = BALL_R;
    b.vy = Math.abs(b.vy) * 0.55;
  } else if (b.y + BALL_R > PITCH_H) {
    b.y = PITCH_H - BALL_R;
    b.vy = -Math.abs(b.vy) * 0.55;
  }

  const inMouth = b.y > centreY - GOAL_HALF && b.y < centreY + GOAL_HALF;
  if (b.x - BALL_R < 0) {
    if (inMouth) {
      scoreGoal(world, 1);
      return;
    }
    b.x = BALL_R;
    b.vx = Math.abs(b.vx) * 0.55;
  } else if (b.x + BALL_R > PITCH_W) {
    if (inMouth) {
      scoreGoal(world, 0);
      return;
    }
    b.x = PITCH_W - BALL_R;
    b.vx = -Math.abs(b.vx) * 0.55;
  }
}

function tryCaptures(world) {
  const b = world.ball;
  if (b.owner) return;
  const speed = Math.hypot(b.vx, b.vy);
  if (b.receiver) {
    const r = b.receiver;
    if (dist(r.x, r.y, b.x, b.y) < 30 && speed < 660) {
      b.owner = r;
      b.receiver = null;
      b.shot = false;
      b.lastTouch = r;
      handControlToOwner(world);
      return;
    }
  }
  if (speed > CAPTURE_MAX_SPEED) return;
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best && bestD < CAPTURE_DIST) {
    b.owner = best;
    b.receiver = null;
    b.shot = false;
    b.lastTouch = best;
    handControlToOwner(world);
  }
}

function handControlToOwner(world) {
  if (world.demo) return;
  const o = world.ball.owner;
  if (o && o.team === world.humanTeam) world.controlled = o.idx;
}

function tryKeeperParry(world) {
  const b = world.ball;
  if (!b.shot || b.owner) return;
  for (let team = 0; team < 2; team++) {
    const keeper = playerOf(world, team, 0);
    const gx = ownGoalX(team);
    const toward = team === 0 ? b.vx < 0 : b.vx > 0;
    const closeToGoal = Math.abs(b.x - gx) < KEEPER_REACT_DIST;
    if (!toward || !closeToGoal) continue;
    if (dist(keeper.x, keeper.y, b.x, b.y) < KEEPER_PARRY_DIST) {
      const dir = team === 0 ? 1 : -1;
      b.vx = dir * Math.abs(b.vx) * 0.42 + world.rng.range(-50, 50);
      b.vy = world.rng.range(-300, 300);
      b.shot = false;
      b.receiver = null;
      pushEvent(world, 'save', { team });
    }
  }
}

function tryTackles(world) {
  const b = world.ball;
  if (!b.owner) return;
  const owner = b.owner;
  for (const q of world.players) {
    if (q.team === owner.team) continue;
    if (q.tackleCd > 0) continue;
    if (dist(q.x, q.y, owner.x, owner.y) < TACKLE_DIST && world.rng.chance(TACKLE_CHANCE)) {
      b.owner = q;
      b.receiver = null;
      b.shot = false;
      b.lastTouch = q;
      q.tackleCd = TACKLE_COOLDOWN;
      pushEvent(world, 'tackle', { by: q.name });
      handControlToOwner(world);
      return;
    }
  }
}

function scoreGoal(world, team) {
  const scorer = world.ball.lastTouch;
  world.score[team] += 1;
  const minute = minuteOf(world);
  world.scorers.push({ team, name: scorer ? scorer.name : 'Unknown', minute });
  world.goalFlash = { team, name: scorer ? scorer.name : 'Unknown', minute };
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.x = team === 0 ? PITCH_W - 8 : 8;
  world.ball.y = clamp(world.ball.y, centreY - GOAL_HALF + 8, centreY + GOAL_HALF - 8);
  world.phase = 'goal';
  world.phaseT = 0;
  pushEvent(world, 'goal', { team, name: world.goalFlash.name, minute });
  if (world.golden) world.winner = team;
}

function stepPlay(world, input) {
  world.time += STEP;
  if (!world.golden && world.time >= MATCH_SECONDS) {
    if (world.score[0] === world.score[1]) {
      world.golden = true;
      pushEvent(world, 'golden', {});
    } else {
      endMatch(world);
      return;
    }
  }

  const steered = world.demo ? null : controlledPlayer(world);
  for (const p of world.players) {
    if (p.tackleCd > 0) p.tackleCd -= 1;
    if (p === steered) humanControl(world, p, input);
    else aiControl(world, p);
  }
  for (const p of world.players) integratePlayer(p);

  tryTackles(world);
  tryKeeperParry(world);
  stepBall(world);
  tryCaptures(world);
}

function endMatch(world) {
  world.phase = 'fulltime';
  world.phaseT = 0;
  world.winner = world.score[0] > world.score[1] ? 0 : world.score[1] > world.score[0] ? 1 : null;
  pushEvent(world, 'whistle', { long: true });
}

export function stepWorld(world, input = IDLE_INPUT) {
  world.phaseT += STEP;
  switch (world.phase) {
    case 'title':
      break;
    case 'kickoff':
      if (world.phaseT >= KICKOFF_WAIT) {
        world.phase = 'play';
        world.phaseT = 0;
      }
      break;
    case 'play':
      stepPlay(world, input);
      break;
    case 'goal':
      if (world.phaseT >= CELEBRATION) {
        if (world.golden) {
          endMatch(world);
        } else {
          resetKickoff(world, 1 - world.goalFlash.team);
        }
      }
      break;
    case 'fulltime':
      break;
    default:
      break;
  }
}

export function serializeWorld(world) {
  return JSON.stringify({
    t: world.time,
    phase: world.phase,
    score: world.score,
    scorers: world.scorers,
    golden: world.golden,
    winner: world.winner,
    ball: { x: world.ball.x, y: world.ball.y, vx: world.ball.vx, vy: world.ball.vy },
    players: world.players.map((p) => [p.x, p.y, p.vx, p.vy]),
  });
}
