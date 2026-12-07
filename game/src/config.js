// Neon Strikers — every tunable number of the match lives here, so the
// simulation, the renderer and the tests all agree on one set of facts.

export const STEP = 1 / 60;
export const STEPS_PER_SECOND = 60;

// The pitch, in world units. Goals sit on the left and right edges.
export const PITCH_W = 1050;
export const PITCH_H = 680;
export const GOAL_HALF = 70;
export const GOAL_DEPTH = 26;

// A full 90-minute match is squeezed into this many real seconds.
export const MATCH_SECONDS = 150;
export const MATCH_MINUTES = 90;

// Sizes and speeds.
export const PLAYER_R = 14;
export const BALL_R = 7;
export const WALK_SPEED = 172;
export const SPRINT_SPEED = 238;
export const DRIBBLE_SPEED = 152;
export const KEEPER_SPEED = 205;
export const KEEPER_DIVE_SPEED = 150;
export const SHOT_SPEED = 790;
export const PASS_SPEED = 540;
export const BALL_FRICTION = 0.988;
export const CAPTURE_DIST = 24;
export const CAPTURE_MAX_SPEED = 430;
export const TACKLE_DIST = 26;
export const TACKLE_CHANCE = 0.022;
export const TACKLE_COOLDOWN = 45;
export const SHOOT_RANGE = 335;
export const SHOOT_CHANCE = 0.05;
export const PASS_CHANCE = 0.06;
export const PRESSURE_DIST = 46;
export const KEEPER_PARRY_DIST = 28;
export const KEEPER_REACT_DIST = 80;

// Phase lengths, in seconds.
export const KICKOFF_WAIT = 1.0;
export const CELEBRATION = 2.6;

// The two teams. Home attacks the right-hand goal.
export const HOME = {
  name: 'Cyan Comets',
  short: 'CYAN',
  color: '#22d3ee',
  dark: '#0e7490',
  names: ['Ash', 'Kai', 'Milo', 'Juno', 'Rex'],
};

export const AWAY = {
  name: 'Magenta Meteors',
  short: 'MAGENTA',
  color: '#ff2e88',
  dark: '#9d174d',
  names: ['Vex', 'Nova', 'Zed', 'Ivy', 'Onyx'],
};

export const ROLES = ['GK', 'DF', 'DF', 'FW', 'FW'];

// Kickoff formation, home side (away mirrors it across the centre line).
export const HOME_SPOTS = [
  { x: 46, y: 340 },
  { x: 292, y: 192 },
  { x: 292, y: 488 },
  { x: 604, y: 232 },
  { x: 604, y: 448 },
];

// Crowd and board dressing.
export const CROWD_SEED = 20261207;
export const BOARD_WORDS = ['NEON STRIKERS', 'MAKE.FUN', 'CYAN COMETS', 'MAGENTA METEORS', 'SOLANA', 'GOLDEN GOAL'];
