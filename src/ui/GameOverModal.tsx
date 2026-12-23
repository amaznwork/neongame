import { useEffect, useState } from 'react';
import { formatNumber } from '../game/constants';
import type { PersistentSave, RunSummary } from '../game/types';
import { RelicIcon, ShardIcon } from './Icons';

interface GameOverModalProps {
  summary: RunSummary;
  save: PersistentSave;
  onRetry: () => void;
  onOpenUpgrades: () => void;
  onTitle: () => void;
}

export function GameOverModal({
  summary,
  save,
  onRetry,
  onOpenUpgrades,
  onTitle,
}: GameOverModalProps) {
  const [shownShards, setShownShards] = useState(0);

  // Smooth animated count-up for Neon Shards earned
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const duration = 760;
    const target = summary.shardsEarned;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShownShards(Math.round(target * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [summary.shardsEarned]);

  return (
    <div className="arcade-overlay arcade-overlay--modal">
      <div className="modal-panel modal-panel--gameover">
        <span className="modal-kicker modal-kicker--danger">SEÑAL INTERRUMPIDA</span>
        <h2 className="modal-title modal-title--danger">RESUMEN DE PARTIDA</h2>

        <div className="summary-grid">
          <div className="summary-box">
            <span className="stat-label">OLEADA</span>
            <strong className="stat-val stat-val--cyan">W{summary.waveReached}</strong>
            {summary.isNewBestWave && <em className="record-badge">¡RÉCORD!</em>}
          </div>
          <div className="summary-box">
            <span className="stat-label">MEJOR GOLPE</span>
            <strong className="stat-val stat-val--gold">
              {formatNumber(summary.bestSingleHit)}
            </strong>
          </div>
          <div className="summary-box">
            <span className="stat-label">MÁX TURNO</span>
            <strong className="stat-val">{formatNumber(summary.bestTurnDamage)}</strong>
            {summary.isNewBestDamage && <em className="record-badge">¡RÉCORD!</em>}
          </div>
          <div className="summary-box summary-box--shards">
            <span className="stat-label">FRAGMENTOS</span>
            <strong className="stat-val stat-val--shard">
              <ShardIcon size={14} /> +{shownShards}
            </strong>
            <em className="sub-balance">BANCO: {save.neonShards}</em>
          </div>
        </div>

        <div className="summary-relics">
          <span className="summary-relics-label">
            RELIQUIAS CONSEGUIDAS ({summary.relics.length})
          </span>
          {summary.relics.length > 0 ? (
            <div className="summary-relics-row">
              {summary.relics.map(({ def, count }) => (
                <span
                  key={def.id}
                  className="summary-relic-pip"
                  style={{ borderColor: `${def.accent}99` }}
                  title={`${def.name}: ${def.desc}`}
                >
                  <RelicIcon id={def.id} size={16} color={def.accent} />
                  {count > 1 && <em className="summary-relic-count">×{count}</em>}
                </span>
              ))}
            </div>
          ) : (
            <span className="summary-relics-empty">Sin reliquias en este intento</span>
          )}
        </div>

        <div className="gameover-actions">
          <button
            id="btn-retry"
            type="button"
            className="arcade-cta arcade-cta--primary arcade-cta--pulse"
            onClick={onRetry}
          >
            OTRA PARTIDA
          </button>

          <button
            id="btn-gameover-upgrades"
            type="button"
            className="arcade-cta arcade-cta--secondary"
            onClick={onOpenUpgrades}
          >
            <span>MEJORAS & TEMAS</span>
            <span className="cta-badge">
              <ShardIcon size={12} /> {save.neonShards}
            </span>
          </button>

          <button
            id="btn-menu"
            type="button"
            className="text-link-btn"
            onClick={onTitle}
          >
            MENÚ PRINCIPAL
          </button>
        </div>
      </div>
    </div>
  );
}
