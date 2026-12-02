/**
 * Catalogue des jeux de la ludothèque.
 *
 * - `type: 'static'`  → simple site statique, servi directement par le lanceur sous `/<id>/`.
 * - `type: 'node'`    → jeu avec son propre serveur temps réel : le lanceur l'installe,
 *                       le construit si besoin, puis le démarre sur `port`.
 */
export const GAMES = [
  {
    id: 'diapason',
    dir: 'Diapason',
    type: 'node',
    port: 3001,
    name: 'Diapason',
    tagline: "Trouvez la bonne fréquence",
    description:
      "Un thème, deux extrêmes, une cible cachée sur un cadran. Le donneur d'indice guide, les autres placent l'aiguille… et on révèle !",
    players: '2+ joueurs',
    modes: ['Même écran', 'En ligne'],
    icon: '🎛️',
    colors: ['#8b5cf6', '#22d3ee'],
    // fichiers/dossiers dont la modification impose une reconstruction
    sources: ['src', 'shared', 'index.html', 'public', 'vite.config.ts'],
  },
  {
    id: 'scoreguess',
    dir: 'ScoreGuess',
    type: 'node',
    port: 3210,
    name: 'ScoreGuess',
    tagline: "Classez l'invisible",
    description:
      'Chacun reçoit une note secrète de 0 à 100 et propose une idée sur un thème. Ensemble, classez toutes les propositions sans connaître les notes !',
    players: '3 à 10 joueurs',
    modes: ['En ligne'],
    icon: '🎲',
    colors: ['#f59e0b', '#ef4444'],
    sources: ['client', 'shared', 'vite.config.ts'],
  },
  {
    id: 'refrain',
    dir: 'songlessfr',
    type: 'static',
    name: 'Refrain',
    tagline: 'Devine la chanson',
    description:
      "Écoute un extrait minuscule. Raté ? Il s'allonge. Six essais pour trouver le titre — chansons françaises et anglaises.",
    players: 'Solo',
    modes: ['Défi du jour', 'Partie libre'],
    icon: '🎵',
    colors: ['#ff4f8b', '#ffb547'],
    // fichiers jamais exposés par le serveur statique
    hidden: ['tools'],
  },
];
