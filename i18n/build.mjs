#!/usr/bin/env node
/*
  Syncs the shared blocks into every page, then builds the Arabic pages (ar/…) from the English sources.

    node i18n/build.mjs            sync + build every ar/<page>/index.html (fails if anything is untranslated)
    node i18n/build.mjs --check    report shared-block drift only (writes nothing; exit 1 on drift)
    node i18n/build.mjs --todo     write i18n/todo.json: every English string without an Arabic entry
    node i18n/build.mjs --unused   list dictionary entries no longer used by any page
    node i18n/build.mjs --all      write i18n/all.json: every string, its page + section and its Arabic (for review)

  Pages: index.html (Home) and every <slug>/index.html folder (clean URLs). Folders in SKIP are not pages.

  1. Shared blocks (no copy-paste between pages). index.html is the source of every block between a pair of
     marker comments, "══ SHARED:name ══" … "══ /SHARED:name ══", written as CSS/JS comments in <style> and
     <script> and as HTML comments in the markup.
     Each other page must have the same marker pairs (empty is fine); the build writes the blocks in, with the
     relative paths ("./…") adjusted to the page's folder depth and the language links set for that page.

  2. Arabic (no dependencies), as in first-emirates:
  - i18n/ar.json is ONE flat dictionary { "English text": "Arabic text" } for all pages. Keys are the plain text
    (HTML entities decoded, whitespace collapsed for HTML), so the same key serves HTML and JS.
  - HTML: every text segment between tags, plus the attributes in TR_ATTRS (alt, title, aria-label,
    placeholder, data-text, data-ask, data-topic and the SEO <meta> contents) is looked up.
    Segments with no letters (numbers, symbols), emails, URLs and phone numbers are left as they are.
  - Elements with a data-no-i18n attribute are copied as they are (the language names in the menu).
  - JavaScript: only strings wrapped in L("…") are translated (L is an identity function in the page).
  - <template> blocks (hidden content) are translated like the rest; <style> and the importmap are copied unchanged.
  - Paths: ar/<page>/ is one folder deeper, so relative FILE paths (images, icons, manifest) get one more "../";
    relative PAGE links ("./", "../#about") stay as they are, so they point to the Arabic pages.
  - The Arabic JSON-LD is rebuilt: WebPage (+ BreadcrumbList names, + FAQPage) in Arabic; the FAQ text is taken
    from the translated visible FAQ, so the two always match.
  - Any English string without an Arabic entry stops the build, so a half-translated page can never ship.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DICT_FILE = path.join(ROOT, 'i18n', 'ar.json');
const FONTS_FILE = path.join(ROOT, 'i18n', 'ar-fonts.html');
const OUT_DIR = path.join(ROOT, 'ar');
const DOMAIN = 'https://ateis.forgedots.website/';
const SKIP = new Set(['ar', 'i18n', 'docs', 'images', 'workflow', 'site', 'lagarde-reference', 'AteisME', 'node_modules']);
const mode = process.argv[2] || '';

const TR_ATTRS = new Set(['alt', 'title', 'aria-label', 'placeholder', 'data-text', 'data-ask', 'data-topic']);
const META_TR = new Set(['description', 'keywords', 'og:title', 'og:description', 'og:image:alt', 'og:site_name', 'twitter:title', 'twitter:description', 'twitter:image:alt', 'author']);
const PATH_ATTRS = new Set(['src', 'href', 'srcset', 'data-src']);

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", hellip: '…', mdash: '—', ndash: '–', middot: '·', rarr: '→', copy: '©', times: '×' };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return e in ENT ? ENT[e] : m;
});
const encText = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const encAttr = s => encText(s).replace(/"/g, '&quot;');
const norm = s => s.replace(/\s+/g, ' ').trim();
// Nothing to translate: no letters at all, or an email / URL / phone number / file name
const skippable = k => !/\p{L}/u.test(k) || /^[\w.+-]+@[\w.-]+$/.test(k) || /^(https?:|www\.)\S+$/.test(k) || /^\+?[\d\s()-]{7,}$/.test(k) || /^[\w./-]+\.(png|jpe?g|webp|svg|ico)$/i.test(k);
const fail = msg => { console.error('✗ ' + msg); process.exit(1); };

// ---------- pages ----------
function findPages(dir = ROOT, rel = '') {
  const out = [];
  if (fs.existsSync(path.join(dir, 'index.html'))) out.push(rel); // '' = Home, 'about/' = about/index.html
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.') || (rel === '' && SKIP.has(d.name))) continue;
    out.push(...findPages(path.join(dir, d.name), rel + d.name + '/'));
  }
  return out;
}
const PAGES = findPages();
const depth = p => p.split('/').length - 1;
const up = n => '../'.repeat(n);
const pageFile = p => path.join(ROOT, p, 'index.html');

// ---------- 1. shared blocks ----------
const BLOCK_RE = /((?:\/\*|<!--) ══ SHARED:([\w-]+) ══ (?:\*\/|-->))([\s\S]*?)((?:\/\*|<!--) ══ \/SHARED:\2 ══ (?:\*\/|-->))/g;
const blocksOf = html => new Map([...html.matchAll(BLOCK_RE)].map(m => [m[2], m[3]]));
// The block as it must read on page p: "./x" → "../x" per folder level, and the language links of that page
function adapt(block, p) {
  const d = depth(p);
  let b = block.replace(/(\s(?:src|href|srcset|data-src)=")([^"]*)"/g, (m, pre, val) =>
    pre + val.replace(/(^|,\s*)\.\//g, '$1' + (d ? up(d) : './')) + '"');
  // Language menu: English → this page, العربية → the same page under /ar/
  b = b.replace(/(<a class="lang-opt" href=")[^"]*(" hreflang="en")/, '$1' + (d ? up(d) : './') + p + '$2');
  b = b.replace(/(<a class="lang-opt" href=")[^"]*(" hreflang="ar")/, '$1' + (d ? up(d) : './') + 'ar/' + p + '$2');
  return b;
}
const home = fs.readFileSync(pageFile(''), 'utf8');
const SHARED = blocksOf(home);
if (!SHARED.size) fail('index.html has no SHARED blocks');
let drift = 0;
const sources = new Map([['', home]]);
for (const p of PAGES.filter(p => p)) {
  const html = fs.readFileSync(pageFile(p), 'utf8');
  const have = blocksOf(html);
  for (const name of SHARED.keys()) if (!have.has(name)) fail(p + 'index.html is missing the SHARED:' + name + ' markers');
  for (const name of have.keys()) if (!SHARED.has(name)) fail(p + 'index.html has SHARED:' + name + ', which index.html does not define');
  // every marker exactly once: a stray or doubled marker leaves copied code outside the blocks, which the sync never cleans
  for (const name of SHARED.keys()) for (const mk of [' ══ SHARED:' + name + ' ══ ', ' ══ /SHARED:' + name + ' ══ ']) {
    const n = html.split(mk).length - 1;
    if (n !== 1) fail(p + 'index.html has' + mk.replace(/ ══ /g, ' ') + n + ' times (expected once)');
  }
  const synced = html.replace(BLOCK_RE, (m, open, name, body, close) => open + adapt(SHARED.get(name), p) + close);
  if (synced !== html) {
    drift++;
    if (mode === '--check') console.error('✗ ' + p + 'index.html: shared blocks differ from index.html');
    else fs.writeFileSync(pageFile(p), synced);
  }
  sources.set(p, synced);
}
if (mode === '--check') {
  if (drift) process.exit(1);
  console.log('✓ shared blocks in sync (' + PAGES.length + ' page' + (PAGES.length > 1 ? 's' : '') + ')'); process.exit(0);
}
if (drift) console.log('↻ synced the shared blocks into ' + drift + ' page' + (drift > 1 ? 's' : ''));

// ---------- 2. Arabic ----------
// Phone numbers keep their left-to-right digit order inside Arabic text: wrap them in invisible
// Unicode isolates (LRI … PDI). Without this the RTL algorithm shows "+971 4 326 2730" as "2730 326 4 +971".
const LRI = '⁦', PDI = '⁩';
const PHONE_RE = /\+?\d{1,4}(?:[ -]\d{1,4}){2,}/g;
// The legal name stays one left-to-right unit inside Arabic sentences
const LEGAL = 'ATEÏS Middle East FZCO';
// A value kept in English that starts with a digit or sign ("+6 dB", "2 × 125 W", "~30 / ~20 dBA") stays one
// left-to-right unit too; otherwise RTL shows "+6 dB" as "dB 6+". Text that has Arabic letters keeps natural bidi.
const isolateValue = s => (!/\p{Script=Arabic}/u.test(s) && /[A-Za-z]/.test(s) && /^[^\p{L}]/u.test(s.trim()) && s[0] !== LRI ? LRI + s + PDI : s);
const isolatePhones = s => s.replace(PHONE_RE, (m, off, all) => (all[off - 1] === LRI ? m : LRI + m + PDI))
  .split(LEGAL).join(LRI + LEGAL + PDI).split(LRI + LRI + LEGAL + PDI + PDI).join(LRI + LEGAL + PDI);

const dict = fs.existsSync(DICT_FILE) ? JSON.parse(fs.readFileSync(DICT_FILE, 'utf8')) : {};
const used = new Set();
const missing = new Map(); // key -> { kind, ctx }
const seen = new Map();    // every translatable key with where it was first met (for --all)
let page = '', ctx = 'head';
function tr(key, kind) {
  if (!key || skippable(key)) return null;
  const where = (page || '/') + ' › ' + ctx;
  if (!seen.has(key)) seen.set(key, { kind, ctx: where });
  if (Object.prototype.hasOwnProperty.call(dict, key)) { used.add(key); return isolatePhones(dict[key]); }
  if (!missing.has(key)) missing.set(key, { kind, ctx: where });
  return null;
}

// ---------- JavaScript: L("…") strings ----------
const L_RE = /\bL\(\s*("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')\s*\)/g;
function trJs(code) {
  return code.replace(L_RE, (m, lit) => {
    const val = Function('"use strict"; return (' + lit + ');')();
    const ar = tr(val, 'js');
    if (ar == null) return m;
    return 'L(' + JSON.stringify(ar).replace(/<\//g, '<\\/') + ')';
  });
}

// ---------- HTML attributes ----------
// A relative FILE path ("./images/x.png", "../favicon.ico") goes one folder up; page links stay
const filePath = u => /^\.{1,2}\//.test(u) && /\/[^/]*\.\w+$/.test(u.split(/[?#\s]/)[0]);
const deeper = v => v.split(/(,\s*)/).map(u => filePath(u) ? '../' + u.replace(/^\.\//, '') : u).join('');
function trTag(tag) {
  const name = (tag.match(/^<([\w-]+)/) || [])[1];
  if (!name) return tag;
  const lower = name.toLowerCase();
  let metaKey = null;
  if (lower === 'meta') { const m = tag.match(/\b(?:name|property)="([^"]+)"/); metaKey = m && m[1]; }
  return tag.replace(/(\s)([\w:-]+)="([^"]*)"/g, (m, sp, attr, raw) => {
    let val = raw;
    if (TR_ATTRS.has(attr) || (lower === 'meta' && attr === 'content' && META_TR.has(metaKey))) {
      const ar = tr(norm(decode(raw)), 'attr:' + attr);
      if (ar != null) val = encAttr(ar);
    }
    if (PATH_ATTRS.has(attr)) val = deeper(val);
    return sp + attr + '="' + val + '"';
  });
}

// ---------- a page ----------
function build(src) {
  let out = '', i = 0;
  const n = src.length;
  while (i < n) {
    const lt = src.indexOf('<', i);
    const textEnd = lt === -1 ? n : lt;
    if (textEnd > i) { // text segment
      const raw = src.slice(i, textEnd);
      const key = norm(decode(raw));
      const ar = tr(key, 'text');
      if (ar == null) out += PHONE_RE.test(raw) && !/\p{L}/u.test(raw) ? raw.replace(PHONE_RE, m => LRI + m + PDI) : raw;
      else { const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0]; out += lead + encText(isolateValue(ar)) + trail; }
      i = textEnd; continue;
    }
    if (src.startsWith('<!--', i)) { // comment (section banners give the context for --todo)
      const end = src.indexOf('-->', i) + 3;
      const c = src.slice(i, end);
      const banner = c.match(/═{3,}\s*\n\s*([^\n]+)/);
      if (banner) ctx = norm(banner[1]).slice(0, 60);
      out += c; i = end; continue;
    }
    const tagEnd = src.indexOf('>', i) + 1;
    const tag = src.slice(i, tagEnd);
    const tname = ((tag.match(/^<\/?([\w-]+)/) || [])[1] || '').toLowerCase();
    if (!tag.startsWith('</') && /\sdata-no-i18n[\s>=]/.test(tag)) { // copied as-is (e.g. the language names in the menu)
      const close = src.indexOf('</' + tname + '>', tagEnd) + tname.length + 3;
      out += src.slice(i, close); i = close; continue;
    }
    if (!tag.startsWith('</') && (tname === 'script' || tname === 'style' || tname === 'template')) {
      const close = src.indexOf('</' + tname + '>', tagEnd);
      const body = src.slice(tagEnd, close);
      let newBody = body;
      if (tname === 'script') {
        if (/application\/ld\+json/.test(tag)) newBody = '\n' + LD_PLACEHOLDER + '\n    ';
        else if (!/importmap/.test(tag)) newBody = trJs(body);
      } else if (tname === 'style') newBody = body.replace(/url\("(\.{1,2}\/)/g, (m, p) => 'url("../' + (p === './' ? '' : p));
      else newBody = build(body); // <template> (hidden blocks): translated too, so restoring them gives Arabic
      out += trTag(tag) + newBody + '</' + tname + '>';
      i = close + tname.length + 3; continue;
    }
    out += trTag(tag); i = tagEnd;
  }
  return out;
}
const LD_PLACEHOLDER = '/*__AR_JSONLD__*/';
const strip = s => norm(decode(s.replace(/<[^>]+>/g, '')).replace(/[⁦-⁩]/g, ''));

