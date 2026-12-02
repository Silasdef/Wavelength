import { useCallback, useEffect, useRef, useState } from 'react';
import type { Ack, RoomSnapshot } from '../../shared/protocol.ts';
import type { GameAction } from '../../shared/types.ts';
import { toast } from '../components/Toast.tsx';
import { randomId } from '../lib/id.ts';
import { KEYS, local, session } from '../lib/storage.ts';
import { getSocket } from '../net/socket.ts';
import type { ConnectionStatus } from './controller.ts';

interface OnlineSession {
  code: string;
  name: string;
}

/** Identifiant de joueur stable pour l'onglet (permet de se reconnecter après un rechargement). */
export function getPlayerId(): string {
  let id = session.get<string>(KEYS.playerId);
  if (!id) {
    id = randomId();
    session.set(KEYS.playerId, id);
  }
  return id;
}

export function hasOnlineSession(): boolean {
  return !!session.get<OnlineSession>(KEYS.onlineSession);
}

export function useOnlineGame() {
  const socket = getSocket();
  const [status, setStatus] = useState<ConnectionStatus>(socket.connected ? 'online' : 'connecting');
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const sessionRef = useRef<OnlineSession | null>(session.get<OnlineSession>(KEYS.onlineSession));
  const [resuming, setResuming] = useState(!!sessionRef.current);

  const forget = useCallback(() => {
    sessionRef.current = null;
    session.set(KEYS.onlineSession, null);
    setSnapshot(null);
  }, []);

  useEffect(() => {
    const rejoin = () => {
      const s = sessionRef.current;
      if (!s) return;
      socket.emit('room:join', { ...s, playerId: getPlayerId() }, (res) => {
        if (!res.ok) {
          toast(res.error, 'error');
          forget();
        }
        setResuming(false);
      });
    };
    const onConnect = () => {
      setStatus('online');
      rejoin();
    };
    const onDisconnect = () => setStatus('offline');
    const onState = (snap: RoomSnapshot) => setSnapshot(snap);
    const onKicked = (reason: string) => {
      toast(reason, 'error');
      forget();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('room:state', onState);
    socket.on('room:kicked', onKicked);
    if (socket.connected) onConnect();
    else socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('room:state', onState);
      socket.off('room:kicked', onKicked);
    };
  }, [socket, forget]);

  const enter = useCallback(
    (name: string, code?: string) =>
      new Promise<boolean>((resolve) => {
        if (!socket.connected) {
          toast('Serveur injoignable. Vérifie ta connexion.', 'error');
          resolve(false);
          return;
        }
        const playerId = getPlayerId();
        const done = (res: Ack<{ code: string }>) => {
          if (!res.ok) {
            toast(res.error, 'error');
            resolve(false);
            return;
          }
          sessionRef.current = { code: res.data.code, name };
          session.set(KEYS.onlineSession, sessionRef.current);
          local.set(KEYS.lastName, name);
          resolve(true);
        };
        if (code) socket.emit('room:join', { playerId, name, code }, done);
        else socket.emit('room:create', { playerId, name }, done);
      }),
    [socket],
  );

  const leave = useCallback(() => {
    socket.emit('room:leave');
    forget();
  }, [socket, forget]);

  const dispatch = useCallback(
    (action: GameAction) => {
      socket.emit('game:action', action, (res) => {
        if (!res.ok) toast(res.error, 'error');
      });
    },
    [socket],
  );

  return { status, snapshot, resuming, enter, leave, dispatch };
}
