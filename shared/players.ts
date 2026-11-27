/**
 * Gestion des joueurs : ajout, retrait, connexion, hôte, rotation du donneur d'indice.
 * Toutes les fonctions mutent l'état reçu (appelées sur un brouillon cloné par le moteur ou le serveur).
 */
import { MAX_NAME_LENGTH, MAX_PLAYERS, PLAYER_COLORS } from './constants.ts';
import { GameError } from './errors.ts';
import type { GameState, Player } from './types.ts';

export function sanitizeName(raw: string): string {
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
  if (!name) throw new GameError('Choisis un pseudo.');
  return name;
}

function uniqueName(state: GameState, name: string, selfId: string): string {
  const taken = new Set(state.players.filter((p) => p.id !== selfId).map((p) => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const candidate = `${name.slice(0, MAX_NAME_LENGTH - 3)} ${i}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

function pickColor(state: GameState): string {
  const used = new Set(state.players.map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[state.players.length % PLAYER_COLORS.length]!;
}

export function getPlayer(state: GameState, id: string | null | undefined): Player | undefined {
  return id ? state.players.find((p) => p.id === id) : undefined;
}

export function addPlayer(state: GameState, id: string, rawName: string): Player {
  const existing = getPlayer(state, id);
  if (existing) {
    existing.connected = true;
    return existing;
  }
  if (state.players.length >= MAX_PLAYERS) throw new GameError(`La partie est complète (${MAX_PLAYERS} joueurs max).`);
  const player: Player = {
    id,
    name: uniqueName(state, sanitizeName(rawName), id),
    color: pickColor(state),
    score: 0,
    connected: true,
  };
  state.players.push(player);
  ensureHost(state);
  return player;
}

export function removePlayer(state: GameState, id: string): void {
  state.players = state.players.filter((p) => p.id !== id);
  ensureHost(state);
}

export function setConnected(state: GameState, id: string, connected: boolean): void {
  const player = getPlayer(state, id);
  if (!player) return;
  player.connected = connected;
  ensureHost(state);
}

/** Garantit qu'un joueur connecté est hôte (transfert automatique si l'hôte part). */
export function ensureHost(state: GameState): void {
  const host = getPlayer(state, state.hostId);
  if (host?.connected) return;
  const next = state.players.find((p) => p.connected);
  if (next) state.hostId = next.id;
  else if (!host) state.hostId = state.players[0]?.id ?? null;
}

export function connectedPlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.connected);
}

/** Prochain donneur d'indice : joueur suivant dans l'ordre, en sautant les déconnectés. */
export function nextPsychicId(state: GameState, currentId: string | null): string | null {
  const players = state.players;
  if (!players.length) return null;
  const start = currentId ? players.findIndex((p) => p.id === currentId) : -1;
  for (let step = 1; step <= players.length; step++) {
    const candidate = players[(start + step + players.length) % players.length]!;
    if (candidate.connected) return candidate.id;
  }
  return null;
}
