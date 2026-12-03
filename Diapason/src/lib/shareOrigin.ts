const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);

export function isLocalhost(hostname: string): boolean {
  return LOCAL_HOSTS.has(hostname) || hostname.endsWith('.localhost');
}

/**
 * Origine à utiliser dans les liens partagés.
 * Si la page est ouverte via « localhost », on la remplace par l'adresse de la machine
 * sur le réseau local (fournie par le serveur), en gardant le même port.
 */
export async function resolveShareOrigin(): Promise<string> {
  const { protocol, hostname, port, origin } = window.location;
  if (!isLocalhost(hostname)) return origin;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}api/lan`);
    const { addresses } = (await res.json()) as { addresses: string[] };
    if (addresses[0]) return `${protocol}//${addresses[0]}${port ? `:${port}` : ''}`;
  } catch {
    /* serveur injoignable : on garde l'origine actuelle */
  }
  return origin;
}
