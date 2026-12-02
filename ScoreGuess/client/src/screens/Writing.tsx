import { useEffect, useRef, useState } from 'react';
import { PROPOSAL_MAX } from '../../../shared/constants.ts';
import type { PrivateState, PublicRoomState, Theme } from '../../../shared/types.ts';
import { Countdown, HostSkip, NoteBadge, PlayerChip, Scale, ThemeCard } from '../components/common.tsx';
import { noteColor, vibrate } from '../lib/ui.ts';
import { actions } from '../net/store.ts';

function hint(theme: Theme, note: number): string {
  if (note <= 15) return `Tout proche de « ${theme.low} »`;
  if (note <= 38) return `Plutôt du côté « ${theme.low} »`;
  if (note <= 62) return 'Pile entre les deux extrêmes';
  if (note <= 85) return `Plutôt du côté « ${theme.high} »`;
  return `Tout proche de « ${theme.high} »`;
}

/** Phase 1 — attribution : thème + note secrète à découvrir */
export function Assign({ room, me, onContinue }: { room: PublicRoomState; me: PrivateState; onContinue: () => void }) {
  const round = room.round!;
  const [flipped, setFlipped] = useState(false);
  const note = me.note!;

  return (
    <div className="screen assign">
      <div className="round-intro">
        <span className="round-kicker">Manche</span>
        <span className="round-number">{round.number}<small>/{room.settings.rounds}</small></span>
      </div>

      <ThemeCard theme={round.theme} />

      <button
        className={`secret-card ${flipped ? 'flipped' : ''}`}
        onClick={() => { setFlipped(true); vibrate(20); }}
        aria-label={flipped ? `Ta note secrète est ${note}` : 'Toucher pour découvrir ta note secrète'}
        style={{ '--note': noteColor(note) } as React.CSSProperties}
      >
        <div className="secret-inner">
          <div className="secret-face secret-back">
            <span className="secret-q">?</span>
            <span className="secret-help">Touche pour découvrir ta note secrète</span>
          </div>
          <div className="secret-face secret-front">
            <span className="muted small">Ta note secrète</span>
            <span className="secret-note">{note}</span>
            <span className="secret-hint">{hint(round.theme, note)}</span>
          </div>
        </div>
      </button>

      <p className="muted small center">🤫 Ne la montre à personne !</p>
      <button className="btn btn-primary btn-lg" disabled={!flipped} onClick={onContinue}>Écrire ma proposition →</button>
    </div>
  );
}

/** Phase 2 — proposition */
export function Write({ room, me }: { room: PublicRoomState; me: PrivateState }) {
  const round = room.round!;
  const note = me.note!;
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  const draftTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(draftTimer.current), []);

  const onChange = (v: string) => {
    setText(v);
    setError(null);
    clearTimeout(draftTimer.current);
    // Le brouillon est conservé côté serveur pour être soumis si le temps expire
    draftTimer.current = setTimeout(() => actions.draft(v), 500);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    const err = await actions.submit(text);
    setBusy(false);
    if (err) setError(err);
    else vibrate(30);
  };

  const done = room.players.filter((p) => p.inRound && p.submitted).length;
  const total = room.players.filter((p) => p.inRound).length;

  return (
    <div className="screen write">
      <div className="write-top">
        <span className="round-pill">Manche {round.number}/{room.settings.rounds}</span>
        <Countdown deadline={round.deadline} />
      </div>
      <ThemeCard theme={round.theme} compact />

      <div className="panel my-note">
        <div className="my-note-head">
          <span className="muted small">Ta note secrète</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setHidden((h) => !h)}>{hidden ? '👁 Afficher' : '🙈 Masquer'}</button>
        </div>
        <div className="my-note-body">
          <NoteBadge note={note} size="xl" hidden={hidden} />
          <div className="grow">
            {hidden
              ? <Scale low={round.theme.low} high={round.theme.high} />
              : <Scale low={round.theme.low} high={round.theme.high} marker={note} />}
          </div>
        </div>
      </div>

      {me.submitted ? (
        <div className="panel locked-card">
          <span className="lock">🔒 Proposition verrouillée</span>
          <p className="locked-text">« {me.submitted} »</p>
        </div>
      ) : (
        <form className="panel proposal-form" onSubmit={submit}>
          <label htmlFor="proposal">Ta proposition</label>
          <div className="input-wrap">
            <input
              id="proposal"
              className={`input input-lg ${error ? 'has-error' : ''}`}
              value={text}
              onChange={(e) => onChange(e.target.value)}
              maxLength={PROPOSAL_MAX}
              placeholder="Un mot, un objet, une personne, une idée…"
              autoComplete="off"
              autoFocus
            />
            <span className="counter">{text.length}/{PROPOSAL_MAX}</span>
          </div>
          {error && <p className="form-error">{error}</p>}
          <p className="muted small">Tu peux modifier ta réponse tant qu'elle n'est pas validée. Interdit d'écrire ta note !</p>
          <button className="btn btn-primary btn-lg" disabled={busy || !text.trim()}>{busy ? 'Envoi…' : 'Valider ma proposition'}</button>
        </form>
      )}

      <div className="panel">
        <div className="panel-head">
          <h3>Avancement</h3>
          <span className="progress-count">{done}/{total}</span>
        </div>
        <div className="progress-bar"><span style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        <div className="player-grid">
          {room.players.filter((p) => p.inRound).map((p) => (
            <PlayerChip key={p.id} player={p} status={p.submitted ? 'done' : 'wait'} />
          ))}
        </div>
        <div className="row end"><HostSkip label="Passer au classement" /></div>
      </div>
    </div>
  );
}

/** Joueur arrivé en cours de manche */
export function Spectate({ room }: { room: PublicRoomState }) {
  const round = room.round!;
  return (
    <div className="screen write">
      <ThemeCard theme={round.theme} compact />
      <div className="panel center stack">
        <span className="big-emoji">🍿</span>
        <h3>Tu rejoins la partie en cours</h3>
        <p className="muted">Tu recevras ta note à la prochaine manche. En attendant, les autres écrivent leurs propositions…</p>
        <div className="player-grid">
          {room.players.filter((p) => p.inRound).map((p) => (
            <PlayerChip key={p.id} player={p} status={p.submitted ? 'done' : 'wait'} />
          ))}
        </div>
      </div>
    </div>
  );
}
