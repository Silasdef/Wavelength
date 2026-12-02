# 🎛️ Diapason

Jeu d'intuition à jouer entre amis, **sur un même écran** ou **en ligne**.
Un thème, deux extrêmes (*Gentil ↔ Méchant*), une cible cachée sur un cadran : le donneur d'indice
donne un indice, les autres placent l'aiguille… et on révèle !

## Démarrage

Prérequis : **Node.js ≥ 22.18** (le serveur TypeScript est exécuté nativement par Node, sans compilation).

```bash
npm install
npm run dev        # client Vite (http://localhost:5173) + serveur temps réel (port 3001)
```

Production (un seul port, le serveur sert aussi le site) :

```bash
npm run build
npm start          # http://localhost:3001  (PORT=8080 npm start pour changer)
```

Pour jouer en ligne à plusieurs sur le même réseau Wi-Fi, ouvrez l'adresse « Network » affichée par Vite
(ou `http://<ip-de-la-machine>:3001` en production). Pour jouer via Internet, déployez le serveur Node
sur n'importe quel hébergeur supportant les WebSockets (Render, Fly.io, Railway, un VPS…).

Autres commandes : `npm test` (tests du moteur), `npm run typecheck`.

## Règles

| Distance aiguille ↔ cible | Points |
| ------------------------- | ------ |
| ≤ 2,5 %                   | 4      |
| ≤ 7,5 %                   | 3      |
| ≤ 12,5 %                  | 2      |
| au-delà                   | 0      |

- **Individuel** : chaque devineur a sa propre aiguille ; le donneur d'indice marque la moyenne arrondie de ses devineurs.
- **Équipe** : une aiguille commune (synchronisée en direct en ligne) ; tout le monde marque les mêmes points.
- Chaque joueur est donneur d'indice 1, 2 ou 3 fois (réglable). Le premier est tiré au hasard, puis rotation.
- Le donneur d'indice peut changer de thème 3 fois par manche.

## Architecture

```
shared/                  ← logique pure, partagée client + serveur
  types.ts               types de l'état de jeu et des actions
  constants.ts           réglages globaux (bornes, couleurs, réglages par défaut)
  engine.ts              moteur : réducteur applyAction(state, action, acteur) + sélecteurs
  scoring.ts             bandes de score, calcul d'une manche, classement
  players.ts             ajout/retrait, connexion, hôte, rotation du donneur d'indice
  view.ts                vue filtrée par joueur (la cible n'est jamais envoyée aux devineurs)
  protocol.ts            contrat des événements Socket.IO
  themes/                banque de thèmes (une catégorie = un fichier dans data/)
server/
  index.ts               serveur HTTP (fichiers statiques) + Socket.IO
  rooms.ts               salons : codes, connexions/déconnexions, diffusion des états
src/                     ← client React
  game/                  contrôleurs local / en ligne + logique d'affichage des étapes
  components/            composants visuels (Dial = cadran interactif, Scoreboard, …)
  screens/               écrans (accueil, mode, configuration, salon, jeu, fin)
  styles/                CSS (tokens, écrans, jeu)
```

**Principe clé** : le même moteur (`shared/engine.ts`) tourne dans le navigateur en mode local et sur le
serveur en mode en ligne. Les règles sont donc identiques et testées une seule fois.
En ligne, le serveur fait autorité : il valide chaque action et envoie à chaque joueur une vue filtrée.

### Ajouter des thèmes

Ajoutez une ligne `['Extrême gauche', 'Extrême droite']` dans le fichier de la catégorie voulue
(`shared/themes/data/*.ts`). Pour une nouvelle catégorie : créez le fichier, puis déclarez-la dans
`CategoryId` (`shared/types.ts`), `CATEGORIES` (`shared/themes/categories.ts`) et le registre de
`shared/themes/index.ts`.

### Robustesse en ligne

- Reconnexion automatique (rechargement de page, coupure réseau) grâce à un identifiant par onglet.
- Si l'hôte part, un autre joueur devient hôte. Si le donneur d'indice part, l'hôte peut passer la manche.
- Un devineur qui se déconnecte n'est plus attendu : la révélation se déclenche sans lui.
- Les nouveaux venus peuvent rejoindre en cours de partie (ils jouent à partir de la manche suivante).
- Les salons vides sont supprimés après 10 minutes.
