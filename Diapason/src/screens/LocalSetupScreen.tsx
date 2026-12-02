import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { DEFAULT_SETTINGS, MAX_NAME_LENGTH, MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from '../../shared/constants.ts';
import { sanitizeSettings } from '../../shared/engine.ts';
import type { Settings } from '../../shared/types.ts';
import { Avatar } from '../components/Avatar.tsx';
import { Button } from '../components/Button.tsx';
import { SettingsForm } from '../components/SettingsForm.tsx';
import { toast } from '../components/Toast.tsx';
import { KEYS, local } from '../lib/storage.ts';
import { ScreenHeader } from './ScreenHeader.tsx';

interface LocalSetupProps {
  onBack: () => void;
  onStart: (names: string[], settings: Settings) => void;
}

interface SavedSetup {
  names: string[];
  settings: Settings;
}

export function LocalSetupScreen({ onBack, onStart }: LocalSetupProps) {
  const saved = local.get<SavedSetup>(KEYS.lastLocalPlayers);
  const [names, setNames] = useState<string[]>(saved?.names?.length ? saved.names : ['', '', '']);
  const [settings, setSettings] = useState<Settings>(saved?.settings ?? DEFAULT_SETTINGS);

  const filled = names.map((n) => n.trim()).filter(Boolean);
  const duplicates = new Set(filled.map((n) => n.toLowerCase())).size !== filled.length;

  const update = (i: number, value: string) => setNames((prev) => prev.map((n, j) => (j === i ? value : n)));
  const add = () => names.length < MAX_PLAYERS && setNames((prev) => [...prev, '']);
  const remove = (i: number) => setNames((prev) => (prev.length > MIN_PLAYERS ? prev.filter((_, j) => j !== i) : prev));

  const start = () => {
    if (filled.length < MIN_PLAYERS) return toast(`Il faut au moins ${MIN_PLAYERS} joueurs.`, 'error');
    if (duplicates) return toast('Deux joueurs ont le même nom.', 'error');
    local.set(KEYS.lastLocalPlayers, { names: filled, settings });
    onStart(filled, settings);
  };

  return (
    <div className="screen narrow">
      <ScreenHeader title="Partie sur cet écran" onBack={onBack} />
      <div className="setup-grid">
        <section className="card setup-card">
          <h3>Joueurs</h3>
          <ul className="player-inputs">
            <AnimatePresence initial={false}>
              {names.map((name, i) => (
                <motion.li
                  key={i}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <Avatar player={{ name: name || String(i + 1), color: PLAYER_COLORS[i % PLAYER_COLORS.length]! }} />
                  <input
                    className="input"
                    value={name}
                    maxLength={MAX_NAME_LENGTH}
                    placeholder={`Joueur ${i + 1}`}
                    onChange={(e) => update(i, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (i === names.length - 1 && names.length < MAX_PLAYERS) add();
                        else start();
                      }
                    }}
                    autoFocus={i === 0 && !name}
                  />
                  <button
                    className="icon-btn"
                    onClick={() => remove(i)}
                    disabled={names.length <= MIN_PLAYERS}
                    aria-label={`Retirer le joueur ${i + 1}`}
                  >
                    ✕
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <Button variant="secondary" onClick={add} disabled={names.length >= MAX_PLAYERS} block>
            + Ajouter un joueur
          </Button>
        </section>

        <section className="card setup-card">
          <h3>Réglages</h3>
          <SettingsForm
            settings={settings}
            playerCount={filled.length}
            onChange={(patch) => setSettings((s) => sanitizeSettings(s, patch))}
          />
        </section>
      </div>

      <div className="sticky-actions">
        <Button size="lg" onClick={start} disabled={filled.length < MIN_PLAYERS}>
          Lancer la partie · {filled.length} joueur{filled.length > 1 ? 's' : ''}
        </Button>
      </div>
    </div>
  );
}
