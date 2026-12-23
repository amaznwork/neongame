import type { ThemeDef, ThemeId } from './types';

export const THEME_CATALOG: ThemeDef[] = [
  {
    id: 'cyber',
    name: 'CYBER CIAN',
    subtitle: 'Neón cian y magenta clásico',
    unlockWave: 0,
    unlockCost: 0,
    bg: '#07070d',
    grid: '#3a4b78',
    primary: '#00f5ff',
    secondary: '#ff2a85',
    highlight: '#ffe600',
    ball: '#00f5ff',
    trail: '#00f5ff',
    normalPeg: '#00f5ff',
    litPeg: '#ffe600',
    frameGlow: 'rgba(0, 245, 255, 0.14)',
    swatches: ['#07070d', '#00f5ff', '#ff2a85', '#ffe600'],
  },
  {
    id: 'vapor',
    name: 'VAPOR SUNSET',
    subtitle: 'Magenta, atardecer y violeta',
    unlockWave: 5,
    unlockCost: 40,
    bg: '#0d0614',
    grid: '#632b6f',
    primary: '#ff2e97',
    secondary: '#ff8a2b',
    highlight: '#c66bff',
    ball: '#ff70c8',
    trail: '#ff8a2b',
    normalPeg: '#ff52a8',
    litPeg: '#ffb84d',
    frameGlow: 'rgba(255, 46, 151, 0.18)',
    swatches: ['#0d0614', '#ff2e97', '#ff8a2b', '#c66bff'],
  },
  {
    id: 'matrix',
    name: 'MATRIX TÓXICO',
    subtitle: 'Verde fosforescente y lima oscuro',
    unlockWave: 8,
    unlockCost: 80,
    bg: '#040d07',
    grid: '#1c6336',
    primary: '#00ff66',
    secondary: '#b4ff00',
    highlight: '#52ffc4',
    ball: '#39ff14',
    trail: '#00ff66',
    normalPeg: '#00e65c',
    litPeg: '#ccff33',
    frameGlow: 'rgba(0, 255, 102, 0.16)',
    swatches: ['#040d07', '#00ff66', '#b4ff00', '#52ffc4'],
  },
  {
    id: 'solar',
    name: 'ORO SOLAR',
    subtitle: 'Dorado puro, plasma blanco y ámbar',
    unlockWave: 12,
    unlockCost: 150,
    bg: '#0f0a04',
    grid: '#6e4d1c',
    primary: '#ffd700',
    secondary: '#ff9500',
    highlight: '#fff3c4',
    ball: '#ffe066',
    trail: '#ff9d00',
    normalPeg: '#ffc83d',
    litPeg: '#fff4cc',
    frameGlow: 'rgba(255, 215, 0, 0.18)',
    swatches: ['#0f0a04', '#ffd700', '#ff9500', '#fff3c4'],
  },
];

export const THEME_BY_ID: Record<ThemeId, ThemeDef> = THEME_CATALOG.reduce(
  (acc, theme) => {
    acc[theme.id] = theme;
    return acc;
  },
  {} as Record<ThemeId, ThemeDef>
);

export function getThemeDef(id: ThemeId): ThemeDef {
  return THEME_BY_ID[id] ?? THEME_CATALOG[0];
}
