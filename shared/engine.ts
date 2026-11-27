/**
 * Moteur de jeu : réducteur pur `applyAction(state, action, actorId, ctx)`.
 *
 * Utilisé tel quel par le client en mode local et par le serveur en mode en ligne :
 * les règles sont donc strictement identiques dans les deux modes.
 *
 * Cycle d'une manche :
 *   prep (préparation) → clue (indice) → guess (réponse) → reveal (révélation) → prep… → end
 */
import {
  DEFAULT_SETTINGS,
  MAX_CLUE_LENGTH,
  MAX_REROLLS,
  MIN_PLAYERS,
  NEEDLE_START,
  ROUNDS_PER_PLAYER_OPTIONS,
  TARGET_MAX,
  TARGET_MIN,
  TEAM_KEY,
} from './constants.ts';
import { GameError } from './errors.ts';
import { connectedPlayers, ensureHost, getPlayer, nextPsychicId, removePlayer } from './players.ts';
import { clampPercent, roundTo, scoreRound } from './scoring.ts';
import { CATEGORY_IDS, drawTheme } from './themes/index.ts';
import type { CategoryId, GameAction, GameMode, GameState, Guess, Round, Settings } from './types.ts';

export interface EngineContext {
  random: () => number;
}

export const defaultContext: EngineContext = { random: Math.random };

export function createGame(mode: GameMode, settings: Settings = DEFAULT_SETTINGS): GameState {
  return {
    mode,
    phase: 'lobby',
    hostId: null,
    players: [],
    settings: structuredClone(settings),
    round: null,
    roundIndex: 0,
    totalRounds: 0,
    usedThemeIds: [],
    history: [],
  };
}

// ─── Permissions ────────────────────────────────────────────────────────────

function requireHost(state: GameState, actorId: string): void {
  if (state.mode === 'local') return; // en local, l'appareil est partagé
  if (state.hostId !== actorId) throw new GameError("Seul l'hôte peut faire ça.");
}

function requirePhase(state: GameState, ...phases: GameState['phase'][]): void {
  if (!phases.includes(state.phase)) throw new GameError('Action impossible à ce moment de la partie.');
}

function requireRound(state: GameState): Round {
  if (!state.round) throw new GameError('Aucune manche en cours.');
  return state.round;
}

function requirePsychic(round: Round, actorId: string): void {
  if (round.psychicId !== actorId) throw new GameError("Seul le donneur d'indice peut faire ça.");
}

function guessKeyFor(state: GameState, round: Round, actorId: string): string {
  if (!round.guesserIds.includes(actorId)) throw new GameError("Tu n'es pas devineur pendant cette manche.");
  return state.settings.guessMode === 'team' ? TEAM_KEY : actorId;
}

// ─── Manches ────────────────────────────────────────────────────────────────

export function randomTarget(random: () => number): number {
  return roundTo(TARGET_MIN + random() * (TARGET_MAX - TARGET_MIN), 1);
}

function isActive(state: GameState, playerId: string): boolean {
  return state.mode === 'local' || !!getPlayer(state, playerId)?.connected;
}

function startRound(state: GameState, psychicId: string, ctx: EngineContext): void {
  const theme = drawTheme(state.settings.categories, state.usedThemeIds, ctx.random);
  const guesserIds = state.players.filter((p) => p.id !== psychicId && isActive(state, p.id)).map((p) => p.id);
  const guesses: Record<string, Guess> = {};
  if (state.settings.guessMode === 'team') guesses[TEAM_KEY] = { value: NEEDLE_START, locked: false };
  else for (const id of guesserIds) guesses[id] = { value: NEEDLE_START, locked: false };

  state.roundIndex += 1;
  state.usedThemeIds.push(theme.id);
  state.round = {
    number: state.roundIndex,
    psychicId,
    theme,
    target: randomTarget(ctx.random),
    clue: null,
    guesserIds,
    guesses,
    result: null,
    rerolls: 0,
  };
  state.phase = 'prep';
}

function advance(state: GameState, ctx: EngineContext): void {
  if (state.roundIndex >= state.totalRounds) {
    state.phase = 'end';
    return;
  }
  const psychicId = nextPsychicId(state, state.round?.psychicId ?? null);
  if (!psychicId) throw new GameError('Plus aucun joueur connecté.');
  startRound(state, psychicId, ctx);
}

