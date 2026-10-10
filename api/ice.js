// Vercel function: mint short-lived Cloudflare TURN credentials, never expose the API token.
const requests = new Map();
export default async function ice(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'method' }); }
  if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'origin' });
  if (req.headers.origin) {
    try { if (new URL(req.headers.origin).host !== req.headers.host) return res.status(403).json({ error: 'origin' }); }
    catch { return res.status(403).json({ error: 'origin' }); }
  }
  const key = process.env.TURN_KEY_ID, token = process.env.TURN_KEY_API_TOKEN;
  if (!key || !token) return res.status(503).json({ error: 'relay-not-configured' });
  // Best-effort per-instance burst guard. Provider quotas remain the authoritative limit.
  const now = Date.now();
  for (const [ip, item] of requests) if (item.until <= now) requests.delete(ip);
  const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const item = requests.get(ip) || { count: 0, until: now + 60000 };
  if (item.count >= 40 || (!requests.has(ip) && requests.size >= 2000)) {
    res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'rate-limited' });
  }
  item.count++; requests.set(ip, item);
  try {
    const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(key)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 7200 }), signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('provider');
    const data = await response.json();
    const iceServers = Array.isArray(data.iceServers) ? data.iceServers.filter(s =>
      typeof s?.username === 'string' && typeof s?.credential === 'string' && s.username && s.credential).map(s => ({
      urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(url => typeof url === 'string' && /^turns?:/.test(url) && !/:53(?:\?|$)/.test(url)),
      username: s.username, credential: s.credential,
    })).filter(s => s.urls.length) : [];
    if (!iceServers?.length) throw new Error('provider');
    return res.status(200).json({ iceServers, expiresAt: now + 7200000 });
  } catch {
    // Never send upstream error bodies, request headers or provider secrets to clients/logs.
    return res.status(502).json({ error: 'relay-unavailable' });
  }
}
