import { useState } from 'react';
import type { RelicDef } from '../game/types';
import { RelicIcon } from './Icons';

interface RelicBarProps {
  relics: Array<{ def: RelicDef; count: number }>;
}

export function RelicBar({ relics }: RelicBarProps) {
  const [selected, setSelected] = useState<RelicDef | null>(null);

  if (relics.length === 0) return null;

  return (
    <div className="relic-strip-wrap">
      {selected && (
        <div
          className="relic-tooltip"
          style={{ borderColor: selected.accent }}
          onClick={() => setSelected(null)}
        >
          <strong style={{ color: selected.accent }}>{selected.name}</strong>
          <span>{selected.desc}</span>
        </div>
      )}

      <div className="relic-strip" aria-label="Reliquias activas">
        {relics.map(({ def, count }) => (
          <button
            key={def.id}
            type="button"
            className="relic-pip"
            style={{ borderColor: `${def.accent}88` }}
            onClick={() => setSelected((curr) => (curr?.id === def.id ? null : def))}
            title={`${def.name}: ${def.desc}`}
          >
            <RelicIcon id={def.id} size={15} color={def.accent} />
            {count > 1 && <span className="relic-pip-count">×{count}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
