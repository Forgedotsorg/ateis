#!/usr/bin/env node
/*
  Translation rule checks for i18n/ar.json (run after node i18n/build.mjs --all).
    node i18n/check.mjs            print problems; exit 1 if any
    node i18n/check.mjs --split    also write i18n/review/review-<page>.json for reviewers (one file per page)
  Checks (rules in i18n/glossary.md):
   - double:   an Arabic value that writes a term twice, "Arabic (English)"
   - translit: an Arabic transliteration of a name/term that must stay in English
   - missing:  a brand / model / code / standard / acronym from the English that is not in the Arabic unchanged
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n', 'all.json'), 'utf8'));

const TRANSLIT = ['واتساب', 'أتيس', 'اتيس', 'أتيّس', 'فيلوكس', 'فيلكس', 'بوتيك', 'ديفا', 'بريما', 'تيراكوم', 'ميسنجر', 'بنتون', 'ماجلان', 'فانتوم', 'دينالي', 'لينكدإن', 'لينكد إن', 'إيميل', 'سيليكون أويسس', 'فورج ويب'];
// Latin words that are ordinary English (sentence words), not names/codes: ignored by the "missing" check
const COMMON = new Set(('A An The Our We Your You Yes No For From In On Of And Or To With Hello Hi It Its This That Also Up All Each More Most New One Two Five Get Ask See Read Call Email Send Talk Request Open Close Expand Collapse Home About Solutions Projects Contact Primary Main Skip Earlier Today Speak Stop Listening Microphone Voice Online Since Leading Head Office Dubai Abu Dhabi Silicon Oasis UAE Middle East Unit Box P.O Tel Hours Sunday Thursday Public Address Alarm Commercial Pro Audio Loudspeakers Fire Detection Smart City Quick Links Designed Reference Landmarks Burj Al Arab Metro Mall Emirates Jumeirah Towers King Khaled International Airport Riyadh Chennai Rail Oman Surat Diamond Bourse Civil Defence Navi Mumbai India Egypt Saudi Arabia France Canada Gulf Africa Bakhoor Mode Hussam Haddad Philip Phil Witts Pranav Bhavsar Ajay Yadav Chief Executive Officer Operating Director Planning Engineering Manager Co-Founder Webinar Series Made Vision Now Leading-Innovation Life-Safety Industry Start Explore Who Formed Five Which Where Support Datasheets Careers Villa Certifications Industries System Integrated Good Prices').split(' '));
// Reviewed: ordinary terms the Arabic translates on purpose
['I', 'AI', 'IoT', 'HQ', 'R', 'D', '3D', 'CV', '10-year', 'AM/FM', 'FZCO', '30-minute', 'DSO', 'CH', 'MS', '54-approved', 'CEO', 'GST',
 '30-Minute', 'PA', 'ONE', 'USA', 'GCC', 'UNESCO', 'REEM', 'MTBF', 'PC', 'CCTV', 'DSPs', 'Unit-1', '4th', '5-star', '13-year-old', '16-rack',
 '48-channel', '48-Channel', '61-storey', '56-storey', '4-channel', '2-channel', '2-way', '8-loop', '32-bit',
  // Release 2 (product catalogue): count words, regions and common abbreviations written in Arabic
  '4-zone', '8-zone', '9-line', '8-step', '4-step', '3-wire', '3-pin', '3-party', '5-strand', 'EU', 'US', 'ME', 'AC', 'UV', 'TV', 'PCs', 'LEDs', 'I/O', 'PSU', 'GUI', 'GUIs', 'A/B-line', '5-line', '8-line', '10-line', '12-key', '56-zone', '4-core', '16-character', '2D', 'AHUs',
  // Release 3: FAQ = الأسئلة الشائعة, COO = الرئيس التنفيذي للعمليات, KSA = السعودية, DWTC written out
  'FAQ', 'COO', 'KSA', 'DWTC', '54-certified'].forEach(w => COMMON.add(w));
// Reviewed per string: a name-like word used as an ordinary word there
const REVIEWED = { 'The first 4G': ['4G'] }; // 4G moves to the gold second line of the same Arabic heading
const KEEP_HINT = /^(?=.*[A-Z0-9])[A-Za-z0-9][A-Za-z0-9.+\-/×]*$/; // looks like a name / code / acronym
const BRANDS = /^(ATEÏS|VELOX|BOUTIQUE|IDA8|DIVA|PRIMA|TERRACOM|PENTON|MAGELLAN|VANTUM|DENALI|VERS|TECNARE|ASHLY|SoundTube|Messenger|PRO-STREAM|TuneXu|Xchange-300|EASE|Dante|Modbus|Intertek|LPCB|BSI|WhatsApp|LinkedIn|SeaWorld|ForgeWeb|LIU-1|POSSIBLE|TEAM)$/;
const tokens = en => (en.replace(/<[^>]+>/g, ' ').match(/[A-Za-zÏ0-9][A-Za-zÏ0-9.+\-/]*[A-Za-zÏ0-9+]|[A-Za-z0-9]/g) || [])
  .filter(t => !(/^[A-Za-z]+(-[A-Za-z]+)+$/.test(t) && !/^(PRO-STREAM|LIU-1)$/i.test(t)))
  .filter(t => BRANDS.test(t) || (KEEP_HINT.test(t) && !COMMON.has(t) && !/^\d+([.,]\d+)?$/.test(t) && /[A-Za-z]/.test(t) && !/^[A-Z][a-z]+$/.test(t)));

const probs = [];
for (const it of all) {
  const ar = it.ar || '';
  if (!/[؀-ۿ]/.test(ar)) continue; // identity entries (brand-only) need no check
  const flags = [];
  const dbl = ar.match(/[؀-ۿ][^()\n]{0,40}\(([A-Za-z][A-Za-z0-9 .\-/+]*)\)/g);
  // "Arabic (English)" is a double unless the English itself has that "(X)", e.g. "Public Address & Voice Alarm (PA/VA)"
  const dbls = (dbl || []).filter(x => !it.en.includes('(' + x.match(/\(([^)]*)\)$/)[1]));
  if (dbls.length) flags.push('double: ' + dbls.map(x => x.slice(-30)).join(' | '));
  const tl = TRANSLIT.filter(t => ar.includes(t));
  if (tl.length) flags.push('translit: ' + tl.join(', '));
  const miss = [...new Set(tokens(it.en))].filter(t => !ar.includes(t) && !(REVIEWED[it.en] || []).includes(t));
  if (miss.length) flags.push('missing: ' + miss.join(', '));
  if (flags.length) probs.push({ ...it, flags });
}
const by = {}; probs.forEach(p => p.flags.forEach(f => { const k = f.split(':')[0]; by[k] = (by[k] || 0) + 1; }));
console.log(probs.length + ' strings with rule problems', by);
if (process.argv[2] === '--split') {
  const flagged = new Map(probs.map(p => [p.en, p.flags]));
  const g = {};
  for (const it of all) { const pg = it.section.split(' › ')[0].replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home'; (g[pg] = g[pg] || []).push({ ...it, flags: flagged.get(it.en) || [] }); }
  fs.mkdirSync(path.join(ROOT, 'i18n', 'review'), { recursive: true });
  for (const k in g) fs.writeFileSync(path.join(ROOT, 'i18n', 'review', 'review-' + k + '.json'), JSON.stringify(g[k], null, 1));
  console.log('review files:', Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.length + ' strings, ' + v.filter(x => x.flags.length).length + ' flagged'])));
} else probs.slice(0, 40).forEach(p => console.log('-', JSON.stringify(p.en).slice(0, 60), '→', p.flags.join(' ; ').slice(0, 140)));
process.exitCode = probs.length ? 1 : 0;
