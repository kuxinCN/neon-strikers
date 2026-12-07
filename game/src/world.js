// The match engine, with no drawing and no browser in it: two five-a-side teams on a walled
// neon pitch, kickoff, dribble, pass, shoot, tackle, a goalkeeper on each line, goals, a
// 90-minute clock squeezed into MATCH_SECONDS, goal kicks, celebrations, full time — and a
// golden goal if the scores are level when the clock runs out. step() advances one fixed step
// and returns what happened as bit flags. Given the same seed and the same control inputs the
// match replays exactly, which is what makes the screenshot scenes and the self-test repeatable.
import {
  BALL, CELEBRATE_SECONDS, CPU_NAMES, CPU_NUMBERS, GOAL, KICKOFF_SECONDS, MATCH_SECONDS,
  PITCH, PLAYER, TEAM_CPU, TEAM_YOU, YOU_NAMES, YOU_NUMBERS,
} from './config.js';

export const EVENT_GOAL_YOU = 1;
export const EVENT_GOAL_CPU = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_KICK = 8;
export const EVENT_WHISTLE = 16;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_CELEBRATE = 'celebrate';
export const PHASE_FULLTIME = 'fulltime';

const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;

// Formation spots as fractions of the pitch, from a team's own goal (left) to the attack (right).
// The engine mirrors them for the team defending the right goal.
const FORMATION = [
  { role: 'GK', fx: 0.035, fy: 0.50 },
  { role: 'DF', fx: 0.24, fy: 0.28 },
  { role: 'DF', fx: 0.24, fy: 0.72 },
  { role: 'MF', fx: 0.46, fy: 0.50 },
  { role: 'FW', fx: 0.66, fy: 0.50 },
];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const state = {
    phase: PHASE_KICKOFF,
    phaseTime: 0,
    clock: 0, // match seconds played (real seconds; the display scales them to 90 minutes)
    goldenGoal: false,
    score: [0, 0],
    players: [],
    ball: { x: CENTRE_X, y: CENTRE_Y, vx: 0, vy: 0, owner: -1 },
    controlled: 4, // index into the YOU players of the human-steered player
    kickoffTeam: TEAM_YOU,
    scorers: [], // {name, team, minute}
    lastScorer: null,
    touch: TEAM_YOU,
    result: '',
  };

  function makePlayers() {
    const players = [];
    for (let team = 0; team < 2; team += 1) {
      const names = team === TEAM_YOU ? YOU_NAMES : CPU_NAMES;
      const numbers = team === TEAM_YOU ? YOU_NUMBERS : CPU_NUMBERS;
      for (let i = 0; i < 5; i += 1) {
        players.push({
          team, idx: i, role: FORMATION[i].role, name: names[i], number: numbers[i],
          x: 0, y: 0, vx: 0, vy: 0, face: team === TEAM_YOU ? 0 : Math.PI,
          homeX: 0, homeY: 0, cooldown: 0, kickCooldown: 0,
        });
      }
    }
    return players;
  }

  function spotX(team, fx) {
    return team === TEAM_YOU ? PITCH.x + fx * PITCH.width : PITCH.x + (1 - fx) * PITCH.width;
  }

  function resetPositions(kickoffTeam) {
    for (const p of state.players) {
      const f = FORMATION[p.idx];
      p.homeX = spotX(p.team, f.fx);
      p.homeY = PITCH.y + f.fy * PITCH.height;
      p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
      p.cooldown = 0; p.kickCooldown = 0;
      p.face = p.team === TEAM_YOU ? 0 : Math.PI;
    }
    // The kickoff team's forward and midfielder start on the centre spot.
    const fw = state.players[kickoffTeam * 5 + 4];
    fw.x = CENTRE_X + (kickoffTeam === TEAM_YOU ? -16 : 16); fw.y = CENTRE_Y;
    const mf = state.players[kickoffTeam * 5 + 3];
    mf.x = CENTRE_X + (kickoffTeam === TEAM_YOU ? -52 : 52); mf.y = CENTRE_Y + 26;
    state.ball.x = CENTRE_X; state.ball.y = CENTRE_Y;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.owner = kickoffTeam * 5 + 4;
    state.touch = kickoffTeam;
    state.controlled = 4;
  }

  function reset() {
    state.phase = PHASE_KICKOFF;
    state.phaseTime = 0;
    state.clock = 0;
    state.goldenGoal = false;
    state.score = [0, 0];
    state.players = makePlayers();
    state.scorers = [];
    state.lastScorer = null;
    state.kickoffTeam = TEAM_YOU;
    state.result = '';
    resetPositions(TEAM_YOU);
  }

  function attackGoalX(team) {
    return team === TEAM_YOU ? PITCH.x + PITCH.width : PITCH.x;
  }

  function ownGoalX(team) {
    return team === TEAM_YOU ? PITCH.x : PITCH.x + PITCH.width;
  }

  function kickBall(p, tx, ty, speed) {
    const b = state.ball;
    const d = Math.max(1, dist(p.x, p.y, tx, ty));
    b.vx = ((tx - p.x) / d) * speed;
    b.vy = ((ty - p.y) / d) * speed;
    b.owner = -1;
    p.kickCooldown = 0.35;
    state.touch = p.team;
    return EVENT_KICK;
  }

  function shootAtGoal(p) {
    const gx = attackGoalX(p.team);
    const gy = CENTRE_Y + (random() * 2 - 1) * (GOAL.mouth / 2 - 22);
    return kickBall(p, gx, gy, BALL.shootSpeed);
  }

  function passToMate(p) {
    // Pick the team-mate furthest up the pitch who is not the keeper; lead him a little.
    let best = null;
    let bestScore = -Infinity;
    for (const m of state.players) {
      if (m.team !== p.team || m === p || m.role === 'GK') continue;
      const progress = p.team === TEAM_YOU ? m.x : -m.x;
      const s = progress + random() * 30 - dist(p.x, p.y, m.x, m.y) * 0.15;
      if (s > bestScore) { bestScore = s; best = m; }
    }
    if (!best) return 0;
    return kickBall(p, best.x + best.vx * 0.25, best.y + best.vy * 0.25, BALL.passSpeed);
  }

  function clearBall(p) {
    const gx = attackGoalX(p.team);
    return kickBall(p, gx, CENTRE_Y + (random() * 2 - 1) * 160, BALL.clearSpeed);
  }

  function moveToward(p, tx, ty, speed, dt) {
    const d = dist(p.x, p.y, tx, ty);
    if (d < 2) { p.vx = 0; p.vy = 0; return; }
    const s = Math.min(speed, (d / dt) * 0.9);
    p.vx = ((tx - p.x) / d) * s;
    p.vy = ((ty - p.y) / d) * s;
    p.face = Math.atan2(p.vy, p.vx);
  }

  function aiControl(p, dt) {
    const b = state.ball;
    const owner = b.owner >= 0 ? state.players[b.owner] : null;
    const myGoalX = ownGoalX(p.team);
    if (p.role === 'GK') {
      const gx = myGoalX + (p.team === TEAM_YOU ? 16 : -16);
      const gy = clamp(b.y, CENTRE_Y - GOAL.mouth / 2 + 12, CENTRE_Y + GOAL.mouth / 2 - 12);
      if (owner === p) return clearBall(p);
      if (!owner && dist(p.x, p.y, b.x, b.y) < 120 && Math.abs(b.x - myGoalX) < 150) {
        moveToward(p, b.x, b.y, PLAYER.gkSpeed, dt);
      } else {
        moveToward(p, gx, gy, PLAYER.gkSpeed, dt);
      }
      return 0;
    }
    if (owner === p) {
      // Dribble at the goal; shoot in range, pass under pressure or on a whim.
      const gx = attackGoalX(p.team);
      const dGoal = dist(p.x, p.y, gx, CENTRE_Y);
      const pressure = state.players.some((q) => q.team !== p.team && dist(p.x, p.y, q.x, q.y) < 64);
      if (dGoal < 320 && Math.abs(p.y - CENTRE_Y) < 250) return shootAtGoal(p);
      if (dGoal < 520 && random() < 0.0012) return shootAtGoal(p); // the odd long shot keeps keepers honest
      if ((pressure && random() < 0.06) || random() < 0.004) return passToMate(p);
      moveToward(p, gx, CENTRE_Y + (random() * 2 - 1) * 60, PLAYER.aiSpeed, dt);
      return 0;
    }
    const iAmClosest = !state.players.some(
      (q) => q.team === p.team && q !== p && q.role !== 'GK'
        && dist(q.x, q.y, b.x, b.y) < dist(p.x, p.y, b.x, b.y),
    );
    if (iAmClosest && (!owner || owner.team !== p.team)) {
      moveToward(p, b.x, b.y, PLAYER.aiSpeed, dt);
      return 0;
    }
    // Hold formation, leaning toward the ball's half and its height.
    const lean = owner && owner.team === p.team ? 0.22 : 0.08;
    const tx = p.homeX + (b.x - p.homeX) * lean;
    const ty = p.homeY + (b.y - p.homeY) * 0.3;
    moveToward(p, tx, ty, PLAYER.aiSpeed * 0.72, dt);
    return 0;
  }

  function humanControl(p, control, dt) {
    let ev = 0;
    const speed = PLAYER.speed * (control.sprint ? PLAYER.sprint : 1);
    p.vx = control.move.x * speed;
    p.vy = control.move.y * speed;
    if (control.move.x !== 0 || control.move.y !== 0) p.face = Math.atan2(control.move.y, control.move.x);
    if (state.ball.owner >= 0 && state.players[state.ball.owner] === p && p.kickCooldown <= 0) {
      if (control.shoot) ev |= shootAtGoal(p);
      else if (control.pass) ev |= passToMate(p);
    }
    return ev;
  }

  function nearestYouPlayerToBall() {
    let best = 4;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== TEAM_YOU || p.role === 'GK') continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p.idx; }
    }
    return best;
  }

  function goalScored(team, scorerIdx) {
    state.score[team] += 1;
    const scorer = state.players[scorerIdx];
    const minute = Math.min(90, Math.floor((state.clock / MATCH_SECONDS) * 90) + 1);
    state.scorers.push({ name: scorer ? scorer.name : '?', team, minute });
    state.lastScorer = scorerIdx;
    if (state.goldenGoal || state.clock >= MATCH_SECONDS) {
      finishMatch();
      return team === TEAM_YOU ? EVENT_GOAL_YOU | EVENT_FULLTIME : EVENT_GOAL_CPU | EVENT_FULLTIME;
    }
    state.phase = PHASE_CELEBRATE;
    state.phaseTime = 0;
    state.kickoffTeam = 1 - team;
    return (team === TEAM_YOU ? EVENT_GOAL_YOU : EVENT_GOAL_CPU) | EVENT_WHISTLE;
  }

  function finishMatch() {
    state.phase = PHASE_FULLTIME;
    state.phaseTime = 0;
    const [a, b] = state.score;
    state.result = a > b ? 'YOU WIN' : a < b ? 'CPU WINS' : 'DRAW';
  }

  function step(dt, control) {
    let events = 0;
    state.phaseTime += dt;
    for (const p of state.players) {
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    }

    if (state.phase === PHASE_KICKOFF) {
      if (state.phaseTime >= KICKOFF_SECONDS) {
        state.phase = PHASE_PLAY;
        state.phaseTime = 0;
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === PHASE_CELEBRATE) {
      if (state.phaseTime >= CELEBRATE_SECONDS) {
        resetPositions(state.kickoffTeam);
        state.phase = PHASE_KICKOFF;
        state.phaseTime = 0;
      }
      return events;
    }
    if (state.phase === PHASE_FULLTIME) return events;

    // PHASE_PLAY
    state.clock += dt;
    if (state.clock >= MATCH_SECONDS && !state.goldenGoal) {
      if (state.score[0] === state.score[1]) {
        state.goldenGoal = true; // level at 90:00: next goal wins
      } else {
        finishMatch();
        return events | EVENT_FULLTIME | EVENT_WHISTLE;
      }
    }
    if (state.goldenGoal && state.clock >= MATCH_SECONDS + 45) {
      finishMatch(); // three golden minutes with no goal: the cup is shared, a draw
      return events | EVENT_FULLTIME | EVENT_WHISTLE;
    }

    const demo = !control || !control.active;
    if (!demo && control.switch) state.controlled = nearestYouPlayerToBall();

    for (const p of state.players) {
      const isHuman = !demo && p.team === TEAM_YOU && p.idx === state.controlled;
      if (isHuman) events |= humanControl(p, control, dt);
      else events |= aiControl(p, dt);
    }
    // Integrate players, keep them on the pitch and out of each other.
    for (const p of state.players) {
      p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
      p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    }
    for (let i = 0; i < state.players.length; i += 1) {
      for (let j = i + 1; j < state.players.length; j += 1) {
        const a = state.players[i];
        const b = state.players[j];
        const d = dist(a.x, a.y, b.x, b.y);
        const min = PLAYER.radius * 2;
        if (d > 0 && d < min) {
          // The ball carrier braces: a marker leaning on him moves him only a quarter as much.
          const aShare = state.ball.owner === i ? 0.25 : state.ball.owner === j ? 1.75 : 1;
          const push = ((min - d) / 2) * ((a.x - b.x) / d);
          const pushY = ((min - d) / 2) * ((a.y - b.y) / d);
          a.x += push * aShare; a.y += pushY * aShare;
          b.x -= push * (2 - aShare); b.y -= pushY * (2 - aShare);
        }
      }
    }

    // Ball.
    const b = state.ball;
    if (b.owner >= 0) {
      const owner = state.players[b.owner];
      const fx = owner.x + Math.cos(owner.face) * (PLAYER.radius + BALL.radius - 2);
      const fy = owner.y + Math.sin(owner.face) * (PLAYER.radius + BALL.radius - 2);
      b.x = fx; b.y = fy; b.vx = owner.vx; b.vy = owner.vy;
      // Tackles: an opponent close to the carrier may poke the ball loose or win it.
      for (const q of state.players) {
        if (q.team === owner.team || q.cooldown > 0) continue;
        if (dist(q.x, q.y, owner.x, owner.y) < PLAYER.tackleRange && random() < PLAYER.tackleChance) {
          q.cooldown = PLAYER.tackleCooldown;
          if (random() < 0.55) {
            b.owner = q.idx + q.team * 5;
            state.touch = q.team;
          } else {
            b.owner = -1;
            b.vx = (random() * 2 - 1) * 220;
            b.vy = (random() * 2 - 1) * 220;
          }
          break;
        }
      }
    } else {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const keep = Math.pow(BALL.friction, dt);
      b.vx *= keep; b.vy *= keep;
      // Possession: a player reaching a slow-enough ball takes it; a fast ball deflects.
      for (const p of state.players) {
        if (p.kickCooldown > 0) continue;
        if (dist(p.x, p.y, b.x, b.y) < PLAYER.reach + BALL.radius) {
          const speed = Math.hypot(b.vx, b.vy);
          if (p.role === 'GK' && speed > 330 && random() < 0.55) {
            b.vx = -b.vx * 0.55 + (random() * 2 - 1) * 120; // parried
            b.vy = (random() * 2 - 1) * 260;
            p.kickCooldown = 0.4;
          } else if (speed < 430) {
            b.owner = p.idx + p.team * 5;
            state.touch = p.team;
            if (p.team === TEAM_YOU && !demo) state.controlled = nearestYouPlayerToBall();
          } else {
            b.vx *= 0.45; b.vy *= 0.45; // heavy touch slows it
            p.kickCooldown = 0.25;
          }
          break;
        }
      }
      // Touchlines are walls (neon arena rules); the goal lines are not.
      if (b.y < PITCH.y + BALL.radius) { b.y = PITCH.y + BALL.radius; b.vy = Math.abs(b.vy) * 0.7; }
      if (b.y > PITCH.y + PITCH.height - BALL.radius) { b.y = PITCH.y + PITCH.height - BALL.radius; b.vy = -Math.abs(b.vy) * 0.7; }
      // Goals and goal kicks.
      const inMouth = Math.abs(b.y - CENTRE_Y) < GOAL.mouth / 2;
      if (b.x < PITCH.x - 6 || b.x > PITCH.x + PITCH.width + 6) {
        const atLeft = b.x < PITCH.x;
        if (inMouth) {
          const team = atLeft ? TEAM_CPU : TEAM_YOU; // the side attacking that goal scores
          events |= goalScored(team, state.touch === team ? lastTouchPlayer(team) : state.touch * 5 + 4);
          return events;
        }
        // Goal kick: the defending keeper restarts with the ball.
        const defTeam = atLeft ? TEAM_YOU : TEAM_CPU;
        b.owner = defTeam * 5;
        const gk = state.players[defTeam * 5];
        b.x = gk.x; b.y = gk.y;
        b.vx = 0; b.vy = 0;
        return events;
      }
      if (b.x < PITCH.x + BALL.radius && !inMouth) { b.x = PITCH.x + BALL.radius; b.vx = Math.abs(b.vx) * 0.6; }
      if (b.x > PITCH.x + PITCH.width - BALL.radius && !inMouth) { b.x = PITCH.x + PITCH.width - BALL.radius; b.vx = -Math.abs(b.vx) * 0.6; }
    }
    return events;
  }

  function lastTouchPlayer(team) {
    // Credit the goal to the touching team's most advanced player near the ball.
    let best = team * 5 + 4;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== team || p.role === 'GK') continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p.idx + p.team * 5; }
    }
    return best;
  }

  reset();
  return { state, step, reset };
}
