/**
 * `npm run build` : installe et construit tous les jeux avec serveur, à l'avance.
 * Sur un hébergeur (Render…), c'est la commande de build ; `npm start` démarre ensuite tout de suite.
 */
import { GAMES } from './games.mjs';
import { build, install } from './prepare.mjs';

for (const game of GAMES.filter((g) => g.type === 'node')) {
  console.log(`\n▶ ${game.name}`);
  await install(game);
  await build(game);
}
console.log('\n✅ Tous les jeux sont prêts.');
