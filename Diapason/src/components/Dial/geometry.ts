/**
 * Géométrie du cadran (coordonnées du viewBox SVG).
 * Valeur 0 % = extrême gauche, 50 % = sommet, 100 % = extrême droite.
 */
export const VB_W = 1000;
export const VB_H = 534;
export const CX = 500;
export const CY = 500;
export const R = 466;

/** Angle mathématique (radians, 0 = droite, π = gauche) pour une valeur 0–100. */
export function angleFor(value: number): number {
  return Math.PI * (1 - value / 100);
}

export function polar(radius: number, value: number): { x: number; y: number } {
  const a = angleFor(value);
  return { x: CX + radius * Math.cos(a), y: CY - radius * Math.sin(a) };
}

/** Rotation CSS (degrés) d'une aiguille dessinée verticalement (pointant sur 50 %). */
export function needleRotation(value: number): number {
  return (value - 50) * 1.8;
}

const clamp = (v: number) => Math.min(100, Math.max(0, v));

/** Secteur annulaire entre deux valeurs (tronqué aux bords du cadran). */
export function sectorPath(from: number, to: number, outer: number, inner = 0): string {
  const a = clamp(Math.min(from, to));
  const b = clamp(Math.max(from, to));
  if (b - a < 0.01) return '';
  const o1 = polar(outer, a);
  const o2 = polar(outer, b);
  if (inner <= 0) {
    return `M ${CX} ${CY} L ${o1.x} ${o1.y} A ${outer} ${outer} 0 0 1 ${o2.x} ${o2.y} Z`;
  }
  const i1 = polar(inner, a);
  const i2 = polar(inner, b);
  return `M ${i1.x} ${i1.y} L ${o1.x} ${o1.y} A ${outer} ${outer} 0 0 1 ${o2.x} ${o2.y} L ${i2.x} ${i2.y} A ${inner} ${inner} 0 0 0 ${i1.x} ${i1.y} Z`;
}

/** Convertit un point du viewBox en valeur 0–100 (sous l'axe, on se colle au bord le plus proche). */
export function pointToValue(x: number, y: number): number {
  const dx = x - CX;
  const dy = CY - y;
  let a = Math.atan2(dy, dx);
  if (dy < 0) a = dx < 0 ? Math.PI : 0;
  return clamp((1 - a / Math.PI) * 100);
}
