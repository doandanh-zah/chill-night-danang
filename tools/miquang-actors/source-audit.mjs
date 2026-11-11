// Optional strict read-only audit. Portable runtime checks never infer or probe an SSD/raw path.
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs/promises';
export const RECORDED_SOURCE_HASH = '23213d93c92fc4dd56796d91f89497964c3af0e48a0b965cf5794a7d61d323ed';
export async function auditOriginalSource(sourcePath) {
 if(typeof sourcePath!=='string'||!sourcePath.trim())throw Error('Strict source audit requires --source PATH or S06_ACTOR_SOURCE.');
 const hash=createHash('sha256');let bytes=0;
 for await(const chunk of createReadStream(sourcePath)){hash.update(chunk);bytes+=chunk.length;}
 const actualSourceHash=hash.digest('hex');
 if(actualSourceHash!==RECORDED_SOURCE_HASH)throw Error(`Original source SHA256 mismatch: recorded ${RECORDED_SOURCE_HASH}, actual ${actualSourceHash}`);
 return {originalSourceVerified:true,recordedSourceHash:RECORDED_SOURCE_HASH,actualSourceHash,sourceBytes:bytes,sourceAuditMode:'explicit-strict'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {values}=parseArgs({options:{source:{type:'string'},report:{type:'string'}}});
 const report=await auditOriginalSource(values.source??process.env.S06_ACTOR_SOURCE);
 if(values.report)await fs.writeFile(values.report,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}
