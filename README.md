# 🕹️ Ludothèque

Une page d'accueil pour choisir à quel jeu jouer. Le jeu choisi s'installe, se construit et démarre tout seul.

```bash
npm start            # http://localhost:3000  (PORT=4000 npm start pour changer)
```

Prérequis : Node.js ≥ 23.6. Aucune dépendance à installer pour le lanceur lui-même.

| Jeu | Dossier | Type | Adresse |
| --- | --- | --- | --- |
| 🎛️ Diapason | `Diapason/` | serveur temps réel (port interne 3001) | `/diapason/` |
| 🎲 ScoreGuess | `ScoreGuess/` | serveur temps réel (port interne 3210) | `/scoreguess/` |
| 🎵 Refrain | `songlessfr/` | site statique | `/refrain/` |

Tout passe par le port du lanceur : il relaie `/diapason/` et `/scoreguess/` (pages et WebSocket)
vers le serveur interne de chaque jeu. Un seul port public suffit donc (Render, etc.).

Au démarrage, le lanceur prépare et démarre tous les jeux avec serveur :
1. `npm install` si `node_modules/` est absent ;
2. `npm run build` (avec `BASE_PATH=/<id>/`) si `dist/` est absent, plus ancien que les sources ou construit pour un autre sous-chemin ;
3. `server/index.ts` en production sur le port du jeu.

Si un jeu plante, il est relancé automatiquement, avec un délai qui augmente à chaque échec.
Les visiteurs ne peuvent ni lancer ni arrêter un jeu : la seule route de l'API est `GET /api/games`, qui ne renvoie que l'état des jeux (sans journaux).
Pour tout arrêter, il faut couper le lanceur (Ctrl+C).

## Déploiement sur Render

Un seul service web Node :

- **Build Command** : `npm run build` (installe et construit tous les jeux)
- **Start Command** : `npm start`
- Version de Node : fixée à 24 par le fichier `.node-version`.

## Bouton de retour

Chaque jeu affiche en bas à gauche un bouton **← 🕹️ Ludothèque** pour revenir au choix des jeux.
Le lanceur ajoute `?ludo=1` à l'adresse du jeu, et le bouton n'apparaît que dans ce cas :
un jeu lancé seul avec `npm run dev`, ou ouvert par un lien d'invitation, ne l'affiche pas.
Le code se trouve à la fin du `index.html` de chaque jeu (bloc `ludo-back`).

## Ajouter un jeu

Ajoutez une entrée dans `launcher/games.mjs` (nom, description, couleurs, icône, type `static` ou `node`).
