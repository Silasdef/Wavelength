import { useMemo } from 'react';
import type { PublicRoomState } from '../../../shared/types.ts';
import { Avatar, Confetti } from '../components/common.tsx';
import { noteColor } from '../lib/ui.ts';
import { actions } from '../net/store.ts';
import { verdict } from './Reveal.tsx';

export function End({ room, meId }: { room: PublicRoomState; meId: string }) {
  const ranking = [...room.players].sort((a, b) => b.score - a.score);
  const isHost = !!room.players.find((p) => p.id === meId)?.isHost;
  const teamPct = room.teamMax ? Math.round((room.teamScore / room.teamMax) * 100) : 0;
  const perfects = room.history.filter((h) => h.perfect).length;
  const best = [...room.history].sort((a, b) => b.percent - a.percent)[0];
  const v = verdict(teamPct, room.history.length > 0 && perfects === room.history.length);

  const stats = useMemo(() => {
    const per = new Map<string, { exact: number; cards: number; dist: number }>();
    for (const h of room.history) {
      for (const c of h.cards) {
        const s = per.get(c.authorId) ?? { exact: 0, cards: 0, dist: 0 };
        s.cards++;
        s.dist += c.distance;
        if (c.distance === 0) s.exact++;
        per.set(c.authorId, s);
      }
    }
    const rows = [...per.entries()].filter(([id]) => room.players.some((p) => p.id === id));
    const clearest = [...rows].sort((a, b) => b[1].exact / b[1].cards - a[1].exact / a[1].cards)[0];
    const mysterious = [...rows].sort((a, b) => b[1].dist / b[1].cards - a[1].dist / a[1].cards)[0];
    const allCards = room.history.flatMap((h) => h.cards);
    const extremes = allCards.length
      ? { min: allCards.reduce((a, b) => (b.note < a.note ? b : a)), max: allCards.reduce((a, b) => (b.note > a.note ? b : a)) }
      : null;
    return { clearest, mysterious, extremes };
  }, [room.history, room.players]);

  const name = (id?: string) => room.players.find((p) => p.id === id)?.name ?? '—';
  const podium = [ranking[1], ranking[0], ranking[2]];

  return (
    <div className="screen end">
      <Confetti fire />
      <h1 className="screen-title center">Fin de la partie</h1>

      <div className="podium">
        {podium.map((p, i) => p && (
          <div key={p.id} className={`podium-step step-${[2, 1, 3][i]}`} style={{ '--i': i } as React.CSSProperties}>
            <Avatar player={p} size={[48, 64, 44][i]} />
            <span className="podium-name">{p.name}</span>
            <span className="podium-score">{p.score} pts</span>
            <div className="podium-block">{[2, 1, 3][i]}</div>
          </div>
        ))}
      </div>

      <div className="panel">
        <div className="panel-head"><h3>Classement individuel</h3><span className="muted small">points gagnés par vos propres cartes</span></div>
        <ol className="leaderboard">
          {ranking.map((p, i) => (
            <li key={p.id} className={p.id === meId ? 'mine' : ''}>
              <span className="lb-rank">{i + 1}</span>
              <Avatar player={p} size={30} />
              <span className="grow">{p.name}</span>
              <b>{p.score}</b>
            </li>
          ))}
        </ol>
      </div>

      <div className="panel team-panel">
        <span className="summary-emoji">{v.emoji}</span>
        <div className="grow">
          <h3>Score de l'équipe : {teamPct}%</h3>
          <p className="muted">{room.teamScore} / {room.teamMax} points · {v.title}</p>
          <div className="team-bar"><span style={{ width: `${teamPct}%` }} /></div>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat"><span className="stat-value">{perfects}</span><span className="stat-label">manche{perfects > 1 ? 's' : ''} parfaite{perfects > 1 ? 's' : ''}</span></div>
        {best && <div className="stat"><span className="stat-value">{best.percent}%</span><span className="stat-label">meilleure manche<br /><em>{best.theme.title}</em></span></div>}
        {stats.clearest && <div className="stat"><span className="stat-value">🎯</span><span className="stat-label">Le plus limpide<br /><b>{name(stats.clearest[0])}</b></span></div>}
        {stats.mysterious && <div className="stat"><span className="stat-value">🌀</span><span className="stat-label">Le plus énigmatique<br /><b>{name(stats.mysterious[0])}</b></span></div>}
      </div>

      {stats.extremes && (
        <div className="panel extremes">
          <div style={{ '--note': noteColor(stats.extremes.min.note) } as React.CSSProperties}>
            <span className="note-badge note-md">{stats.extremes.min.note}</span>
            <span>« {stats.extremes.min.text} » <em className="muted">— {name(stats.extremes.min.authorId)}</em></span>
          </div>
          <div style={{ '--note': noteColor(stats.extremes.max.note) } as React.CSSProperties}>
            <span className="note-badge note-md">{stats.extremes.max.note}</span>
            <span>« {stats.extremes.max.text} » <em className="muted">— {name(stats.extremes.max.authorId)}</em></span>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-head"><h3>Récapitulatif des manches</h3></div>
        <ul className="history">
          {room.history.map((h) => (
            <li key={h.number}>
              <span className="round-pill">#{h.number}</span>
              <span className="grow">{h.theme.title}</span>
              <span className="history-pct" style={{ color: h.perfect ? 'var(--success)' : undefined }}>{h.perfect ? '🧠 ' : ''}{h.percent}%</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="row center">
        <button className="btn btn-ghost btn-lg" onClick={actions.leave}>Quitter</button>
        {isHost
          ? <button className="btn btn-primary btn-lg" onClick={actions.restart}>Rejouer 🔁</button>
          : <span className="waiting-host"><span className="pulse" /> L'hôte peut relancer une partie</span>}
      </div>
    </div>
  );
}
