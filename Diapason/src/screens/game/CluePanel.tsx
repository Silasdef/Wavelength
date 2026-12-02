import { useState, type FormEvent } from 'react';
import { MAX_CLUE_LENGTH, MAX_REROLLS } from '../../../shared/constants.ts';
import type { Round } from '../../../shared/types.ts';
import { Button } from '../../components/Button.tsx';

interface CluePanelProps {
  round: Round;
  onSubmit: (clue: string) => void;
  onReroll: () => void;
}

export function CluePanel({ round, onSubmit, onReroll }: CluePanelProps) {
  const [clue, setClue] = useState('');
  const remaining = MAX_REROLLS - round.rerolls;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (clue.trim()) onSubmit(clue.trim());
  };

  return (
    <form className="clue-panel" onSubmit={submit}>
      <div className="clue-input-wrap">
        <input
          className="input input-lg clue-input"
          value={clue}
          maxLength={MAX_CLUE_LENGTH}
          placeholder="Ton indice…"
          aria-label="Ton indice"
          onChange={(e) => setClue(e.target.value)}
          autoFocus
          autoComplete="off"
        />
        <span className="clue-count">
          {clue.length}/{MAX_CLUE_LENGTH}
        </span>
      </div>
      <div className="row-actions">
        <Button type="submit" size="lg" disabled={!clue.trim()}>
          Valider l’indice
        </Button>
        <Button variant="ghost" onClick={onReroll} disabled={remaining <= 0} title="Tirer un autre thème">
          🔀 Changer de thème ({remaining})
        </Button>
      </div>
    </form>
  );
}
