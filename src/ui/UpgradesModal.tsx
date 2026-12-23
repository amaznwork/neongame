import { UPGRADE_DEFS, getUpgradeCost } from '../game/Storage';
import type { PersistentSave, UpgradeId } from '../game/types';
import { ShardIcon, UpgradeIcon } from './Icons';

interface UpgradesModalProps {
  save: PersistentSave;
  onBuy: (id: UpgradeId) => void;
  onClose: () => void;
}

const ACCENT_BY_ID: Record<UpgradeId, string> = {
  baseBalls: '#00f5ff',
  baseDamage: '#ffe600',
  maxHp: '#ff2a85',
  specialChance: '#00ff88',
};

export function UpgradesModal({ save, onBuy, onClose }: UpgradesModalProps) {
  return (
    <div className="arcade-overlay arcade-overlay--modal">
      <div className="modal-panel">
        <div className="modal-head">
          <div>
            <span className="modal-kicker">NÚCLEO PERMANENTE</span>
            <h2 className="modal-title">MEJORAS</h2>
          </div>
          <div className="shard-pill">
            <ShardIcon size={15} />
            <span>{save.neonShards}</span>
          </div>
        </div>

        <div className="upgrade-list">
          {UPGRADE_DEFS.map((def) => {
            const level = save.upgrades[def.id];
            const isMax = level >= def.maxLevel;
            const cost = getUpgradeCost(def, level);
            const canAfford = !isMax && save.neonShards >= cost;
            const accent = ACCENT_BY_ID[def.id];

            return (
              <div key={def.id} className="upgrade-row">
                <div className="upgrade-icon" style={{ borderColor: `${accent}66` }}>
                  <UpgradeIcon id={def.id} size={20} color={accent} />
                </div>

                <div className="upgrade-info">
                  <div className="upgrade-name-line">
                    <strong>{def.name}</strong>
                    <span className="upgrade-bonus" style={{ color: accent }}>
                      {def.formatBonus(level)}
                    </span>
                  </div>
                  <p className="upgrade-desc">{def.shortDesc}</p>
                  <div className="level-pips">
                    {Array.from({ length: def.maxLevel }).map((_, i) => (
                      <span
                        key={i}
                        className={`level-pip ${i < level ? 'level-pip--on' : ''}`}
                        style={i < level ? { backgroundColor: accent, boxShadow: `0 0 6px ${accent}` } : undefined}
                      />
                    ))}
                  </div>
                </div>

                <button
                  id={`btn-upg-${def.id}`}
                  type="button"
                  disabled={!canAfford}
                  className={`upgrade-buy-btn ${canAfford ? 'upgrade-buy-btn--ready' : ''}`}
                  onClick={() => onBuy(def.id)}
                >
                  {isMax ? (
                    'MÁX'
                  ) : (
                    <>
                      <ShardIcon size={11} color={canAfford ? '#07070d' : '#00f5ff'} />
                      <span>{cost}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <button
          id="btn-close-upgrades"
          type="button"
          className="arcade-cta arcade-cta--secondary"
          onClick={onClose}
        >
          VOLVER
        </button>
      </div>
    </div>
  );
}
