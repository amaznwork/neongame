import { COLORS } from './constants';
import type { RelicDef, RelicId } from './types';

export const RELIC_CATALOG: RelicDef[] = [
  {
    id: 'mitosis',
    name: 'MITOSIS CUÁNTICA',
    desc: 'Cada 5 rebotes, una bola se divide en 2 clones (o carga Supernova).',
    tag: 'CLON',
    rarity: 'ÉPICA',
    accent: COLORS.green,
  },
  {
    id: 'chain_lightning',
    name: 'RAYO EN CADENA',
    desc: 'Las clavijas eléctricas encadenan +2 arcos; 22% de rayo en clavijas normales.',
    tag: 'RAYO',
    rarity: 'RARA',
    accent: COLORS.violet,
  },
  {
    id: 'double_bomb',
    name: 'BOMBAS DOBLES',
    desc: 'Las bombas detonan doble pulso con +35% de radio y daño masivo.',
    tag: 'BOMBA',
    rarity: 'RARA',
    accent: COLORS.orange,
  },
  {
    id: 'stacking_crit',
    name: 'CRÍTICO ACUMULABLE',
    desc: 'Cada rebote suma +7% prob. crítica y +18% daño crítico a esa bola.',
    tag: 'CRÍTICO',
    rarity: 'ÉPICA',
    accent: COLORS.gold,
  },
  {
    id: 'extra_balls',
    name: 'SALVA EXPANDIDA',
    desc: '+2 bolas adicionales en cada lanzamiento del turno.',
    tag: 'SALVA',
    rarity: 'COMÚN',
    accent: COLORS.cyan,
  },
  {
    id: 'boosted_x2',
    name: 'RANURAS SOBRECARGADAS',
    desc: 'Mejora todas las ranuras x2 en +1x (x3, x4...) y potencia x5 en +1x.',
    tag: 'RANURA',
    rarity: 'RARA',
    accent: COLORS.magenta,
  },
  {
    id: 'center_magnet',
    name: 'IMÁN DE SINGULARIDAD',
    desc: 'Atrae suavemente las bolas hacia el centro y la ranura x5.',
    tag: 'CONTROL',
    rarity: 'COMÚN',
    accent: COLORS.cyan,
  },
  {
    id: 'heavy_titan',
    name: 'ESFERA TITÁN',
    desc: 'La primera bola de cada ráfaga es pesada y detona ondas de choque al rebotar.',
    tag: 'IMPACTO',
    rarity: 'ÉPICA',
    accent: COLORS.orange,
  },
  {
    id: 'boss_aegis',
    name: 'ÉGIDA DEL NÚCLEO',
    desc: 'Al vencer un jefe, recuperas +1 vida y ganas +1 escudo temporal.',
    tag: 'ESCUDO',
    rarity: 'COMÚN',
    accent: COLORS.shield,
  },
  {
    id: 'ghost_orbs',
    name: 'ORBES FANTASMA',
    desc: '25% de probabilidad de atravesar clavijas activándolas sin frenar y +30% carga.',
    tag: 'FASE',
    rarity: 'ÉPICA',
    accent: COLORS.violet,
  },
  {
    id: 'pentatonic_resonance',
    name: 'RESONANCIA ARMÓNICA',
    desc: 'Cada 10 rebotes en el turno suma +25% al multiplicador global del disparo.',
    tag: 'COMBO',
    rarity: 'RARA',
    accent: COLORS.yellow,
  },
  {
    id: 'turbo_rebound',
    name: 'CATAPULTA TURBO',
    desc: 'La ranura REBOTE duplica el daño acumulado y lanza un rayo directo al jefe.',
    tag: 'REBOTE',
    rarity: 'RARA',
    accent: COLORS.green,
  },
  {
    id: 'neon_purifier',
    name: 'PURIFICADOR NEÓN',
    desc: 'Destruir clavijas corruptas dispara un rayo crítico al jefe (+180% daño).',
    tag: 'PURGA',
    rarity: 'COMÚN',
    accent: COLORS.red,
  },
  {
    id: 'supernova_catalyst',
    name: 'CATALIZADOR SUPERNOVA',
    desc: 'Bolas con +400 carga y Orbes Supernova emiten plasma y hacen x1.8 daño láser.',
    tag: 'NOVA',
    rarity: 'MÍTICA',
    accent: COLORS.gold,
  },
];

export const RELIC_BY_ID: Record<RelicId, RelicDef> = RELIC_CATALOG.reduce(
  (acc, relic) => {
    acc[relic.id] = relic;
    return acc;
  },
  {} as Record<RelicId, RelicDef>
);

export function rollRelicDraft(
  ownedCounts: Map<RelicId, number>,
  wave: number,
  excludeIds: RelicId[] = []
): RelicDef[] {
  const excluded = new Set(excludeIds);
  const weighted: Array<{ relic: RelicDef; weight: number }> = RELIC_CATALOG.map((relic) => {
    const owned = ownedCounts.get(relic.id) ?? 0;
    let baseWeight =
      relic.rarity === 'COMÚN'
        ? 1.0
        : relic.rarity === 'RARA'
          ? 0.85
          : relic.rarity === 'ÉPICA'
            ? 0.68
            : 0.42 + Math.min(0.4, wave * 0.06);

    if (relic.id === 'center_magnet' && owned >= 2) baseWeight *= 0.25;
    if (owned >= 3) baseWeight *= 0.45;
    if (excluded.has(relic.id)) baseWeight *= 0.12;
    return { relic, weight: baseWeight };
  });

  const picked: RelicDef[] = [];
  const pool = [...weighted];

  while (picked.length < 3 && pool.length > 0) {
    const total = pool.reduce((sum, item) => sum + item.weight, 0);
    let roll = Math.random() * total;
    let chosenIdx = 0;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) {
        chosenIdx = i;
        break;
      }
    }
    picked.push(pool[chosenIdx].relic);
    pool.splice(chosenIdx, 1);
  }

  return picked;
}
