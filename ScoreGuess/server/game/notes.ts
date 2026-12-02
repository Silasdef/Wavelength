import { randomInt } from 'node:crypto';

/**
 * Génère `count` notes distinctes entre 0 et 100, bien réparties.
 * L'intervalle est découpé en tranches égales et une note est tirée dans chaque
 * tranche (en évitant les bords pour garantir un écart minimal), puis les notes
 * sont mélangées. On obtient ainsi des écarts suffisants pour un classement
 * intéressant, sans que la distribution soit prévisible.
 */
export function generateNotes(count: number): number[] {
  if (count < 1 || count > 101) throw new Error('count invalide');
  const span = 101 / count;
  const notes: number[] = [];
  for (let i = 0; i < count; i++) {
    const start = Math.ceil(i * span);
    const end = Math.floor((i + 1) * span) - 1; // inclus
    const margin = end - start >= 4 ? 1 : 0;
    const lo = start + margin;
    const hi = Math.max(lo, end - margin);
    notes.push(randomInt(lo, hi + 1));
  }
  return shuffle(notes);
}

export function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
