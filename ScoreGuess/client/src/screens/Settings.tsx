import { CATEGORIES, ROUND_CHOICES, WRITING_TIME_CHOICES } from '../../../shared/constants.ts';
import type { CategoryId, RoomSettings } from '../../../shared/types.ts';

const timeLabel = (t: number) => (t === 0 ? '∞' : `${t}s`);

/** Éditeur de paramètres, partagé entre la création de salon et la salle d'attente */
export function SettingsEditor({ value, onChange, readOnly = false }: {
  value: RoomSettings;
  onChange: (patch: Partial<RoomSettings>) => void;
  readOnly?: boolean;
}) {
  const toggleCat = (id: CategoryId) => {
    const has = value.categories.includes(id);
    if (has && value.categories.length === 1) return;
    onChange({ categories: has ? value.categories.filter((c) => c !== id) : [...value.categories, id] });
  };

  return (
    <div className={`settings ${readOnly ? 'readonly' : ''}`}>
      <div className="setting">
        <span className="setting-label">Nombre de manches</span>
        <div className="segmented">
          {ROUND_CHOICES.map((n) => (
            <button key={n} type="button" disabled={readOnly} className={value.rounds === n ? 'active' : ''} onClick={() => onChange({ rounds: n })}>{n}</button>
          ))}
        </div>
      </div>
      <div className="setting">
        <span className="setting-label">Temps pour écrire</span>
        <div className="segmented">
          {WRITING_TIME_CHOICES.map((t) => (
            <button key={t} type="button" disabled={readOnly} className={value.writingTime === t ? 'active' : ''} onClick={() => onChange({ writingTime: t })}>{timeLabel(t)}</button>
          ))}
        </div>
      </div>
      <div className="setting">
        <span className="setting-label">Catégories de thèmes</span>
        <div className="chips">
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" disabled={readOnly} className={`chip ${value.categories.includes(c.id) ? 'active' : ''}`} onClick={() => toggleCat(c.id)}>
              {c.emoji} {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
