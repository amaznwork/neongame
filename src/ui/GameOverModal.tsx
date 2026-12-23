import { formatNumber } from '../game/constants';
import type { PersistentSave, RunSummary } from '../game/types';
import { ShardIcon } from './Icons';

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
  return (
    <div className="arcade-overlay arcade-overlay--modal">
      <div className="modal-panel modal-panel--gameover">
        <span className="modal-kicker modal-kicker--danger">SEÑAL INTERRUMPIDA</span>
        <h2 className="modal-title modal-title--danger">NÚCLEO CAÍDO</h2>

        <div className="summary-grid">
          <div className="summary-box">
            <span className="stat-label">OLEADA</span>
            <strong className="stat-val stat-val--cyan">W{summary.waveReached}</strong>
            {summary.isNewBestWave && <em className="record-badge">¡RÉCORD!</em>}
          </div>
          <div className="summary-box">
            <span className="stat-label">MÁX TURNO</span>
            <strong className="stat-val stat-val--gold">
              {formatNumber(summary.bestTurnDamage)}
            </strong>
            {summary.isNewBestDamage && <em className="record-badge">¡RÉCORD!</em>}
          </div>
          <div className="summary-box">
            <span className="stat-label">DAÑO TOTAL</span>
            <strong className="stat-val">{formatNumber(summary.totalDamage)}</strong>
          </div>
          <div className="summary-box summary-box--shards">
            <span className="stat-label">GANADOS</span>
            <strong className="stat-val stat-val--shard">
              <ShardIcon size={14} /> +{summary.shardsEarned}
            </strong>
            <em className="sub-balance">TOTAL: {save.neonShards}</em>
          </div>
        </div>

        <div className="gameover-actions">
          <button
            id="btn-retry"
            type="button"
            className="arcade-cta arcade-cta--primary"
            onClick={onRetry}
          >
            REINTENTAR
          </button>

          <button
            id="btn-gameover-upgrades"
            type="button"
            className="arcade-cta arcade-cta--secondary"
            onClick={onOpenUpgrades}
          >
            <span>MEJORAS</span>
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
