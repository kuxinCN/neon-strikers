// Neon Strikers — everything the eye sees, drawn in code on one canvas.
// The renderer never touches the simulation's random generator: the crowd
// below is placed once, from its own fixed seed, so drawing cannot change
// a match.

import {
  PITCH_W, PITCH_H, GOAL_HALF, GOAL_DEPTH, PLAYER_R, BALL_R,
  HOME, AWAY, CROWD_SEED, BOARD_WORDS,
} from './config.js';
import { makeRng } from './random.js';
import { matchClock } from './world.js';

const CROWD_COLORS = ['#f8fafc', '#fbbf24', '#38bdf8', '#f472b6', '#a3e635', '#f87171', '#c084fc'];
const crowd = (() => {
  const rng = makeRng(CROWD_SEED);
  const dots = [];
  for (let i = 0; i < 1300; i++) {
    dots.push({
      x: rng.range(0.015, 0.985),
      y: rng.range(0.02, 0.98),
      r: rng.range(1.4, 3.1),
      c: rng.pick(CROWD_COLORS),
      a: rng.range(0.35, 0.95),
    });
  }
  return dots;
})();

function pitchRect(view) {
  const top = 84;
  const bottom = 34;
  const availW = view.w - 110;
  const availH = view.h - top - bottom;
  const scale = Math.min(availW / PITCH_W, availH / PITCH_H);
  const pw = PITCH_W * scale;
  const ph = PITCH_H * scale;
  return { x: (view.w - pw) / 2, y: top + (availH - ph) / 2, w: pw, h: ph, s: scale };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowdAndBoards(ctx, view, pr) {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, view.w, view.h);
  // Floodlight glow in the four corners of the stands.
  for (const [gx, gy] of [[0, 0], [view.w, 0], [0, view.h], [view.w, view.h]]) {
    const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, 320);
    g.addColorStop(0, 'rgba(148, 197, 255, 0.20)');
    g.addColorStop(1, 'rgba(148, 197, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  const px0 = pr.x / view.w;
  const py0 = pr.y / view.h;
  const px1 = (pr.x + pr.w) / view.w;
  const py1 = (pr.y + pr.h) / view.h;
  for (const d of crowd) {
    if (d.x > px0 - 0.01 && d.x < px1 + 0.01 && d.y > py0 - 0.01 && d.y < py1 + 0.01) continue;
    ctx.globalAlpha = d.a;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x * view.w, d.y * view.h, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Glowing boards ringing the pitch.
  const words = BOARD_WORDS;
  ctx.font = `700 ${Math.max(11, Math.round(13 * pr.s))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boardH = 20 * pr.s + 8;
  for (let i = 0; i < words.length; i++) {
    const bx = pr.x + (i + 0.5) * (pr.w / words.length);
    const by = pr.y - boardH / 2 - 4;
    ctx.fillStyle = i % 2 === 0 ? '#0ea5e9' : '#e879f9';
    roundRect(ctx, bx - pr.w / words.length / 2 + 3, by - boardH / 2, pr.w / words.length - 6, boardH, 4);
    ctx.fill();
    ctx.fillStyle = '#04060f';
    ctx.fillText(words[i], bx, by + 1);
  }
}

function drawPitch(ctx, pr) {
  const X = (x) => pr.x + x * pr.s;
  const Y = (y) => pr.y + y * pr.s;
  // Mown stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#0a3a1e' : '#0d4a26';
    ctx.fillRect(X((PITCH_W / stripes) * i), pr.y, (PITCH_W / stripes) * pr.s + 1, pr.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.5, 2 * pr.s);
  ctx.strokeRect(pr.x, pr.y, pr.w, pr.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(X(PITCH_W / 2), pr.y);
  ctx.lineTo(X(PITCH_W / 2), pr.y + pr.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(X(PITCH_W / 2), Y(PITCH_H / 2), 62 * pr.s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(X(PITCH_W / 2), Y(PITCH_H / 2), 3 * pr.s, 0, Math.PI * 2);
  ctx.fill();
  // Boxes and penalty spots, both ends.
  for (const left of [true, false]) {
    const bx = left ? 0 : PITCH_W - 148;
    const gx = left ? 0 : PITCH_W;
    ctx.strokeRect(X(bx), Y(PITCH_H / 2 - 190), 148 * pr.s, 380 * pr.s);
    const sx = left ? 0 : PITCH_W - 62;
    ctx.strokeRect(X(sx), Y(PITCH_H / 2 - 108), 62 * pr.s, 216 * pr.s);
    ctx.beginPath();
    ctx.arc(X(left ? 104 : PITCH_W - 104), Y(PITCH_H / 2), 3 * pr.s, 0, Math.PI * 2);
    ctx.fill();
    void gx;
  }
  // Goals: frames and netting just beyond each line.
  for (const left of [true, false]) {
    const gx = left ? pr.x - GOAL_DEPTH * pr.s : pr.x + pr.w;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.fillRect(gx, Y(PITCH_H / 2 - GOAL_HALF), GOAL_DEPTH * pr.s, GOAL_HALF * 2 * pr.s);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.5, 2.5 * pr.s);
    ctx.strokeRect(gx, Y(PITCH_H / 2 - GOAL_HALF), GOAL_DEPTH * pr.s, GOAL_HALF * 2 * pr.s);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (GOAL_DEPTH * pr.s * i) / 4, Y(PITCH_H / 2 - GOAL_HALF));
      ctx.lineTo(gx + (GOAL_DEPTH * pr.s * i) / 4, Y(PITCH_H / 2 + GOAL_HALF));
      ctx.stroke();
    }
  }
}

function drawPlayersAndBall(ctx, world, pr) {
  const X = (x) => pr.x + x * pr.s;
  const Y = (y) => pr.y + y * pr.s;
  const r = PLAYER_R * pr.s;
  // Ball shadow and ball, under the players when loose.
  const b = world.ball;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(X(b.x) + 2, Y(b.y) + BALL_R * pr.s * 0.7, BALL_R * pr.s, BALL_R * pr.s * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const p of world.players) {
    const team = p.team === 0 ? HOME : AWAY;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(X(p.x) + 2, Y(p.y) + r * 0.8, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Gold ring on the player the human steers.
    if (!world.demo && p.team === world.humanTeam && p.idx === world.controlled) {
      ctx.strokeStyle = '#ffd700';
      ctx.lineWidth = Math.max(2, 3 * pr.s);
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), r + 6 * pr.s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd700';
      ctx.beginPath();
      ctx.moveTo(X(p.x), Y(p.y) - r - 12 * pr.s);
      ctx.lineTo(X(p.x) - 6 * pr.s, Y(p.y) - r - 20 * pr.s);
      ctx.lineTo(X(p.x) + 6 * pr.s, Y(p.y) - r - 20 * pr.s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = Math.max(1.5, 2 * pr.s);
    ctx.stroke();
    ctx.fillStyle = '#04060f';
    ctx.font = `700 ${Math.max(9, Math.round(12 * pr.s))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.idx + 1), X(p.x), Y(p.y) + 0.5);
  }
  // Ball on top.
  const glow = ctx.createRadialGradient(X(b.x), Y(b.y), 1, X(b.x), Y(b.y), BALL_R * pr.s * 2.4);
  glow.addColorStop(0, 'rgba(255,255,255,0.5)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(X(b.x), Y(b.y), BALL_R * pr.s * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(X(b.x), Y(b.y), BALL_R * pr.s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(X(b.x), Y(b.y), BALL_R * pr.s * 0.38, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world, view) {
  const w = 680;
  const h = 46;
  const x = (view.w - w) / 2;
  const y = 6;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 197, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  // Four fixed slots, so no label can run into the clock.
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = HOME.color;
  ctx.fillText(HOME.short, x + 150, y + h / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, x + 300, y + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = AWAY.color;
  ctx.fillText(AWAY.short, x + 430, y + h / 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 20px system-ui, sans-serif';
  const clock = matchClock(world);
  ctx.fillText(world.golden ? `GG ${clock}` : clock, x + w - 18, y + h / 2);
}

function drawHint(ctx, view) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move · Shift — sprint · Space — shoot · X — pass · C — switch player · P — pause', view.w / 2, view.h - 16);
}

function banner(ctx, view, lines) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let y = view.h * 0.32;
  for (const line of lines) {
    ctx.font = line.font;
    ctx.fillStyle = line.color;
    ctx.shadowColor = line.glow || 'transparent';
    ctx.shadowBlur = line.glow ? 24 : 0;
    ctx.fillText(line.text, view.w / 2, y);
    ctx.shadowBlur = 0;
    y += line.gap;
  }
}

function confetti(ctx, world, view) {
  const name = world.goalFlash ? world.goalFlash.name : 'goal';
  let seed = 7;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  seed ^= world.seed * 2654435761;
  const colors = ['#ffd700', '#22d3ee', '#ff2e88', '#f8fafc', '#a3e635'];
  for (let i = 0; i < 90; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = (seed / 4294967296) * view.w;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const y = (seed / 4294967296) * view.h * 0.7;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const r = 2 + (seed / 4294967296) * 4;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTitle(ctx, world, view) {
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fillRect(0, 0, view.w, view.h);
  banner(ctx, view, [
    { text: 'NEON STRIKERS', font: '900 84px system-ui, sans-serif', color: '#f8fafc', glow: '#22d3ee', gap: 76 },
    { text: 'FIVE-A-SIDE UNDER THE FLOODLIGHTS', font: '700 22px system-ui, sans-serif', color: '#22d3ee', gap: 44 },
    { text: `${HOME.name}  vs  ${AWAY.name}`, font: '600 20px system-ui, sans-serif', color: '#e2e8f0', gap: 40 },
    { text: '90 minutes in 150 seconds · golden goal if level at full time', font: '500 17px system-ui, sans-serif', color: '#94a3b8', gap: 58 },
    { text: 'PRESS ANY KEY OR CLICK TO KICK OFF', font: '800 20px system-ui, sans-serif', color: '#ffd700', gap: 34 },
    { text: 'WASD move · Shift sprint · Space shoot · X pass · C switch · P pause', font: '500 15px system-ui, sans-serif', color: '#94a3b8', gap: 0 },
  ]);
}

function drawGoal(ctx, world, view) {
  confetti(ctx, world, view);
  const f = world.goalFlash;
  banner(ctx, view, [
    { text: 'GOAL!', font: '900 96px system-ui, sans-serif', color: '#ffd700', glow: '#ffd700', gap: 84 },
    { text: f ? `${f.name} scores for ${f.team === 0 ? HOME.name : AWAY.name}` : '', font: '700 26px system-ui, sans-serif', color: '#f8fafc', gap: 40 },
    { text: f ? `${f.minute}'  ·  ${HOME.short} ${world.score[0]} – ${world.score[1]} ${AWAY.short}` : '', font: '600 20px system-ui, sans-serif', color: '#e2e8f0', gap: 0 },
  ]);
}

function drawFullTime(ctx, world, view) {
  ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
  ctx.fillRect(0, 0, view.w, view.h);
  const winner = world.winner === null ? null : world.winner === 0 ? HOME : AWAY;
  const lines = [
    { text: 'FULL TIME', font: '900 72px system-ui, sans-serif', color: '#f8fafc', glow: '#22d3ee', gap: 66 },
    { text: `${HOME.short} ${world.score[0]} – ${world.score[1]} ${AWAY.short}`, font: '800 34px system-ui, sans-serif', color: '#f8fafc', gap: 46 },
    {
      text: winner ? `${winner.name} win the cup!` : 'Honours even after golden goal',
      font: '700 24px system-ui, sans-serif',
      color: winner ? '#ffd700' : '#e2e8f0',
      gap: 44,
    },
  ];
  banner(ctx, view, lines);
  const y0 = view.h * 0.32 + 66 + 46 + 44 + 18;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('SCORERS', view.w / 2, y0);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  if (world.scorers.length === 0) {
    ctx.fillText('No goals — a goalless night under the lights', view.w / 2, y0 + 30);
  } else {
    world.scorers.forEach((s, i) => {
      const team = s.team === 0 ? HOME : AWAY;
      ctx.fillStyle = team.color;
      ctx.fillText(`${s.name} (${team.short})  ${s.minute}'`, view.w / 2, y0 + 30 + i * 26);
    });
  }
}

export function drawWorld(ctx, world, view) {
  const pr = pitchRect(view);
  drawCrowdAndBoards(ctx, view, pr);
  drawPitch(ctx, pr);
  drawPlayersAndBall(ctx, world, pr);
  drawScoreboard(ctx, world, view);
  if (world.golden && (world.phase === 'play' || world.phase === 'kickoff')) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd700';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('GOLDEN GOAL — NEXT GOAL WINS THE CUP', view.w / 2, view.h - 16);
  } else if (world.phase === 'play' || world.phase === 'kickoff') {
    drawHint(ctx, view);
  }
  if (world.phase === 'title') drawTitle(ctx, world, view);
  else if (world.phase === 'goal') drawGoal(ctx, world, view);
  else if (world.phase === 'fulltime') drawFullTime(ctx, world, view);
  else if (world.phase === 'kickoff') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('KICK-OFF', view.w / 2, view.h * 0.3);
  }
}
