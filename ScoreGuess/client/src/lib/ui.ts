import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PLAYER_COLORS } from '../../../shared/constants.ts';
import { getStore } from '../net/store.ts';

/** Couleur d'une note : bleu (0) → vert → jaune → orange → rose/rouge (100) */
export function noteColor(note: number): string {
  const n = Math.max(0, Math.min(100, note));
  const hue = 215 - n * 2.15;
  return `hsl(${(hue + 360) % 360} 92% 62%)`;
}

export const playerColor = (i: number) => PLAYER_COLORS[i % PLAYER_COLORS.length];

/** Temps restant (secondes) jusqu'à une échéance serveur */
export function useCountdown(deadline: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  if (!deadline) return null;
  const serverNow = now + getStore().clockOffset;
  return Math.max(0, Math.ceil((deadline - serverNow) / 1000));
}

/** Anime un nombre de 0 jusqu'à `target` */
export function useCountUp(target: number, active: boolean, duration = 700): number {
  const [value, setValue] = useState(active ? 0 : target);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active, duration]);
  return value;
}

/**
 * Animation FLIP : quand l'ordre des éléments change, chaque élément glisse
 * depuis son ancienne position. Les éléments portent l'attribut data-flip="<clé>".
 */
export function useFlip<T extends HTMLElement>(deps: unknown[]) {
  const ref = useRef<T>(null);
  const rects = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const els = [...root.querySelectorAll<HTMLElement>('[data-flip]')];
    for (const el of els) {
      const key = el.dataset.flip!;
      const prev = rects.current.get(key);
      const next = el.getBoundingClientRect();
      if (prev) {
        const dy = prev.top - next.top;
        const dx = prev.left - next.left;
        if (dx || dy) {
          el.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
            { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' },
          );
        }
      }
      rects.current.set(key, next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export function vibrate(ms = 12) {
  try { navigator.vibrate?.(ms); } catch { /* non supporté */ }
}
