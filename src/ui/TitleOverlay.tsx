import { formatNumber } from '../game/constants';
import type { PersistentSave } from '../game/types';
import { ShardIcon } from './Icons';

interface TitleOverlayProps {
  save: PersistentSave;
  onPlay: () => void;
  onOpenUpgrades: () => void;
}

export function TitleOverlay({ save, onPlay, onOpenUpgrades }: TitleOverlayProps) {
  return (
    <div className="arcade-overlay arcade-overlay--title">
      <div className="title-card">
        <div className="title-emblem" aria-hidden="true">
          <span className="title-ring" />
          <span className="title-core" />
        </div>

        <h1 className="neon-logo">
          NEON<span>DROP</span>
        </h1>
        <p className="neon-subtitle">ROGUELIKE DE FÍSICA ARCADE</p>

        <div className="stats-strip">
          <div className="stat-cell">
            <span className="stat-label">OLEADA</span>
            <strong className="stat-val stat-val--cyan">
              {save.bestWave > 0 ? `W${save.bestWave}` : '—'}
            </strong>
          </div>
          <div className="stat-cell">
            <span className="stat-label">MÁX TURNO</span>
            <strong className="stat-val stat-val--gold">
              {save.bestTurnDamage > 0 ? formatNumber(save.bestTurnDamage) : '—'}
            </strong>
          </div>
          <div className="stat-cell">
            <span className="stat-label">FRAGMENTOS</span>
            <strong className="stat-val stat-val--shard">
              <ShardIcon size={13} /> {save.neonShards}
            </strong>
          </div>
        </div>

        <div className="title-actions">
          <button
            id="btn-play"
            type="button"
            className="arcade-cta arcade-cta--primary"
            onClick={onPlay}
          >
            INICIAR PARTIDA
          </button>

          <button
            id="btn-upgrades"
            type="button"
            className="arcade-cta arcade-cta--secondary"
            onClick={onOpenUpgrades}
          >
            <span>MEJORAS</span>
            <span className="cta-badge">
              <ShardIcon size={12} /> {save.neonShards}
            </span>
          </button>
        </div>

        <div className="peg-legend" aria-label="Tipos de clavijas">
          <span className="legend-item">
            <i className="dot dot--orange" /> Bomba
          </span>
          <span className="legend-item">
            <i className="dot dot--green" /> Portal x2
          </span>
          <span className="legend-item">
            <i className="dot dot--violet" /> Rayo
          </span>
          <span className="legend-item">
            <i className="dot dot--red" /> Corrupta
          </span>
        </div>

        <p className="control-hint">ARRASTRA EN CUALQUIER ZONA Y SUELTA PARA DISPARAR</p>
      </div>
    </div>
  );
}
