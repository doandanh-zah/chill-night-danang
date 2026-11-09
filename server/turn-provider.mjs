import { iceConfig } from './network-config.mjs';

export function validateIssuedIce(value, now = Date.now(), { maxTtlMs = 3605000 } = {}) {
  const servers = value?.iceServers;
  const expiresAt = value?.expiresAt;
  if (!Array.isArray(servers) || !servers.length || servers.length > 8 || !Number.isFinite(expiresAt) ||
      expiresAt < now + 60000 || expiresAt > now + maxTtlMs) throw new Error('invalid-relay-response');
  let relay = false;
  for (const entry of servers) {
    const urls = typeof entry.urls === 'string' ? [entry.urls] : entry.urls;
    if (!Array.isArray(urls) || !urls.length || urls.length > 16 || urls.some((url) => typeof url !== 'string' || !/^(stun|turn|turns):[a-zA-Z0-9.:[\]-]+(?::\d+)?(?:\?transport=(udp|tcp))?$/.test(url))) throw new Error('invalid-relay-response');
    if (urls.some((url) => /^turns?:/.test(url))) {
      if (![entry.username, entry.credential].every((s) => typeof s === 'string' && s.length > 0 && s.length <= 2048)) throw new Error('invalid-relay-response');
      relay = true;
    }
  }
  if (!relay) throw new Error('invalid-relay-response');
  return { iceServers: servers.map(({ urls, username, credential }) => ({ urls, ...(username && { username, credential, credentialType: 'password' }) })), expiresAt, relayReady: true };
}

export function makeIceProvider(config, { fetchImpl = fetch, now = Date.now } = {}) {
  if (config.turnProvider === 'broker') {
    let cached, cachedUntil = 0, pending;
    return async () => {
      if (cached && now() < cachedUntil && cached.expiresAt > now() + 60000) return cached;
      if (!pending) pending = (async () => {
        try {
          const response = await fetchImpl(config.turnCredentialEndpoint, { signal: AbortSignal.timeout(5000), redirect: 'error', cache: 'no-store' });
          if (!response.ok) throw new Error('upstream-failed');
          // Broker credentials are deliberately shared briefly in server memory
          // to respect the existing issuer's burst guard. Session bearer checks
          // still run on every client request; preserve the real issued expiry.
          cached = validateIssuedIce(await response.json(), now(), { maxTtlMs: 7205000 });
          cachedUntil = Math.min(now() + 30000, cached.expiresAt - 60000);
          return cached;
        } catch { throw new Error('relay-provider-unavailable'); }
      })().finally(() => { pending = null; });
      return pending;
    };
  }
  if (config.turnProvider !== 'cloudflare') return async (peerId) => iceConfig(config, peerId, now());
  return async () => {
    const issuedAt = now();
    try {
      const response = await fetchImpl(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(config.turnKeyId)}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { Authorization: `Bearer ${config.turnApiToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: config.turnTtl }), signal: AbortSignal.timeout(5000), redirect: 'error',
      });
      if (!response.ok) throw new Error('upstream-failed');
      return validateIssuedIce({ ...(await response.json()), expiresAt: issuedAt + config.turnTtl * 1000 }, now());
    } catch { throw new Error('relay-provider-unavailable'); } // Never forward provider bodies, tokens or request URLs.
  };
}
