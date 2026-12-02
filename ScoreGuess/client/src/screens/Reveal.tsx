import { useEffect, useMemo, useState } from 'react';
import { SCORING } from '../../../shared/constants.ts';
import type { CardResult, PrivateState, PublicRoomState } from '../../../shared/types.ts';
import { Avatar, Confetti, HostSkip, ThemeCard } from '../components/common.tsx';
import { noteColor, useCountUp, useFlip, vibrate } from '../lib/ui.ts';
import { actions } from '../net/store.ts';

const STEP_MS = 1100;

export function verdict(percent: number, perfect: boolean): { title: string; emoji: string } {
  if (perfect) return { title: 'Classement parfait !', emoji: '🧠' };
  if (percent >= 75) return { title: 'Presque télépathes !', emoji: '🔮' };
  if (percent >= 50) return { title: 'Pas mal du tout', emoji: '👏' };
  if (percent >= 25) return { title: 'Quelques malentendus…', emoji: '🤔' };
  return { title: 'On ne parle pas la même langue', emoji: '🙈' };
}

function RevealCard({ card, shown, index, view, author }: {
  card: CardResult;
  shown: boolean;
  index: number;
  view: 'ours' | 'true';
  author?: { name: string; color: number };
}) {
  const value = useCountUp(card.note, shown);
  const delta = card.trueIndex - card.placedIndex; // < 0 : aurait dû être plus haut
  const status = card.distance === 0 ? 'ok' : card.distance === 1 ? 'near' : 'off';
  return (
    <div
      data-flip={card.id}
      className={`reveal-card ${shown ? 'shown' : ''} ${shown ? `st-${status}` : ''} ${shown && card.inCombo ? 'combo' : ''}`}
      style={{ '--note': noteColor(card.note) } as React.CSSProperties}
    >
      <span className="rank-pos">{index + 1}</span>
      <div className="rank-body">
        <span className="rank-text">{card.text}</span>
        {author && <span className="rank-author"><Avatar player={author} size={18} /> {author.name}</span>}
      </div>
      {shown && (
        <span className={`verdict-tag ${status}`}>
          {card.distance === 0 ? '✓' : view === 'ours'
            ? `${delta < 0 ? '↑' : '↓'} ${card.distance}`
            : `placée #${card.placedIndex + 1}`}
          {card.points > 0 && <small>+{card.points}</small>}
        </span>
      )}
      <div className="reveal-note">
        <div className="reveal-note-inner">
          <span className="reveal-note-back">?</span>
          <span className="reveal-note-front">{value}</span>
        </div>
      </div>
      <span className="note-fill" style={{ width: shown ? `${card.note}%` : 0 }} />
    </div>
  );
}

export function Reveal({ room, me }: { room: PublicRoomState; me: PrivateState }) {
  const round = room.round!;
  const result = round.result!;
  const n = result.cards.length;
  const [shown, setShown] = useState(0);
  const [view, setView] = useState<'ours' | 'true'>('ours');
  const [summary, setSummary] = useState(false);
  const done = shown >= n;
  const players = useMemo(() => new Map(room.players.map((p) => [p.id, p])), [room.players]);
  const meP = players.get(me.playerId);
  const isLast = round.number >= room.settings.rounds;

  // Révélation progressive, carte par carte, dans l'ordre choisi par le groupe
  useEffect(() => {
    if (shown >= n) return;
    const t = setTimeout(() => { setShown((s) => s + 1); vibrate(8); }, shown === 0 ? 900 : STEP_MS);
    return () => clearTimeout(t);
  }, [shown, n]);

  useEffect(() => {
    if (!done) return;
    const t1 = setTimeout(() => setView('true'), 900);
    const t2 = setTimeout(() => setSummary(true), 1700);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [done]);

  const list = view === 'ours' ? result.cards : [...result.cards].sort((a, b) => a.trueIndex - b.trueIndex);
  const flipRef = useFlip<HTMLDivElement>([view]);
  const team = useCountUp(result.teamScore, summary, 1200);
  const v = verdict(result.percent, result.perfect);
  const connected = room.players.filter((p) => p.connected);
  const readyCount = connected.filter((p) => p.ready).length;
  const gains = Object.entries(result.playerPoints).sort((a, b) => b[1] - a[1]);

  return (
    <div className="screen reveal">
      <Confetti fire={summary && result.percent >= 75} />
      <ThemeCard theme={round.theme} compact />

      <div className="row between">
        <div className="segmented small">
          <button className={view === 'ours' ? 'active' : ''} onClick={() => setView('ours')}>Notre classement</button>
          <button className={view === 'true' ? 'active' : ''} disabled={!done} onClick={() => setView('true')}>Classement réel</button>
        </div>
        {!done && <button className="btn btn-ghost btn-sm" onClick={() => setShown(n)}>Tout révéler ⏩</button>}
      </div>

      <div className="reveal-list" ref={flipRef}>
        {list.map((c, i) => (
          <RevealCard key={c.id} card={c} index={i} view={view} shown={c.placedIndex < shown} author={players.get(c.authorId)} />
        ))}
      </div>

      {summary && (
        <div className="panel summary">
          <div className="summary-head">
            <span className="summary-emoji">{v.emoji}</span>
            <div>
              <h2>{v.title}</h2>
              <p className="muted">{result.cards.filter((c) => c.distance === 0).length}/{n} cartes à la bonne place</p>
            </div>
          </div>

          <div className="score-lines">
            <div><span>Cartes bien ou presque bien placées</span><b>+{result.basePoints}</b></div>
            {result.comboBonus > 0 && <div className="combo-line"><span>🔥 Séries ({result.combos.map((c) => c.length).join(', ')} cartes d'affilée)</span><b>+{result.comboBonus}</b></div>}
            {result.perfectBonus > 0 && <div className="perfect-line"><span>🧠 Bonus classement parfait</span><b>+{result.perfectBonus}</b></div>}
            <div className="total-line"><span>Score d'équipe</span><b>{team} <small>/ {result.maxScore}</small></b></div>
          </div>
          <div className="team-bar"><span style={{ width: `${result.percent}%` }} /><em>{result.percent}%</em></div>

          <div className="gains">
            {gains.map(([pid, pts]) => {
              const p = players.get(pid);
              return p ? (
                <span key={pid} className={`gain ${pid === me.playerId ? 'mine' : ''}`}>
                  <Avatar player={p} size={22} /> {p.name} <b>+{pts}</b>
                </span>
              ) : null;
            })}
          </div>
          <p className="muted small">
            Barème : bonne place {SCORING.exact} · à 1 près {SCORING.offByOne} · à 2 près {SCORING.offByTwo} · série +{SCORING.comboPerCard}/carte.
            Chacun gagne les points de sa propre carte.
          </p>

          <div className="ready-row">
            <span className="muted small">{readyCount}/{connected.length} prêts</span>
            <button className="btn btn-primary btn-lg" disabled={meP?.ready} onClick={() => actions.ready()}>
              {meP?.ready ? 'En attente des autres…' : isLast ? 'Voir les résultats 🏆' : 'Manche suivante →'}
            </button>
            <HostSkip label="Forcer" />
          </div>
        </div>
      )}
    </div>
  );
}
