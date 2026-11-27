/** Accès typé et tolérant aux erreurs au stockage du navigateur. */
function read<T>(store: Storage, key: string): T | null {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(store: Storage, key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) store.removeItem(key);
    else store.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage indisponible (navigation privée…) */
  }
}

export const local = {
  get: <T,>(key: string) => read<T>(localStorage, key),
  set: (key: string, value: unknown) => write(localStorage, key, value),
};

/** sessionStorage : propre à chaque onglet, survit au rechargement. */
export const session = {
  get: <T,>(key: string) => read<T>(sessionStorage, key),
  set: (key: string, value: unknown) => write(sessionStorage, key, value),
};

export const KEYS = {
  localGame: 'diapason:local-game',
  lastName: 'diapason:name',
  lastLocalPlayers: 'diapason:local-players',
  playerId: 'diapason:player-id',
  onlineSession: 'diapason:online-session',
} as const;
