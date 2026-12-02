import { useState } from 'react';
import { CODE_LENGTH, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX } from '../../../shared/constants.ts';
import { noteColor } from '../lib/ui.ts';
import { actions, savedName } from '../net/store.ts';

const DEMO = [
  { note: 12, text: 'Perdre ses lunettes de soleil' },
  { note: 43, text: 'Rater son avion' },
  { note: 66, text: 'Tomber malade pendant le séjour' },
  { note: 91, text: 'Se faire voler toutes ses affaires' },
];

export function Home({ onCreate, initialCode }: { onCreate: () => void; initialCode?: string }) {
  const [mode, setMode] = useState<'idle' | 'join'>(initialCode ? 'join' : 'idle');
  const [code, setCode] = useState(initialCode ?? '');
  const [name, setName] = useState(savedName());
  const [busy, setBusy] = useState(false);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || code.length < CODE_LENGTH) return;
    setBusy(true);
    await actions.join(code, name.trim());
    setBusy(false);
  };

  return (
    <div className="screen home">
      <section className="hero">
        <div className="logo-big">Score<span>Guess</span></div>
        <p className="tagline">Une note secrète. Une idée. Un classement à deviner ensemble.</p>

        <div className="demo-stack" aria-hidden>
          {DEMO.map((d, i) => (
            <div key={d.note} className="demo-card" style={{ '--i': i, '--note': noteColor(d.note) } as React.CSSProperties}>
              <span className="demo-note">{d.note}</span>
              <span>{d.text}</span>
            </div>
          ))}
        </div>

        {mode === 'idle' ? (
          <div className="hero-actions">
            <button className="btn btn-primary btn-lg" onClick={onCreate}>Créer une partie</button>
            <button className="btn btn-secondary btn-lg" onClick={() => setMode('join')}>Rejoindre avec un code</button>
          </div>
        ) : (
          <form className="join-form panel" onSubmit={join}>
            <label>
              Code du salon
              <input
                className="input input-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH))}
                placeholder="ABCDE"
                autoFocus={!initialCode}
                autoComplete="off"
                inputMode="text"
              />
            </label>
            <label>
              Ton pseudo
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} placeholder="Ex. Camille" autoFocus={!!initialCode} />
            </label>
            <div className="row">
              <button type="button" className="btn btn-ghost" onClick={() => setMode('idle')}>Retour</button>
              <button className="btn btn-primary grow" disabled={busy || !name.trim() || code.length < CODE_LENGTH}>
                {busy ? 'Connexion…' : 'Rejoindre'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="how">
        <h3>Comment jouer ?</h3>
        <ol className="steps">
          <li>
            <span className="step-num">1</span>
            <div><b>Une note secrète</b><p>Chacun reçoit un nombre entre 0 et 100, visible de lui seul.</p></div>
          </li>
          <li>
            <span className="step-num">2</span>
            <div><b>Une proposition</b><p>Sur le thème du tour, proposez une idée qui correspond à votre note.</p></div>
          </li>
          <li>
            <span className="step-num">3</span>
            <div><b>Un classement collectif</b><p>Discutez et classez toutes les propositions de la plus petite à la plus grande note.</p></div>
          </li>
          <li>
            <span className="step-num">4</span>
            <div><b>La révélation</b><p>Les notes tombent une à une. Avez-vous lu dans les pensées de vos amis ?</p></div>
          </li>
        </ol>
        <p className="muted small center">De {MIN_PLAYERS} à {MAX_PLAYERS} joueurs · 10 à 20 minutes · Aucun compte requis</p>
      </section>
    </div>
  );
}
