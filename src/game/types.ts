export type GamePhase =
  | 'TITLE'
  | 'AIMING'
  | 'DROPPING'
  | 'WAVE_CLEAR'
  | 'RELIC_PICK'
  | 'GAME_OVER';

export type PegType = 'normal' | 'bomb' | 'divider' | 'electric' | 'corrupted';

export type SlotKind = 'mult' | 'rebound';

export type BossShape = 'hex' | 'prism' | 'octa' | 'star' | 'singularity';

export type BossArchetype = 'sentinel' | 'prism' | 'vortex' | 'abyssal';

export type RelicRarity = 'COMÚN' | 'RARA' | 'ÉPICA' | 'MÍTICA';

export type RelicId =
  | 'mitosis'
  | 'chain_lightning'
  | 'double_bomb'
  | 'stacking_crit'
  | 'extra_balls'
  | 'boosted_x2'
  | 'center_magnet'
  | 'heavy_titan'
  | 'boss_aegis'
  | 'ghost_orbs'
  | 'pentatonic_resonance'
  | 'turbo_rebound'
  | 'neon_purifier'
  | 'supernova_catalyst';

export type UpgradeId = 'baseBalls' | 'baseDamage' | 'maxHp' | 'specialChance';

export type ThemeId = 'cyber' | 'vapor' | 'matrix' | 'solar';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  subtitle: string;
  unlockWave: number;
  unlockCost: number;
  bg: string;
  grid: string;
  primary: string;
  secondary: string;
  highlight: string;
  ball: string;
  trail: string;
  normalPeg: string;
  litPeg: string;
  frameGlow: string;
  swatches: [string, string, string, string];
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  shortDesc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  icon: UpgradeId;
  formatBonus: (level: number) => string;
}

export interface PersistentSave {
  bestWave: number;
  bestTurnDamage: number;
  neonShards: number;
  totalRuns: number;
  upgrades: Record<UpgradeId, number>;
  activeTheme: ThemeId;
  unlockedThemes: ThemeId[];
}

export interface RelicDef {
  id: RelicId;
  name: string;
  desc: string;
  tag: string;
  rarity: RelicRarity;
  accent: string;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  multiplier: number;
  critChance: number;
  critBonus: number;
  bounces: number;
  reboundCount: number;
  isSupernova: boolean;
  supernovaStacks: number;
  isHeavy: boolean;
  isGhostCapable: boolean;
  lowSpeedTimer: number;
  lifeTime: number;
  plasmaTimer: number;
  color: string;
  trail: TrailPoint[];
  lastHitPegId: number;
  lastHitCooldown: number;
  lastShieldCooldown: number;
  alive: boolean;
}

export interface Peg {
  id: number;
  x: number;
  y: number;
  radius: number;
  type: PegType;
  hp: number;
  maxHp: number;
  hitFlash: number;
  pulsePhase: number;
  scaleKick: number;
  springScale: number;
  springVel: number;
  lit: boolean;
  alive: boolean;
  spawnAnim: number;
}

export interface PegPopEffect {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FlyingShard {
  x: number;
  y: number;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
  delay: number;
}

export interface CollectorSlot {
  index: number;
  x: number;
  width: number;
  kind: SlotKind;
  baseMultiplier: number;
  multiplier: number;
  label: string;
  color: string;
  flash: number;
  compress: number;
}

export interface OrbitalShield {
  angle: number;
  orbitRadius: number;
  radius: number;
  hitFlash: number;
}

export interface BossState {
  wave: number;
  name: string;
  archetype: BossArchetype;
  abilityLabel: string;
  isElite: boolean;
  phase2Triggered: boolean;
  shape: BossShape;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  turnsToAttack: number;
  maxTurnsToAttack: number;
  attackDamage: number;
  accentColor: string;
  secondaryColor: string;
  rotation: number;
  hitFlash: number;
  scaleKick: number;
  enraged: boolean;
  patternLabel: string;
  orbitalShields: OrbitalShield[];
  slotShiftTimer: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'shard' | 'diamond';
  drag: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export interface LightningBolt {
  points: Vec2[];
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

export interface FloatingNumber {
  x: number;
  y: number;
  vy: number;
  text: string;
  baseText?: string;
  stackCount: number;
  lastStackTime: number;
  popBump: number;
  subtext?: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  isCrit: boolean;
}

export interface TrajectoryResult {
  points: Vec2[];
  impactPoint: Vec2 | null;
}

export interface RunSummary {
  waveReached: number;
  bestTurnDamage: number;
  bestSingleHit: number;
  totalDamage: number;
  shardsEarned: number;
  isNewBestWave: boolean;
  isNewBestDamage: boolean;
  relics: Array<{ def: RelicDef; count: number }>;
}

export interface HudSnapshot {
  phase: GamePhase;
  wave: number;
  hp: number;
  maxHp: number;
  tempShield: number;
  ballsQueued: number;
  ballsActive: number;
  ballsPerTurn: number;
  turnDamage: number;
  liveTurnCharge: number;
  turnCombo: number;
  turnMultiplier: number;
  speedMultiplier: 1 | 2 | 3;
  muted: boolean;
  hasFiredFirstShot: boolean;
  overdriveCharge: number; // 0..100
  overdriveActive: boolean;
  runShardsEarned: number;
  shardCounterPulse: number;
  freeRerollsLeft: number;
  draftVersion: number;
  activeTheme: ThemeDef;
  boss: {
    name: string;
    abilityLabel: string;
    isElite: boolean;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
    turnsToAttack: number;
    maxTurnsToAttack: number;
    accentColor: string;
    patternLabel: string;
  };
  relics: Array<{ def: RelicDef; count: number; flashing: boolean }>;
  relicDraft: RelicDef[];
  save: PersistentSave;
  runSummary: RunSummary | null;
  energyPenalty: number;
  bannerText: string | null;
  bannerColor: string;
  bannerFading: boolean;
}
