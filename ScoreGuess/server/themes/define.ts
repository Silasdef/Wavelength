import type { CategoryId, Theme } from '../../shared/types.ts';

/** [énoncé, signification de 0, signification de 100] */
export type ThemeEntry = [title: string, low: string, high: string];

export function defineCategory(category: CategoryId, entries: ThemeEntry[]): Theme[] {
  return entries.map(([title, low, high], i) => ({ id: `${category}-${i + 1}`, category, title, low, high }));
}
