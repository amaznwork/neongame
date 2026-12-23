// Logical 9:16 portrait arena coordinates (scaled crisp to devicePixelRatio)
export const BOARD_W = 450;
export const BOARD_H = 800;

export const WALL_PAD = 14;
export const PLAY_LEFT = WALL_PAD;
export const PLAY_RIGHT = BOARD_W - WALL_PAD;
export const PLAY_TOP = 54;
export const PLAY_BOTTOM = BOARD_H - 12;

// Vertical layout bands
export const BOSS_X = BOARD_W / 2;
export const BOSS_Y = 138;
export const BOSS_RADIUS = 38;

export const LAUNCHER_X = BOARD_W / 2;
export const LAUNCHER_Y = 208;

export const PEG_FIELD_TOP = 262;
export const PEG_FIELD_BOTTOM = 674;

export const SLOT_TOP = 708;
export const SLOT_BOTTOM = 786;
export const SLOT_COUNT = 5;

// Physics constants — calibrated for crisp weight and rhythmic bounces
export const SUBSTEPS = 4;
export const FIXED_DT = 1 / 60;
export const GRAVITY = 940;
export const LAUNCH_SPEED = 685;
export const BALL_RADIUS = 7.5;
export const TITAN_RADIUS = 11.5;
export const SUPERNOVA_RADIUS = 12.5;
export const PEG_RADIUS = 10.5;
export const DIVIDER_PIN_RADIUS = 6;

export const MAX_BALLS = 90;
export const WATCHDOG_SPEED = 48;
export const WATCHDOG_TIME = 0.6;
export const MAX_REBOUNDS_PER_BALL = 5;

export const MIN_AIM_ANGLE = Math.PI * 0.11; // ~20 deg below right horizontal
export const MAX_AIM_ANGLE = Math.PI * 0.89; // ~20 deg below left horizontal
export const THUMB_ZONE_Y = BOARD_H * 0.48; // Lower half ergonomic drag zone
export const AIM_CANCEL_Y = BOARD_H - 58; // Extreme bottom edge cancels shot

export const COLORS = {
  bg: '#07070d',
  cyan: '#00f5ff',
  yellow: '#ffe600',
  magenta: '#ff2a85',
  gold: '#ffd700',
  orange: '#ff6b00',
  green: '#00ff88',
  violet: '#b44cff',
  red: '#ff1e4d',
  white: '#f4f8ff',
  shield: '#38bdf8',
} as const;

export function formatNumber(value: number): string {
  const n = Math.round(value);
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2)}M`;
  }
  if (n >= 10_000) {
    return `${(n / 1_000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  }
  if (n >= 1_000) {
    return `${(n / 1_000).toFixed(1)}K`;
  }
  return String(n);
}

export function getDamageStyle(damage: number): { color: string; scale: number } {
  if (damage >= 10_000) {
    return { color: COLORS.gold, scale: 1.65 };
  }
  if (damage >= 1_500) {
    return { color: COLORS.magenta, scale: 1.38 };
  }
  if (damage >= 250) {
    return { color: COLORS.yellow, scale: 1.18 };
  }
  return { color: COLORS.cyan, scale: 1.0 };
}

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}
