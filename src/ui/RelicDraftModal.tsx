import type { RelicDef, RelicId } from '../game/types';
import { RelicIcon } from './Icons';

interface RelicDraftModalProps {
  waveCleared: number;
  draft: RelicDef[];
  owned: Array<{ def: RelicDef; count: number }>;
  onSelect: (id: RelicId) => void;
}

export function RelicDraftModal({
  waveCleared,
  draft,
  owned,
  onSelect,
}: RelicDraftModalProps) {
  const countMap = new Map(owned.map((item) => [item.def.id, item.count]));

  return (
    <div className="arcade-overlay arcade-overlay--modal">
      <div className="modal-panel modal-panel--draft">
        <div className="draft-head">
          <span className="modal-kicker">OLEADA {waveCleared} SUPERADA</span>
          <h2 className="modal-title">ELIGE 1 RELIQUIA</h2>
          <p className="draft-sub">Se acumulan y crean sinergias explosivas</p>
        </div>

        <div className="relic-cards">
          {draft.map((relic, idx) => {
            const currentCount = countMap.get(relic.id) ?? 0;
            return (
              <button
                key={`${relic.id}-${idx}`}
                id={`btn-relic-${idx}`}
                type="button"
                className="relic-card"
                style={{
                  borderColor: `${relic.accent}99`,
                  boxShadow: `inset 0 0 22px ${relic.accent}18`,
                }}
                onClick={() => onSelect(relic.id)}
              >
                <div className="relic-card-icon" style={{ borderColor: `${relic.accent}88` }}>
                  <RelicIcon id={relic.id} size={26} color={relic.accent} />
                </div>

                <div className="relic-card-body">
                  <div className="relic-card-top">
                    <span className="relic-rarity" style={{ color: relic.accent }}>
                      {relic.rarity}
                    </span>
                    {currentCount > 0 && (
                      <span className="relic-stack-tag">TIENES ×{currentCount}</span>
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
      </div>
    </div>
  );
}
