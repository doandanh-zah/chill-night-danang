import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const opaque = () => randomBytes(32).toString('base64url');
const integer = (env, name, fallback, min, max) => {
  const raw = env[name] ?? String(fallback);
  if (!/^\d+$/.test(raw)) throw new Error(`invalid-${name.toLowerCase().replaceAll('_', '-')}`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`invalid-${name.toLowerCase().replaceAll('_', '-')}`);
  return value;
};
export function readConfig(env = process.env) {
  const direct = env.NETWORK_ALLOW_DIRECT === 'true';
  const turnHost = env.TURN_HOST || '';
  if (turnHost && !/^[a-zA-Z0-9.-]+$/.test(turnHost)) throw new Error('invalid-turn-host');
  const turnSecret = env.TURN_SHARED_SECRET_FILE ? readFileSync(env.TURN_SHARED_SECRET_FILE, 'utf8').trim() : env.TURN_SHARED_SECRET || '';
  if (turnSecret && turnSecret.length < 32) throw new Error('turn-secret-too-short');
  const turnProvider = env.TURN_PROVIDER || 'coturn';
  if (!['coturn', 'cloudflare', 'broker'].includes(turnProvider)) throw new Error('invalid-turn-provider');
  const turnCredentialEndpoint = env.TURN_CREDENTIAL_ENDPOINT || '';
  if (turnCredentialEndpoint) {
    let url; try { url = new URL(turnCredentialEndpoint); } catch { throw new Error('invalid-turn-credential-endpoint'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('invalid-turn-credential-endpoint');
  }
  const turnKeyId = env.TURN_KEY_ID || '';
  const turnApiToken = env.TURN_KEY_API_TOKEN_FILE ? readFileSync(env.TURN_KEY_API_TOKEN_FILE, 'utf8').trim() : env.TURN_KEY_API_TOKEN || '';
  if (turnKeyId && !/^[A-Za-z0-9_-]{1,160}$/.test(turnKeyId)) throw new Error('invalid-turn-key-id');
  const config = {
    production: env.NODE_ENV === 'production', direct, turnHost, turnSecret,
    turnProvider, turnKeyId, turnApiToken, turnCredentialEndpoint,
    turnReady: turnProvider === 'broker' ? !!turnCredentialEndpoint : turnProvider === 'cloudflare' ? !!(turnKeyId && turnApiToken) : !!(turnHost && turnSecret),
    turnTlsPort: integer(env, 'TURN_TLS_PORT', 5349, 1, 65535),
    turnTtl: integer(env, 'TURN_TTL_SECONDS', 600, 120, 3600),
    origins: (env.NETWORK_ORIGINS || 'http://127.0.0.1:5173,http://localhost:5173').split(',').map((x) => x.trim()),
    leaseMs: integer(env, 'NETWORK_LEASE_MS', 90000, 30000, 300000),
    roomTtlMs: integer(env, 'NETWORK_ROOM_TTL_MS', 8 * 3600000, 60000, 24 * 3600000),
    maxRooms: integer(env, 'NETWORK_MAX_ROOMS', env.NODE_ENV === 'production' ? 1 : 100, 1, 1000),
    trustProxy: env.NETWORK_TRUST_PROXY === 'true',
    staticDir: env.NETWORK_STATIC_DIR || '',
  };
  if (!config.origins.length || config.origins.length > 32 || config.origins.some((origin) => {
    try { const url = new URL(origin); return url.origin !== origin || !['http:', 'https:'].includes(url.protocol); }
    catch { return true; }
  })) throw new Error('explicit-network-origins-required');
  if (config.production && config.direct) throw new Error('direct-mode-forbidden-in-production');
  return config;
}

export function iceConfig(config, peerId, now = Date.now()) {
  const expiresAt = Math.floor(now / 1000) + config.turnTtl;
  const iceServers = config.turnReady ? [{
    urls: [`turn:${config.turnHost}:3478?transport=udp`, `turn:${config.turnHost}:3478?transport=tcp`,
      `turns:${config.turnHost}:${config.turnTlsPort}?transport=tcp`],
    username: `${expiresAt}:${peerId}`,
    credential: createHmac('sha1', config.turnSecret).update(`${expiresAt}:${peerId}`).digest('base64'),
    credentialType: 'password',
  }] : [];
  // Explicit STUN, rather than relying on hidden PeerJS defaults.
  iceServers.unshift({ urls: config.turnReady ? `stun:${config.turnHost}:3478` : 'stun:stun.l.google.com:19302' });
  return { iceServers, expiresAt: expiresAt * 1000, relayReady: config.turnReady };
}
