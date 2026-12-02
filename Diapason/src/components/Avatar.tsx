import type { Player } from '../../shared/types.ts';

export function Avatar({ player, size = 36 }: { player: Pick<Player, 'name' | 'color'>; size?: number }) {
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, background: player.color, fontSize: size * 0.44 }}
      aria-hidden
    >
      {player.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
