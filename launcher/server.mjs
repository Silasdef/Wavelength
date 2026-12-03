/**
 * Lanceur de la ludothèque : sert la page d'accueil, prépare et démarre les jeux,
 * et relaie chaque jeu sous `/<id>/` (HTTP et WebSocket) pour que tout passe par un seul port.
 * Aucune dépendance — uniquement les modules natifs de Node.
 */
import { spawn } from 'node:child_process';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAMES } from './games.mjs';
import { ROOT, build, gameDir, install, needsBuild, needsInstall } from './prepare.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(HERE, 'public');
const PORT = Number(process.env.PORT ?? 3000);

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Prépare (install + build si besoin) puis démarre le serveur d'un jeu,
 * et le relance automatiquement s'il s'arrête. Les visiteurs ne peuvent ni le lancer ni l'arrêter.
 */
async function superviseGame(game) {
  const s = state.get(game.id);
  const cwd = gameDir(game);
  const opts = { log: (chunk) => pushLog(game.id, chunk) };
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
      if (needsInstall(game)) {
        s.status = 'preparing';
        await install(game, opts);
      }
      if (needsBuild(game)) {
        s.status = 'preparing';
        await build(game, opts);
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
    name: g.name,
    tagline: g.tagline,
    description: g.description,
    players: g.players,
    modes: g.modes,
    icon: g.icon,
    colors: g.colors,
    status: state.get(g.id).status,
    path: `/${g.id}/`,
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

/* ------------------------------------------------------------------ */
/* Relais vers les jeux avec serveur                                   */
/* ------------------------------------------------------------------ */

/** Jeu « node » visé par une URL brute (`/diapason/...`), et l'URL à transmettre au jeu (sans le préfixe). */
function matchNodeGame(rawUrl) {
  for (const g of GAMES) {
    if (g.type !== 'node') continue;
    const prefix = `/${g.id}`;
    if (rawUrl === prefix || rawUrl.startsWith(`${prefix}/`) || rawUrl.startsWith(`${prefix}?`)) {
      return { game: g, prefix, rest: rawUrl.slice(prefix.length) };
    }
  }
  return null;
}

function unavailable(res, game) {
  res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '3' });
  res.end(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="3"><title>${game.name}</title>
<body style="font-family:system-ui;background:#0e0c1a;color:#f5f3ff;display:grid;place-items:center;height:100vh;margin:0">
<p>${game.icon} ${game.name} se prépare… la page se recharge toute seule. <a href="/" style="color:#a78bfa">Retour</a></p>`);
}

function proxyHttp(req, res, { game, rest }) {
  const upstream = httpRequest(
    {
      host: '127.0.0.1',
      port: game.port,
      method: req.method,
      path: rest,
      headers: { ...req.headers, 'x-forwarded-prefix': `/${game.id}` },
    },
    (up) => {
      res.writeHead(up.statusCode ?? 502, up.headers);
      up.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) unavailable(res, game);
    else res.destroy();
  });
  req.pipe(upstream);
}

/** WebSocket (Socket.IO) : on rejoue la requête d'upgrade vers le jeu puis on relie les deux connexions. */
function proxyUpgrade(req, socket, head) {
  const match = matchNodeGame(req.url ?? '');
  if (!match) return socket.destroy();
  const upstream = connect(match.game.port, '127.0.0.1', () => {
    let raw = `${req.method} ${match.rest || '/'} HTTP/${req.httpVersion}\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    upstream.write(`${raw}\r\n`);
    if (head?.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = decodeURIComponent(url.pathname);

  if (path === '/api/games' && req.method === 'GET') {
    return sendJson(res, 200, { games: publicGames() });
  }

  const nodeGame = matchNodeGame(req.url);
  if (nodeGame) {
    if (url.pathname === nodeGame.prefix) {
      res.writeHead(301, { location: `${nodeGame.prefix}/${url.search}` });
      return res.end();
    }
    return proxyHttp(req, res, nodeGame);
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

server.on('upgrade', proxyUpgrade);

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
