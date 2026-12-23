import type { PersistentSave, UpgradeDef, UpgradeId } from './types';

const STORAGE_KEY = 'neondrop_save_v1';

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    id: 'baseBalls',
    name: 'SALVA BASE',
    shortDesc: '+1 bola inicial en cada lanzamiento.',
    maxLevel: 5,
    baseCost: 25,
    costStep: 30,
    icon: 'baseBalls',
    formatBonus: (lv) => `${3 + lv} BOLAS`,
  },
  {
    id: 'baseDamage',
    name: 'NÚCLEO DE POTENCIA',
    shortDesc: '+20% de daño base por cada rebote.',
    maxLevel: 8,
    baseCost: 20,
    costStep: 25,
    icon: 'baseDamage',
    formatBonus: (lv) => `+${lv * 20}% DAÑO`,
  },
  {
    id: 'maxHp',
    name: 'BLINDAJE ARCADE',
    shortDesc: '+1 escudo/corazón de vida máxima.',
    maxLevel: 3,
    baseCost: 45,
    costStep: 55,
    icon: 'maxHp',
    formatBonus: (lv) => `${3 + lv} VIDAS`,
  },
  {
    id: 'specialChance',
    name: 'SOBRECARGA DEL TABLERO',
    shortDesc: '+7% probabilidad de bombas, portales x2 y rayos.',
    maxLevel: 5,
    baseCost: 30,
    costStep: 35,
    icon: 'specialChance',
    formatBonus: (lv) => `+${lv * 7}% ESP.`,
  },
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return Math.round(def.baseCost + currentLevel * def.costStep * (1 + currentLevel * 0.22));
}

export function createDefaultSave(): PersistentSave {
  return {
    bestWave: 0,
    bestTurnDamage: 0,
    neonShards: 0,
    totalRuns: 0,
    upgrades: {
      baseBalls: 0,
      baseDamage: 0,
      maxHp: 0,
      specialChance: 0,
    },
  };
}

export function loadSave(): PersistentSave {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<PersistentSave>;
    const def = createDefaultSave();
    return {
      bestWave: typeof parsed.bestWave === 'number' ? Math.max(0, parsed.bestWave) : 0,
      bestTurnDamage: typeof parsed.bestTurnDamage === 'number' ? Math.max(0, parsed.bestTurnDamage) : 0,
      neonShards: typeof parsed.neonShards === 'number' ? Math.max(0, Math.floor(parsed.neonShards)) : 0,
      totalRuns: typeof parsed.totalRuns === 'number' ? Math.max(0, parsed.totalRuns) : 0,
      upgrades: {
        baseBalls: clampInt(parsed.upgrades?.baseBalls, 0, 5, def.upgrades.baseBalls),
        baseDamage: clampInt(parsed.upgrades?.baseDamage, 0, 8, def.upgrades.baseDamage),
        maxHp: clampInt(parsed.upgrades?.maxHp, 0, 3, def.upgrades.maxHp),
        specialChance: clampInt(parsed.upgrades?.specialChance, 0, 5, def.upgrades.specialChance),
      },
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: PersistentSave): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // ignore quota errors
  }
}

export function buyUpgrade(save: PersistentSave, id: UpgradeId): { nextSave: PersistentSave; bought: boolean } {
  const def = UPGRADE_DEFS.find((u) => u.id === id);
  if (!def) return { nextSave: save, bought: false };
  const lv = save.upgrades[id];
  if (lv >= def.maxLevel) return { nextSave: save, bought: false };
  const cost = getUpgradeCost(def, lv);
  if (save.neonShards < cost) return { nextSave: save, bought: false };

  const nextSave: PersistentSave = {
    ...save,
    neonShards: save.neonShards - cost,
    upgrades: {
      ...save.upgrades,
      [id]: lv + 1,
    },
  };
  persistSave(nextSave);
  return { nextSave, bought: true };
}

export function calculateShardsEarned(waveReached: number, bestTurnDamage: number, totalDamage: number): number {
  const wavePart = Math.max(1, waveReached) * 14 + Math.max(0, waveReached - 1) * 8;
  const dmgPart = Math.floor(Math.sqrt(Math.max(0, totalDamage)) * 0.22);
  const peakPart = Math.floor(Math.log10(Math.max(10, bestTurnDamage)) * 4);
  return Math.max(12, wavePart + dmgPart + peakPart);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
}
