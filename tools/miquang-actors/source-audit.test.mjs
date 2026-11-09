import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {auditOriginalSource,RECORDED_SOURCE_HASH} from './source-audit.mjs';
test('strict source audit rejects absent path instead of silently skipping',async()=>{
 await assert.rejects(auditOriginalSource(),/requires --source/);
 await assert.rejects(auditOriginalSource(''),/requires --source/);
});
test('strict source audit fails missing or mismatched explicit source',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'s06-source-audit-'));
 try{
  await assert.rejects(auditOriginalSource(join(dir,'absent.glb')),{code:'ENOENT'});
  const file=join(dir,'different.glb');await writeFile(file,'not the selected ghost');
  await assert.rejects(auditOriginalSource(file),e=>e.message.includes('SHA256 mismatch')&&e.message.includes(RECORDED_SOURCE_HASH));
 }finally{await rm(dir,{recursive:true,force:true});}
});
