import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { MAX_NAME_LENGTH } from '../../shared/constants.ts';
import { ROOM_CODE_LENGTH, normalizeRoomCode } from '../../shared/protocol.ts';
import { Button } from '../components/Button.tsx';
import { toast } from '../components/Toast.tsx';
import type { ConnectionStatus } from '../game/controller.ts';
import { KEYS, local } from '../lib/storage.ts';
import { ScreenHeader } from './ScreenHeader.tsx';

interface OnlineEntryProps {
  status: ConnectionStatus;
  initialCode?: string;
  onBack: () => void;
  onEnter: (name: string, code?: string) => Promise<boolean>;
}

export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const label = status === 'online' ? 'Connecté' : status === 'connecting' ? 'Connexion…' : 'Hors ligne';
  return (
    <span className={`conn conn-${status}`}>
      <span className="conn-dot" /> {label}
    </span>
  );
}

export function OnlineEntryScreen({ status, initialCode = '', onBack, onEnter }: OnlineEntryProps) {
  const [name, setName] = useState(local.get<string>(KEYS.lastName) ?? '');
  const [code, setCode] = useState(normalizeRoomCode(initialCode));
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);

  const submit = async (kind: 'create' | 'join') => {
    if (!name.trim()) return toast('Choisis un pseudo pour commencer.', 'error');
    if (kind === 'join' && code.length !== ROOM_CODE_LENGTH)
      return toast(`Le code du salon contient ${ROOM_CODE_LENGTH} caractères.`, 'error');
    setBusy(kind);
    await onEnter(name.trim(), kind === 'join' ? code : undefined);
    setBusy(null);
  };

  const onJoin = (e: FormEvent) => {
    e.preventDefault();
    void submit('join');
  };

  return (
    <div className="screen narrow">
      <ScreenHeader title="Jouer en ligne" onBack={onBack} right={<ConnectionBadge status={status} />} />

      <motion.section className="card entry-name" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <label htmlFor="pseudo" className="field-label">
          Ton pseudo
        </label>
        <input
          id="pseudo"
          className="input input-lg"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          placeholder="Ex. Camille"
          onChange={(e) => setName(e.target.value)}
          autoFocus={!name}
        />
      </motion.section>

      <div className="entry-grid">
        <motion.section
          className="card entry-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
        >
          <span className="entry-icon">✨</span>
          <h3>Créer un salon</h3>
          <p className="muted">Tu deviens l’hôte et tu reçois un code à partager.</p>
          <Button onClick={() => submit('create')} disabled={busy !== null || status !== 'online'} block>
            {busy === 'create' ? 'Création…' : 'Créer un salon'}
          </Button>
        </motion.section>

        <motion.form
          className="card entry-card"
          onSubmit={onJoin}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
        >
          <span className="entry-icon">🔑</span>
          <h3>Rejoindre un salon</h3>
          <input
            className="input code-input"
            value={code}
            placeholder="CODE"
            aria-label="Code du salon"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setCode(normalizeRoomCode(e.target.value))}
            autoFocus={!!name && !!initialCode}
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={busy !== null || status !== 'online' || code.length !== ROOM_CODE_LENGTH}
            block
          >
            {busy === 'join' ? 'Connexion…' : 'Rejoindre'}
          </Button>
        </motion.form>
      </div>
      {status === 'offline' && (
        <p className="notice">
          Impossible de joindre le serveur de jeu. Vérifie qu’il est lancé (<code>npm run dev</code>) puis réessaie.
        </p>
      )}
    </div>
  );
}
