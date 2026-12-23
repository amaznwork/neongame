import { useState } from 'react';
import type { RelicDef } from '../game/types';
import { RelicIcon } from './Icons';

interface RelicBarProps {
  relics: Array<{ def: RelicDef; count: number; flashing: boolean }>;
}

export function RelicBar({ relics }: RelicBarProps) {
  const [open, setOpen] = useState(false);

  if (relics.length === 0) return null;

  return (
    <div className="relic-strip-wrap">
      <div className="relic-strip" aria-label="Reliquias activas">
        {relics.map(({ def, count, flashing }) => (
          <button
            key={def.id}
            type="button"
            className={`relic-pip ${flashing ? 'relic-pip--flash' : ''}`}
            style={{
              borderColor: flashing ? def.accent : `${def.accent}88`,
              boxShadow: flashing ? `0 0 14px ${def.accent}, inset 0 0 8px ${def.accent}66` : undefined,
            }}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((curr) => !curr);
            }}
            title={`${def.name}: ${def.desc}`}
          >
            <RelicIcon id={def.id} size={15} color={flashing ? '#ffffff' : def.accent} />
            {count > 1 && <span className="relic-pip-count">×{count}</span>}
          </button>
        ))}
      </div>

      {open && (
        <div
          className="relic-drawer"
          role="dialog"
          aria-label="Reliquias activas del run"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
        >
          <div className="relic-drawer-head">
            <span>RELIQUIAS ACTIVAS ({relics.length})</span>
            <span className="relic-drawer-close">✕</span>
          </div>
          <div className="relic-drawer-list">
            {relics.map(({ def, count, flashing }) => (
              <div
                key={def.id}
                className={`relic-drawer-item ${flashing ? 'relic-drawer-item--flash' : ''}`}
              >
                <span className="relic-drawer-icon" style={{ borderColor: `${def.accent}88` }}>
                  <RelicIcon id={def.id} size={14} color={def.accent} />
                </span>
                <div className="relic-drawer-text">
                  <strong style={{ color: def.accent }}>
                    {def.name} {count > 1 ? `×${count}` : ''}
                  </strong>
                  <span>{def.desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
