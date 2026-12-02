import { useMemo, type CSSProperties } from 'react';

const COLORS = ['#ff4d8d', '#ff8a5c', '#ffc857', '#8b5cf6', '#22d3ee', '#4ade80'];

/** Explosion de confettis (purement CSS) pour célébrer un tir parfait. */
export function Burst({ count = 36 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const dist = 140 + Math.random() * 220;
        return {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 80,
          r: Math.random() * 720 - 360,
          color: COLORS[i % COLORS.length],
          delay: Math.random() * 0.15,
          w: 6 + Math.random() * 6,
        };
      }),
    [count],
  );
  return (
    <div className="burst" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          style={
            {
              '--x': `${p.x}px`,
              '--y': `${p.y}px`,
              '--r': `${p.r}deg`,
              background: p.color,
              width: p.w,
              height: p.w * 0.45,
              animationDelay: `${p.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
