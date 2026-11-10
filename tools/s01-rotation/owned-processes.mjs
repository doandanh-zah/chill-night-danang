// Bounded CPU ps snapshots. Track launch-root descendants plus the exact unique
// Chromium user-data directory, including reparented children. PID start time
// prevents killing an unrelated process after reuse. No process-name-wide kill.
import {execFileSync} from 'node:child_process';
export function createOwnedProcesses(rootPid,namespace='',{timeoutMs=1000}={}) {
  const known=new Map();
  function snapshot() {
    const rows=execFileSync('ps',['-axo','pid=,ppid=,lstart=,command='],{encoding:'utf8',timeout:timeoutMs,maxBuffer:8*1024*1024}).split('\n').flatMap(line=>{
      const m=line.match(/^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+\S+\s+\d+)\s+(.+)$/);
      return m?[{pid:Number(m[1]),ppid:Number(m[2]),started:m[3],command:m[4]}]:[];
    });
    const root=rows.find(r=>r.pid===rootPid),ids=new Set();
    if(root&&(!known.has(rootPid)||known.get(rootPid).started===root.started))ids.add(rootPid);
    for(const r of rows)if((namespace&&r.command.split(/\s+/).includes('--user-data-dir='+namespace))||known.get(r.pid)?.started===r.started)ids.add(r.pid);
    let changed=true;while(changed){changed=false;for(const r of rows)if(ids.has(r.ppid)&&!ids.has(r.pid)){ids.add(r.pid);changed=true;}}
    const owned=rows.filter(r=>ids.has(r.pid));for(const r of owned)known.set(r.pid,r);
    return owned;
  }
  return {
    snapshot,
    kill() {const live=snapshot();for(const r of [...live.filter(r=>r.pid!==rootPid),...live.filter(r=>r.pid===rootPid)]){try{process.kill(r.pid,'SIGKILL');}catch(e){if(e.code!=='ESRCH')throw e;}}return live;},
    history:()=>[...known.values()],
  };
}
