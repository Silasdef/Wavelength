import { randomBytes } from 'node:crypto';
import {
  CATEGORIES, DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS, ROUND_CHOICES, WRITING_TIME_CHOICES,
} from '../../shared/constants.ts';
import type {
  CategoryId, ChatMessage, Phase, PrivateState, PublicCard, PublicRoomState, RoomSettings, RoundResult, RoundSummary, Theme,
} from '../../shared/types.ts';
import { pickTheme } from '../themes/index.ts';
import { generateNotes, shuffle } from './notes.ts';
import { scoreRanking } from './scoring.ts';
import { cleanChat, cleanName, validateProposal } from './validation.ts';

export class GameError extends Error {}

export interface RoomOptions {
  /** Délai avant de considérer un joueur déconnecté comme parti */
  graceMs?: number;
  onUpdate?: (room: Room) => void;
  onChat?: (room: Room, msg: ChatMessage) => void;
  onKick?: (room: Room, playerId: string) => void;
}

interface Player {
  id: string;
  token: string;
  name: string;
  color: number;
  connected: boolean;
  sockets: Set<string>;
  score: number;
  joinedAt: number;
  graceTimer: NodeJS.Timeout | null;
  lastChat: number;
}

interface Card extends PublicCard {
  note: number;
}

interface Round {
  number: number;
  theme: Theme;
  deadline: number | null;
  participants: Set<string>;
  notes: Map<string, number>;
  drafts: Map<string, string>;
  submissions: Map<string, string>;
  cards: Card[];
  order: string[];
  dragging: Map<string, string>;
  agreed: Set<string>;
  ready: Set<string>;
  result: RoundResult | null;
}

const id = (bytes = 6) => randomBytes(bytes).toString('base64url');

export class Room {
  readonly code: string;
  phase: Phase = 'lobby';
  settings: RoomSettings = { ...DEFAULT_SETTINGS, categories: [...DEFAULT_SETTINGS.categories] };
  hostId: string | null = null;
  lastActivity = Date.now();

  private players = new Map<string, Player>();
  private round: Round | null = null;
  private history: RoundSummary[] = [];
  private teamScore = 0;
  private teamMax = 0;
  private usedThemes = new Set<string>();
  private chat: ChatMessage[] = [];
  private writingTimer: NodeJS.Timeout | null = null;
  private readonly graceMs: number;
  private readonly opts: RoomOptions;

  constructor(code: string, opts: RoomOptions = {}) {
    this.code = code;
    this.opts = opts;
    this.graceMs = opts.graceMs ?? 30_000;
  }

  // ───────────────────────────── Joueurs ─────────────────────────────

  get playerIds(): string[] {
    return [...this.players.keys()];
  }

