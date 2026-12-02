/**
 * Lanceur de la ludothèque : sert la page d'accueil et démarre les jeux à la demande.
 * Aucune dépendance — uniquement les modules natifs de Node.
 */
import { spawn } from 'node:child_process';
import { existsSync, statSync, readdirSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from './games.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PUBLIC = join(HERE, 'public');
const PORT = Number(process.env.PORT ?? 3000);
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

/* ------------------------------------------------------------------ */
/* État des jeux                                                       */
/* ------------------------------------------------------------------ */

/** Statut : 'preparing' | 'running' | 'error'. Le journal reste côté serveur (jamais envoyé aux visiteurs). */
/** @type {Map<string, { status: string, log: string[], child?: import('node:child_process').ChildProcess }>} */
const state = new Map(GAMES.map((g) => [g.id, { status: g.type === 'static' ? 'running' : 'preparing', log: [] }]));

function pushLog(id, chunk) {
  const s = state.get(id);
  for (const line of String(chunk).split(/\r?\n/)) {
    if (line.trim()) s.log.push(line);
  }
  if (s.log.length > 200) s.log.splice(0, s.log.length - 200);
}

function portOpen(port) {
  return new Promise((done) => {
    const sock = connect({ port, host: '127.0.0.1' });
    sock.once('connect', () => { sock.destroy(); done(true); });
    sock.once('error', () => done(false));
    sock.setTimeout(800, () => { sock.destroy(); done(false); });
  });
}

function run(id, cmd, args, cwd, env = {}) {
  return new Promise((ok, ko) => {
    pushLog(id, `$ ${cmd} ${args.join(' ')}`);
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => pushLog(id, d));
    child.stderr.on('data', (d) => pushLog(id, d));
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

function needsBuild(game, cwd) {
  const built = join(cwd, 'dist', 'index.html');
  if (!existsSync(built)) return true;
  const builtAt = statSync(built).mtimeMs;
  return game.sources.some((src) => newestMtime(join(cwd, src)) > builtAt);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Prépare (install + build si besoin) puis démarre le serveur d'un jeu,
 * et le relance automatiquement s'il s'arrête. Les visiteurs ne peuvent ni le lancer ni l'arrêter.
 */
async function superviseGame(game) {
  const s = state.get(game.id);
  const cwd = join(ROOT, game.dir);
  let delay = 2000;

  for (;;) {
    try {
      if (await portOpen(game.port)) {
        // Déjà lancé à côté (npm start / npm run dev) : on le réutilise.
        s.status = 'running';
        pushLog(game.id, `Le port ${game.port} répond déjà : jeu considéré comme lancé.`);
        while (await portOpen(game.port)) await sleep(5000);
        continue;
      }
      if (!existsSync(join(cwd, 'node_modules'))) {
        s.status = 'preparing';
        await run(game.id, NPM, ['install', '--no-audit', '--no-fund'], cwd);
      }
      if (needsBuild(game, cwd)) {
        s.status = 'preparing';
        await run(game.id, NPM, ['run', 'build'], cwd);
      }

      s.status = 'preparing';
      const child = spawn(process.execPath, ['server/index.ts'], {
        cwd,
        env: { ...process.env, NODE_ENV: 'production', PORT: String(game.port) },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      s.child = child;
      child.stdout.on('data', (d) => pushLog(game.id, d));
      child.stderr.on('data', (d) => pushLog(game.id, d));
      const exited = new Promise((r) => child.once('exit', r));

      let up = false;
      for (let i = 0; i < 60 && child.exitCode === null && !up; i++) {
        up = await portOpen(game.port);
        if (!up) await sleep(250);
      }
      if (up) {
        s.status = 'running';
        delay = 2000;
        console.log(`✅ ${game.name} prêt sur le port ${game.port}`);
      } else {
        child.kill();
      }
      const code = await exited;
      s.child = undefined;
      throw new Error(`le serveur s'est arrêté (code ${code})`);
    } catch (err) {
      s.status = 'error';
      pushLog(game.id, `✖ ${err.message}`);
      console.error(`⚠️  ${game.name} : ${err.message} — nouvel essai dans ${delay / 1000} s`);
      await sleep(delay);
      delay = Math.min(delay * 2, 60_000);
    }
  }
}

function publicGames() {
  return GAMES.map((g) => ({
    id: g.id,
    type: g.type,
    port: g.port,
    name: g.name,
    tagline: g.tagline,
    description: g.description,
    players: g.players,
    modes: g.modes,
    icon: g.icon,
    colors: g.colors,
    status: state.get(g.id).status,
    path: g.type === 'static' ? `/${g.id}/` : undefined,
  }));
}

function lanAddresses() {
  return Object.values(networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

/* ------------------------------------------------------------------ */
/* HTTP                                                                */
/* ------------------------------------------------------------------ */

function sendJson(res, code, data) {
  res.writeHead(code, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}

function sendFile(res, base, rel, blocked = []) {
  const target = normalize(join(base, rel));
  if (target !== base && !target.startsWith(base + sep)) return notFound(res);
  const first = target.slice(base.length + 1).split(sep)[0];
  if (blocked.includes(first) || first.startsWith('.')) return notFound(res);
  let file = target;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return notFound(res);
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  createReadStream(file).pipe(res);
}

function notFound(res) {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Introuvable');
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = decodeURIComponent(url.pathname);

  if (path === '/api/games' && req.method === 'GET') {
    return sendJson(res, 200, { games: publicGames() });
  }

  const staticGame = GAMES.find((g) => g.type === 'static' && (path === `/${g.id}` || path.startsWith(`/${g.id}/`)));
  if (staticGame) {
    if (path === `/${staticGame.id}`) { res.writeHead(301, { location: `/${staticGame.id}/` }); return res.end(); }
    return sendFile(res, join(ROOT, staticGame.dir), path.slice(staticGame.id.length + 2), staticGame.hidden);
  }

  return sendFile(res, PUBLIC, path.slice(1));
});

function shutdown() {
  for (const s of state.values()) s.child?.kill();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Le port ${PORT} est déjà utilisé. Relancez avec : PORT=${PORT + 1} npm start\n`);
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🕹️  Ludothèque prête sur http://localhost:${PORT}`);
  for (const ip of lanAddresses()) console.log(`   Sur le réseau local : http://${ip}:${PORT}`);
  console.log('');
  for (const game of GAMES) if (game.type === 'node') superviseGame(game);
});
