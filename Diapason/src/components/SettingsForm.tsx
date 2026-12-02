import { ROUNDS_PER_PLAYER_OPTIONS } from '../../shared/constants.ts';
import { CATEGORIES, themesFor } from '../../shared/themes/index.ts';
import type { CategoryId, GuessMode, Settings } from '../../shared/types.ts';

interface SettingsFormProps {
  settings: Settings;
  onChange?: (patch: Partial<Settings>) => void;
  playerCount: number;
  readOnly?: boolean;
}

const GUESS_MODES: { id: GuessMode; label: string; hint: string }[] = [
  { id: 'individual', label: 'Individuel', hint: 'Chacun place son aiguille et marque ses points.' },
  { id: 'team', label: 'En équipe', hint: 'Une aiguille commune : on débat, on partage les points.' },
];

export function SettingsForm({ settings, onChange, playerCount, readOnly }: SettingsFormProps) {
  const disabled = readOnly || !onChange;
  const toggleCategory = (id: CategoryId) => {
    const has = settings.categories.includes(id);
    if (has && settings.categories.length === 1) return;
    onChange?.({ categories: has ? settings.categories.filter((c) => c !== id) : [...settings.categories, id] });
  };
  const allSelected = settings.categories.length === CATEGORIES.length;
  const themeCount = themesFor(settings.categories).length;
  const totalRounds = settings.roundsPerPlayer * Math.max(playerCount, 0);

  return (
    <div className={`settings${disabled ? ' is-readonly' : ''}`}>
      <section className="settings-block">
        <h4>Durée</h4>
        <div className="segmented" role="radiogroup" aria-label="Manches par joueur">
          {ROUNDS_PER_PLAYER_OPTIONS.map((n) => (
            <button
              key={n}
              role="radio"
              aria-checked={settings.roundsPerPlayer === n}
              className={settings.roundsPerPlayer === n ? 'is-active' : ''}
              disabled={disabled}
              onClick={() => onChange?.({ roundsPerPlayer: n })}
            >
              {n} tour{n > 1 ? 's' : ''}
            </button>
          ))}
        </div>
        <p className="hint">
          Chaque joueur donne {settings.roundsPerPlayer} indice{settings.roundsPerPlayer > 1 ? 's' : ''}
          {playerCount >= 2 && <> · {totalRounds} manches au total</>}
        </p>
      </section>

      <section className="settings-block">
        <h4>Réponses</h4>
        <div className="segmented" role="radiogroup" aria-label="Mode de réponse">
          {GUESS_MODES.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={settings.guessMode === m.id}
              className={settings.guessMode === m.id ? 'is-active' : ''}
              disabled={disabled}
              onClick={() => onChange?.({ guessMode: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="hint">{GUESS_MODES.find((m) => m.id === settings.guessMode)?.hint}</p>
      </section>

      <section className="settings-block">
        <div className="settings-block-head">
          <h4>Thèmes</h4>
          {!disabled && (
            <button
              className="link-btn"
              onClick={() => onChange?.({ categories: allSelected ? [CATEGORIES[0]!.id] : CATEGORIES.map((c) => c.id) })}
            >
              {allSelected ? 'Désélectionner' : 'Tout sélectionner'}
            </button>
          )}
        </div>
        <div className="chips">
          {CATEGORIES.map((c) => {
            const active = settings.categories.includes(c.id);
            return (
              <button
                key={c.id}
                className={`chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                disabled={disabled}
                onClick={() => toggleCategory(c.id)}
              >
                <span>{c.emoji}</span> {c.label}
              </button>
            );
          })}
        </div>
        <p className="hint">{themeCount} thèmes dans la pioche</p>
      </section>
    </div>
  );
}
