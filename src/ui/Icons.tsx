import type { RelicId, UpgradeId } from '../game/types';

interface IconProps {
  size?: number;
  color?: string;
  className?: string;
}

export function HeartShieldIcon({
  size = 16,
  color = '#ff2a85',
  filled = true,
}: IconProps & { filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 21L4.5 14.5C2.8 13 2.5 10.4 3.8 8.5C5.2 6.5 8 6.3 9.8 7.9L12 9.9L14.2 7.9C16 6.3 18.8 6.5 20.2 8.5C21.5 10.4 21.2 13 19.5 14.5L12 21Z"
        fill={filled ? color : 'transparent'}
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TempShieldIcon({ size = 16, color = '#38bdf8' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3L19 6V12C19 16.5 15.8 19.8 12 21C8.2 19.8 5 16.5 5 12V6L12 3Z"
        fill="rgba(56, 189, 248, 0.25)"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShardIcon({ size = 16, color = '#00f5ff' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon
        points="12,2 20,12 12,22 4,12"
        fill="rgba(0, 245, 255, 0.22)"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon points="12,7 15.5,12 12,17 8.5,12" fill={color} />
    </svg>
  );
}

export function SoundIcon({ size = 16, muted = false }: { size?: number; muted: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 9.5H8L13 5V19L8 14.5H4V9.5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {muted ? (
        <>
          <line x1="16.5" y1="9" x2="21" y2="15" stroke="#ff2a85" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="21" y1="9" x2="16.5" y2="15" stroke="#ff2a85" strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M16.5 9C17.8 10.3 17.8 13.7 16.5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M19.2 6.5C21.6 9 21.6 15 19.2 17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function UpgradeIcon({ id, size = 22, color = '#00f5ff' }: { id: UpgradeId; size?: number; color?: string }) {
  switch (id) {
    case 'baseBalls':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="8" cy="15" r="4" stroke={color} strokeWidth="2" fill="rgba(0,245,255,0.2)" />
          <circle cx="16" cy="15" r="4" stroke={color} strokeWidth="2" fill="rgba(0,245,255,0.2)" />
          <circle cx="12" cy="8" r="4" stroke="#ffffff" strokeWidth="2" fill={color} />
        </svg>
      );
    case 'baseDamage':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" stroke={color} strokeWidth="2" fill="rgba(255,230,0,0.18)" />
          <circle cx="12" cy="12" r="2.5" fill="#ffffff" />
        </svg>
      );
    case 'maxHp':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L19.5 6.5V12.5C19.5 16.8 16.2 20 12 21.2C7.8 20 4.5 16.8 4.5 12.5V6.5L12 3Z" stroke={color} strokeWidth="2" fill="rgba(255,42,133,0.2)" />
          <path d="M12 8.5V15.5M8.5 12H15.5" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'specialChance':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <polygon points="12,3 21,12 12,21 3,12" stroke={color} strokeWidth="2" fill="rgba(0,255,136,0.16)" />
          <path d="M13 7L9 13H12.5L11 17L15 11H11.5L13 7Z" fill="#ffffff" />
        </svg>
      );
  }
}

export function RelicIcon({ id, size = 24, color = '#00f5ff' }: { id: RelicId; size?: number; color?: string }) {
  switch (id) {
    case 'mitosis':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="8" cy="12" r="5" stroke={color} strokeWidth="2" />
          <circle cx="16" cy="12" r="5" stroke={color} strokeWidth="2" />
          <circle cx="8" cy="12" r="1.8" fill="#fff" />
          <circle cx="16" cy="12" r="1.8" fill="#fff" />
        </svg>
      );
    case 'chain_lightning':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M14 2L5 13H12L10 22L19 11H12L14 2Z" stroke={color} strokeWidth="2" strokeLinejoin="round" fill="rgba(180,76,255,0.22)" />
        </svg>
      );
    case 'double_bomb':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <polygon points="12,2 18,5 21,11 18,17 12,20 6,17 3,11 6,5" stroke={color} strokeWidth="2" fill="rgba(255,107,0,0.2)" />
          <polygon points="12,7 15.5,11 12,15 8.5,11" fill="#ffe600" />
        </svg>
      );
    case 'stacking_crit':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8" stroke={color} strokeWidth="1.8" />
          <path d="M12 2V7M12 17V22M2 12H7M17 12H22" stroke={color} strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2.5" fill="#fff" />
        </svg>
      );
    case 'extra_balls':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="7" cy="16" r="3.5" stroke={color} strokeWidth="2" />
          <circle cx="17" cy="16" r="3.5" stroke={color} strokeWidth="2" />
          <circle cx="12" cy="8" r="3.5" fill={color} />
        </svg>
      );
    case 'boosted_x2':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="3" stroke={color} strokeWidth="2" fill="rgba(255,42,133,0.18)" />
          <path d="M7 15L11 9M11 15L7 9M14 9H17.5L15 12H17.5V15H14" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'center_magnet':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 4V12C6 15.3 8.7 18 12 18C15.3 18 18 15.3 18 12V4" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M4.5 7H7.5M16.5 7H19.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'heavy_titan':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8" stroke={color} strokeWidth="2.4" fill="rgba(255,107,0,0.25)" />
          <circle cx="12" cy="12" r="4" stroke="#ffe600" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="1.5" fill="#fff" />
        </svg>
      );
    case 'boss_aegis':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L19 6.5V12.5C19 16.7 15.8 19.9 12 21C8.2 19.9 5 16.7 5 12.5V6.5L12 3Z" stroke={color} strokeWidth="2" fill="rgba(56,189,248,0.2)" />
          <polygon points="12,8 15,12 12,16 9,12" fill="#fff" />
        </svg>
      );
    case 'ghost_orbs':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="7" stroke={color} strokeWidth="2" strokeDasharray="3 3" />
          <circle cx="12" cy="12" r="3" fill={color} />
        </svg>
      );
    case 'pentatonic_resonance':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 17V13M8 17V10M12 17V6M16 17V9M20 17V12" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'turbo_rebound':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 15L12 9L18 15" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 20L12 16L16 20" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="6" y1="5" x2="18" y2="5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'neon_purifier':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <polygon points="12,2 14.5,9.5 22,12 14.5,14.5 12,22 9.5,14.5 2,12 9.5,9.5" stroke={color} strokeWidth="2" fill="rgba(255,30,77,0.22)" />
        </svg>
      );
    case 'supernova_catalyst':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill={color} />
          <path d="M12 2V5M12 19V22M2 12H5M19 12H22M4.9 4.9L7.2 7.2M16.8 16.8L19.1 19.1M19.1 4.9L16.8 7.2M7.2 16.8L4.9 19.1" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}