  get connectedCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.connected) n++;
    return n;
  }

  get isEmpty(): boolean {
    return this.connectedCount === 0;
  }

  /** Ajoute un joueur ou reconnecte un joueur existant via son jeton secret. */
  join(rawName: string, socketId: string, token?: string): { playerId: string; token: string } {
    if (token) {
      const existing = [...this.players.values()].find((p) => p.token === token);
      if (existing) {
        existing.sockets.add(socketId);
        if (!existing.connected) {
          existing.connected = true;
          this.system(`${existing.name} est de retour`);
        }
        if (existing.graceTimer) clearTimeout(existing.graceTimer);
        existing.graceTimer = null;
        if (!this.hostId || !this.players.get(this.hostId)?.connected) this.ensureHost(existing.id);
        this.touch();
        return { playerId: existing.id, token: existing.token };
      }
    }

    let name = cleanName(rawName);
    if (!name) throw new GameError('Choisis un pseudo.');
    if (this.players.size >= MAX_PLAYERS) throw new GameError('Le salon est complet.');
    name = this.uniqueName(name);

    const used = new Set([...this.players.values()].map((p) => p.color));
    const color = [...PLAYER_COLORS.keys()].find((i) => !used.has(i)) ?? 0;
    const player: Player = {
      id: id(), token: id(18), name, color, connected: true, sockets: new Set([socketId]),
      score: 0, joinedAt: Date.now(), graceTimer: null, lastChat: 0,
    };
    this.players.set(player.id, player);
    if (!this.hostId) this.hostId = player.id;
    this.system(this.phase === 'lobby' || this.phase === 'ended'
      ? `${name} a rejoint le salon`
      : `${name} a rejoint la partie et jouera dès la prochaine manche`);
    this.touch();
    return { playerId: player.id, token: player.token };
  }

  /** Un socket se déconnecte (fermeture d'onglet, perte réseau…) */
  disconnect(playerId: string, socketId: string): void {
    const p = this.players.get(playerId);
    if (!p) return;
    p.sockets.delete(socketId);
    if (p.sockets.size > 0) return;
    p.connected = false;
    this.round?.dragging.forEach((holder, cardId) => holder === playerId && this.round!.dragging.delete(cardId));
    this.system(`${p.name} s'est déconnecté`);
    if (p.graceTimer) clearTimeout(p.graceTimer);
    p.graceTimer = setTimeout(() => this.onGraceExpired(playerId), this.graceMs);
    p.graceTimer.unref?.();
    // Les phases à consensus ne doivent pas rester bloquées par un absent
    this.checkProgress();
    this.touch();
  }

  /** Départ volontaire ou exclusion : le joueur est retiré du salon */
  leave(playerId: string, kicked = false): void {
    const p = this.players.get(playerId);
    if (!p) return;
    if (p.graceTimer) clearTimeout(p.graceTimer);
    this.players.delete(playerId);
    this.system(kicked ? `${p.name} a été exclu` : `${p.name} a quitté la partie`);
    if (kicked) this.opts.onKick?.(this, playerId);
    if (this.round) {
      this.round.agreed.delete(playerId);
      this.round.ready.delete(playerId);
      this.round.dragging.forEach((holder, cardId) => holder === playerId && this.round!.dragging.delete(cardId));
      if (this.phase === 'writing' && !this.round.submissions.has(playerId)) this.dropFromRound(playerId);
    }
    if (this.hostId === playerId) this.ensureHost();
    this.checkProgress();
    this.touch();
  }

  kick(byId: string, targetId: string): void {
    this.requireHost(byId);
    if (byId === targetId) throw new GameError('Tu ne peux pas t’exclure toi-même.');
    this.leave(targetId, true);
  }

  private onGraceExpired(playerId: string): void {
    const p = this.players.get(playerId);
    if (!p || p.connected) return;
    p.graceTimer = null;
    if (this.phase === 'lobby' || this.phase === 'ended') {
      this.leave(playerId);
      return;
    }
    if (this.phase === 'writing' && this.round?.participants.has(playerId) && !this.round.submissions.has(playerId)) {
      this.autoSubmitOrDrop(playerId);
    }
    if (this.hostId === playerId) this.ensureHost();
    this.checkProgress();
    this.touch();
  }

  private ensureHost(preferred?: string): void {
    const candidates = [...this.players.values()].sort((a, b) => a.joinedAt - b.joinedAt);
    const next = (preferred && this.players.get(preferred))
      || candidates.find((p) => p.connected)
      || candidates[0];
    const changed = next?.id !== this.hostId;
    this.hostId = next?.id ?? null;
    if (changed && next) this.system(`${next.name} est maintenant l'hôte`);
  }

  private uniqueName(name: string): string {
    const names = new Set([...this.players.values()].map((p) => p.name.toLowerCase()));
    if (!names.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) {
      const candidate = `${name.slice(0, 17)} ${i}`;
      if (!names.has(candidate.toLowerCase())) return candidate;
    }
  }

  private requireHost(playerId: string): void {
    if (playerId !== this.hostId) throw new GameError('Seul l’hôte peut faire ça.');
  }

  private requirePlayer(playerId: string): Player {
    const p = this.players.get(playerId);
    if (!p) throw new GameError('Joueur inconnu.');
    return p;
  }

  // ───────────────────────────── Paramètres ─────────────────────────────

  updateSettings(byId: string, patch: Partial<RoomSettings>): void {
    this.requireHost(byId);
    if (this.phase !== 'lobby' && this.phase !== 'ended') throw new GameError('Partie en cours.');
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    this.touch();
  }

  // ───────────────────────────── Déroulement ─────────────────────────────

  start(byId: string): void {
    this.requireHost(byId);
    if (this.phase !== 'lobby' && this.phase !== 'ended') throw new GameError('La partie a déjà commencé.');
    if (this.connectedCount < MIN_PLAYERS) throw new GameError(`Il faut au moins ${MIN_PLAYERS} joueurs connectés.`);
    // Les joueurs déconnectés restés dans le salon d'attente sont retirés
    for (const p of [...this.players.values()]) if (!p.connected) this.leave(p.id);
    for (const p of this.players.values()) p.score = 0;
    this.history = [];
    this.teamScore = 0;
    this.teamMax = 0;
    this.startRound(1);
  }

  private startRound(number: number): void {
    const participants = [...this.players.values()].filter((p) => p.connected).map((p) => p.id);
    if (participants.length < 2) {
      this.backToLobby('Pas assez de joueurs connectés pour continuer.');
      return;
    }
    const notes = generateNotes(participants.length);
    const theme = pickTheme(this.settings.categories, this.usedThemes);
    this.usedThemes.add(theme.id);
    const writingMs = this.settings.writingTime * 1000;
    this.round = {
      number,
      theme,
      deadline: writingMs ? Date.now() + writingMs : null,
      participants: new Set(participants),
      notes: new Map(participants.map((pid, i) => [pid, notes[i]])),
      drafts: new Map(),
      submissions: new Map(),
      cards: [],
      order: [],
      dragging: new Map(),
      agreed: new Set(),
      ready: new Set(),
      result: null,
    };
    this.phase = 'writing';
    this.clearWritingTimer();
    // +1,5 s de marge pour l'animation d'attribution côté client et la latence réseau
    if (writingMs) {
      this.writingTimer = setTimeout(() => this.onWritingTimeout(), writingMs + 1500);
      this.writingTimer.unref?.();
    }
    this.touch();
  }

  saveDraft(playerId: string, text: unknown): void {
    if (this.phase !== 'writing' || !this.round?.participants.has(playerId)) return;
    if (typeof text !== 'string') return;
    this.round.drafts.set(playerId, text.slice(0, 200));
  }

  submit(playerId: string, text: unknown): void {
    const r = this.round;
    if (this.phase !== 'writing' || !r) throw new GameError('Ce n’est pas le moment d’écrire.');
    if (!r.participants.has(playerId)) throw new GameError('Tu joueras à la prochaine manche.');
    if (r.submissions.has(playerId)) throw new GameError('Ta proposition est déjà validée.');
    const { text: clean, error } = validateProposal(text, r.notes.get(playerId)!);
    if (error) throw new GameError(error);
    const lower = clean.toLowerCase();
    if ([...r.submissions.values()].some((s) => s.toLowerCase() === lower)) {
      throw new GameError('Quelqu’un a déjà proposé exactement ça !');
    }
    r.submissions.set(playerId, clean);
    this.checkProgress();
    this.touch();
  }

  private autoSubmitOrDrop(playerId: string): void {
    const r = this.round!;
    const draft = r.drafts.get(playerId);
    if (draft) {
      const { text, error } = validateProposal(draft, r.notes.get(playerId)!);
      const dup = [...r.submissions.values()].some((s) => s.toLowerCase() === text.toLowerCase());
      if (!error && !dup) {
        r.submissions.set(playerId, text);
        return;
      }
    }
    this.dropFromRound(playerId);
  }

  private dropFromRound(playerId: string): void {
    const r = this.round;
    if (!r || !r.participants.has(playerId)) return;
    r.participants.delete(playerId);
    r.notes.delete(playerId);
    r.drafts.delete(playerId);
    const p = this.players.get(playerId);
    if (p) this.system(`${p.name} ne participe pas à cette manche`);
  }

  private onWritingTimeout(): void {
    this.writingTimer = null;
    if (this.phase !== 'writing' || !this.round) return;
    for (const pid of [...this.round.participants]) {
      if (!this.round.submissions.has(pid)) this.autoSubmitOrDrop(pid);
    }
    this.checkProgress();
    this.touch();
  }

  private toRanking(): void {
    const r = this.round!;
    this.clearWritingTimer();
    if (r.submissions.size < 2) {
      this.backToLobby('Pas assez de propositions pour classer : retour au salon.');
      return;
    }
    r.cards = shuffle([...r.submissions.entries()].map(([authorId, text]) => ({
      id: id(4), text, authorId, note: r.notes.get(authorId)!,
    })));
    r.order = r.cards.map((c) => c.id);
    r.deadline = null;
    this.phase = 'ranking';
  }

  move(playerId: string, cardId: string, toIndex: number): void {
    this.requirePlayer(playerId);
    const r = this.round;
    if (this.phase !== 'ranking' || !r) return;
    const from = r.order.indexOf(cardId);
    if (from === -1 || !Number.isInteger(toIndex)) return;
    const to = Math.max(0, Math.min(r.order.length - 1, toIndex));
    r.dragging.delete(cardId);
    if (from === to) { this.touch(); return; }
    r.order.splice(from, 1);
    r.order.splice(to, 0, cardId);
    // Tout changement invalide l'accord précédent
    r.agreed.clear();
    this.touch();
  }

  setDragging(playerId: string, cardId: string | null): void {
    const r = this.round;
    if (this.phase !== 'ranking' || !r || !this.players.has(playerId)) return;
    r.dragging.forEach((holder, c) => holder === playerId && r.dragging.delete(c));
    if (cardId && r.order.includes(cardId) && !r.dragging.has(cardId)) r.dragging.set(cardId, playerId);
    this.touch();
  }

  agree(playerId: string, value: boolean): void {
    this.requirePlayer(playerId);
    const r = this.round;
    if (this.phase !== 'ranking' || !r) return;
    if (value) r.agreed.add(playerId); else r.agreed.delete(playerId);
    this.checkProgress();
    this.touch();
  }

  private toReveal(): void {
    const r = this.round!;
    const result = scoreRanking(r.cards, r.order);
    r.result = result;
    r.dragging.clear();
    for (const [pid, pts] of Object.entries(result.playerPoints)) {
      const p = this.players.get(pid);
      if (p) p.score += pts;
    }
    this.teamScore += result.teamScore;
    this.teamMax += result.maxScore;
    this.history.push({
      number: r.number, theme: r.theme, percent: result.percent, teamScore: result.teamScore,
      maxScore: result.maxScore, perfect: result.perfect, cards: result.cards,
    });
    this.phase = 'reveal';
  }

  setReady(playerId: string): void {
    this.requirePlayer(playerId);
    if (this.phase !== 'reveal' || !this.round) return;
    this.round.ready.add(playerId);
    this.checkProgress();
    this.touch();
  }

  private nextRound(): void {
    const r = this.round!;
    if (r.number >= this.settings.rounds) {
      this.phase = 'ended';
      return;
    }
    this.startRound(r.number + 1);
  }

  /** L'hôte force le passage à l'étape suivante (joueur AFK, etc.) */
  skip(byId: string): void {
    this.requireHost(byId);
    if (this.phase === 'writing' && this.round) {
      for (const pid of [...this.round.participants]) {
        if (!this.round.submissions.has(pid)) this.autoSubmitOrDrop(pid);
      }
    } else if (this.phase === 'ranking') {
      this.toReveal();
    } else if (this.phase === 'reveal') {
      this.nextRound();
    }
    this.checkProgress();
    this.touch();
  }

  restart(byId: string): void {
    this.requireHost(byId);
    if (this.phase !== 'ended') return;
    this.backToLobby();
    this.touch();
  }

  private backToLobby(reason?: string): void {
    this.clearWritingTimer();
    this.phase = 'lobby';
    this.round = null;
    for (const p of [...this.players.values()]) if (!p.connected) this.leave(p.id);
    if (reason) this.system(reason);
  }

  /** Vérifie si la phase courante est terminée et enchaîne automatiquement. */
  private checkProgress(): void {
    const r = this.round;
    if (!r) return;
    const connected = [...this.players.values()].filter((p) => p.connected);
    if (this.phase === 'writing') {
      const pending = [...r.participants].filter((pid) => !r.submissions.has(pid));
      if (pending.length === 0) this.toRanking();
    } else if (this.phase === 'ranking') {
      if (connected.length > 0 && connected.every((p) => r.agreed.has(p.id))) this.toReveal();
    } else if (this.phase === 'reveal') {
      if (connected.length > 0 && connected.every((p) => r.ready.has(p.id))) this.nextRound();
    }
  }

  private clearWritingTimer(): void {
    if (this.writingTimer) clearTimeout(this.writingTimer);
    this.writingTimer = null;
  }

  // ───────────────────────────── Chat ─────────────────────────────

  sendChat(playerId: string, raw: unknown): void {
    const p = this.requirePlayer(playerId);
    const text = cleanChat(raw);
    const now = Date.now();
    if (!text || now - p.lastChat < 400) return;
    p.lastChat = now;
    this.pushChat({ id: id(), playerId, name: p.name, color: p.color, text, at: now });
  }

  get chatHistory(): ChatMessage[] {
    return this.chat;
  }

  private system(text: string): void {
    this.pushChat({ id: id(), playerId: '', name: '', color: 0, text, at: Date.now(), system: true });
  }

  private pushChat(msg: ChatMessage): void {
    this.chat.push(msg);
    if (this.chat.length > 60) this.chat.shift();
    this.opts.onChat?.(this, msg);
  }

  // ───────────────────────────── Vues ─────────────────────────────

  private touch(): void {
    this.lastActivity = Date.now();
    this.opts.onUpdate?.(this);
  }

  /** État visible par tous. Ne contient AUCUNE note avant la révélation. */
  publicState(): PublicRoomState {
    const r = this.round;
    const showCards = this.phase === 'ranking' || this.phase === 'reveal';
    return {
      code: this.code,
      phase: this.phase,
      settings: this.settings,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isHost: p.id === this.hostId,
        connected: p.connected,
        score: p.score,
        inRound: !!r?.participants.has(p.id),
        submitted: !!r?.submissions.has(p.id),
        agreed: !!r?.agreed.has(p.id),
        ready: !!r?.ready.has(p.id),
      })),
      round: r && this.phase !== 'lobby' ? {
        number: r.number,
        theme: r.theme,
        deadline: r.deadline,
        cards: showCards ? r.cards.map(({ id, text, authorId }) => ({ id, text, authorId })) : [],
        order: showCards ? [...r.order] : [],
        dragging: Object.fromEntries(r.dragging),
        result: this.phase === 'reveal' || this.phase === 'ended' ? r.result : null,
      } : null,
      history: this.history,
      teamScore: this.teamScore,
      teamMax: this.teamMax,
      serverTime: Date.now(),
    };
  }

  /** État privé : uniquement envoyé au joueur concerné. */
  privateState(playerId: string): PrivateState {
    const r = this.round;
    return {
      playerId,
      note: r?.notes.get(playerId) ?? null,
      submitted: r?.submissions.get(playerId) ?? null,
    };
  }

  dispose(): void {
    this.clearWritingTimer();
    for (const p of this.players.values()) if (p.graceTimer) clearTimeout(p.graceTimer);
  }
}

export function sanitizeSettings(s: Partial<RoomSettings>): RoomSettings {
  const rounds = ROUND_CHOICES.includes(Number(s.rounds)) ? Number(s.rounds) : DEFAULT_SETTINGS.rounds;
  const writingTime = WRITING_TIME_CHOICES.includes(Number(s.writingTime)) ? Number(s.writingTime) : DEFAULT_SETTINGS.writingTime;
  const valid = new Set(CATEGORIES.map((c) => c.id));
  const categories = Array.isArray(s.categories)
    ? [...new Set(s.categories.filter((c): c is CategoryId => valid.has(c as CategoryId)))]
    : [...DEFAULT_SETTINGS.categories];
  return { rounds, writingTime, categories: categories.length ? categories : [...DEFAULT_SETTINGS.categories] };
}
