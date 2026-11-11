// CPU-only recorder primitives. A slow observation is not an application failure.
export function publicStaticAssetPath(value,origin){
 try{const url=new URL(value);return url.origin===origin&&!url.username&&!url.password&&url.pathname.startsWith('/assets/')?url.pathname:undefined;}
 catch{return undefined;}
}

export function createProbeSupervisor({run,now=Date.now,maxGapMs=15000}){
 let pending=null,last=null,error=null,stopped=false,startedAt=0,serial=0;
 const view=()=>({status:stopped?'stopped':error?'error':pending?(now()-startedAt>=maxGapMs?'gap':'pending'):'ready',
  ageMs:pending?Math.max(0,now()-startedAt):0,serial,last,error});
 return{
  async take(waitMs=500){
   if(stopped||error)return view();
   if(!pending){
    startedAt=now();const id=++serial;
    pending=Promise.resolve().then(run).then(value=>{if(!stopped)last={value,collectedAt:now(),durationMs:Math.max(0,now()-startedAt),serial:id};},failure=>{if(!stopped)error=failure;}).finally(()=>{pending=null;});
   }
   const waiting=pending;
   if(waitMs>0){let timer;await Promise.race([waiting,new Promise(resolve=>{timer=setTimeout(resolve,waitMs);})]).finally(()=>clearTimeout(timer));}
   return view();
  },
  inspect:view,
  stop(){stopped=true;},
 };
}

export function redactDiagnostic(value,secrets=[]){
 let text=String(value??'');
 for(const secret of secrets)if(typeof secret==='string'&&secret.length>=5)text=text.split(secret).join('[redacted]');
 text=text.replace(/\bBearer\s+[^\s,;"']+/gi,'Bearer [redacted]')
  .replace(/(["']?(?:token|signalToken|credential|password|username|sdp|candidate)["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,}\]]+)/gi,'$1[redacted]');
 if(/(?:^|\n)\s*(?:v=0|[amo]=|candidate:)/i.test(text))return '[SDP/ICE omitted]';
 text=text.replace(/https?:\/\/[^\s<>"']+/g,url=>{try{const u=new URL(url);return u.origin+u.pathname.replace(/(\/api\/rooms\/)[^/]+/g,'$1[room]');}catch{return'[url]';}})
  .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g,'[ip]')
  .replace(/\b(?:[a-f0-9]{0,4}:){2,}[a-f0-9:]*\b/gi,'[ip]')
  .replace(/\bnoclip-lvl0-[A-Z2-9]{5}\b/g,'[peer]')
  .replace(/\bcnd-[a-f0-9]{24}\b/gi,'[peer]')
  .replace(/\b[A-Za-z0-9_-]{40,}\b/g,'[opaque]');
 return text.slice(0,500);
}
