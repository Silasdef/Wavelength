import { useCallback, useEffect, useState } from 'react';
import { CHAT_HISTORY_SIZE, type ChatMessage } from '../../shared/protocol.ts';
import { toast } from '../components/Toast.tsx';
import { getSocket } from '../net/socket.ts';

/** Messages du chat du salon courant (mode en ligne). */
export function useChat() {
  const socket = getSocket();
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    const onHistory = (history: ChatMessage[]) => setMessages(history);
    const onMessage = (message: ChatMessage) =>
      setMessages((prev) =>
        prev.some((m) => m.id === message.id) ? prev : [...prev, message].slice(-CHAT_HISTORY_SIZE),
      );
    socket.on('chat:history', onHistory);
    socket.on('chat:message', onMessage);
    return () => {
      socket.off('chat:history', onHistory);
      socket.off('chat:message', onMessage);
    };
  }, [socket]);

  const send = useCallback(
    (text: string) =>
      new Promise<boolean>((resolve) => {
        socket.emit('chat:send', text, (res) => {
          if (!res.ok) toast(res.error, 'error');
          resolve(res.ok);
        });
      }),
    [socket],
  );

  const clear = useCallback(() => setMessages([]), []);

  return { messages, send, clear };
}
