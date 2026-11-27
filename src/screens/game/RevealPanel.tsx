import { motion } from 'motion/react';
import { TEAM_KEY } from '../../../shared/constants.ts';
import { getPlayer } from '../../../shared/players.ts';
import { labelForPoints } from '../../../shared/scoring.ts';
import type { GameState } from '../../../shared/types.ts';
import { Avatar } from '../../components/Avatar.tsx';
import { Button } from '../../components/Button.tsx';
import { BAND_COLORS } from '../../components/Dial/Dial.tsx';

interface RevealPanelProps {
  state: GameState;
  viewerId: string | null;
  canAdvance: boolean;
  onNext: () => void;
}

const REVEAL_DELAY = 1.4;

export function RevealPanel({ state, viewerId, canAdvance, onNext }: RevealPanelProps) {
  const round = state.round!;
  const result = round.result;
  const psychic = getPlayer(state, round.psychicId);
  const isLast = state.roundIndex >= state.totalRounds;
  if (!result) return null;

  const mine = viewerId ? result.pointsByPlayer[viewerId] : undefined;
  const headline =
    state.settings.guessMode === 'team'
      ? (result.guesses[0]?.points ?? 0)
      : mine !== undefined && viewerId !== round.psychicId
        ? mine
        : (result.guesses[0]?.points ?? 0);

  return (
    <motion.div
      className="reveal-panel"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: REVEAL_DELAY, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="reveal-headline">
        <motion.span
          className="reveal-points"
          style={headline > 0 ? { background: BAND_COLORS[headline] } : { background: 'var(--surface-3)', color: 'var(--text-muted)', boxShadow: 'none' }}
          initial={{ scale: 0.3, rotate: -12 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: REVEAL_DELAY + 0.1, type: 'spring', stiffness: 320, damping: 14 }}
        >
          +{headline}
        </motion.span>
        <span className="reveal-label">{labelForPoints(headline)}</span>
      </div>

      <ul className="reveal-list">
        {result.guesses.map((g, i) => {
          const player = g.key === TEAM_KEY ? null : getPlayer(state, g.key);
          if (g.key !== TEAM_KEY && !player) return null; // joueur expulsé entre-temps
          return (
            <motion.li
              key={g.key}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: REVEAL_DELAY + 0.2 + i * 0.07 }}
              className={g.key === viewerId ? 'is-me' : ''}
            >
              {player ? <Avatar player={player} size={28} /> : <span className="avatar avatar-team">👥</span>}
              <span className="reveal-name">{player?.name ?? 'L’équipe'}</span>
              <span className="reveal-meta">
                {Math.round(g.value)} % · écart {g.distance.toLocaleString('fr-FR')}
              </span>
              <span className="points-chip" style={{ background: BAND_COLORS[g.points] ?? undefined }}>
                {g.points} pt{g.points > 1 ? 's' : ''}
              </span>
            </motion.li>
          );
        })}
        {psychic && (
          <motion.li
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: REVEAL_DELAY + 0.2 + result.guesses.length * 0.07 }}
            className={`is-psychic${psychic.id === viewerId ? ' is-me' : ''}`}
          >
            <Avatar player={psychic} size={28} />
            <span className="reveal-name">{psychic.name}</span>
            <span className="reveal-meta">🎙️ donneur d’indice</span>
            <span className="points-chip" style={{ background: BAND_COLORS[result.psychicPoints] ?? undefined }}>
              {result.psychicPoints} pt{result.psychicPoints > 1 ? 's' : ''}
            </span>
          </motion.li>
        )}
      </ul>

      <div className="row-actions center">
        {canAdvance ? (
          <Button size="lg" onClick={onNext} autoFocus>
            {isLast ? 'Voir le classement final 🏆' : 'Manche suivante →'}
          </Button>
        ) : (
          <p className="waiting-dots">En attente de l’hôte</p>
        )}
      </div>
    </motion.div>
  );
}
