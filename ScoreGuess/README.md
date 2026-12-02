# ScoreGuess 🎲

Party game multijoueur dans le navigateur (3 à 10 joueurs). Chaque joueur reçoit une **note secrète entre 0 et 100** et propose une idée correspondante sur un thème. Le groupe doit ensuite **classer toutes les propositions** de la plus petite à la plus grande note, sans connaître les notes des autres.

## Démarrage

```bash
npm install
npm run dev          # serveur (port 3210) + client Vite (http://localhost:5173)
PORT=3300 npm run dev  # si le port 3210 est déjà pris
```

Production :

```bash
npm run build        # compile le client dans dist/
npm start            # sert le jeu et le temps réel sur http://localhost:3210
```

Autres commandes : `npm test` (logique de jeu + intégration Socket.IO) et `npm run typecheck`.

Node ≥ 23.6 est requis : le serveur est écrit en TypeScript et exécuté directement par Node, sans étape de compilation.

## Architecture

```
shared/              Types et constantes communs au client et au serveur
  types.ts           État public / privé, protocole d'événements Socket.IO
  constants.ts       Limites, barème, catégories, paramètres par défaut
server/
  index.ts           Express (fichiers statiques + /api/health) + Socket.IO
  game/              Logique de jeu pure, sans dépendance réseau
    Room.ts          Machine à états d'un salon (lobby → writing → ranking → reveal → ended)
    notes.ts         Génération des notes secrètes (distinctes et bien réparties)
    scoring.ts       Calcul du score (positions, séries, bonus parfait)
    validation.ts    Nettoyage des saisies, interdiction d'écrire sa note
  themes/            Banque de thèmes, un fichier par catégorie
  net/
    RoomManager.ts   Codes de salon, nettoyage des salons inactifs
    socket.ts        Branchement des événements Socket.IO vers Room
client/src/
  net/store.ts       Connexion temps réel, état global, actions, reconnexion automatique
  screens/           Accueil, création, salle d'attente, attribution, proposition,
                     classement, révélation, fin de partie
  components/        Avatars, thème, échelle, chat, confettis…
  lib/ui.ts          Couleurs des notes, compte à rebours, animations FLIP
  styles/global.css  Direction artistique
```

### Sécurité et anti-triche

- Les notes sont générées et conservées **uniquement côté serveur**.
- `Room.publicState()`, diffusé à tout le salon, ne contient aucune note avant la révélation. Chaque joueur reçoit sa note via `privateState()` sur un canal Socket.IO qui lui est propre.
- Les propositions restent cachées tant que tout le monde n'a pas validé.
- Le score est calculé par le serveur à partir de l'ordre qu'il détient.
- Un test d'intégration (`server/net/socket.test.ts`) vérifie qu'aucun client ne reçoit la note d'un autre joueur.

### Déroulement et règles

| Phase | Fin de la phase |
|---|---|
| **Écriture** : le joueur découvre sa note (carte à retourner), puis écrit sa proposition. Il peut la modifier jusqu'à la validation, qui la verrouille. | Tous les participants ont validé, ou le temps est écoulé (le brouillon est alors soumis s'il est valide). |
| **Classement** : l'ordre est partagé et modifiable par tout le monde en direct (glisser-déposer ou flèches ▲▼). On voit qui déplace quelle carte. | Tous les joueurs connectés ont cliqué « Valider le classement ». Un déplacement annule les validations. |
| **Révélation** : les notes apparaissent une à une, puis les cartes glissent vers le classement réel. Affichage des écarts, des séries et du score. | Tous les joueurs sont prêts. |

L'hôte peut forcer le passage à l'étape suivante (joueur absent, etc.).

### Score

- Carte à la bonne place : **100**, à 1 place près : **50**, à 2 places près : **20**.
- Série de N cartes consécutives bien placées : **+50 × (N−1)**.
- Classement parfait : **+150**.
- **Score d'équipe** : total de la manche, affiché aussi en pourcentage du maximum possible.
- **Score individuel** : points de sa propre carte (à quel point sa proposition était claire), plus 25 si elle fait partie d'une série.

### Déconnexions

- Chaque joueur a un jeton secret stocké dans `localStorage`. Après un rechargement ou une coupure réseau, il retrouve sa place, sa note et son score.
- Un joueur déconnecté a 30 s pour revenir. Passé ce délai, pendant l'écriture, son brouillon est soumis s'il est valide, sinon il est retiré de la manche. Dans le salon d'attente, il est retiré.
- Les phases à consensus (classement, prêt) n'attendent que les joueurs connectés.
- Si l'hôte part, le rôle passe automatiquement à un autre joueur.
- Un joueur qui arrive en cours de partie joue à partir de la manche suivante.

## Ajouter des thèmes

Ajoutez une ligne dans le fichier de la catégorie concernée (`server/themes/<catégorie>.ts`) :

```ts
['Les pires choses à dire à un premier rendez-vous', 'Charmant', 'Fuite immédiate'],
//  énoncé                                            sens de 0    sens de 100
```

Pour créer une nouvelle catégorie :
1. Créez un fichier avec `defineCategory('ma-categorie', [...])`.
2. Ajoutez l'identifiant au type `CategoryId` (`shared/types.ts`) et à `CATEGORIES` (`shared/constants.ts`).
3. Importez le fichier dans `server/themes/index.ts`.

## Mise en ligne (Netlify + Render)

Netlify n'héberge que des sites statiques : il ne peut pas faire tourner le serveur temps réel (WebSockets et salons en mémoire). On sépare donc :
- **le site** sur Netlify (`netlify.toml`) ;
- **le serveur** sur Render (`render.yaml`), gratuit et compatible WebSockets.

1. Poussez le projet sur GitHub.
2. **Render** : New → Blueprint, puis choisissez le dépôt (`render.yaml` est détecté). Notez l'URL obtenue, par exemple `https://scoreguess-server.onrender.com`.
3. **Netlify** : Add new site → Import from Git, puis choisissez le dépôt (`netlify.toml` est détecté). Dans *Environment variables*, ajoutez `VITE_SERVER_URL` avec l'URL Render, puis lancez le déploiement.
4. **Render** : dans *Environment*, renseignez `CORS_ORIGIN` avec l'URL Netlify, par exemple `https://scoreguess.netlify.app`. Le service redémarre.

En offre gratuite, Render met le serveur en veille après 15 minutes sans activité : la première connexion peut alors prendre 30 à 60 secondes.