function arabicPage(p, src) {
  page = p; ctx = 'head';
  let html = build(src);
  const d = depth(p), url = DOMAIN + p, arUrl = DOMAIN + 'ar/' + p;
  const swap = (a, b) => { if (!html.includes(a)) fail(p + 'index.html: expected to find: ' + a); html = html.split(a).join(b); };
  swap('<html lang="en" dir="ltr" translate="no">', '<html lang="ar" dir="rtl" translate="no">');
  swap('<link rel="canonical" href="' + url + '">', '<link rel="canonical" href="' + arUrl + '">');
  swap('<meta property="og:url" content="' + url + '">', '<meta property="og:url" content="' + arUrl + '">');
  swap('<meta property="og:locale" content="en_AE">', '<meta property="og:locale" content="ar_AE">');
  swap('<meta property="og:locale:alternate" content="ar_AE">', '<meta property="og:locale:alternate" content="en_AE">');
  // Language menu: Arabic is the current language here; English links back to the same English page
  swap('aria-label="Language: English" data-no-i18n>', 'aria-label="اللغة: العربية" data-no-i18n>');
  swap('<span class="lang-label">English</span>', '<span class="lang-label">العربية</span>');
  swap('<a class="lang-opt" href="' + (d ? up(d) : './') + p + '" hreflang="en" lang="en" aria-current="page" data-no-i18n>',
    '<a class="lang-opt" href="' + up(d + 1) + p + '" hreflang="en" lang="en" data-no-i18n>');
  swap('<a class="lang-opt" href="' + (d ? up(d) : './') + 'ar/' + p + '" hreflang="ar" lang="ar" data-no-i18n>',
    '<a class="lang-opt" href="./" hreflang="ar" lang="ar" aria-current="page" data-no-i18n>');
  // Arabic font (inlined @font-face, see i18n/ar-fonts.html)
  // ({{ROOT}} = this Arabic page's path to the site root, where fonts/ is: one more "../" than the English page)
  html = html.replace('</head>', fs.readFileSync(FONTS_FILE, 'utf8').trim().split('{{ROOT}}').join(up(d + 1)) + '\n</head>');

  // JSON-LD: same company graph; WebPage, breadcrumb names and FAQPage in Arabic (FAQ text from the visible FAQ)
  const ld = JSON.parse(src.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const title = strip(html.match(/<title>([\s\S]*?)<\/title>/)[1]);
  const toAr = u => typeof u === 'string' && u.startsWith(url) ? arUrl + u.slice(url.length) : u;
  const desc = strip((html.match(/<meta name="description"\s+content="([^"]*)"/) || [, ''])[1]);
  const arLink = u => typeof u === 'string' && u.startsWith(DOMAIN) && !u.startsWith(DOMAIN + 'ar/') ? u.replace(DOMAIN, DOMAIN + 'ar/') : u;
  for (const node of ld['@graph']) {
    // the page node: WebPage or a subtype (AboutPage, ContactPage, CollectionPage, ItemPage); FAQPage is handled below
    if (/Page$/.test(node['@type']) && node['@type'] !== 'FAQPage') {
      node['@id'] = toAr(node['@id']); node.url = arUrl; node.name = title; node.inLanguage = 'ar';
      if (node.description) node.description = desc;
      if (node.breadcrumb) node.breadcrumb = { '@id': toAr(node.breadcrumb['@id']) };
      const list = node.mainEntity && node.mainEntity['@type'] === 'ItemList' ? node.mainEntity : null;
      if (list) for (const it of list.itemListElement) { it.name = tr(it.name, 'ld') ?? it.name; if (it.url) it.url = arLink(it.url); }
    }
    if (node['@type'] === 'Organization' && node.hasOfferCatalog) {
      node.hasOfferCatalog.name = tr(node.hasOfferCatalog.name, 'ld') ?? node.hasOfferCatalog.name;
      for (const o of node.hasOfferCatalog.itemListElement) { o.itemOffered.name = tr(o.itemOffered.name, 'ld') ?? o.itemOffered.name; o.itemOffered.url = arLink(o.itemOffered.url); }
    }
    if (node['@type'] === 'BreadcrumbList') {
      node['@id'] = toAr(node['@id']);
      for (const it of node.itemListElement) { it.name = tr(it.name, 'ld') ?? it.name; if (it.item) it.item = it.item.replace(DOMAIN, DOMAIN + 'ar/'); }
    }
    if (node['@type'] === 'FAQPage') {
      // the visible FAQ: <details class="… faq-item …"><summary>question</summary><p>answer</p></details>
      const items = [...html.matchAll(/<details class="[^"]*\bfaq-item\b[^"]*"[^>]*><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)];
      const qs = items.map(m => strip(m[1])), as = items.map(m => strip(m[2]));
      if (!qs.length || qs.length !== as.length) fail(p + 'index.html: FAQ extraction failed ' + qs.length + ' / ' + as.length);
      node['@id'] = toAr(node['@id']); node.isPartOf = { '@id': arUrl + '#webpage' }; node.inLanguage = 'ar';
      node.mainEntity = qs.map((q, k) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: as[k] } }));
    }
  }
  return html.replace(LD_PLACEHOLDER, JSON.stringify(ld, null, 2).replace(/<\//g, '<\\/'));
}

// ---------- run ----------
const built = new Map();
for (const p of PAGES) built.set(p, arabicPage(p, sources.get(p)));

if (mode === '--todo') {
  const todo = [...missing].map(([en, v]) => ({ section: v.ctx, kind: v.kind, en }));
  fs.writeFileSync(path.join(ROOT, 'i18n', 'todo.json'), JSON.stringify(todo, null, 1));
  const by = {}; todo.forEach(t => { by[t.section] = (by[t.section] || 0) + 1; });
  console.log(todo.length + ' untranslated strings → i18n/todo.json'); console.log(by);
  process.exit(0);
}
if (mode === '--all') { // every string with its page + section and current Arabic, for review
  const all = [...seen].map(([en, v]) => ({ section: v.ctx, kind: v.kind, en, ar: dict[en] }));
  fs.writeFileSync(path.join(ROOT, 'i18n', 'all.json'), JSON.stringify(all, null, 1));
  console.log(all.length + ' strings → i18n/all.json'); process.exit(0);
}
if (mode === '--unused') {
  const un = Object.keys(dict).filter(k => !used.has(k));
  console.log(un.length + ' unused entries'); un.forEach(k => console.log(' - ' + k.slice(0, 100)));
  process.exit(0);
}
if (missing.size) {
  console.error('✗ ' + missing.size + ' strings have no Arabic translation. Run: node i18n/build.mjs --todo');
  [...missing].slice(0, 15).forEach(([k, v]) => console.error('   [' + v.ctx + ' / ' + v.kind + '] ' + k.slice(0, 110)));
  process.exit(1);
}
for (const [p, html] of built) {
  fs.mkdirSync(path.join(OUT_DIR, p), { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, p, 'index.html'), html);
}
const unusedN = Object.keys(dict).filter(k => !used.has(k)).length;
console.log('✓ ar/ built — ' + PAGES.length + ' page' + (PAGES.length > 1 ? 's' : '') + ', ' + used.size + ' strings translated' + (unusedN ? ', ' + unusedN + ' unused dictionary entries (node i18n/build.mjs --unused)' : ''));
