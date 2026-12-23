import {
  BOARD_W,
  BOSS_RADIUS,
  BOSS_X,
  BOSS_Y,
  COLORS,
  PEG_FIELD_BOTTOM,
  PEG_FIELD_TOP,
  PEG_RADIUS,
  PLAY_LEFT,
  PLAY_RIGHT,
  SLOT_COUNT,
} from './constants';
import type {
  BossArchetype,
  BossShape,
  BossState,
  CollectorSlot,
  OrbitalShield,
  Peg,
  PegType,
} from './types';

interface BossBlueprint {
  name: string;
  archetype: BossArchetype;
  abilityLabel: string;
  isElite: boolean;
  shape: BossShape;
  accent: string;
  secondary: string;
  patternLabel: string;
  turns: number;
  shieldRatio: number;
}

// 4 distinct boss archetypes rotating every 4 waves (Wave 4, 8, 12... = Élite 2-phase)
const BOSS_BLUEPRINTS: BossBlueprint[] = [
  {
    name: 'HEXA-CENTINELA',
    archetype: 'sentinel',
    abilityLabel: '2 ESCUDOS ORBITALES (+50% CARGA)',
    isElite: false,
    shape: 'hex',
    accent: COLORS.cyan,
    secondary: COLORS.magenta,
    patternLabel: 'RED DIAMANTE',
    turns: 3,
    shieldRatio: 0,
  },
  {
    name: 'PRISMA VOLTAICO',
    archetype: 'prism',
    abilityLabel: 'ELECTRIZA 3 CLAVIJAS · RANURAS MÓVILES',
    isElite: false,
    shape: 'prism',
    accent: COLORS.violet,
    secondary: COLORS.cyan,
    patternLabel: 'ANILLOS ORBITALES',
    turns: 3,
    shieldRatio: 0.22,
  },
  {
    name: 'OCTA-VÓRTICE',
    archetype: 'vortex',
    abilityLabel: 'VÓRTICE CORRUPTO · PURIFICA = -20% HP',
    isElite: false,
    shape: 'octa',
    accent: COLORS.orange,
    secondary: COLORS.red,
    patternLabel: 'EMBUDO GEMELO',
    turns: 3,
    shieldRatio: 0.28,
  },
  {
    name: 'NÚCLEO ABISAL',
    archetype: 'abyssal',
    abilityLabel: 'ÉLITE 2 FASES · <50% BOMBAS + ESCUDO',
    isElite: true,
    shape: 'singularity',
    accent: COLORS.gold,
    secondary: COLORS.magenta,
    patternLabel: 'BÓVEDA ABISAL',
    turns: 3,
    shieldRatio: 0.34,
  },
];

let nextPegId = 1;

export function createBossForWave(wave: number): BossState {
  const bp = BOSS_BLUEPRINTS[(wave - 1) % BOSS_BLUEPRINTS.length];
  const cycle = Math.floor((wave - 1) / BOSS_BLUEPRINTS.length);

  // Tuned roguelike curve: Elite bosses (every 4 waves) get +20% epic HP pool
  const eliteMult = bp.isElite ? 1.2 : 1;
  const maxHp = Math.round((580 * Math.pow(1.6, wave - 1) + (wave - 1) * 180) * eliteMult);
  const shieldRatio = Math.min(0.55, bp.shieldRatio + cycle * 0.08);
  const maxShield = shieldRatio > 0 ? Math.round(maxHp * shieldRatio) : 0;
  const turns = Math.max(2, bp.turns - (cycle >= 2 ? 1 : 0));

  const suffix = cycle > 0 ? ` MK.${cycle + 1}` : '';

  const orbitalShields: OrbitalShield[] =
    bp.archetype === 'sentinel'
      ? [
          { angle: 0, orbitRadius: BOSS_RADIUS + 16, radius: 11, hitFlash: 0 },
          { angle: Math.PI, orbitRadius: BOSS_RADIUS + 16, radius: 11, hitFlash: 0 },
        ]
      : [];

  return {
    wave,
    name: `${bp.name}${suffix}`,
    archetype: bp.archetype,
    abilityLabel: bp.abilityLabel,
    isElite: bp.isElite,
    phase2Triggered: false,
    shape: bp.shape,
    x: BOSS_X,
    y: BOSS_Y,
    radius: bp.isElite ? BOSS_RADIUS + 3 : BOSS_RADIUS,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    turnsToAttack: turns,
    maxTurnsToAttack: turns,
    attackDamage: 1,
    accentColor: bp.accent,
    secondaryColor: bp.secondary,
    rotation: 0,
    hitFlash: 0,
    scaleKick: 0,
    enraged: false,
    patternLabel: bp.patternLabel,
    orbitalShields,
    slotShiftTimer: 2.0,
  };
}

