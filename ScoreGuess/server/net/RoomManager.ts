import { randomInt } from 'node:crypto';
import { CODE_LENGTH } from '../../shared/constants.ts';
import { Room, type RoomOptions } from '../game/Room.ts';

// Alphabet sans caractères ambigus (0/O, 1/I/L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const IDLE_TTL_MS = 10 * 60_000;

export class RoomManager {
  private rooms = new Map<string, Room>();
  private sweeper: NodeJS.Timeout;
  private readonly roomOptions: RoomOptions;

  constructor(roomOptions: RoomOptions) {
    this.roomOptions = roomOptions;
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref();
  }

  create(): Room {
    let code: string;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(0, ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(code, this.roomOptions);
    this.rooms.set(code, room);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(String(code ?? '').toUpperCase().trim());
  }

  get size(): number {
    return this.rooms.size;
  }

  /** Supprime les salons vides depuis trop longtemps */
  private sweep(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (room.isEmpty && now - room.lastActivity > IDLE_TTL_MS) {
        room.dispose();
        this.rooms.delete(code);
      }
    }
  }
}
