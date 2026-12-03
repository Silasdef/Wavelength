/**
 * Préparation des jeux avec serveur : installation des dépendances et construction du client.
 * Utilisé par le lanceur (au démarrage) et par `npm run build` (étape de build sur Render).
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';
/** Fichier écrit dans `dist/` pour retenir le sous-chemin avec lequel le client a été construit. */
const BASE_MARKER = '.ludo-base';

/** Sous-chemin sous lequel le lanceur sert le jeu, ex. « /diapason/ ». */
export const basePath = (game) => `/${game.id}/`;
export const gameDir = (game) => join(ROOT, game.dir);

export function run(cmd, args, cwd, { env = {}, log = console.log } = {}) {
  return new Promise((ok, ko) => {
    log(`$ ${cmd} ${args.join(' ')}`);
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => log(String(d)));
    child.stderr.on('data', (d) => log(String(d)));
    child.on('error', ko);
    child.on('exit', (code) => (code === 0 ? ok() : ko(new Error(`« ${cmd} ${args.join(' ')} » a échoué (code ${code})`))));
  });
}

/** Date de modification la plus récente parmi les sources (récursif, hors node_modules). */
function newestMtime(path) {
  if (!existsSync(path)) return 0;
  const st = statSync(path);
  if (!st.isDirectory()) return st.mtimeMs;
  let max = st.mtimeMs;
  for (const entry of readdirSync(path)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    max = Math.max(max, newestMtime(join(path, entry)));
  }
  return max;
}

export function needsInstall(game) {
  return !existsSync(join(gameDir(game), 'node_modules'));
}

export function needsBuild(game) {
  const dist = join(gameDir(game), 'dist');
  const built = join(dist, 'index.html');
  if (!existsSync(built)) return true;
  // Construit pour un autre sous-chemin (ex. avec `npm run build` lancé seul dans le dossier du jeu)
  const marker = join(dist, BASE_MARKER);
  if (!existsSync(marker) || readFileSync(marker, 'utf8').trim() !== basePath(game)) return true;
  const builtAt = statSync(built).mtimeMs;
  return game.sources.some((src) => newestMtime(join(gameDir(game), src)) > builtAt);
}

export async function install(game, opts) {
  const cwd = gameDir(game);
  const ci = existsSync(join(cwd, 'package-lock.json'));
  // `--include=dev` : Vite et TypeScript sont nécessaires au build, même si NODE_ENV=production.
  await run(NPM, [ci ? 'ci' : 'install', '--include=dev', '--no-audit', '--no-fund'], cwd, opts);
}

export async function build(game, opts = {}) {
  const cwd = gameDir(game);
  await run(NPM, ['run', 'build'], cwd, { ...opts, env: { ...opts.env, BASE_PATH: basePath(game) } });
  writeFileSync(join(cwd, 'dist', BASE_MARKER), basePath(game));
}