export function getSlotColor(kind: 'mult' | 'rebound', mult: number, isOverdrive = false): string {
  if (kind === 'rebound') {
    return isOverdrive ? COLORS.gold : COLORS.green;
  }
  if (mult >= 10) return COLORS.gold;
  if (mult >= 5) return isOverdrive ? COLORS.magenta : COLORS.gold;
  if (mult >= 3) return COLORS.magenta;
  if (mult === 2) return COLORS.cyan;
  return '#5c7299';
}

export function createSlotsForWave(
  wave: number,
  boostedX2Stacks: number,
  overdriveActive = false
): CollectorSlot[] {
  const playableW = PLAY_RIGHT - PLAY_LEFT;
  const slotW = playableW / SLOT_COUNT;
  const x2Val = 2 + boostedX2Stacks;
  const x5Val = 5 + boostedX2Stacks;

  const baseOrder: Array<{ kind: 'mult' | 'rebound'; mult: number }> = [
    { kind: 'mult', mult: 1 },
    { kind: 'mult', mult: x2Val },
    { kind: 'mult', mult: x5Val },
    { kind: 'rebound', mult: 1 },
    { kind: 'mult', mult: x2Val },
  ];

  const shift = wave === 1 ? 0 : (wave - 1) % SLOT_COUNT;
  const arranged = baseOrder.map((_, idx) => baseOrder[(idx + shift) % SLOT_COUNT]);

  const slots: CollectorSlot[] = arranged.map((entry, index) => {
    const x = PLAY_LEFT + index * slotW;
    return {
      index,
      x,
      width: slotW,
      kind: entry.kind,
      baseMultiplier: entry.mult,
      multiplier: entry.mult,
      label: entry.kind === 'rebound' ? 'REBOTE' : `x${entry.mult}`,
      color: getSlotColor(entry.kind, entry.mult, false),
      flash: 0,
      compress: 0,
    };
  });

  if (overdriveActive) {
    applyOverdriveToSlots(slots, true);
  }
  return slots;
}

/**
 * Overdrive upgrades all collector slots by one tier: x1->x2, x2->x5, x5->x10!
 */
export function applyOverdriveToSlots(slots: CollectorSlot[], overdriveActive: boolean): void {
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (slot.kind === 'rebound') {
      slot.multiplier = 1;
      slot.label = 'REBOTE';
      slot.color = getSlotColor('rebound', 1, overdriveActive);
      slot.flash = overdriveActive ? 1 : 0.4;
      continue;
    }

    if (overdriveActive) {
      let upgraded: number;
      if (slot.baseMultiplier <= 1) {
        upgraded = 2;
      } else if (slot.baseMultiplier < 5) {
        upgraded = 5 + (slot.baseMultiplier - 2);
      } else {
        upgraded = slot.baseMultiplier * 2;
      }
      slot.multiplier = upgraded;
      slot.label = `x${upgraded}`;
      slot.color = getSlotColor('mult', upgraded, true);
      slot.flash = 1;
    } else {
      slot.multiplier = slot.baseMultiplier;
      slot.label = `x${slot.baseMultiplier}`;
      slot.color = getSlotColor('mult', slot.baseMultiplier, false);
      slot.flash = 0.35;
    }
  }
}

/**
 * Shifts all 5 slots 1 position to the right (Prisma Voltaico mechanic).
 */
export function shiftSlotsRight(slots: CollectorSlot[]): void {
  if (slots.length < 2) return;
  const last = slots.pop()!;
  slots.unshift(last);

  const playableW = PLAY_RIGHT - PLAY_LEFT;
  const slotW = playableW / slots.length;
  for (let i = 0; i < slots.length; i++) {
    slots[i].index = i;
    slots[i].x = PLAY_LEFT + i * slotW;
    slots[i].width = slotW;
    slots[i].flash = Math.max(slots[i].flash, 0.55);
  }
}

