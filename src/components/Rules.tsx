import { SCORE_BANDS } from '../../shared/scoring.ts';
import { BAND_COLORS } from './Dial/Dial.tsx';

export function Rules() {
  return (
    <div className="rules">
      <ol className="rules-steps">
        <li>
          <strong>Un thème, deux extrêmes.</strong> Par exemple <em>Gentil ↔ Méchant</em>. Le cadran va de 0 % (gauche)
          à 100 % (droite).
        </li>
        <li>
          <strong>Une cible secrète.</strong> Seul le <em>donneur d’indice</em> voit où elle se cache sur le cadran.
        </li>
        <li>
          <strong>Un indice.</strong> Il donne un mot ou un nom qui correspond à cette position. Cible tout à droite
          sur <em>Gentil ↔ Méchant</em> ? « Dark Vador » fera l’affaire.
        </li>
        <li>
          <strong>On devine.</strong> Les autres discutent et placent l’aiguille là où ils pensent que se trouve la
          cible.
        </li>
        <li>
          <strong>Révélation !</strong> Plus l’aiguille est proche, plus on marque de points. Le donneur d’indice marque
          aussi : la moyenne de ses devineurs.
        </li>
      </ol>
      <div className="rules-bands">
        {SCORE_BANDS.map((b) => (
          <div key={b.points} className="rules-band">
            <span className="rules-band-chip" style={{ background: BAND_COLORS[b.points] }}>
              {b.points} pts
            </span>
            <span>
              {b.label} <small>(± {b.halfWidth} %)</small>
            </span>
          </div>
        ))}
        <div className="rules-band">
          <span className="rules-band-chip is-zero">0 pt</span>
          <span>Au-delà, c’est raté.</span>
        </div>
      </div>
      <p className="muted">
        Deux façons de deviner : <strong>individuel</strong> (chacun son aiguille) ou <strong>équipe</strong> (une
        aiguille commune, tout le monde partage les points).
      </p>
    </div>
  );
}
