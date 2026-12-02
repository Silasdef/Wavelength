/**
 * Serveur Diapason : temps réel (Socket.IO) + service des fichiers construits (`dist/`) en production.
 * Lancement : `npm run dev` (développement) ou `npm run build && npm start`.
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/protocol.ts';
import { lanAddresses } from './network.ts';
import { RoomManager } from './rooms.ts';

const PORT = Number(process.env.PORT ?? 3001);
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const httpServer = createServer((req, res) => {
  // Adresse réseau local de la machine : sert à construire des liens d'invitation utilisables ailleurs.
  if (req.url === '/api/lan') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ addresses: lanAddresses() }));
    return;
  }
  if (!existsSync(DIST)) {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Serveur Diapason actif. En développement, ouvrez le client Vite (http://localhost:5173).');
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  let file = normalize(join(DIST, decodeURIComponent(url.pathname)));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html'); // SPA
  const ext = extname(file);
  res.writeHead(200, {
    'content-type': MIME[ext] ?? 'application/octet-stream',
    'cache-control': file.includes(`${DIST}/assets/`) ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  createReadStream(file).pipe(res);
});

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: true },
  pingInterval: 10_000,
  pingTimeout: 8_000,
});

const rooms = new RoomManager(io);
io.on('connection', (socket) => rooms.attach(socket));

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`🎛️  Diapason — serveur prêt sur http://localhost:${PORT}`);
  for (const ip of lanAddresses()) console.log(`   Sur le réseau local : http://${ip}:${PORT}`);
});
