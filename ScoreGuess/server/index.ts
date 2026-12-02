import express from 'express';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/types.ts';
import { attachGame } from './net/socket.ts';
import { THEMES } from './themes/index.ts';

const PORT = Number(process.env.PORT ?? 3210);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const app = express();
const http = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
  // CORS_ORIGIN : domaine(s) autorisé(s) du site, ex. https://scoreguess.netlify.app (séparés par des virgules)
  cors: {
    origin: process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/$/, ''))
      : process.env.NODE_ENV !== 'production',
  },
  maxHttpBufferSize: 1e4,
});

const rooms = attachGame(io);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, themes: THEMES.length });
});

/** Adresses IPv4 de la machine sur le réseau local (hors Docker et interfaces virtuelles) */
function lanAddresses(): string[] {
  return Object.entries(networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth|virbr|lo)/.test(name))
    .flatMap(([, addrs]) => addrs ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
}

app.get('/api/network', (_req, res) => {
  res.json({ ips: lanAddresses() });
});

if (existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  // Fallback SPA (ex. /r/ABCDE)
  app.get(/^\/(?!socket\.io|api).*/, (_req, res) => res.sendFile(join(dist, 'index.html')));
} else {
  app.get('/', (_req, res) => res.send('Client non compilé : lancez « npm run dev » (port 5173) ou « npm run build ».'));
}

http.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Le port ${PORT} est déjà utilisé par une autre application.`);
    console.error(`   Relancez avec un autre port, par exemple :  PORT=${PORT + 1} npm run dev\n`);
    process.exit(1);
  }
  throw err;
});

http.listen(PORT, () => {
  console.log(`🎲 Serveur ScoreGuess sur http://localhost:${PORT} — ${THEMES.length} thèmes chargés`);
});
