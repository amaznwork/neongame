import { formatNumber } from '../game/constants';
import type { PersistentSave, ThemeDef } from '../game/types';
import { ShardIcon } from './Icons';

interface TitleOverlayProps {
  save: PersistentSave;
  theme: ThemeDef;
  onPlay: () => void;
  onOpenUpgrades: () => void;
}

export function TitleOverlay({ save, theme, onPlay, onOpenUpgrades }: TitleOverlayProps) {
  return (
    <div className="arcade-overlay arcade-overlay--title">
      <div className="title-card">
        <div className="title-emblem" aria-hidden="true">
          <span
            className="title-ring"
            style={{
              borderColor: theme.primary,
              boxShadow: `0 0 18px ${theme.primary}77`,
            }}
          />
          <span
            className="title-core"
            style={{
              background: theme.secondary,
              boxShadow: `0 0 16px ${theme.secondary}`,
            }}
          />
        </div>

        <h1 className="neon-logo">
          NEON<span style={{ color: theme.primary }}>DROP</span>
        </h1>
        <div className="logo-accent-bar" aria-hidden="true">
          <span className="logo-accent-sweep" />
        </div>
        <p className="neon-subtitle">ROGUELIKE DE FÍSICA ARCADE</p>

        <div className="stats-strip">
          <div className="stat-cell">
            <span className="stat-label">OLEADA</span>
            <strong className="stat-val" style={{ color: theme.primary }}>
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
              <ShardIcon size={13} color={theme.primary} /> {save.neonShards}
            </strong>
          </div>
        </div>

        <div className="title-actions">
          <button
            id="btn-play"
            type="button"
            className="arcade-cta arcade-cta--primary arcade-cta--pulse"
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
            <span>MEJORAS & TEMAS</span>
            <span className="cta-badge">
              <ShardIcon size={12} color={theme.primary} /> {save.neonShards}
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

        <p className="control-hint">DESLIZA EN LA MITAD INFERIOR Y SUELTA PARA DISPARAR</p>
      </div>
    </div>
  );
}
