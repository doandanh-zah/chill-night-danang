// Configuration adapter only. No listener, browser, fake Net or clock mutation.
// Supply readConfig from the same frozen source as the actual Game/server.
export const LOCAL_ROTATION_PLAN=Object.freeze({iceTtlSeconds:120,refreshLeadMs:60000,heartbeatMs:15000,
 expectedAfterIssueMs:Object.freeze([60000,75000]),wallCapMs:180000,scenarioStopMs:160000,
 boundary:'LOCAL managed DIRECT, actual automatic ICE expiry refresh; no public TURN/provider or gameplay-clock change'});

export function localRotationConfig(readConfig,origin){
 let url;try{url=new URL(origin);}catch{throw Error('loopback-origin-required');}
 if(typeof readConfig!=='function'||typeof origin!=='string'||url.origin!==origin||url.protocol!=='http:'||
  !['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.username||url.password)throw Error('loopback-origin-required');
 // Do not pass process.env: its credentials/production flags must never enter
 // this isolated local fixture. This does not update a deployed environment.
 const config=readConfig({NETWORK_ALLOW_DIRECT:'true',TURN_TTL_SECONDS:String(LOCAL_ROTATION_PLAN.iceTtlSeconds)});
 if(config.production||config.direct!==true||config.turnReady||config.turnProvider!=='coturn'||config.turnTtl!==120||
  config.turnHost||config.turnSecret||config.turnKeyId||config.turnApiToken||config.turnCredentialEndpoint)throw Error('local-direct-config-required');
 return {...config,origins:[origin]};
}
