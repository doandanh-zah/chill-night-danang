// Hard wall-clock budgets and an owned-process fallback for the C4 browser runner.
// A check before an await cannot stop a hung await, so every external call is raced
// against a timer. Nothing here imports Playwright or starts a browser.
import { execFileSync } from 'node:child_process';

export class DeadlineError extends Error {
  constructor(budget, label, limitMs, exhausted) {
    super(`${budget} deadline: ${label} exceeded ${Math.round(limitMs)} ms`);
    this.name = 'DeadlineError';
    Object.assign(this, { code: 'C4_DEADLINE', budget, label, limitMs, exhausted });
  }
}
export const isDeadline = (error) => error?.code === 'C4_DEADLINE';

export function createBudget(name, ms) {
  const deadline = Date.now() + ms, running = new Set();
  let spent = false;
  const remaining = () => spent ? 0 : deadline - Date.now();
  const budget = {
    name, ms, remaining,
    expired: () => remaining() <= 0,
    inFlight: () => [...running],
    // Refuses to start once spent. The abandoned call is left to settle unobserved.
    async guard(label, fn, maxMs = Infinity) {
      const left = remaining(), available = Math.min(maxMs, left);
      const consumesBudget = available === left;
      if (available <= 0) throw new DeadlineError(name, label, ms, true);
      running.add(label);
      let timer;
      const work = Promise.resolve().then(fn);
      work.catch(() => {});
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          // Node timers can fire just before the Date clock reaches the deadline.
          // Once the whole budget timed out, it must never admit new work again.
          if (consumesBudget) spent = true;
          reject(new DeadlineError(name, label, available, consumesBudget));
        }, available);
      });
      try { return await Promise.race([work, timeout]); }
      finally { clearTimeout(timer); running.delete(label); }
    },
    sleep: (delayMs) => budget.guard('sleep', () => new Promise((done) => setTimeout(done, delayMs)), delayMs + 1000),
  };
  return budget;
}

export function readProcessTable() {
  const output = execFileSync('ps', ['-axo', 'pid=,ppid=,stat=,lstart=,command='], { encoding: 'utf8', timeout: 1000, maxBuffer: 16 * 1024 * 1024 });
  return output.split('\n').flatMap((line) => {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+\s+\S+\s+\d+\s+\S+\s+\d+)\s+(.*)$/);
    return m ? [{ pid: Number(m[1]), ppid: Number(m[2]), stat: m[3], started: m[4], command: m[5] }] : [];
  });
}

// Only a direct child of this process can become a root, and PID plus start time
// identifies it, so a reused PID is never signalled. No process-name matching.
export function createOwnedProcesses({ selfPid = process.pid, readTable = readProcessTable, signal = (pid, name) => process.kill(pid, name) } = {}) {
  const known = new Map(), handles = new Map(), refused = [];
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  function observe() {
    const live = readTable().filter((row) => !row.stat.startsWith('Z'));
    const owned = new Set(live.filter((row) => known.get(row.pid)?.started === row.started).map((row) => row.pid));
    for (let grew = true; grew;) {
      grew = false;
      for (const row of live) if (owned.has(row.ppid) && !owned.has(row.pid)) { owned.add(row.pid); grew = true; }
    }
    const rows = live.filter((row) => owned.has(row.pid));
    for (const row of rows) known.set(row.pid, row);
    return rows;
  }
  const send = (rows, name) => {
    for (const row of rows) { try { signal(row.pid, name); } catch (error) { if (error.code !== 'ESRCH') throw error; } }
    return rows.map((row) => row.pid);
  };
  async function waitGone(ms) {
    const until = Date.now() + ms;
    let live = observe();
    while (live.length && Date.now() < until) { await sleep(25); live = observe(); }
    return live;
  }
  // ps can fail or be unavailable. Node's own ChildProcess handles remain safe to use.
  function killHandles() {
    const pids = [];
    for (const [pid, child] of handles) if (child.exitCode === null && child.signalCode === null && child.kill('SIGKILL')) pids.push(pid);
    return pids;
  }
  return {
    adopt(target, label = 'child') {
      const pid = typeof target === 'number' ? target : target?.pid;
      const row = Number.isInteger(pid) ? readTable().find((r) => r.pid === pid) : undefined;
      if (!row || row.ppid !== selfPid) { refused.push({ pid: pid ?? null, label, reason: row ? 'not-a-direct-child' : 'not-running' }); return false; }
      known.set(pid, row);
      if (typeof target !== 'number') handles.set(pid, target);
      return true;
    },
    observe,
    refused: () => [...refused],
    async terminate({ termMs = 3000, killMs = 2000 } = {}) {
      const result = { term: [], kill: [], survivors: [], tableError: null };
      try {
        const live = observe();
        if (!live.length) return result;
        result.term = send(live, 'SIGTERM');
        const stubborn = await waitGone(termMs);
        if (stubborn.length) result.kill = send(stubborn, 'SIGKILL');
        result.survivors = (stubborn.length ? await waitGone(killMs) : []).map((row) => row.pid);
      } catch (error) {
        result.tableError = String(error.message).slice(0, 200);
        result.kill.push(...killHandles());
      }
      return result;
    },
  };
}