function reveal(state: GameState): void {
  const round = requireRound(state);
  const result = scoreRound(round, state.settings.guessMode);
  round.result = result;
  for (const [playerId, points] of Object.entries(result.pointsByPlayer)) {
    const player = getPlayer(state, playerId);
    if (player) player.score += points;
  }
  state.history.push({
    number: round.number,
    psychicId: round.psychicId,
    theme: round.theme,
    clue: round.clue ?? '',
    target: round.target!,
    result,
  });
  state.phase = 'reveal';
}

/**
 * Retire définitivement un joueur, y compris en pleine partie :
 * - s'il donnait l'indice, la manche est annulée et on passe au donneur suivant ;
 * - s'il devinait, on ne l'attend plus (la révélation peut se déclencher).
 */
function evictPlayer(state: GameState, playerId: string, ctx: EngineContext): void {
  const round = state.round;
  const roundActive = !!round && (state.phase === 'prep' || state.phase === 'clue' || state.phase === 'guess');
  const player = getPlayer(state, playerId)!;

  if (round && roundActive && round.psychicId === playerId) {
    player.connected = false; // exclu de la rotation et des devineurs de la manche suivante
    state.roundIndex -= 1;
    advance(state, ctx);
  } else if (round && roundActive) {
    round.guesserIds = round.guesserIds.filter((id) => id !== playerId);
    delete round.guesses[playerId];
  }

  removePlayer(state, playerId);
  revealIfComplete(state);
}

/** Révèle automatiquement quand toutes les réponses attendues sont verrouillées. */
function revealIfComplete(state: GameState): void {
  if (state.phase !== 'guess' || !state.round) return;
  const round = state.round;
  if (state.settings.guessMode === 'team') {
    if (round.guesses[TEAM_KEY]?.locked) reveal(state);
    return;
  }
  const expected = round.guesserIds.filter((id) => isActive(state, id));
  const anyLocked = Object.values(round.guesses).some((g) => g.locked);
  if (anyLocked && expected.every((id) => round.guesses[id]?.locked)) reveal(state);
}

// ─── Réglages ───────────────────────────────────────────────────────────────

export function sanitizeSettings(current: Settings, patch: Partial<Settings>): Settings {
  const next = { ...current };
  if (patch.roundsPerPlayer !== undefined) {
    if (!(ROUNDS_PER_PLAYER_OPTIONS as readonly number[]).includes(patch.roundsPerPlayer))
      throw new GameError('Nombre de manches invalide.');
    next.roundsPerPlayer = patch.roundsPerPlayer;
  }
  if (patch.guessMode !== undefined) {
    if (patch.guessMode !== 'individual' && patch.guessMode !== 'team') throw new GameError('Mode de réponse invalide.');
    next.guessMode = patch.guessMode;
  }
  if (patch.categories !== undefined) {
    const valid = patch.categories.filter((c): c is CategoryId => CATEGORY_IDS.includes(c));
    if (!valid.length) throw new GameError('Choisis au moins une catégorie.');
    next.categories = [...new Set(valid)];
  }
  return next;
}

// ─── Réducteur ──────────────────────────────────────────────────────────────

