import { MAX_BALLS } from '../game/constants';
import type { HudSnapshot } from '../game/types';
import { HeartShieldIcon, ShardIcon, SoundIcon, TempShieldIcon } from './Icons';

interface TopHudProps {
  hud: HudSnapshot;
  onCycleSpeed: () => void;
  onToggleMute: () => void;
}

export function TopHud({ hud, onCycleSpeed, onToggleMute }: TopHudProps) {
  const isPlaying = hud.phase !== 'TITLE';
  const isDropping = hud.phase === 'DROPPING';
  const supernovaCapHit = hud.ballsActive >= MAX_BALLS - 2;
  const shardPulsing = hud.shardCounterPulse > 0.12;

  return (
    <header className="top-hud" aria-label="Estado de partida">
      <div className="hud-left">
        {isPlaying ? (
          <>
            <div className="hearts-row" title={`Vida: ${hud.hp}/${hud.maxHp}`}>
              {Array.from({ length: hud.maxHp }).map((_, idx) => (
                <HeartShieldIcon
                  key={idx}
                  size={15}
                  filled={idx < hud.hp}
                  color={idx < hud.hp ? '#ff2a85' : 'rgba(255,42,133,0.28)'}
                />
              ))}
              {Array.from({ length: Math.min(3, hud.tempShield) }).map((_, idx) => (
                <TempShieldIcon key={`sh-${idx}`} size={15} />
              ))}
            </div>

            {hud.runShardsEarned > 0 && (
              <span
                className={`shard-run-chip ${shardPulsing ? 'shard-run-chip--pulse' : ''}`}
                title="Fragmentos ganados en esta partida"
              >
                <ShardIcon size={11} />
                {hud.runShardsEarned}
              </span>
            )}

            {isDropping && (
              <span className={`orb-chip ${supernovaCapHit ? 'orb-chip--nova' : ''}`}>
                {supernovaCapHit ? '★ NOVA ' : ''}
                {hud.ballsActive}
              </span>
            )}
          </>
        ) : (
          <span className="hud-brand-tag">SYS // 9:16 ARCADE</span>
        )}
      </div>

      <div className="hud-right">
        {isPlaying && (
          <button
            id="btn-speed"
            type="button"
            className={`hud-btn hud-btn--speed ${isDropping ? 'hud-btn--active' : ''} ${hud.speedMultiplier > 1 ? 'hud-btn--boosted' : ''}`}
            onClick={onCycleSpeed}
            title="Velocidad de caída (1x / 2x / 3x)"
          >
            {hud.speedMultiplier}x
          </button>
        )}

        <button
          id="btn-mute"
          type="button"
          className={`hud-btn ${hud.muted ? 'hud-btn--muted' : ''}`}
          onClick={onToggleMute}
          aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
          title={hud.muted ? 'Activar sonido' : 'Silenciar'}
        >
          <SoundIcon size={15} muted={hud.muted} />
        </button>
      </div>
    </header>
  );
}
