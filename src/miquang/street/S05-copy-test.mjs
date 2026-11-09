import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {enableMiquangCopy,t,setLang} from '../../i18n.js';
import {MIQUANG_SHELL_KEYS,MIQUANG_SHELL_COPY} from './shell-copy.js';
const fixture=JSON.parse(readFileSync(new URL('./S05-shell-callsites.json',import.meta.url),'utf8'));
const literalKeys=source=>[...source.matchAll(/\b(?:t|nt)\(\s*(['"])([^'"]+)\1/g)].map(m=>m[2]);
const attributeKeys=source=>[...source.matchAll(/data-i18n(?:-html|-aria|-ph)?=['"]([^'"]+)['"]/g)].map(m=>m[1]);
assert.deepEqual(literalKeys(`t('hostLost');nt("errJoin");textContent('ignored')`),['hostLost','errJoin']);
const sourceFiles=process.argv[2]?fixture.files.map(file=>{const source=readFileSync(resolve(process.argv[2],file.path),'utf8');return {...file,sha256:createHash('sha256').update(source).digest('hex'),literalKeys:literalKeys(source),attributeKeys:attributeKeys(source)};}):fixture.files;
const callsiteKeys=new Set(sourceFiles.flatMap(file=>[...file.literalKeys,...file.attributeKeys]));
assert(callsiteKeys.has('hostLost'),'hostlost path must be covered');
const required=['hostLost','errJoin','errHost','errFull','errStarted','connecting','creating','micDenied','volume','ambientVolume','ready','notReady','waitingReady','retry','cancel','reconnect',...Object.keys(MIQUANG_SHELL_COPY.vi)];
const voiceErrors=['secure-context-required','permission-denied','device-not-found','device-busy','capture-aborted','microphone-unavailable','track-replacement-retrying','microphone-disconnected','output-selection-unsupported','output-selection-failed','ice-refresh-failed'];
const retired=['opening_call','j_home','prompt_bag','item_hairpin','soTen','soTenAll','mode_full','mode_casual','nonexistent'];
globalThis.document={querySelectorAll:()=>[],documentElement:{}};
enableMiquangCopy();
let checks=0;
for(const lang of ['vi','en']){
 setLang(lang);
 for(const key of new Set([...MIQUANG_SHELL_KEYS,...required,...voiceErrors,...callsiteKeys])){
  const value=t(key);assert.equal(typeof value,'string',`${lang}/${key}`);assert(value.trim(),`empty ${lang}/${key}`);if(voiceErrors.includes(key))assert.notEqual(value,key,`untranslated ${lang}/${key}`);checks++;
 }
 assert.match(t('shared_lives',{lives:3}),/3\/3/);assert.match(t('howtoText'),/Quảng/);
 for(const key of retired){assert.equal(t(key),'',`retired ${lang}/${key} must stay silent`);checks++;}
 assert(!/Thu|Cô Ba|Co Ba|namebook|cô hồn|lantern|hairpin|17/.test(t('howtoText')));
}
setLang('vi');assert.equal(t('hostLost'),'Mất kết nối với chủ phòng.');
setLang('en');assert.equal(t('hostLost'),'Lost connection to the host.');
console.log(JSON.stringify({pass:true,checks,languages:['vi','en'],callsiteKeys:callsiteKeys.size,voiceErrorKeys:voiceErrors.length,auditSource:process.argv[2]??fixture.sourceRevision,files:sourceFiles.map(({path,sha256})=>({path,sha256})),scope:'CPU translation/actual shell callsite coverage; no network or mic permission attempt'},null,2));
