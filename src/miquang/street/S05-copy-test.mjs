import assert from 'node:assert/strict';
import {enableMiquangCopy,t,setLang} from '../../i18n.js';
globalThis.document={querySelectorAll:()=>[],documentElement:{}};
enableMiquangCopy();
for(const lang of ['vi','en']){setLang(lang);assert.match(t('shared_lives',{lives:3}),/3\/3/);assert(t('host'));assert.match(t('howtoText'),/Quảng/);for(const key of ['opening_call','j_home','prompt_bag','item_hairpin','nonexistent'])assert.equal(t(key),'');assert(!/Thu|Cô Ba|Co Ba|namebook|cô hồn|lantern|hairpin|17/.test(t('howtoText')));}
console.log('PASS V2 copy: bilingual shell and shared 3 lives; unknown and retired story keys fail closed');
