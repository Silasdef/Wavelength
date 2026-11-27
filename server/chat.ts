/** Chat d'un salon : historique borné, nettoyage des messages et anti-spam. */
import { randomUUID } from 'node:crypto';
import { GameError } from '../shared/errors.ts';
import { CHAT_HISTORY_SIZE, MAX_CHAT_LENGTH, type ChatMessage } from '../shared/protocol.ts';
import type { Player } from '../shared/types.ts';

/** Au plus BURST messages par fenêtre de WINDOW_MS, par joueur. */
const BURST = 5;
const WINDOW_MS = 5_000;

export class ChatLog {
  readonly messages: ChatMessage[] = [];
  private recent = new Map<string, number[]>();

  post(player: Player, raw: unknown): ChatMessage {
    const text = String(raw ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_CHAT_LENGTH);
    if (!text) throw new GameError('Message vide.');

    const now = Date.now();
    const times = (this.recent.get(player.id) ?? []).filter((t) => now - t < WINDOW_MS);
    if (times.length >= BURST) throw new GameError('Doucement ! Attends un peu avant de réécrire.');
    times.push(now);
    this.recent.set(player.id, times);

    return this.push({ id: randomUUID(), playerId: player.id, name: player.name, color: player.color, text, ts: now });
  }

  system(text: string): ChatMessage {
    return this.push({ id: randomUUID(), playerId: null, name: '', color: '', text, ts: Date.now() });
  }

  private push(message: ChatMessage): ChatMessage {
    this.messages.push(message);
    if (this.messages.length > CHAT_HISTORY_SIZE) this.messages.splice(0, this.messages.length - CHAT_HISTORY_SIZE);
    return message;
  }
}
