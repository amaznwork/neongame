import type { RelicDef, RelicId } from '../game/types';
import { RelicIcon, ShardIcon } from './Icons';

interface RelicDraftModalProps {
  waveCleared: number;
  draft: RelicDef[];
  draftVersion: number;
  owned: Array<{ def: RelicDef; count: number }>;
  freeRerollsLeft: number;
  shards: number;
  onSelect: (id: RelicId) => void;
  onReroll: () => void;
}

export function RelicDraftModal({
  waveCleared,
  draft,
  draftVersion,
  owned,
  freeRerollsLeft,
  shards,
  onSelect,
  onReroll,
}: RelicDraftModalProps) {
  const countMap = new Map(owned.map((item) => [item.def.id, item.count]));
  const canReroll = freeRerollsLeft > 0 || shards >= 10;

  return (
    <div className="arcade-overlay arcade-overlay--modal">
      <div className="modal-panel modal-panel--draft">
        <div className="draft-head">
          <span className="modal-kicker">OLEADA {waveCleared} SUPERADA</span>
          <h2 className="modal-title">ELIGE 1 RELIQUIA</h2>
          <p className="draft-sub">Combina sinergias para desatar combos rotos</p>
        </div>

        <div className="relic-cards" key={draftVersion}>
          {draft.map((relic, idx) => {
            const currentCount = countMap.get(relic.id) ?? 0;
            const isHolo = relic.rarity === 'ÉPICA' || relic.rarity === 'MÍTICA';

            return (
              <button
                key={`${draftVersion}-${relic.id}-${idx}`}
                id={`btn-relic-${idx}`}
                type="button"
                className={`relic-card relic-card--stagger ${isHolo ? 'relic-card--holo' : ''} ${relic.rarity === 'MÍTICA' ? 'relic-card--mythic' : ''}`}
                style={{
                  animationDelay: `${idx * 80}ms`,
                  borderColor: `${relic.accent}aa`,
                  boxShadow: `inset 0 0 24px ${relic.accent}1f`,
                }}
                onClick={() => onSelect(relic.id)}
              >
                <div className="relic-card-icon" style={{ borderColor: `${relic.accent}99` }}>
                  <RelicIcon id={relic.id} size={26} color={relic.accent} />
                </div>

                <div className="relic-card-body">
                  <div className="relic-card-top">
                    <div className="relic-meta-left">
                      <span className="relic-rarity" style={{ color: relic.accent }}>
                        {relic.rarity}
                      </span>
                      <span
                        className="relic-synergy-tag"
                        style={{
                          color: relic.accent,
                          borderColor: `${relic.accent}66`,
                          background: `${relic.accent}18`,
                        }}
                      >
                        [{relic.tag}]
                      </span>
                    </div>
                    {currentCount > 0 && (
                      <span className="relic-stack-tag">×{currentCount}</span>
                    )}
                  </div>
                  <strong className="relic-card-name">{relic.name}</strong>
                  <p className="relic-card-desc">{relic.desc}</p>
                </div>

                <span className="relic-card-arrow" style={{ color: relic.accent }}>
                  ▸
                </span>
              </button>
            );
          })}
        </div>

        <button
          id="btn-reroll"
          type="button"
          disabled={!canReroll}
          className={`reroll-btn ${canReroll ? 'reroll-btn--ready' : ''}`}
          onClick={onReroll}
        >
          <span className="reroll-glyph" aria-hidden="true">↻</span>
          <span>CAMBIAR (REROLL)</span>
          {freeRerollsLeft > 0 ? (
            <span className="reroll-cost reroll-cost--free">GRATIS · {freeRerollsLeft}</span>
          ) : (
            <span className="reroll-cost">
              <ShardIcon size={11} /> 10
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
