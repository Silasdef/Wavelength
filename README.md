# 🕹️ Ludothèque

Une page d'accueil pour choisir à quel jeu jouer. Le jeu choisi s'installe, se construit et démarre tout seul.

```bash
npm start            # http://localhost:3000  (PORT=4000 npm start pour changer)
```

Prérequis : Node.js ≥ 23.6. Aucune dépendance à installer pour le lanceur lui-même.

| Jeu | Dossier | Type | Adresse |
| --- | --- | --- | --- |
| 🎛️ Diapason | `Diapason/` | serveur temps réel | port 3001 |
| 🎲 ScoreGuess | `ScoreGuess/` | serveur temps réel | port 3210 |
| 🎵 Refrain | `songlessfr/` | site statique | `/refrain/` |

Au démarrage, le lanceur prépare et démarre tous les jeux avec serveur :
1. `npm install` si `node_modules/` est absent ;
2. `npm run build` si `dist/` est absent ou plus ancien que les sources ;
3. `server/index.ts` en production sur le port du jeu.

Si un jeu plante, il est relancé automatiquement, avec un délai qui augmente à chaque échec.
Les visiteurs ne peuvent ni lancer ni arrêter un jeu : la seule route de l'API est `GET /api/games`, qui ne renvoie que l'état des jeux (sans journaux).
Pour tout arrêter, il faut couper le lanceur (Ctrl+C).

## Bouton de retour

Chaque jeu affiche en bas à gauche un bouton **← 🕹️ Ludothèque** pour revenir au choix des jeux.
Le lanceur ajoute `?ludo=<port>` à l'adresse du jeu, et le bouton n'apparaît que dans ce cas :
un jeu lancé seul avec `npm run dev`, ou ouvert par un lien d'invitation, ne l'affiche pas.
Le code se trouve à la fin du `index.html` de chaque jeu (bloc `ludo-back`).

## Ajouter un jeu

Ajoutez une entrée dans `launcher/games.mjs` (nom, description, couleurs, icône, type `static` ou `node`).