export function generatePegBoard(
  wave: number,
  specialChanceBonus: number,
  archetype?: BossArchetype
): Peg[] {
  const layoutIndex = (wave - 1) % 6;
  const coords = generateLayoutPoints(layoutIndex);

  const bonus = Math.min(0.35, specialChanceBonus);
  const bombRate = 0.085 + bonus * 0.28;
  const dividerRate = 0.08 + bonus * 0.28;
  const electricRate = 0.095 + bonus * 0.34;
  const corruptedRate =
    archetype === 'vortex'
      ? 0.14
      : wave === 1
        ? 0.045
        : Math.min(0.16, 0.065 + (wave - 1) * 0.015);

  const pegs: Peg[] = coords.map((pt, idx) => {
    const type = rollPegType(
      idx,
      coords.length,
      pt.y,
      bombRate,
      dividerRate,
      electricRate,
      corruptedRate
    );
    return createPeg(pt.x, pt.y, type, wave);
  });

  // Guarantee tactical variety on every wave
  ensureMinimumType(pegs, 'divider', 2, (p) => p.y < 510, wave);
  ensureMinimumType(pegs, 'bomb', 2, (p) => p.y > 310 && p.y < 610, wave);
  ensureMinimumType(pegs, 'electric', 2, () => true, wave);

  const minCorrupted =
    archetype === 'vortex'
      ? 3
      : wave === 1
        ? 1
        : Math.min(4, 1 + Math.floor(wave / 2));
  ensureMinimumType(pegs, 'corrupted', minCorrupted, (p) => p.y > 300, wave);

  return pegs;
}

/**
 * Núcleo Abisal Phase 2 (<50% HP): explosive board filled with Bombs and 3-charge x2 Portals!
 */
export function generateAbyssalPhase2Board(wave: number): Peg[] {
  const layoutIndex = (wave + 1) % 6;
  const coords = generateLayoutPoints(layoutIndex);

  return coords.map((pt) => {
    const r = Math.random();
    const type: PegType =
      r < 0.44 ? 'bomb' : r < 0.80 ? 'divider' : 'electric';
    return createPeg(pt.x, pt.y, type, wave);
  });
}

function createPeg(x: number, y: number, type: PegType, wave: number): Peg {
  const maxHp =
    type === 'divider'
      ? 3
      : type === 'normal'
        ? 2
        : type === 'corrupted' && wave >= 4
          ? 2
          : 1;

  return {
    id: nextPegId++,
    x,
    y,
    radius: type === 'divider' ? PEG_RADIUS + 1.4 : PEG_RADIUS,
    type,
    hp: maxHp,
    maxHp,
    hitFlash: 0,
    pulsePhase: Math.random() * Math.PI * 2,
    scaleKick: 0,
    springScale: 1,
    springVel: 0,
    lit: false,
    alive: true,
    spawnAnim: 0,
  };
}

function ensureMinimumType(
  pegs: Peg[],
  targetType: PegType,
  minCount: number,
  predicate: (p: Peg) => boolean,
  wave: number
): void {
  let current = pegs.filter((p) => p.type === targetType).length;
  if (current >= minCount) return;
  const candidates = pegs.filter((p) => p.type === 'normal' && predicate(p));
  shuffleInPlace(candidates);
  for (const peg of candidates) {
    if (current >= minCount) break;
    peg.type = targetType;
    const maxHp =
      targetType === 'divider'
        ? 3
        : targetType === 'corrupted' && wave >= 4
          ? 2
          : 1;
    peg.hp = maxHp;
    peg.maxHp = maxHp;
    peg.radius = targetType === 'divider' ? PEG_RADIUS + 1.4 : PEG_RADIUS;
    current++;
  }
}

function rollPegType(
  idx: number,
  total: number,
  y: number,
  bombRate: number,
  dividerRate: number,
  electricRate: number,
  corruptedRate: number
): PegType {
  const topBias = y < 380 ? 1.35 : 0.85;
  const r = Math.random();
  let acc = 0;

  acc += dividerRate * topBias;
  if (r < acc) return 'divider';

  acc += bombRate;
  if (r < acc) return 'bomb';

  acc += electricRate;
  if (r < acc) return 'electric';

  if (idx > 2 && idx < total - 1) {
    acc += corruptedRate;
    if (r < acc) return 'corrupted';
  }

  return 'normal';
}

