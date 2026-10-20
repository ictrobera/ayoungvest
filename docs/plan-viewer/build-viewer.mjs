// Builds docs/plan-viewer/index.html from docs/IMPLEMENTATION_PLAN.md and docs/slices/*/PHASE_*_SLICES.md.
// Read-only over the docs: it never changes plan or slice content. Re-run after editing the docs:
//   node docs/plan-viewer/build-viewer.mjs
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const docs = join(here, '..');
const plan = readFileSync(join(docs, 'IMPLEMENTATION_PLAN.md'), 'utf8').replace(/\r\n/g, '\n');

// Split the plan into its "## " sections.
const sections = [];
let current = null;
for (const line of plan.split('\n')) {
  if (line.startsWith('## ')) {
    current = { title: line.slice(3).trim(), lines: [line] };
    sections.push(current);
  } else if (current) {
    current.lines.push(line);
  }
}
const planPages = sections
  .filter((s) => s.title !== 'Table of contents')
  .map((s, i) => ({ id: `plan-${i}`, group: 'Plan', title: s.title, md: s.lines.join('\n') }));

// Decision log = "### 13.4 Decision log" until the next heading of level 2 or 3.
const start = plan.indexOf('### 13.4 Decision log');
let decisionMd = '_Decision log not found._';
if (start >= 0) {
  const rest = plan.slice(start);
  const next = rest.slice(4).search(/\n#{2,3} /);
  decisionMd = next >= 0 ? rest.slice(0, next + 4) : rest;
}
const decisionRows = (decisionMd.match(/^\| D-\d{3} /gm) || []).length;

// Slice docs in plan order (M0 → P1 → P2 → P3 → P4, numeric within each).
const slicesDir = join(docs, 'slices');
const order = (name) => {
  const m = /^(M0|P(\d))\.(\d+)$/.exec(name);
  if (!m) return [99, 0];
  return [m[1] === 'M0' ? 0 : Number(m[2]), Number(m[3])];
};
const phases = readdirSync(slicesDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort((a, b) => {
    const [ra, na] = order(a);
    const [rb, nb] = order(b);
    return ra - rb || na - nb;
  });
const releaseName = (p) =>
  p.startsWith('M0') ? 'M0 — Foundation' : p.startsWith('P1') ? 'R1 — MVP' : p.startsWith('P2') ? 'R2 — Closed pilot' : p.startsWith('P3') ? 'R3 — Ecosystem' : 'R4 — Later';
const slicePages = phases
  .map((p) => {
    const file = join(slicesDir, p, `PHASE_${p}_SLICES.md`);
    if (!existsSync(file)) return null;
    const md = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const firstHeading = (md.match(/^# (.+)$/m) || [, p])[1];
    const title = firstHeading.replace(/^Phase\s+/, '').replace(/: implementation.*$/i, '');
    const sliceCount = new Set(md.match(/\bP[MP]?\d?\.?\d+-S\d{2}\b/g) || []).size;
    return { id: `phase-${p}`, group: releaseName(p), title, md, phase: p, sliceCount };
  })
  .filter(Boolean);

const pages = [
  { id: 'decisions', group: 'Start here', title: `Decision log (${decisionRows} decisions)`, md: decisionMd },
  ...planPages,
  ...slicePages,
];

const builtAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
const payload = JSON.stringify({ pages, builtAt, phaseCount: slicePages.length }).replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AyoungVest Plan Viewer</title>
<style>
:root{--bg:#f7f8fa;--panel:#ffffff;--text:#1b2230;--muted:#5d6778;--border:#dfe3ea;--accent:#0f766e;--accent-soft:#e6f4f2;--code:#f1f3f6;--navy:#13294b}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--bg:#0f141c;--panel:#161d28;--text:#e6e9ef;--muted:#9aa4b5;--border:#2a3342;--accent:#2dd4bf;--accent-soft:#12312e;--code:#1d2532;--navy:#9db8e6}}
:root[data-theme="dark"]{--bg:#0f141c;--panel:#161d28;--text:#e6e9ef;--muted:#9aa4b5;--border:#2a3342;--accent:#2dd4bf;--accent-soft:#12312e;--code:#1d2532;--navy:#9db8e6}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 system-ui,-apple-system,"Segoe UI","Noto Sans Ethiopic",sans-serif}
header{position:sticky;top:0;z-index:5;display:flex;gap:12px;align-items:center;padding:10px 16px;background:var(--panel);border-bottom:1px solid var(--border)}
header h1{font-size:16px;margin:0;color:var(--navy);white-space:nowrap}
header .meta{color:var(--muted);font-size:13px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button{font:inherit;color:var(--text);background:var(--panel);border:1px solid var(--border);border-radius:6px;padding:4px 10px;cursor:pointer}
.layout{display:grid;grid-template-columns:300px minmax(0,1fr);min-height:calc(100vh - 49px)}
nav{border-right:1px solid var(--border);background:var(--panel);padding:12px;overflow:auto;max-height:calc(100vh - 49px);position:sticky;top:49px}
nav input{width:100%;padding:7px 9px;border:1px solid var(--border);border-radius:6px;background:var(--bg);color:var(--text);font:inherit;margin-bottom:10px}
nav h2{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:14px 4px 4px}
nav a{display:block;padding:5px 8px;border-radius:6px;color:var(--text);text-decoration:none;font-size:14px}
nav a:hover{background:var(--accent-soft)}
nav a.active{background:var(--accent-soft);color:var(--accent);font-weight:600}
nav a small{color:var(--muted);font-weight:400}
main{padding:20px 28px 60px;min-width:0}
.doc{max-width:1100px}
.doc h1{font-size:24px;color:var(--navy)}.doc h2{font-size:20px;color:var(--navy);border-bottom:1px solid var(--border);padding-bottom:4px;margin-top:28px}.doc h3{font-size:17px;margin-top:22px}
.doc a{color:var(--accent)}
.doc table{border-collapse:collapse;display:block;overflow-x:auto;max-width:100%;margin:12px 0;font-size:13.5px}
.doc th,.doc td{border:1px solid var(--border);padding:6px 8px;vertical-align:top;text-align:left}
.doc th{background:var(--code)}
.doc code{background:var(--code);padding:1px 4px;border-radius:4px;font-size:.92em}
.doc pre{background:var(--code);padding:10px;border-radius:6px;overflow:auto}
.doc pre code{padding:0;background:none}
.doc blockquote{margin:10px 0;padding:6px 12px;border-left:3px solid var(--accent);background:var(--accent-soft)}
.banner{background:var(--accent-soft);border:1px solid var(--border);border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:14px}
.fallback{white-space:pre-wrap;font:13px/1.5 ui-monospace,Consolas,monospace}
#menu{display:none}
@media (max-width:820px){.layout{grid-template-columns:1fr}nav{display:none;position:static;max-height:none;border-right:0;border-bottom:1px solid var(--border)}nav.open{display:block}#menu{display:inline-block}main{padding:16px}}
</style>
</head>
<body>
<header>
  <button id="menu" aria-label="Show navigation">☰</button>
  <h1>AyoungVest Plan Viewer</h1>
  <span class="meta" id="meta"></span>
  <button id="theme" aria-label="Toggle dark mode">◐</button>
</header>
<div class="layout">
  <nav id="nav" aria-label="Documents">
    <input id="filter" type="search" placeholder="Filter pages… (e.g. P3.12, decision)" aria-label="Filter pages">
    <div id="links"></div>
  </nav>
  <main><div class="banner">Planning documents only — no application code has been built yet. This page is generated from <code>docs/IMPLEMENTATION_PLAN.md</code> and <code>docs/slices/</code>.</div><article class="doc" id="doc"></article></main>
</div>
<script id="data" type="application/json">${payload}</script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/marked/12.0.2/marked.min.js"></script>
<script>
(function(){
  var data = JSON.parse(document.getElementById('data').textContent);
  var pages = data.pages, byId = {};
  pages.forEach(function(p){ byId[p.id] = p; });
  document.getElementById('meta').textContent = data.phaseCount + ' phase slice documents · built ' + data.builtAt;
  var links = document.getElementById('links');
  function renderNav(q){
    q = (q || '').toLowerCase();
    links.innerHTML = '';
    var group = null;
    pages.forEach(function(p){
      if (q && (p.title + ' ' + p.group + ' ' + (p.phase || '')).toLowerCase().indexOf(q) < 0 && p.md.toLowerCase().indexOf(q) < 0) return;
      if (p.group !== group){ group = p.group; var h = document.createElement('h2'); h.textContent = group; links.appendChild(h); }
      var a = document.createElement('a');
      a.href = '#' + p.id; a.dataset.id = p.id;
      a.textContent = p.title;
      if (p.sliceCount){ var s = document.createElement('small'); s.textContent = ' · ' + p.sliceCount + ' slices'; a.appendChild(s); }
      links.appendChild(a);
    });
    markActive();
  }
  function markActive(){
    var id = location.hash.slice(1) || 'decisions';
    Array.prototype.forEach.call(links.querySelectorAll('a'), function(a){ a.classList.toggle('active', a.dataset.id === id); });
  }
  function show(){
    var id = location.hash.slice(1) || 'decisions';
    var p = byId[id] || pages[0];
    var doc = document.getElementById('doc');
    if (window.marked){ doc.innerHTML = window.marked.parse(p.md); }
    else { doc.innerHTML = ''; var pre = document.createElement('div'); pre.className = 'fallback'; pre.textContent = p.md; doc.appendChild(pre); }
    document.title = p.title + ' · AyoungVest Plan Viewer';
    markActive();
    window.scrollTo(0, 0);
    document.getElementById('nav').classList.remove('open');
  }
  document.getElementById('filter').addEventListener('input', function(e){ renderNav(e.target.value); });
  document.getElementById('menu').addEventListener('click', function(){ document.getElementById('nav').classList.toggle('open'); });
  var root = document.documentElement;
  try { var t = localStorage.getItem('pv-theme'); if (t) root.dataset.theme = t; } catch (e) {}
  document.getElementById('theme').addEventListener('click', function(){
    var dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('pv-theme', root.dataset.theme); } catch (e) {}
  });
  window.addEventListener('hashchange', show);
  renderNav('');
  show();
})();
</script>
</body>
</html>
`;

writeFileSync(join(here, 'index.html'), html, 'utf8');
console.log(`Wrote ${join(here, 'index.html')} — ${pages.length} pages (${slicePages.length} phases, ${decisionRows} decisions).`);
