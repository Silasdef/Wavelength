import { networkInterfaces } from 'node:os';

/** Interfaces virtuelles (Docker, VM, VPN…) injoignables depuis un autre appareil du réseau. */
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vboxnet|lxc|lxd|tun|tap|wg|zt|tailscale)/i;

function priority(ip: string): number {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2;
  return 3;
}

/** Adresses IPv4 de la machine sur le réseau local, la plus probable en premier. */
export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const [name, infos] of Object.entries(networkInterfaces())) {
    if (VIRTUAL.test(name)) continue;
    for (const info of infos ?? []) {
      if (info.family === 'IPv4' && !info.internal) found.push(info.address);
    }
  }
  return found.sort((a, b) => priority(a) - priority(b));
}
