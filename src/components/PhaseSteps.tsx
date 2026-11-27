import type { Phase } from '../../shared/types.ts';

const STEPS: { phase: Phase; label: string }[] = [
  { phase: 'prep', label: 'Préparation' },
  { phase: 'clue', label: 'Indice' },
  { phase: 'guess', label: 'Réponse' },
  { phase: 'reveal', label: 'Révélation' },
];

export function PhaseSteps({ phase }: { phase: Phase }) {
  const current = STEPS.findIndex((s) => s.phase === phase);
  return (
    <ol className="phase-steps" aria-label="Phases de la manche">
      {STEPS.map((s, i) => (
        <li
          key={s.phase}
          className={i === current ? 'is-current' : i < current ? 'is-done' : ''}
          aria-current={i === current ? 'step' : undefined}
        >
          <span className="phase-dot" />
          <span className="phase-label">{s.label}</span>
        </li>
      ))}
    </ol>
  );
}
