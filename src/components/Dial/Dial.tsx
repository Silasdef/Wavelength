import { motion } from 'motion/react';
import { useCallback, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { SCORE_BANDS } from '../../../shared/scoring.ts';
import { CX, CY, R, VB_H, VB_W, needleRotation, pointToValue, polar, sectorPath } from './geometry.ts';
import './Dial.css';

export interface NeedleSpec {
  id: string;
  value: number;
  color: string;
  label?: string;
}

export type TargetMode = 'hidden' | 'visible' | 'reveal';

interface DialProps {
  leftLabel: string;
  rightLabel: string;
  /** Aiguille principale. `null` = pas d'aiguille principale. */
  value?: number | null;
  mainColor?: string;
  interactive?: boolean;
  onChange?: (value: number) => void;
  onChangeEnd?: (value: number) => void;
  target?: number | null;
  targetMode?: TargetMode;
  /** Aiguilles secondaires (réponses des autres joueurs). */
  needles?: NeedleSpec[];
  /** Animation d'attente (balayage). */
  scanning?: boolean;
  showReadout?: boolean;
}

export const BAND_COLORS: Record<number, string> = { 4: '#ff4d8d', 3: '#ff8a5c', 2: '#ffc857' };

const NEEDLE_LEN = R - 34;
const TICKS = Array.from({ length: 41 }, (_, i) => i * 2.5);

function Needle({ value, color, label, main, dragging }: NeedleSpec & { main?: boolean; dragging?: boolean }) {
  const deg = needleRotation(value);
  const len = main ? NEEDLE_LEN : NEEDLE_LEN - 26;
  const w = main ? 11 : 7;
  const tipY = CY - len;
  return (
    <g
      className={`dial-needle${main ? ' is-main' : ''}${dragging ? ' is-dragging' : ''}`}
      style={{ transform: `rotate(${deg}deg)` }}
    >
      <path d={`M ${CX - w} ${CY} L ${CX - 2} ${tipY} L ${CX + 2} ${tipY} L ${CX + w} ${CY} Z`} fill={color} />
      <circle cx={CX} cy={tipY} r={main ? 15 : 17} fill={color} className="dial-needle-tip" />
      {label && (
        <text x={CX} y={tipY} transform={`rotate(${-deg} ${CX} ${tipY})`} className="dial-needle-label">
          {label}
        </text>
      )}
    </g>
  );
}

export function Dial({
  leftLabel,
  rightLabel,
  value = null,
  mainColor = '#ffffff',
  interactive = false,
  onChange,
  onChangeEnd,
  target = null,
  targetMode = 'hidden',
  needles = [],
  scanning = false,
  showReadout = true,
}: DialProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);
  const lastValue = useRef<number | null>(value);
  lastValue.current = value;

  const valueFromEvent = useCallback((e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return Math.round(pointToValue(p.x, p.y) * 10) / 10;
  }, []);

  const handleDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const v = valueFromEvent(e);
    if (v !== null) {
      lastValue.current = v;
      onChange?.(v);
    }
  };
  const handleMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || !dragging) return;
    const v = valueFromEvent(e);
    if (v !== null) {
      lastValue.current = v;
      onChange?.(v);
    }
  };
  const handleUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (lastValue.current !== null) onChangeEnd?.(lastValue.current);
  };
  const handleKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!interactive || value === null) return;
    const step = e.shiftKey ? 5 : 1;
    let next: number | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - step;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + step;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = 100;
    if (next === null) return;
    e.preventDefault();
    next = Math.min(100, Math.max(0, Math.round(next * 10) / 10));
    onChange?.(next);
    onChangeEnd?.(next);
  };

  const showTarget = target !== null && targetMode !== 'hidden';
  const bandsOuterFirst = [...SCORE_BANDS].sort((a, b) => b.halfWidth - a.halfWidth);
  const ids = { face: `face${uid}`, rim: `rim${uid}`, reveal: `reveal${uid}`, scan: `scan${uid}`, glow: `glow${uid}` };

  return (
    <div className={`dial${interactive ? ' is-interactive' : ''}`}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="dial-svg"
        role={interactive ? 'slider' : 'img'}
        aria-label={`Cadran de ${leftLabel} à ${rightLabel}`}
        aria-valuemin={interactive ? 0 : undefined}
        aria-valuemax={interactive ? 100 : undefined}
        aria-valuenow={interactive && value !== null ? Math.round(value) : undefined}
        tabIndex={interactive ? 0 : -1}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onKeyDown={handleKey}
      >
        <defs>
          <radialGradient id={ids.face} cx="50%" cy="100%" r="100%">
            <stop offset="0%" stopColor="#1c1f3a" />
            <stop offset="70%" stopColor="#121429" />
            <stop offset="100%" stopColor="#0e1022" />
          </radialGradient>
          <linearGradient id={ids.rim} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#8b5cf6" />
            <stop offset="50%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
          <radialGradient id={ids.scan} cx="50%" cy="100%" r="100%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0" />
            <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.35" />
          </radialGradient>
          <filter id={ids.glow} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
          {targetMode === 'reveal' && (
            <clipPath id={ids.reveal}>
              <motion.circle
                cx={CX}
                cy={CY}
                initial={{ r: 0 }}
                animate={{ r: R + 10 }}
                transition={{ duration: 1.1, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
              />
            </clipPath>
          )}
        </defs>

        {/* Halo + jante */}
        <path d={sectorPath(0, 100, R + 22, R + 6)} fill={`url(#${ids.rim})`} filter={`url(#${ids.glow})`} opacity={0.45} />
        <path d={sectorPath(0, 100, R + 20, R + 8)} fill={`url(#${ids.rim})`} />
        <path d={sectorPath(0, 100, R + 8)} fill={`url(#${ids.face})`} />

        {/* Graduations */}
        <g className="dial-ticks">
          {TICKS.map((t) => {
            const major = t % 10 === 0;
            const mid = t % 5 === 0;
            const a = polar(R - 6, t);
            const b = polar(R - (major ? 34 : mid ? 24 : 16), t);
            return (
              <line
                key={t}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={major ? 'is-major' : mid ? 'is-mid' : undefined}
              />
            );
          })}
        </g>

        {/* Balayage d'attente */}
        {scanning && (
          <g className="dial-scan">
            <path d={sectorPath(44, 56, R - 2, 40)} fill={`url(#${ids.scan})`} />
          </g>
        )}

        {/* Zone cible */}
        {showTarget && (
          <g
            className={`dial-target${targetMode === 'reveal' ? ' is-revealing' : ''}`}
            clipPath={targetMode === 'reveal' ? `url(#${ids.reveal})` : undefined}
          >
            {bandsOuterFirst.map((band) => (
              <path
                key={band.points}
                d={sectorPath(target - band.halfWidth, target + band.halfWidth, R - 2, 64)}
                fill={BAND_COLORS[band.points]}
              />
            ))}
            {bandsOuterFirst.flatMap((band, i) => {
              const inner = bandsOuterFirst[i + 1]?.halfWidth ?? 0;
              const offsets = inner === 0 ? [0] : [-(band.halfWidth + inner) / 2, (band.halfWidth + inner) / 2];
              return offsets
                .map((o) => target + o)
                .filter((v) => v >= 1.5 && v <= 98.5)
                .map((v) => {
                  const p = polar(R - 70, v);
                  return (
                    <text key={`${band.points}-${v}`} x={p.x} y={p.y} className="dial-band-label">
                      {band.points}
                    </text>
                  );
                });
            })}
          </g>
        )}

        {/* Axe horizontal */}
        <line x1={CX - R - 20} y1={CY} x2={CX + R + 20} y2={CY} className="dial-base" />

        {/* Aiguilles */}
        {needles.map((n) => (
          <Needle key={n.id} {...n} />
        ))}
        {value !== null && <Needle id="main" value={value} color={mainColor} main dragging={dragging} />}

        {/* Moyeu */}
        <circle cx={CX} cy={CY} r={34} className="dial-hub" />
        <circle cx={CX} cy={CY} r={12} fill={value !== null ? mainColor : '#2a2d4d'} />
      </svg>

      <div className="dial-labels">
        <span className="dial-label is-left">
          <span className="dial-label-arrow">←</span>
          {leftLabel}
        </span>
        <span className="dial-readout" aria-live="polite">
          {showReadout && value !== null && (
            <>
              {Math.round(value)}
              <small>%</small>
            </>
          )}
        </span>
        <span className="dial-label is-right">
          {rightLabel}
          <span className="dial-label-arrow">→</span>
        </span>
      </div>
    </div>
  );
}