function generateLayoutPoints(layoutIndex: number): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const cx = BOARD_W / 2;
  const minX = PLAY_LEFT + 34;
  const maxX = PLAY_RIGHT - 34;
  const spanX = maxX - minX;

  switch (layoutIndex) {
    case 0: {
      const rows = 8;
      const rowStep = (PEG_FIELD_BOTTOM - PEG_FIELD_TOP) / (rows - 1);
      for (let r = 0; r < rows; r++) {
        const y = PEG_FIELD_TOP + r * rowStep;
        const cols = r % 2 === 0 ? 6 : 5;
        const inset = r % 2 === 0 ? 0 : spanX / 12;
        for (let c = 0; c < cols; c++) {
          const t = c / (cols - 1);
          const x = minX + inset + t * (spanX - inset * 2);
          pts.push({ x, y });
        }
      }
      break;
    }
    case 1: {
      const centerY = (PEG_FIELD_TOP + PEG_FIELD_BOTTOM) * 0.5;
      pts.push({ x: cx, y: centerY });
      const rings = [
        { rad: 58, count: 7 },
        { rad: 118, count: 13 },
        { rad: 176, count: 18 },
      ];
      for (const ring of rings) {
        for (let i = 0; i < ring.count; i++) {
          const a = (i / ring.count) * Math.PI * 2 + ring.rad * 0.01;
          const x = cx + Math.cos(a) * ring.rad;
          const y = centerY + Math.sin(a) * ring.rad * 1.08;
          if (x >= minX && x <= maxX && y >= PEG_FIELD_TOP && y <= PEG_FIELD_BOTTOM) {
            pts.push({ x, y });
          }
        }
      }
      break;
    }
    case 2: {
      const rows = 9;
      const rowStep = (PEG_FIELD_BOTTOM - PEG_FIELD_TOP) / (rows - 1);
      for (let r = 0; r < rows; r++) {
        const y = PEG_FIELD_TOP + r * rowStep;
        const pinch = Math.sin((r / (rows - 1)) * Math.PI) * 34;
        const cols = r % 2 === 0 ? 6 : 5;
        for (let c = 0; c < cols; c++) {
          const t = c / (cols - 1);
          let x = minX + t * spanX;
          if (x < cx) x += pinch * (1 - Math.abs(t - 0.5) * 1.1);
          else x -= pinch * (1 - Math.abs(t - 0.5) * 1.1);
          pts.push({ x, y });
        }
      }
      break;
    }
    case 3: {
      const rows = 8;
      const rowStep = (PEG_FIELD_BOTTOM - PEG_FIELD_TOP) / (rows - 1);
      for (let r = 0; r < rows; r++) {
        const cols = 6;
        for (let c = 0; c < cols; c++) {
          const t = c / (cols - 1);
          const x = minX + t * spanX;
          const vOffset = Math.abs(t - 0.5) * 44 * (r % 2 === 0 ? 1 : -1);
          const y = PEG_FIELD_TOP + 18 + r * rowStep * 0.92 + vOffset;
          if (y >= PEG_FIELD_TOP && y <= PEG_FIELD_BOTTOM) {
            pts.push({ x, y });
          }
        }
      }
      break;
    }
    case 4: {
      const rows = 9;
      const rowStep = (PEG_FIELD_BOTTOM - PEG_FIELD_TOP) / (rows - 1);
      for (let r = 0; r < rows; r++) {
        const y = PEG_FIELD_TOP + r * rowStep;
        const distMid = Math.abs(r - 4) / 4;
        const cols = distMid < 0.3 ? 4 : distMid < 0.65 ? 5 : 6;
        const pad = (1 - distMid) * 52;
        for (let c = 0; c < cols; c++) {
          const t = c / (cols - 1);
          const x = minX + pad + t * (spanX - pad * 2);
          pts.push({ x, y });
        }
      }
      break;
    }
    default: {
      const rows = 8;
      const rowStep = (PEG_FIELD_BOTTOM - PEG_FIELD_TOP) / (rows - 1);
      for (let r = 0; r < rows; r++) {
        const y = PEG_FIELD_TOP + r * rowStep;
        const cols = r % 2 === 0 ? 7 : 6;
        for (let c = 0; c < cols; c++) {
          if ((r === 3 || r === 4) && Math.abs(c - (cols - 1) / 2) < 0.8) {
            continue;
          }
          const t = c / (cols - 1);
          const x = minX + t * spanX;
          pts.push({ x, y });
        }
      }
      break;
    }
  }

  const filtered: Array<{ x: number; y: number }> = [];
  const minDistSq = 43 * 43;
  for (const p of pts) {
    const tooClose = filtered.some((o) => {
      const dx = o.x - p.x;
      const dy = o.y - p.y;
      return dx * dx + dy * dy < minDistSq;
    });
    if (!tooClose) {
      filtered.push(p);
    }
  }
  return filtered;
}

function shuffleInPlace<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}
