import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NEEDLE_START, TEAM_KEY } from '../../../shared/constants.ts';
import { pendingGuessers } from '../../../shared/engine.ts';
import { getPlayer } from '../../../shared/players.ts';
import { getCategory } from '../../../shared/themes/index.ts';
import { Burst } from '../../components/Burst.tsx';
import { Button } from '../../components/Button.tsx';
import { Cover } from '../../components/Cover.tsx';
import { Dial, type NeedleSpec, type TargetMode } from '../../components/Dial/Dial.tsx';
import { Scoreboard } from '../../components/Scoreboard.tsx';
import type { Player } from '../../../shared/types.ts';
import type { GameController } from '../../game/controller.ts';
import { computeStage, stageKey } from '../../game/stage.ts';
import { CluePanel } from './CluePanel.tsx';
import { RevealPanel } from './RevealPanel.tsx';
import { TopBar } from './TopBar.tsx';

const LIVE_SYNC_MS = 70;

export function confirmKick(ctl: GameController, player: Player) {
  if (confirm(`Expulser ${player.name} du salon ? Impossible de revenir ensuite.`))
    ctl.dispatch({ type: 'kickPlayer', playerId: player.id });
}

export function GameScreen({ ctl }: { ctl: GameController }) {
  const { state, viewerId, mode } = ctl;
  const round = state.round!;
  const isLocal = mode === 'local';
  const isHost = isLocal || state.hostId === viewerId;
  const team = state.settings.guessMode === 'team';
  const psychic = getPlayer(state, round.psychicId);
  const psychicName = psychic?.name ?? '?';

  // ── Accusés de passation (mode local) ──
  const [ack, setAck] = useState<string | null>(null);
  const stage = computeStage(state, viewerId, ack);
  const key = stageKey(state, stage);

  // ── Aiguille principale (valeur locale, synchronisée avec le serveur) ──
  const actorId = stage.kind === 'guess' ? stage.actorId : null;
  const guessKey = actorId ? (team ? TEAM_KEY : actorId) : null;
  const myGuess = guessKey ? round.guesses[guessKey] : undefined;
  const serverValue = myGuess?.value ?? NEEDLE_START;
  const [needle, setNeedle] = useState(serverValue);
  const interaction = useRef({ dragging: false, lastLocal: 0, key, lastSent: 0 });

  // Nouvelle étape : on remonte en haut de page (utile sur mobile).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [state.phase, stage.kind === 'cover' ? stage.ackKey : '']);

  useEffect(() => {
    const it = interaction.current;
    if (it.key !== key) {
      it.key = key;
      it.dragging = false;
      setNeedle(serverValue);
      return;
    }
    if (it.dragging || Date.now() - it.lastLocal < 700) return;
    setNeedle(serverValue);
  }, [serverValue, key]);

  const onNeedleChange = (v: number) => {
    const it = interaction.current;
    setNeedle(v);
    it.dragging = true;
    it.lastLocal = Date.now();
    if (!isLocal && team && it.lastLocal - it.lastSent > LIVE_SYNC_MS) {
      it.lastSent = it.lastLocal;
      ctl.dispatch({ type: 'moveNeedle', value: v });
    }
  };
  const onNeedleEnd = (v: number) => {
    const it = interaction.current;
    it.dragging = false;
    it.lastLocal = Date.now();
    if (actorId) ctl.dispatch({ type: 'moveNeedle', value: v }, actorId);
  };

  // ── Contenu selon l'étape ──
  const category = getCategory(round.theme.category);
  const actor = getPlayer(state, actorId);
  const locked = !!myGuess?.locked;
  const isPsychicViewer = !isLocal && viewerId === round.psychicId;

  let eyebrow: ReactNode = null;
  let title: ReactNode = null;
  let subtitle: ReactNode = null;
  let dial: {
    value: number | null;
    interactive?: boolean;
    targetMode: TargetMode;
    needles?: NeedleSpec[];
    scanning?: boolean;
    mainColor?: string;
  } = { value: null, targetMode: 'hidden' };
  let panel: ReactNode = null;

  const guessNeedles = (): NeedleSpec[] =>
    Object.entries(round.guesses)
      .filter(([k, g]) => k !== TEAM_KEY && g.value !== null)
      .map(([k, g]) => {
        const p = getPlayer(state, k);
        return { id: k, value: g.value!, color: p?.color ?? '#fff', label: p?.name.charAt(0).toUpperCase() };
      });

  switch (stage.kind) {
    case 'intro': {
      eyebrow = `Manche ${round.number} sur ${state.totalRounds}`;
      title = (
        <>
          <span className="t-left">{round.theme.left}</span>
          <span className="t-sep">↔</span>
          <span className="t-right">{round.theme.right}</span>
        </>
      );
      subtitle = (
        <>
          Donneur d’indice : <strong style={{ color: psychic?.color }}>{psychicName}</strong>
          {isPsychicViewer && ' (toi !)'}
        </>
      );
      dial = { value: null, targetMode: 'hidden', scanning: true };
      const canBegin = isLocal || isPsychicViewer;
      panel = canBegin ? (
        <div className="stack center">
          <Button
            size="lg"
            onClick={() => {
              ctl.dispatch({ type: 'beginClue' }, round.psychicId);
              setAck(`clue:${round.number}`);
            }}
          >
            {isLocal ? `Je suis ${psychicName} : voir la cible 👁️` : 'Voir la cible 👁️'}
          </Button>
          <p className="hint">{isLocal ? 'Les autres joueurs, détournez le regard !' : 'Elle n’apparaît que sur ton écran.'}</p>
        </div>
      ) : (
        <p className="waiting-dots">{psychicName} découvre la cible</p>
      );
      break;
    }

    case 'clue': {
      eyebrow = isLocal ? `${psychicName}, toi seul vois la cible 🤫` : 'Toi seul vois la cible 🤫';
      title = 'Trouve un indice';
      subtitle = (
        <>
          Un mot, un nom, une idée… qui se place à cet endroit entre <span className="t-left">{round.theme.left}</span> et{' '}
          <span className="t-right">{round.theme.right}</span>.
        </>
      );
      dial = { value: null, targetMode: 'visible' };
      panel = (
        <CluePanel
          key={round.theme.id}
          round={round}
          onSubmit={(clue) => ctl.dispatch({ type: 'submitClue', clue }, round.psychicId)}
          onReroll={() => ctl.dispatch({ type: 'rerollTheme' }, round.psychicId)}
        />
      );
      break;
    }

    case 'clue-wait': {
      eyebrow = 'Indice en préparation';
      title = <span className="waiting-dots">{psychicName} cherche un indice</span>;
      subtitle = 'Préparez-vous à débattre…';
      dial = { value: null, targetMode: 'hidden', scanning: true };
      break;
    }

    case 'guess': {
      eyebrow = `Indice de ${psychicName}`;
      title = <span className="clue-text">« {round.clue} »</span>;
      subtitle = team
        ? 'Discutez et placez l’aiguille commune là où se cache la cible.'
        : isLocal
          ? (
            <>
              <strong style={{ color: actor?.color }}>{actor?.name}</strong>, place ton aiguille puis valide.
            </>
          )
          : 'Place ton aiguille là où tu penses que se trouve la cible.';
      dial = {
        value: needle,
        interactive: !locked,
        targetMode: 'hidden',
        mainColor: team ? '#ffffff' : (actor?.color ?? '#ffffff'),
      };
      if (locked && !team) {
        const waiting = pendingGuessers(state)
          .map((id) => getPlayer(state, id)?.name)
          .filter(Boolean);
        panel = (
          <div className="stack center">
            <p className="locked-msg">✓ Réponse validée</p>
            {waiting.length > 0 && <p className="hint waiting-dots">En attente de {waiting.join(', ')}</p>}
            <Button variant="ghost" onClick={() => ctl.dispatch({ type: 'unlockGuess' }, actorId!)}>
              Modifier ma réponse
            </Button>
          </div>
        );
      } else {
        panel = (
          <div className="stack center">
            <Button size="lg" onClick={() => ctl.dispatch({ type: 'lockGuess', value: needle }, actorId!)}>
              {team ? 'Valider pour l’équipe ✓' : 'Valider ma réponse ✓'}
            </Button>
            <p className="hint">Glisse l’aiguille ou utilise les flèches du clavier.</p>
          </div>
        );
      }
      break;
    }

    case 'watch': {
      eyebrow = isPsychicViewer ? 'Ton indice' : `Indice de ${psychicName}`;
      title = <span className="clue-text">« {round.clue} »</span>;
      const teamValue = round.guesses[TEAM_KEY]?.value ?? null;
      if (isPsychicViewer) {
        subtitle = 'Les autres cherchent… Pas un mot, pas une grimace ! 🤐';
        dial = team
          ? { value: teamValue, targetMode: 'visible' }
          : { value: null, targetMode: 'visible', needles: guessNeedles() };
      } else {
        subtitle = 'Tu participeras à partir de la prochaine manche. Profite du spectacle !';
        dial = { value: team ? teamValue : null, targetMode: 'hidden', scanning: !team };
      }
      const waiting = pendingGuessers(state)
        .map((id) => getPlayer(state, id)?.name)
        .filter(Boolean);
      panel = waiting.length ? <p className="waiting-dots">En attente de {waiting.join(', ')}</p> : null;
      break;
    }

    case 'reveal': {
      eyebrow = `Indice de ${psychicName}`;
      title = <span className="clue-text">« {round.clue} »</span>;
      subtitle = (
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}>
          La cible était à <strong>{Math.round(round.target ?? 0)} %</strong>
        </motion.span>
      );
      dial = team
        ? { value: round.guesses[TEAM_KEY]?.value ?? null, targetMode: 'reveal' }
        : { value: null, targetMode: 'reveal', needles: guessNeedles() };
      panel = (
        <RevealPanel
          state={state}
          viewerId={viewerId}
          canAdvance={isHost}
          onNext={() => ctl.dispatch({ type: 'nextRound' })}
        />
      );
      break;
    }

    case 'cover':
      break;
  }

  const perfect = stage.kind === 'reveal' && round.result?.guesses.some((g) => g.points === 4);
  const psychicGone = !isLocal && psychic && !psychic.connected && ['prep', 'clue', 'guess'].includes(state.phase);

  return (
    <div className="game">
      <TopBar ctl={ctl} isHost={isHost} />

      <div className="game-layout">
        <main className="stage">
          {psychicGone && (
            <div className="banner">
              <span>⚠️ {psychicName} s’est déconnecté·e.</span>
              {isHost ? (
                <Button size="sm" variant="secondary" onClick={() => ctl.dispatch({ type: 'skipRound' })}>
                  Passer la manche
                </Button>
              ) : (
                <span className="muted">En attente de son retour…</span>
              )}
            </div>
          )}

          <AnimatePresence mode="wait">
            {stage.kind === 'cover' ? (
              <Cover
                key={key}
                player={stage.player}
                eyebrow={stage.eyebrow}
                title={stage.title}
                text={stage.text}
                action={stage.action}
                onAction={() => setAck(stage.ackKey)}
              />
            ) : (
              <motion.div
                key={key}
                className="stage-inner"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="stage-head">
                  <span className="category-chip">
                    {category.emoji} {category.label}
                  </span>
                  {eyebrow && <p className="eyebrow">{eyebrow}</p>}
                  {title && <h2 className="stage-title">{title}</h2>}
                  {subtitle && <p className="stage-subtitle">{subtitle}</p>}
                </div>

                <div className="stage-dial">
                  <Dial
                    leftLabel={round.theme.left}
                    rightLabel={round.theme.right}
                    value={dial.value}
                    interactive={dial.interactive}
                    mainColor={dial.mainColor}
                    onChange={onNeedleChange}
                    onChangeEnd={onNeedleEnd}
                    target={round.target}
                    targetMode={dial.targetMode}
                    needles={dial.needles}
                    scanning={dial.scanning}
                    showReadout={stage.kind === 'guess' || (stage.kind === 'reveal' && team)}
                  />
                  {perfect && <Burst key={`burst-${round.number}`} />}
                </div>

                {panel && <div className="stage-panel">{panel}</div>}
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <Scoreboard
          state={state}
          viewerId={viewerId}
          onKick={!isLocal && isHost ? (p) => confirmKick(ctl, p) : undefined}
        />
      </div>
    </div>
  );
}
