import { NET_HZ } from './config.js';

const angleDiff = (a, b) => {
  const d = a - b;
  return d - Math.PI * 2 * Math.floor((d + Math.PI) / (Math.PI * 2));
};
const INTERVAL = 1000 / NET_HZ;

// Replays a remote stream of poses a little in the past, on the sender's own
// clock. States arrive at NET_HZ but bunched (WebRTC retransmits, and the host
// re-samples clients into its own snapshots), so chasing the latest value makes
// teammates and the ghost visibly stutter. Sender timestamps keep the original
// spacing; the playback delay adapts to the jitter actually seen.
// Channels: x, z, yaw, by (bike yaw); angles interpolate the short way round.
export class PoseTrack {
  constructor() {
    this.reset();
  }

  reset() {
    this.buf = [];
    this.offset = null; // receiver clock - sender clock, fastest path seen
    this.jitter = 0;
    this.delay = INTERVAL * 1.6;
    this.lastTs = -Infinity;
  }

  // ts: sender performance.now() in ms; now: receiver performance.now().
  push(ts, x, z, yaw, by, now = performance.now()) {
    if (![ts, x, z, yaw, now].every(Number.isFinite) || (by !== undefined && !Number.isFinite(by)) || ts <= this.lastTs) return;
    this.lastTs = ts;
    const off = now - ts;
    if (this.offset === null || off < this.offset) this.offset = off;
    else this.offset += (off - this.offset) * 0.002; // follow slow clock drift
    // Decaying peak of late arrivals.
    this.jitter = Math.max(off - this.offset, this.jitter * 0.97);
    this.buf.push({ ts, x, z, yaw, by });
    if (this.buf.length > 40) this.buf.splice(0, this.buf.length - 40);
  }

  get ready() {
    return this.buf.length > 0;
  }

  // Writes the pose at playback time into out {x, z, yaw, bikeYaw}. Returns false
  // when nothing has arrived yet.
  sample(out, now = performance.now(), dt = 0) {
    const buf = this.buf;
    if (!buf.length) return false;
    const want = Math.min(400, Math.max(INTERVAL * 1.25, INTERVAL + this.jitter + 15));
    // Ease the delay so a jitter spike does not jump playback time.
    this.delay += (want - this.delay) * Math.min(1, dt * 2);
    const t = now - this.offset - this.delay;
    while (buf.length > 2 && buf[1].ts <= t) buf.shift();
    const a = buf[0];
    if (buf.length === 1 || t <= a.ts) {
      out.x = a.x;
      out.z = a.z;
      out.yaw = a.yaw;
      if (a.by !== undefined) out.bikeYaw = a.by;
      return true;
    }
    const b = buf[1];
    let k = (t - a.ts) / Math.max(1, b.ts - a.ts);
    // Ran past the newest state: coast briefly on its velocity, then hold.
    if (k > 1) k = 1 + Math.min(k - 1, 100 / Math.max(1, b.ts - a.ts));
    out.x = a.x + (b.x - a.x) * k;
    out.z = a.z + (b.z - a.z) * k;
    out.yaw = a.yaw + angleDiff(b.yaw, a.yaw) * Math.min(1, k);
    if (b.by !== undefined) out.bikeYaw = a.by === undefined ? b.by : a.by + angleDiff(b.by, a.by) * Math.min(1, k);
    return true;
  }
}