export function applyAction(
  state: GameState,
  action: GameAction,
  actorId: string,
  ctx: EngineContext = defaultContext,
): GameState {
  const draft = structuredClone(state);

  switch (action.type) {
    case 'updateSettings': {
      requireHost(draft, actorId);
      requirePhase(draft, 'lobby');
      draft.settings = sanitizeSettings(draft.settings, action.settings);
      break;
    }

    case 'startGame': {
      requireHost(draft, actorId);
      requirePhase(draft, 'lobby');
      const active = draft.mode === 'local' ? draft.players : connectedPlayers(draft);
      if (active.length < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs.`);
      for (const p of draft.players) p.score = 0;
      draft.history = [];
      draft.usedThemeIds = [];
      draft.roundIndex = 0;
      draft.totalRounds = draft.settings.roundsPerPlayer * active.length;
      // Premier donneur d'indice tiré au hasard, puis rotation dans l'ordre des joueurs.
      const first = active[Math.floor(ctx.random() * active.length)]!;
      startRound(draft, first.id, ctx);
      break;
    }

    case 'beginClue': {
      requirePhase(draft, 'prep');
      requirePsychic(requireRound(draft), actorId);
      draft.phase = 'clue';
      break;
    }

    case 'rerollTheme': {
      requirePhase(draft, 'prep', 'clue');
      const round = requireRound(draft);
      requirePsychic(round, actorId);
      if (round.rerolls >= MAX_REROLLS) throw new GameError('Plus de changement de thème possible pour cette manche.');
      const theme = drawTheme(draft.settings.categories, draft.usedThemeIds, ctx.random, round.theme.id);
      round.theme = theme;
      round.rerolls += 1;
      draft.usedThemeIds.push(theme.id);
      break;
    }

    case 'submitClue': {
      requirePhase(draft, 'clue');
      const round = requireRound(draft);
      requirePsychic(round, actorId);
      const clue = String(action.clue ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CLUE_LENGTH);
      if (!clue) throw new GameError('Écris un indice.');
      round.clue = clue;
      draft.phase = 'guess';
      break;
    }

    case 'moveNeedle': {
      requirePhase(draft, 'guess');
      const round = requireRound(draft);
      const key = guessKeyFor(draft, round, actorId);
      const guess = (round.guesses[key] ??= { value: NEEDLE_START, locked: false });
      if (guess.locked) throw new GameError('Réponse déjà validée.');
      guess.value = roundTo(clampPercent(Number(action.value)), 1);
      break;
    }

    case 'lockGuess': {
      requirePhase(draft, 'guess');
      const round = requireRound(draft);
      const key = guessKeyFor(draft, round, actorId);
      const guess = (round.guesses[key] ??= { value: NEEDLE_START, locked: false });
      if (guess.locked) break;
      if (action.value !== undefined) guess.value = roundTo(clampPercent(Number(action.value)), 1);
      guess.locked = true;
      revealIfComplete(draft);
      break;
    }

    case 'unlockGuess': {
      requirePhase(draft, 'guess');
      const round = requireRound(draft);
      const key = guessKeyFor(draft, round, actorId);
      const guess = round.guesses[key];
      if (guess) guess.locked = false;
      break;
    }

    case 'nextRound': {
      requireHost(draft, actorId);
      requirePhase(draft, 'reveal');
      advance(draft, ctx);
      break;
    }

    case 'skipRound': {
      requireHost(draft, actorId);
      requirePhase(draft, 'prep', 'clue', 'guess');
      // La manche annulée ne compte pas : on rejoue une manche avec le donneur suivant.
      draft.roundIndex -= 1;
      advance(draft, ctx);
      break;
    }

    case 'kickPlayer': {
      requireHost(draft, actorId);
      const target = getPlayer(draft, action.playerId);
      if (!target) throw new GameError('Ce joueur n’est plus dans le salon.');
      if (target.id === actorId) throw new GameError('Tu ne peux pas t’expulser toi-même.');
      evictPlayer(draft, target.id, ctx);
      break;
    }

    case 'endGame': {
      requireHost(draft, actorId);
      if (draft.phase === 'lobby') throw new GameError("La partie n'a pas commencé.");
      draft.phase = 'end';
      break;
    }

    case 'backToLobby': {
      requireHost(draft, actorId);
      requirePhase(draft, 'end');
      draft.phase = 'lobby';
      draft.round = null;
      draft.roundIndex = 0;
      draft.totalRounds = 0;
      draft.history = [];
      if (draft.mode === 'online') draft.players = draft.players.filter((p) => p.connected);
      for (const p of draft.players) p.score = 0;
      ensureHost(draft);
      break;
    }

    default: {
      const unknown: never = action;
      throw new GameError(`Action inconnue : ${JSON.stringify(unknown)}`);
    }
  }

  return draft;
}

/**
 * Événement système (serveur) : un joueur se connecte ou se déconnecte.
 * Peut déclencher la révélation si le dernier devineur attendu vient de partir.
 */
export function onConnectionChange(state: GameState, playerId: string, connected: boolean): GameState {
  const draft = structuredClone(state);
  const player = getPlayer(draft, playerId);
  if (!player) return state;
  player.connected = connected;
  ensureHost(draft);
  revealIfComplete(draft);
  return draft;
}

// ─── Sélecteurs ─────────────────────────────────────────────────────────────

export type Role = 'psychic' | 'guesser' | 'spectator';

export function roleOf(state: GameState, playerId: string | null): Role {
  const round = state.round;
  if (!round || !playerId) return 'spectator';
  if (round.psychicId === playerId) return 'psychic';
  if (round.guesserIds.includes(playerId)) return 'guesser';
  return 'spectator';
}

/** Devineurs qui n'ont pas encore validé (dans l'ordre des joueurs). */
export function pendingGuessers(state: GameState): string[] {
  const round = state.round;
  if (!round) return [];
  if (state.settings.guessMode === 'team') return round.guesses[TEAM_KEY]?.locked ? [] : [...round.guesserIds];
  return round.guesserIds.filter((id) => isActive(state, id) && !round.guesses[id]?.locked);
}
