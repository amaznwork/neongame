import { useState } from 'react';
import { UPGRADE_DEFS, getUpgradeCost } from '../game/Storage';
import { THEME_CATALOG } from '../game/Themes';
import type { PersistentSave, ThemeId, UpgradeId } from '../game/types';
import { ShardIcon, UpgradeIcon } from './Icons';

interface UpgradesModalProps {
  save: PersistentSave;
  onBuy: (id: UpgradeId) => void;
  onSelectTheme: (id: ThemeId) => void;
  onClose: () => void;
}

const ACCENT_BY_ID: Record<UpgradeId, string> = {
  baseBalls: '#00f5ff',
  baseDamage: '#ffe600',
  maxHp: '#ff2a85',
  specialChance: '#00ff88',
};

export function UpgradesModal({
  save,
  onBuy,
  onSelectTheme,
  onClose,
}: UpgradesModalProps) {
  const [tab, setTab] = useState<'upgrades' | 'themes'>('upgrades');

  return (
    <div className="arcade-overlay arcade-overlay--modal">
      <div className="modal-panel">
        <div className="modal-head">
          <div>
            <span className="modal-kicker">NÚCLEO PERMANENTE</span>
            <h2 className="modal-title">{tab === 'upgrades' ? 'MEJORAS' : 'TEMAS'}</h2>
          </div>
          <div className="shard-pill">
            <ShardIcon size={15} />
            <span>{save.neonShards}</span>
          </div>
        </div>

        <div className="modal-tabs" role="tablist" aria-label="Secciones">
          <button
            id="tab-upgrades"
            type="button"
            role="tab"
            aria-selected={tab === 'upgrades'}
            className={`modal-tab ${tab === 'upgrades' ? 'modal-tab--active' : ''}`}
            onClick={() => setTab('upgrades')}
          >
            MEJORAS
          </button>
          <button
            id="tab-themes"
            type="button"
            role="tab"
            aria-selected={tab === 'themes'}
            className={`modal-tab ${tab === 'themes' ? 'modal-tab--active' : ''}`}
            onClick={() => setTab('themes')}
          >
            TEMAS ({save.unlockedThemes.length}/{THEME_CATALOG.length})
          </button>
        </div>

        {tab === 'upgrades' ? (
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
                          style={
                            i < level
                              ? { backgroundColor: accent, boxShadow: `0 0 6px ${accent}` }
                              : undefined
                          }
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
        ) : (
          <div className="theme-list">
            {THEME_CATALOG.map((theme) => {
              const unlocked =
                save.unlockedThemes.includes(theme.id) ||
                (theme.unlockWave > 0 && save.bestWave >= theme.unlockWave) ||
                theme.unlockCost === 0;
              const active = save.activeTheme === theme.id;
              const canBuy = !unlocked && save.neonShards >= theme.unlockCost;
              const clickable = unlocked ? !active : canBuy;

              return (
                <div
                  key={theme.id}
                  className={`theme-row ${active ? 'theme-row--active' : ''}`}
                  style={
                    active
                      ? {
                          borderColor: theme.primary,
                          boxShadow: `inset 0 0 18px ${theme.primary}22`,
                        }
                      : undefined
                  }
                >
                  <div
                    className="theme-swatch"
                    style={{
                      background: theme.swatches[0],
                      borderColor: `${theme.primary}88`,
                    }}
                    aria-hidden="true"
                  >
                    <span style={{ background: theme.swatches[1], boxShadow: `0 0 6px ${theme.swatches[1]}` }} />
                    <span style={{ background: theme.swatches[2], boxShadow: `0 0 6px ${theme.swatches[2]}` }} />
                    <span style={{ background: theme.swatches[3], boxShadow: `0 0 6px ${theme.swatches[3]}` }} />
                  </div>

                  <div className="theme-info">
                    <strong style={{ color: active ? theme.primary : '#eef4ff' }}>
                      {theme.name}
                    </strong>
                    <p className="theme-sub">{theme.subtitle}</p>
                    {!unlocked && (
                      <span className="theme-req">
                        OLEADA {theme.unlockWave} O {theme.unlockCost} ◈
                      </span>
                    )}
                  </div>

                  <button
                    id={`btn-theme-${theme.id}`}
                    type="button"
                    disabled={!clickable}
                    className={`upgrade-buy-btn ${
                      active
                        ? 'theme-btn--equipped'
                        : clickable
                          ? 'upgrade-buy-btn--ready'
                          : ''
                    }`}
                    style={
                      active
                        ? { borderColor: theme.primary, color: theme.primary }
                        : unlocked && clickable
                          ? { background: theme.primary, borderColor: theme.primary, color: '#07070d' }
                          : undefined
                    }
                    onClick={() => onSelectTheme(theme.id)}
                  >
                    {active ? (
                      'ACTIVO'
                    ) : unlocked ? (
                      'USAR'
                    ) : (
                      <>
                        <ShardIcon size={11} color={canBuy ? '#07070d' : '#00f5ff'} />
                        <span>{theme.unlockCost}</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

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
