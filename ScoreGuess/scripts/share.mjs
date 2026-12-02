// Rend la partie accessible depuis Internet via un tunnel Cloudflare gratuit (sans compte).
// Usage : npm run share   (Ctrl+C pour tout arrêter)
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { arch, platform } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT ?? 3210);
const children = [];

const stop = (code = 0) => {
  for (const c of children) c.kill('SIGTERM');
  process.exit(code);
};
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

function findOnPath(cmd) {
  const r = spawnSync(platform() === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\n')[0].trim() : null;
}

async function getCloudflared() {
  const onPath = findOnPath('cloudflared');
  if (onPath) return onPath;
  const local = join(root, '.bin', 'cloudflared');
  if (existsSync(local)) return local;

  const archName = { x64: 'amd64', arm64: 'arm64', arm: 'arm' }[arch()];
  if (platform() !== 'linux' || !archName) {
    console.error('❌ cloudflared introuvable. Installez-le : https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/');
    stop(1);
  }
  const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${archName}`;
  console.log('⬇️  Téléchargement de cloudflared (une seule fois)…');
  const res = await fetch(url);
  if (!res.ok) {
    console.error(`❌ Téléchargement impossible (${res.status}). Installez cloudflared manuellement.`);
    stop(1);
  }
  mkdirSync(dirname(local), { recursive: true });
  writeFileSync(local, Buffer.from(await res.arrayBuffer()));
  chmodSync(local, 0o755);
  return local;
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/api/health`);
      if (r.ok) return;
    } catch { /* pas encore prêt */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  console.error('❌ Le serveur ne répond pas.');
  stop(1);
}

console.log('🔨 Compilation du client…');
if (spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' }).status !== 0) stop(1);

const server = spawn(process.execPath, ['server/index.ts'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT) },
});
children.push(server);
server.on('exit', (code) => { if (code) stop(code); });
await waitForServer();

const bin = await getCloudflared();
console.log('🌍 Ouverture du tunnel public…');
const tunnel = spawn(bin, ['tunnel', '--url', `http://localhost:${PORT}`, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'] });
children.push(tunnel);

let announced = false;
const onOutput = (buf) => {
  const m = buf.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
  if (m && !announced) {
    announced = true;
    const line = '─'.repeat(m[0].length + 4);
    console.log(`\n┌${line}┐\n│  ${m[0]}  │\n└${line}┘`);
    console.log('✅ Envoie ce lien à tes amis ! (le lien change à chaque lancement)');
    console.log('   Garde ce terminal ouvert pendant la partie — Ctrl+C pour arrêter.\n');
  }
};
tunnel.stdout.on('data', onOutput);
tunnel.stderr.on('data', onOutput);
tunnel.on('exit', (code) => {
  console.error(`❌ Le tunnel s'est arrêté (code ${code}).`);
  stop(1);
});
