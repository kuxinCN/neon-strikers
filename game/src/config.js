// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle inside the stadium, in logical pixels. */
export const PITCH = { x: 70, y: 108, width: 1140, height: 572 };

/** Goal mouth height and the depth of the net box behind each goal line. */
export const GOAL = { mouth: 168, depth: 30 };

/** Real seconds for a full 90-minute match clock. */
export const MATCH_SECONDS = 150;

/** Seconds the kickoff stance and the goal celebration hold before play resumes. */
export const KICKOFF_SECONDS = 1.1;
export const CELEBRATE_SECONDS = 2.6;

export const PLAYER = {
  radius: 13,
  speed: 252,
  sprint: 1.32,
  aiSpeed: 238,
  gkSpeed: 305,
  reach: 17,
  tackleRange: 20,
  tackleChance: 0.06,
  tackleCooldown: 0.8,
};

export const BALL = {
  radius: 8,
  friction: 0.55, // share of velocity kept per second while rolling free
  passSpeed: 560,
  shootSpeed: 800,
  clearSpeed: 660,
  maxSpeed: 920,
};

export const TEAM_YOU = 0;
export const TEAM_CPU = 1;

export const YOU_NAMES = ['Nova', 'Kaito', 'Rex', 'Milo', 'Zed'];
export const CPU_NAMES = ['Vex', 'Orin', 'Drago', 'Pax', 'Rune'];
export const YOU_NUMBERS = [1, 4, 5, 8, 9];
export const CPU_NUMBERS = [1, 3, 6, 10, 11];

export const PALETTE = {
  backdrop: '#070a12',
  standDark: '#0d1322',
  standLight: '#1a2742',
  board: '#0e1626',
  boardText: '#ffd94d',
  grassA: '#2f9e4f',
  grassB: '#268741',
  line: 'rgba(255,255,255,0.92)',
  you: '#19c2d8',
  youDark: '#0b7e95',
  cpu: '#ef4456',
  cpuDark: '#9e1f30',
  gkYou: '#ffd94d',
  gkCpu: '#b388ff',
  skin: '#f2c79b',
  ball: '#ffffff',
  panel: 'rgba(9,15,27,0.88)',
  text: '#f4f7fb',
  muted: '#9fb0c3',
  gold: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last result is kept between visits (this browser only). */
export const BEST_KEY = 'neon-strikers.last';
