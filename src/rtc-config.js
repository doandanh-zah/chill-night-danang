// TURN credentials are issued by our backend; provider secrets never enter the bundle.
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

export async function rtcConfig(signal) {
  if (signal.aborted) throw Object.assign(new Error('cancelled'), { type: 'cancelled' });
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) cancel();
  const timer = setTimeout(cancel, 6000);
  try {
    const response = await fetch('/api/ice', { cache: 'no-store', signal: request.signal });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      throw new Error(failure.error === 'relay-not-configured' ? 'unconfigured' : 'unavailable');
    }
    const data = await response.json();
    if (signal.aborted) throw Object.assign(new Error('cancelled'), { type: 'cancelled' });
    const servers = Array.isArray(data.iceServers) ? data.iceServers
      .filter(s => typeof s?.username === 'string' && typeof s?.credential === 'string' && s.username && s.credential)
      .map(s => ({ username: s.username, credential: s.credential,
        urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(url => typeof url === 'string' && /^turns?:/.test(url)) }))
      .filter(s => s.urls.length) : [];
    if (!servers?.length) throw new Error('unavailable');
    return { config: { iceServers: [...STUN, ...servers] }, relay: true };
  } catch (error) {
    if (signal.aborted) throw Object.assign(new Error('cancelled'), { type: 'cancelled' });
    // LAN/direct paths remain usable if the credential service is unavailable.
    return { config: { iceServers: STUN }, relay: false, issue: error.message === 'unconfigured' ? 'unconfigured' : 'unavailable' };
  } finally { clearTimeout(timer); signal.removeEventListener('abort', cancel); }
}
