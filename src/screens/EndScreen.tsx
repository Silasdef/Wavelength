import { motion } from 'motion/react';
import { TEAM_KEY } from '../../shared/constants.ts';
import { getPlayer } from '../../shared/players.ts';
import { rankPlayers } from '../../shared/scoring.ts';
import { Avatar } from '../components/Avatar.tsx';
import { Burst } from '../components/Burst.tsx';
import { Button } from '../components/Button.tsx';
import { BAND_COLORS } from '../components/Dial/Dial.tsx';
import type { GameController } from '../game/controller.ts';
import { ScreenHeader } from './ScreenHeader.tsx';

interface EndScreenProps {
  ctl: GameController;
  onReplay: () => void;
  onHome: () => void;
}

const PODIUM_ORDER = [1, 0, 2]; // 2e, 1er, 3e
const MEDALS = ['🥇', '🥈', '🥉'];

export function EndScreen({ ctl, onReplay, onHome }: EndScreenProps) {
  const { state, viewerId } = ctl;
  const ranked = rankPlayers(state.players);
  const podium = PODIUM_ORDER.map((i) => ranked[i]).filter(Boolean);
  const winners = ranked.filter((p) => p.rank === 1);
  const isHost = ctl.mode === 'local' || state.hostId === viewerId;
  const best = [...state.history]
    .flatMap((h) => h.result.guesses.map((g) => ({ ...g, round: h })))
    .sort((a, b) => a.distance - b.distance)[0];

  return (
    <div className="screen narrow end">
      <ScreenHeader title="Fin de partie" />
      <Burst count={60} />

      <motion.p
        className="end-winner"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        {winners.length > 1 ? 'Égalité parfaite entre ' : 'Victoire de '}
        <span className="gradient-text">{winners.map((w) => w.name).join(' & ')}</span> !
      </motion.p>

      <div className="podium">
        {podium.map((p, i) => (
          <motion.div
            key={p!.id}
            className={`podium-step rank-${p!.rank}`}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 + i * 0.15, type: 'spring', stiffness: 200, damping: 20 }}
          >
            <Avatar player={p!} size={p!.rank === 1 ? 72 : 56} />
            <span className="podium-name">{p!.name}</span>
            <span className="podium-score">{p!.score} pts</span>
            <div className="podium-block">
              <span>{MEDALS[p!.rank - 1] ?? p!.rank}</span>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="setup-grid">
        <section className="card setup-card">
          <h3>Classement final</h3>
          <ol className="final-list">
            {ranked.map((p) => (
              <li key={p.id} className={p.id === viewerId ? 'is-me' : ''}>
                <span className="scoreboard-rank">{p.rank}</span>
                <Avatar player={p} size={30} />
                <span className="final-name">{p.name}</span>
                <span className="final-score">{p.score}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="card setup-card">
          <h3>Récap des manches</h3>
          {best && (
            <p className="hint">
              🎯 Tir le plus précis : {best.key === TEAM_KEY ? 'l’équipe' : getPlayer(state, best.key)?.name} (écart de{' '}
              {best.distance.toLocaleString('fr-FR')} % sur « {best.round.clue} »)
            </p>
          )}
          <ul className="history">
            {state.history.map((h) => {
              const top = h.result.guesses[0]?.points ?? 0;
              return (
                <li key={h.number}>
                  <span className="history-theme">
                    {h.theme.left} ↔ {h.theme.right}
                  </span>
                  <span className="history-clue">
                    « {h.clue} » <small>par {getPlayer(state, h.psychicId)?.name ?? 'un joueur parti'} · cible {Math.round(h.target)} %</small>
                  </span>
                  <span
                    className="points-chip"
                    style={{ background: BAND_COLORS[top] ?? undefined }}
                    title="Meilleur score de la manche"
                  >
                    {top} pt{top > 1 ? 's' : ''}
                  </span>
                </li>
              );
            })}
            {!state.history.length && <li className="muted">Aucune manche jouée.</li>}
          </ul>
        </section>
      </div>

      <div className="sticky-actions">
        {isHost ? (
          <Button size="lg" onClick={onReplay}>
            {ctl.mode === 'local' ? 'Rejouer avec les mêmes joueurs' : 'Retour au salon'}
          </Button>
        ) : (
          <p className="waiting-dots">L’hôte peut relancer une partie</p>
        )}
        <Button variant="ghost" onClick={onHome}>
          {ctl.mode === 'local' ? 'Accueil' : 'Quitter le salon'}
        </Button>
      </div>
    </div>
  );
}
