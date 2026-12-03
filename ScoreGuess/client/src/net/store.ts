import { useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  Ack, ChatMessage, ClientToServerEvents, JoinResult, PrivateState, PublicRoomState, RoomSettings, ServerToClientEvents,
} from '../../../shared/types.ts';

/** Sous-chemin où le jeu est servi, sans « / » final (ex. « /scoreguess » derrière la Ludothèque, « » sinon). */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Chemin de la page relatif au jeu (sans le sous-chemin), ex. « /r/ABCDE ». */
export function appPath(pathname = location.pathname): string {
  return pathname.startsWith(BASE) ? pathname.slice(BASE.length) || '/' : pathname;
}

type Status = 'connecting' | 'online' | 'offline';

export interface Session {
  code: string;
  token: string;
  name: string;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error' | 'success';
}

export interface GameStore {
  status: Status;
  room: PublicRoomState | null;
  me: PrivateState | null;
  chat: ChatMessage[];
  unread: number;
  session: Session | null;
  toast: Toast | null;
  /** Décalage horloge serveur - horloge locale (ms) */
  clockOffset: number;
}

const SESSION_KEY = 'scoreguess:session';
const NAME_KEY = 'scoreguess:name';

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const s = raw ? (JSON.parse(raw) as Session) : null;
    // Un lien d'invitation vers un autre salon prime sur la session mémorisée
    const linked = appPath().match(/^\/r\/([A-Za-z0-9]+)/)?.[1]?.toUpperCase();
    if (s && linked && linked !== s.code) return null;
    return s;
  } catch {
    return null;
  }
}

let state: GameStore = {
  status: 'connecting',
  room: null,
  me: null,
  chat: [],
  unread: 0,
  session: loadSession(),
  toast: null,
  clockOffset: 0,
};

const listeners = new Set<() => void>();
function set(patch: Partial<GameStore>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useStore<T>(selector: (s: GameStore) => T): T {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => selector(state),
  );
}
export const getStore = () => state;

// ───────────────────────────── Socket ─────────────────────────────

// En production séparée (site sur Netlify, serveur sur Render), VITE_SERVER_URL pointe vers le serveur.
// Sinon, connexion au même domaine que la page.
const SERVER_URL: string | undefined = import.meta.env.VITE_SERVER_URL || undefined;

export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL as string, {
  path: SERVER_URL ? '/socket.io' : `${import.meta.env.BASE_URL}socket.io`,
  transports: ['websocket', 'polling'],
  reconnectionDelayMax: 3000,
});

socket.on('connect', () => {
  set({ status: 'online' });
  // Reconnexion automatique au salon (rafraîchissement, coupure réseau…)
  const s = state.session;
  if (s) {
    socket.emit('room:join', { code: s.code, name: s.name, token: s.token }, (r) => {
      if (!r.ok) {
        clearSession();
        set({ room: null, me: null });
        toast(r.error === 'Salon introuvable. Vérifie le code.' ? 'Ce salon n’existe plus.' : r.error, 'error');
      }
    });
  }
});
socket.on('disconnect', () => set({ status: 'offline' }));
socket.io.on('reconnect_attempt', () => set({ status: 'connecting' }));

socket.on('room:state', (room) => set({ room, clockOffset: room.serverTime - Date.now() }));
socket.on('player:private', (me) => set({ me }));
socket.on('chat:history', (chat) => set({ chat, unread: 0 }));
socket.on('chat:message', (m) => set({ chat: [...state.chat.slice(-80), m], unread: state.unread + (m.system ? 0 : 1) }));
socket.on('room:kicked', () => {
  clearSession();
  set({ room: null, me: null, chat: [] });
  toast('Tu as été exclu du salon.', 'error');
  navigate('/');
});

// ───────────────────────────── Actions ─────────────────────────────

function saveSession(s: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  localStorage.setItem(NAME_KEY, s.name);
  set({ session: s });
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  set({ session: null });
}

export const savedName = () => localStorage.getItem(NAME_KEY) ?? '';

let toastId = 0;
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const t = { id: ++toastId, text, kind };
  set({ toast: t });
  setTimeout(() => state.toast?.id === t.id && set({ toast: null }), 3500);
}

export function navigate(path: string) {
  if (location.pathname !== BASE + path) history.pushState(null, '', BASE + path);
}

function onJoined(r: Ack<JoinResult>, name: string): boolean {
  if (!r.ok) {
    toast(r.error, 'error');
    return false;
  }
  saveSession({ code: r.code, token: r.token, name });
  navigate(`/r/${r.code}`);
  return true;
}

export const actions = {
  async create(name: string, settings: Partial<RoomSettings>) {
    const r = await socket.timeout(8000).emitWithAck('room:create', { name, settings }).catch(() => null);
    return r ? onJoined(r, name) : (toast('Serveur injoignable.', 'error'), false);
  },
  async join(code: string, name: string) {
    const token = state.session?.code === code.toUpperCase() ? state.session.token : undefined;
    const r = await socket.timeout(8000).emitWithAck('room:join', { code, name, token }).catch(() => null);
    return r ? onJoined(r, name) : (toast('Serveur injoignable.', 'error'), false);
  },
  leave() {
    socket.emit('room:leave');
    clearSession();
    set({ room: null, me: null, chat: [] });
    navigate('/');
  },
  settings: (p: Partial<RoomSettings>) => socket.emit('room:settings', p),
  kick: (playerId: string) => socket.emit('room:kick', { playerId }),
  async start() {
    const r = await socket.emitWithAck('game:start');
    if (!r.ok) toast(r.error, 'error');
  },
  skip: () => socket.emit('game:skip'),
  restart: () => socket.emit('game:restart'),
  draft: (text: string) => socket.emit('proposal:draft', { text }),
  async submit(text: string): Promise<string | null> {
    const r = await socket.timeout(8000).emitWithAck('proposal:submit', { text }).catch(() => null);
    if (!r) return 'Connexion perdue, réessaie.';
    return r.ok ? null : r.error;
  },
  move: (cardId: string, toIndex: number) => socket.emit('ranking:move', { cardId, toIndex }),
  drag: (cardId: string | null) => socket.emit('ranking:drag', { cardId }),
  agree: (agree: boolean) => socket.emit('ranking:agree', { agree }),
  ready: () => socket.emit('round:ready'),
  chat: (text: string) => socket.emit('chat:send', { text }),
  markRead: () => state.unread && set({ unread: 0 }),
};
