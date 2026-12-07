// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred. Everything is drawn in code: a night stadium with a
// dotted crowd and floodlight glow, a striped pitch, two five-a-side teams with numbered kits,
// and a broadcast scoreboard. No images, no fonts to load, no network.
import { FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAM_YOU } from './config.js';
import { PHASE_CELEBRATE, PHASE_FULLTIME, PHASE_KICKOFF } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;

// The crowd: two thousand dots in fixed seats, generated once from a fixed seed.
const CROWD = (() => {
  const rnd = createRandom(20261207);
  const dots = [];
  const colours = ['#31456e', '#3d5a8a', '#274058', '#5a6f9e', '#7d8fb3', '#c8b28a', '#a34d5e'];
  for (let i = 0; i < 2100; i += 1) {
    dots.push({ x: rnd() * FIELD.width, y: rnd() * 64, c: colours[(rnd() * colours.length) | 0], r: 1.4 + rnd() * 1.6 });
  }
  return dots;
})();

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(w / FIELD.width, h / FIELD.height);
    return { scale: scale * dpr, ox: (w * dpr - FIELD.width * scale * dpr) / 2, oy: (h * dpr - FIELD.height * scale * dpr) / 2 };
  }

  function drawStadium() {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(-80, -80, FIELD.width + 160, FIELD.height + 160);
    // Crowd band across the top.
    const grad = ctx.createLinearGradient(0, 0, 0, 78);
    grad.addColorStop(0, PALETTE.standLight);
    grad.addColorStop(1, PALETTE.standDark);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, 78);
    for (const d of CROWD) {
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Floodlight glow in the corners.
    for (const [fx, fy] of [[70, 60], [1210, 60], [70, 700], [1210, 700]]) {
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 190);
      g.addColorStop(0, 'rgba(255,244,200,0.30)');
      g.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 190, fy - 190, 380, 380);
      ctx.fillStyle = '#fff6cf';
      ctx.beginPath();
      ctx.arc(fx, fy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ad boards under the crowd.
    ctx.fillStyle = PALETTE.board;
    ctx.fillRect(0, 78, FIELD.width, 30);
    ctx.font = `700 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ads = ['NEON STRIKERS', 'MAKE.FUN', 'GOLDEN GOAL FC', 'USDC CUP', 'EST. 2026'];
    ads.forEach((text, i) => {
      ctx.fillStyle = i % 2 ? '#7ee2f2' : PALETTE.boardText;
      ctx.fillText(text, 140 + i * 250, 94);
    });
  }

  function drawPitch() {
    // Striped grass.
    const stripes = 14;
    const sw = PITCH.width / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 ? PALETTE.grassB : PALETTE.grassA;
      ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.height);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE_X, PITCH.y);
    ctx.lineTo(CENTRE_X, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Boxes and penalty spots, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 128), CENTRE_Y - 150, 128, 300);
      ctx.strokeRect(Math.min(gx, gx + dir * 52), CENTRE_Y - 84, 52, 168);
      ctx.beginPath();
      ctx.arc(gx + dir * 88, CENTRE_Y, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs: quarter circles inside the pitch at each corner of this end.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        const top = cy === PITCH.y;
        const a0 = side === 0 ? (top ? 0 : -Math.PI / 2) : (top ? Math.PI / 2 : Math.PI);
        ctx.beginPath();
        ctx.arc(gx, cy, 14, a0, a0 + Math.PI / 2);
        ctx.stroke();
      }
      // The goal: posts and a net box behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      const nx = side === 0 ? gx - GOAL.depth : gx;
      ctx.fillRect(nx, CENTRE_Y - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx, CENTRE_Y - GOAL.mouth / 2);
      ctx.lineTo(gx, CENTRE_Y + GOAL.mouth / 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = PALETTE.line;
    }
  }

  function drawPlayer(p, state) {
    const isGk = p.role === 'GK';
    const kit = p.team === TEAM_YOU
      ? (isGk ? PALETTE.gkYou : PALETTE.you)
      : (isGk ? PALETTE.gkCpu : PALETTE.cpu);
    const dark = p.team === TEAM_YOU ? PALETTE.youDark : PALETTE.cpuDark;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 11, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // The human's player wears a pulsing ring.
    if (p.team === TEAM_YOU && p.idx === state.controlled && state.phase !== PHASE_FULLTIME) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(p.x - 6, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x, p.y - PLAYER.radius - 8);
      ctx.closePath();
      ctx.fill();
    }
    // Body: kit disc with a darker shorts band and a skin head dot.
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, Math.PI * 0.15, Math.PI * 0.85);
    ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.face) * 4, p.y + Math.sin(p.face) * 4, 5.2, 0, Math.PI * 2);
    ctx.fill();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 1);
  }

  function drawBall(state) {
    const b = state.ball;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 260 && b.owner < 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.05, b.y - b.vy * 0.05);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 6, 8, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14181f';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.6, 0, Math.PI * 2);
    ctx.arc(b.x - 5, b.y - 3, 1.6, 0, Math.PI * 2);
    ctx.arc(b.x + 5, b.y + 3, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function ordinal(n) {
    const suffix = n % 10 === 1 && n % 100 !== 11 ? 'st'
      : n % 10 === 2 && n % 100 !== 12 ? 'nd'
        : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th';
    return `${n}${suffix}`;
  }

  function clockText(state) {
    if (state.goldenGoal) return '90:00+';
    const minute = Math.min(90, Math.floor((state.clock / MATCH_SECONDS) * 90));
    const second = Math.floor((((state.clock / MATCH_SECONDS) * 90) % 1) * 60);
    return `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const w = 400;
    const x = CENTRE_X - w / 2;
    const y = 8;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 40, 10);
    ctx.fill();
    ctx.font = `800 19px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.you;
    ctx.fillText('YOU', x + 82, y + 21);
    ctx.fillStyle = PALETTE.cpu;
    ctx.fillText('CPU', x + w - 96, y + 21);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText(`${state.score[0]} — ${state.score[1]}`, CENTRE_X - 8, y + 21);
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = state.goldenGoal ? PALETTE.gold : PALETTE.muted;
    ctx.fillText(clockText(state), x + w - 12, y + 21);
    ctx.textAlign = 'center';
    if (state.goldenGoal && state.phase !== PHASE_FULLTIME) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `800 15px ${FONT}`;
      ctx.fillText('GOLDEN GOAL', CENTRE_X, y + 58);
    }
  }

  function panel(w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(CENTRE_X - w / 2, CENTRE_Y - h / 2, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,77,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawTitle(state) {
    drawScoreboard(state);
    panel(620, 300);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 54px ${FONT}`;
    ctx.fillText('NEON STRIKERS', CENTRE_X, CENTRE_Y - 92);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText('Five-a-side under the floodlights. First to the final whistle —', CENTRE_X, CENTRE_Y - 44);
    ctx.fillText('and if it is level at 90:00, the next goal takes the cup.', CENTRE_X, CENTRE_Y - 16);
    ctx.fillStyle = PALETTE.you;
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('Move  WASD / Arrows      Sprint  Shift      Shoot  Space', CENTRE_X, CENTRE_Y + 30);
    ctx.fillText('Pass  X      Switch player  C      Pause  P', CENTRE_X, CENTRE_Y + 58);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText('Press Enter or tap to kick off', CENTRE_X, CENTRE_Y + 108);
  }

  function drawCelebrate(state) {
    const scorer = state.scorers[state.scorers.length - 1];
    ctx.fillStyle = 'rgba(4,8,16,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 92px ${FONT}`;
    ctx.fillText('GOAL!', CENTRE_X, CENTRE_Y - 30);
    if (scorer) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 26px ${FONT}`;
      ctx.fillText(`${scorer.name} scores in the ${ordinal(scorer.minute)} minute`, CENTRE_X, CENTRE_Y + 34);
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText(`${state.score[0]} — ${state.score[1]}`, CENTRE_X, CENTRE_Y + 78);
    }
  }

  function drawOver(state) {
    drawScoreboard(state);
    panel(560, 320);
    ctx.textAlign = 'center';
    ctx.fillStyle = state.result === 'YOU WIN' ? PALETTE.gold : PALETTE.text;
    ctx.font = `900 46px ${FONT}`;
    ctx.fillText(state.result, CENTRE_X, CENTRE_Y - 108);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`YOU ${state.score[0]} — ${state.score[1]} CPU`, CENTRE_X, CENTRE_Y - 62);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    if (state.scorers.length === 0) {
      ctx.fillText('No goals. The keepers take the night.', CENTRE_X, CENTRE_Y - 22);
    } else {
      ctx.fillText('Scorers', CENTRE_X, CENTRE_Y - 24);
      ctx.fillStyle = PALETTE.text;
      state.scorers.slice(0, 5).forEach((s, i) => {
        ctx.fillStyle = s.team === TEAM_YOU ? PALETTE.you : PALETTE.cpu;
        ctx.fillText(`${s.minute}'  ${s.name}`, CENTRE_X, CENTRE_Y + 4 + i * 24);
      });
    }
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('Press Enter or tap to play again', CENTRE_X, CENTRE_Y + 132);
  }

  function draw(state, screen) {
    const { scale, ox, oy } = fit();
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    drawStadium();
    drawPitch();
    // Players sorted by height on screen so lower ones overlap upper ones.
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) drawPlayer(p, state);
    drawBall(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_OVER) drawOver(state);
    else {
      drawScoreboard(state);
      if (state.phase === PHASE_CELEBRATE) drawCelebrate(state);
      if (state.phase === PHASE_KICKOFF) {
        ctx.textAlign = 'center';
        ctx.fillStyle = PALETTE.text;
        ctx.font = `800 26px ${FONT}`;
        ctx.fillText(state.clock === 0 ? 'KICK OFF' : 'RESTART', CENTRE_X, PITCH.y + 44);
      }
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(4,8,16,0.55)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
        ctx.textAlign = 'center';
        ctx.fillStyle = PALETTE.text;
        ctx.font = `900 44px ${FONT}`;
        ctx.fillText('PAUSED', CENTRE_X, CENTRE_Y);
        ctx.font = `600 18px ${FONT}`;
        ctx.fillText('Press P to resume', CENTRE_X, CENTRE_Y + 40);
      }
      // Controls hint along the bottom.
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(244,247,251,0.75)';
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText('WASD move · Shift sprint · Space shoot · X pass · C switch', CENTRE_X, FIELD.height - 12);
    }
  }

  return { draw };
}
