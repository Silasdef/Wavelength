import { CHAT_MAX, NAME_MAX, PROPOSAL_MAX } from '../../shared/constants.ts';

export function cleanText(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function cleanName(raw: unknown): string {
  return cleanText(raw, NAME_MAX);
}

export function cleanChat(raw: unknown): string {
  return cleanText(raw, CHAT_MAX);
}

const UNITS = ['zero', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix',
  'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix sept', 'dix huit', 'dix neuf'];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre vingt', 'quatre vingt'];

/** Écriture française (normalisée sans tirets ni accents) d'un nombre de 0 à 100 */
export function frenchNumber(n: number): string {
  if (n < 20) return UNITS[n];
  if (n === 100) return 'cent';
  const t = Math.floor(n / 10);
  let u = n % 10;
  if (t === 7 || t === 9) u += 10;
  if (u === 0) return t === 8 ? 'quatre vingts' : TENS[t];
  if ((u === 1 || u === 11) && t !== 8 && t !== 9) return `${TENS[t]} et ${UNITS[u]}`;
  return `${TENS[t]} ${UNITS[u]}`;
}

function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[-']/g, ' ').replace(/\s+/g, ' ');
}

/**
 * Valide une proposition. Retourne un message d'erreur ou null si elle est acceptable.
 * Interdit de donner sa note directement (en chiffres ou en lettres) ou toute note explicite.
 */
export function validateProposal(raw: unknown, note: number): { text: string; error: string | null } {
  const text = cleanText(raw, PROPOSAL_MAX + 1);
  if (text.length === 0) return { text, error: 'Ta proposition est vide.' };
  if (text.length > PROPOSAL_MAX) return { text, error: `${PROPOSAL_MAX} caractères maximum.` };

  if (new RegExp(`(^|\\D)0*${note}(\\D|$)`).test(text)) {
    return { text, error: 'Ta proposition ne doit pas contenir ta note !' };
  }
  if (/\d+\s*(\/\s*100|%|sur\s*100|pts?\b|points?\b)/i.test(text)) {
    return { text, error: 'Pas de score explicite dans ta proposition 😉' };
  }
  const norm = ` ${normalize(text)} `;
  const word = frenchNumber(note);
  // Les nombres trop courants (un, deux, dix…) restent autorisés pour ne pas bloquer des phrases normales.
  if (note > 10 && norm.includes(` ${word} `)) {
    return { text, error: 'Ta proposition ne doit pas contenir ta note, même en lettres !' };
  }
  return { text, error: null };
}
