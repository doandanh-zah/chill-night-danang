import assert from 'node:assert/strict';
import { NIGHT1_STRINGS, VONGS } from './content.js';
// Exercise the actual i18n lookup without a browser, network or renderer.
globalThis.document = { querySelectorAll: () => [], documentElement: {} };
const { t, setLang, getLang } = await import('../../i18n.js');
let checks = 0;
for (const language of ['vi', 'en']) {
  setLang(language);
  for (const [key, expected] of Object.entries(NIGHT1_STRINGS[language])) {
    assert.equal(t(key), expected, `${language}.${key}`); checks++;
    assert(!/[\uac00-\ud7af]|Korea|Korean|hanbok|\bgat\b|Jeoseung|dalgyal|kimbap|tteok|Baekjung|Sun-ja|Dong-hyun|egg ghosts/i.test(t(key)), `active UI cultural leak ${language}.${key}`); checks++;
  }
  for (const soul of VONGS) { assert.equal(t(`vong_${soul.id}`), soul.name); checks++; }
  assert(!/Thu|house 17|nhà số 17|wet bag|túi.*ướt|hairpin|kẹp tóc/i.test(t('howtoText')), 'active how-to uses Night 1, not retired ferry story'); checks++;
}
setLang('ko'); assert.equal(getLang(), 'vi'); assert.equal(t('vong_sunja'), 'Nguyễn Thị Sương'); checks += 2;
console.log(JSON.stringify({ pass: true, checks, languages: ['vi', 'en'], unsupportedLanguageFallback: 'vi', activeKeysPerLanguage: 110, gpuUsed: false }, null, 2));
