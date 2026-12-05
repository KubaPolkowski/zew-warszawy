#!/usr/bin/env node
// Zew Warszawy: generator strony. Bez zależności, wystarczy Node 18+.
//   node build.js              buduje stronę do folderu public/ (tylko wpisy, których data już minęła)
//   node build.js --wszystko   buduje też wpisy z przyszłą datą (podgląd)
//   node build.js --dzis=2027-01-03   buduje stronę tak, jakby był podany dzień
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'public');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const WSZYSTKO = process.argv.includes('--wszystko');
const DZIEN = 86400000;

// ---------- daty ----------
const MIESIACE = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MIESIACE_MIAN = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const DNI = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];

const parseDate = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s).trim());
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
};
const iso = (d) => d.toISOString().slice(0, 10);
const ARG_DZIS = (process.argv.find((a) => a.startsWith('--dzis=')) || '').slice(7);
const dzisiaj = () => ARG_DZIS || new Intl.DateTimeFormat('sv-SE', { timeZone: cfg.strefaCzasowa }).format(new Date());
const fmt = (d, rok) => `${DNI[d.getUTCDay()]}, ${d.getUTCDate()} ${MIESIACE[d.getUTCMonth()]} ${rok ?? d.getUTCFullYear()}`;
const START = parseDate(cfg.start);
const OSTATNI = cfg.liczbaSledztw * 7; // indeks dnia finału (0-based)

// ---------- pomocnicze ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => String(s).toLowerCase()
  .replace(/[ąàá]/g, 'a').replace(/[ćč]/g, 'c').replace(/[ęé]/g, 'e').replace(/ł/g, 'l').replace(/[ńñ]/g, 'n')
  .replace(/[óöô]/g, 'o').replace(/[śš]/g, 's').replace(/[źżž]/g, 'z').replace(/ü/g, 'u')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
const nr = (n) => String(n).padStart(2, '0');

function zapisz(rel, tresc) {
  const plik = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(plik), { recursive: true });
  fs.writeFileSync(plik, tresc);
}
function kopiuj(z, dokad) {
  if (!fs.existsSync(z)) return;
  for (const e of fs.readdirSync(z, { withFileTypes: true })) {
    const a = path.join(z, e.name), b = path.join(dokad, e.name);
    if (e.isDirectory()) { fs.mkdirSync(b, { recursive: true }); kopiuj(a, b); }
    else fs.copyFileSync(a, b);
  }
}

// ---------- front matter ----------
function czytaj(plik) {
  const raw = fs.readFileSync(plik, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const meta = {};
  let body = raw;
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(raw);
  if (m) {
    body = raw.slice(m[0].length);
    for (const linia of m[1].split('\n')) {
      const k = /^([\p{L}\w-]+)\s*:\s*(.*)$/u.exec(linia);
      if (!k) continue;
      let v = k[2].trim();
      if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
      else v = v.replace(/^["']|["']$/g, '');
      meta[k[1].toLowerCase()] = v;
    }
  }
  return { meta, body };
}

// ---------- postaci historyczne ----------
// content/postaci-historyczne.md: "## Imię Nazwisko", a pod spodem lata:, opis:, wikipedia:
// W tekście: [[Imię Nazwisko]] albo [[Imię Nazwisko|odmieniona forma]]
const KORZEN = '@@KORZEN@@'; // zamieniane na właściwą ścieżkę przy zapisie strony
const postaci = new Map();
{
  const plik = path.join(ROOT, 'content', 'postaci-historyczne.md');
  if (fs.existsSync(plik)) {
    let biez = null;
    for (const linia of fs.readFileSync(plik, 'utf8').replace(/\r\n/g, '\n').split('\n')) {
      const h = /^##\s+(.+?)\s*$/.exec(linia);
      if (h) { biez = { nazwa: h[1], lata: '', opis: '', wikipedia: '', wpisy: [] }; postaci.set(slug(h[1]), biez); continue; }
      const k = /^(lata|opis|wikipedia)\s*:\s*(.*)$/i.exec(linia);
      if (k && biez) biez[k[1].toLowerCase()] = k[2].trim();
    }
  }
}
let kontekst = null; // aktualnie przetwarzany wpis: { url, tytul, widziane }
const nieznanePostaci = new Set();

function oznaczPostaci(s) {
  return s.replace(/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g, (_, nazwa, forma) => {
    const klucz = slug(nazwa.trim());
    const pokaz = (forma || nazwa).trim();
    const p = postaci.get(klucz);
    if (!p) { nieznanePostaci.add(nazwa.trim()); return pokaz; }
    if (kontekst) {
      if (!p.wpisy.some((w) => w.url === kontekst.url)) p.wpisy.push({ url: kontekst.url, tytul: kontekst.tytul });
      if (kontekst.widziane.has(klucz)) return pokaz; // "h" tylko przy pierwszym wystąpieniu
      kontekst.widziane.add(klucz);
    }
    return `${pokaz}<sup class="hist"><a href="${KORZEN}postaci.html#${klucz}" title="Postać historyczna: ${p.nazwa.replace(/"/g, '&quot;')}">h</a></sup>`;
  });
}

// ---------- mini-markdown ----------
// Cudzysłowy na polskie: “…” i "…" → „…”
const polskieCudzyslowy = (s) => s
  .replace(/[“”„]([^“”„"\n]*?)[“”]/g, '„$1”')
  .replace(/"([^"\n]+?)"/g, '„$1”');

function inline(s) {
  s = polskieCudzyslowy(s);
  s = esc(s);
  s = oznaczPostaci(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${u}">${t}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,;:!?)]|$)/g, '$1<em>$2</em>');
  s = s.replace(/ {2,}\n/g, '<br>\n');
  return s;
}
// Fiszka ze statystykami:
// :::fiszka Tytuł (opcjonalny)
// Klucz: wartość
// zwykła linia tekstu
// :::
function fiszka(tytul, tresc) {
  const wiersze = tresc.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const k = /^([^:]{1,40}):\s*(.+)$/.exec(l);
    return k
      ? `<div class="wiersz"><dt>${inline(k[1])}</dt><dd>${inline(k[2])}</dd></div>`
      : `<div class="wiersz pelny"><dd>${inline(l)}</dd></div>`;
  }).join('');
  return `<aside class="fiszka">${tytul ? `<p class="fiszka-tytul">${inline(tytul)}</p>` : ''}<dl>${wiersze}</dl></aside>`;
}

function markdown(src) {
  const out = [];
  const fiszki = [];
  src = src.replace(/\r\n/g, '\n').replace(/^:::\s*fiszka[ \t]*(.*)\n([\s\S]*?)\n:::[ \t]*$/gm, (_, t, tresc) => {
    fiszki.push(fiszka(t.trim(), tresc));
    return `\n\n\u0000F${fiszki.length - 1}\u0000\n\n`;
  });
  const bloki = src.trim().split(/\n\s*\n/).filter((b) => b.trim());
  for (const b of bloki) {
    const f = /^\u0000F(\d+)\u0000$/.exec(b.trim());
    if (f) { out.push(fiszki[+f[1]]); continue; }
    const linie = b.split('\n');
    if (/^#{1,4} /.test(b)) {
      const lvl = Math.min(b.match(/^#+/)[0].length + 1, 5);
      out.push(`<h${lvl}>${inline(b.replace(/^#+ /, ''))}</h${lvl}>`);
    } else if (/^(\*\s*\*\s*\*|-{3,})\s*$/.test(b.trim())) {
      out.push('<hr>');
    } else if (linie.every((l) => /^>/.test(l))) {
      out.push(`<blockquote>${markdown(linie.map((l) => l.replace(/^>\s?/, '')).join('\n'))}</blockquote>`);
    } else if (linie.every((l) => /^\s*[-*] /.test(l))) {
      out.push(`<ul>${linie.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`);
    } else if (linie.every((l) => /^\s*\d+[.)] /.test(l))) {
      out.push(`<ol>${linie.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)] /, ''))}</li>`).join('')}</ol>`);
    } else {
      out.push(`<p>${inline(b)}</p>`);
    }
  }
  return out.join('\n');
}
const tekst = (html) => html.replace(/<aside class="fiszka">[\s\S]*?<\/aside>/g, '').replace(/<sup class="hist">[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const skrot = (html, n = 180) => { const t = tekst(html); return t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t; };

// ---------- wczytanie wpisów ----------
const dzis = dzisiaj();
const KATALOG = path.join(ROOT, 'content', 'wpisy');
const ostrzezenia = [];
const wpisy = [];

for (const f of fs.existsSync(KATALOG) ? fs.readdirSync(KATALOG).sort() : []) {
  if (!f.endsWith('.md') || f.startsWith('_')) continue;
  const { meta, body } = czytaj(path.join(KATALOG, f));
  const nazwa = f.replace(/\.md$/, '');
  const data = parseDate(meta.data || nazwa.slice(0, 10));
  if (!data) { ostrzezenia.push(`${f}: brak poprawnej daty (pole "data: RRRR-MM-DD")`); continue; }
  if (meta.szkic === 'tak' || meta.szkic === 'true') continue;
  if (!WSZYSTKO && iso(data) > dzis) continue;

  const idx = Math.round((data - START) / DZIEN);
  let kategoria = meta.kategoria;
  const auto = idx >= 0 ? cfg.kategorie[idx % 7] : null;
  if (!kategoria) kategoria = auto || 'Inne';
  else if (auto && kategoria !== auto) ostrzezenia.push(`${f}: kategoria "${kategoria}", a z daty wynika "${auto}"`);

  let sledztwo = null, dzienSledztwa = null;
  if (idx >= 0 && idx < OSTATNI) { sledztwo = Math.floor(idx / 7) + 1; dzienSledztwa = (idx % 7) + 1; }
  else if (idx === OSTATNI) { sledztwo = 'final'; }

  kontekst = { url: `wpisy/${nazwa}.html`, tytul: meta.tytul || meta.title || nazwa, widziane: new Set() };
  const html = markdown(body);
  kontekst = null;
  wpisy.push({
    plik: f, nazwa, data, iso: iso(data), idx, kategoria, sledztwo, dzienSledztwa, html,
    tytul: meta.tytul || meta.title || nazwa,
    url: `wpisy/${nazwa}.html`,
  });
}
wpisy.sort((a, b) => a.iso.localeCompare(b.iso) || a.nazwa.localeCompare(b.nazwa));
const daty = new Map();
for (const w of wpisy) { if (daty.has(w.iso)) ostrzezenia.push(`${w.plik}: ten sam dzień co ${daty.get(w.iso)}`); daty.set(w.iso, w.plik); }

// opcjonalne opisy śledztw: content/sledztwa/01.md (tytul + wstęp)
const opisySledztw = {};
const KAT_SL = path.join(ROOT, 'content', 'sledztwa');
if (fs.existsSync(KAT_SL)) for (const f of fs.readdirSync(KAT_SL)) {
  if (!f.endsWith('.md')) continue;
  const { meta, body } = czytaj(path.join(KAT_SL, f));
  const key = /final/i.test(f) ? 'final' : parseInt(f, 10);
  opisySledztw[key] = { tytul: meta.tytul, html: markdown(body) };
}

// ---------- adresy ----------
const katUrl = (k) => `kategorie/${slug(k)}.html`;
const slKey = (s) => (s === 'final' ? 'final' : nr(s));
const slUrl = (s) => `sledztwa/${slKey(s)}.html`;
const slNazwa = (s) => (s === 'final' ? 'Finał' : `Śledztwo nr ${s}`);
const slTytul = (s) => { const o = opisySledztw[s]; return o && o.tytul ? `${slNazwa(s)}: ${o.tytul}` : slNazwa(s); };
const fikcja = (w) => fmt(w.data, cfg.rokFabularny);

// ---------- szablon ----------
function strona({ tytul, depth, tresc, opis, klasa = '' }) {
  const p = depth ? '../'.repeat(depth) : '';
  return (`<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(tytul ? `${tytul} · ${cfg.tytul}` : cfg.tytul)}</title>
<meta name="description" content="${esc(opis || cfg.opis)}">
<meta property="og:title" content="${esc(tytul || cfg.tytul)}">
<meta property="og:description" content="${esc(opis || cfg.opis)}">
<meta property="og:site_name" content="${esc(cfg.tytul)}">
<link rel="stylesheet" href="${p}style.css">
<link rel="alternate" type="application/rss+xml" title="${esc(cfg.tytul)}" href="${p}feed.xml">
</head>
<body class="${klasa}">
<header class="naglowek">
  <a class="winieta" href="${p}index.html">${esc(cfg.tytul)}</a>
  <div class="podtytul">${esc(cfg.podtytul)}</div>
  <nav class="menu"><a href="${p}sledztwa/index.html">Śledztwa</a><a href="${p}o-projekcie.html">O projekcie</a></nav>
  <nav class="kategorie">${cfg.kategorie.map((k) => `<a href="${p}${katUrl(k)}">${esc(k)}</a>`).join('')}</nav>
</header>
<main>
${tresc}
</main>
<footer class="stopka">
  <p>${esc(cfg.tytul)} · <a href="${p}postaci.html">Postaci historyczne</a> · <a href="${p}feed.xml">RSS</a></p>
</footer>
</body>
</html>
`).split(KORZEN).join(p);
}

const chip = (w, p) => `<a class="chip k-${slug(w.kategoria)}" href="${p}${katUrl(w.kategoria)}">${esc(w.kategoria)}</a>`;
function karta(w, p, { kategoria = true } = {}) {
  let sl = '';
  if (w.sledztwo === 'final') sl = `<a class="karta-sledztwo" href="${p}${slUrl('final')}">Finał</a>`;
  else if (w.sledztwo !== null) {
    const o = opisySledztw[w.sledztwo];
    sl = `<a class="karta-sledztwo" href="${p}${slUrl(w.sledztwo)}">Śledztwo nr ${w.sledztwo}${o && o.tytul ? `: ${esc(o.tytul)}` : ''}</a>`;
  }
  return `<article class="karta">
  <div class="meta">${kategoria ? chip(w, p) + ' ' : ''}${sl}<span class="data">${esc(fikcja(w))}</span></div>
  <h3><a href="${p}${w.url}">${esc(w.tytul)}</a></h3>
  <p>${esc(skrot(w.html))}</p>
</article>`;
}
// ramka „część N z 7 śledztwa”
function ramkaSledztwa(w, p) {
  if (w.sledztwo === null) return '';
  if (w.sledztwo === 'final') {
    return `<aside class="ramka-sledztwa"><p class="nadtytul">Finał roku</p><p><a href="${p}${slUrl('final')}">Wszystkie wątki w jednym miejscu →</a></p></aside>`;
  }
  const ws = sledztwa.get(w.sledztwo) || [];
  const kropki = cfg.kategorie.map((k, i) => {
    const x = ws.find((y) => y.dzienSledztwa === i + 1);
    const kl = x === w ? 'kropka tu' : x ? 'kropka jest' : 'kropka czeka';
    const etykieta = `${i + 1}. ${k}${x ? `: ${x.tytul}` : ' (wkrótce)'}`;
    return x && x !== w
      ? `<a class="${kl}" href="${p}${x.url}" title="${esc(etykieta)}"><span>${esc(k)}</span></a>`
      : `<span class="${kl}" title="${esc(etykieta)}"><span>${esc(k)}</span></span>`;
  }).join('');
  const o = opisySledztw[w.sledztwo];
  const nazwa = o && o.tytul ? `„${esc(o.tytul)}”` : `nr ${w.sledztwo}`;
  return `<aside class="ramka-sledztwa">
  <p class="nadtytul">Część ${w.dzienSledztwa} z 7 · Śledztwo nr ${w.sledztwo}</p>
  <p class="ramka-tytul"><a href="${p}${slUrl(w.sledztwo)}">${nazwa}</a></p>
  <div class="kropki">${kropki}</div>
  ${w.dzienSledztwa > 1 ? `<p class="ramka-start"><a href="${p}${slUrl(w.sledztwo)}">Zacznij od początku śledztwa →</a></p>` : ''}
</aside>`;
}

const lista = (ws, p, opcje) => (ws.length ? `<div class="karty">${ws.map((w) => karta(w, p, opcje)).join('\n')}</div>` : '<p class="pusto">Jeszcze nic tu nie ma.</p>');

// ---------- budowanie ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
kopiuj(path.join(ROOT, 'static'), OUT);

const sledztwa = new Map();
for (const w of wpisy) if (w.sledztwo !== null) {
  if (!sledztwa.has(w.sledztwo)) sledztwa.set(w.sledztwo, []);
  sledztwa.get(w.sledztwo).push(w);
}

// wpisy
wpisy.forEach((w, i) => {
  const p = '../';
  const prev = wpisy[i - 1], next = wpisy[i + 1];
  const tresc = `<article class="wpis">
  <div class="meta">${chip(w, p)} <span class="data">${esc(fikcja(w))}</span></div>
  <h1>${esc(w.tytul)}</h1>
  ${ramkaSledztwa(w, p)}
  <div class="tresc">${w.html}</div>
</article>
<nav class="nawigacja">
  <span>${prev ? `<a href="${p}${prev.url}">← ${esc(prev.tytul)}</a>` : ''}</span>
  <span>${next ? `<a href="${p}${next.url}">${esc(next.tytul)} →</a>` : ''}</span>
</nav>`;
  zapisz(w.url, strona({ tytul: w.tytul, depth: 1, tresc, opis: skrot(w.html, 160) }));
});

// kategorie
for (const k of cfg.kategorie) {
  const ws = wpisy.filter((w) => w.kategoria === k).reverse();
  zapisz(katUrl(k), strona({ tytul: k, depth: 1, tresc: `<h1 class="tytul-sekcji">${esc(k)}</h1>\n${lista(ws, '../', { kategoria: false })}` }));
}

// śledztwa
const slKlucze = [...sledztwa.keys()].sort((a, b) => (a === 'final') - (b === 'final') || a - b);
for (const s of slKlucze) {
  const ws = sledztwa.get(s);
  const o = opisySledztw[s];
  const i = slKlucze.indexOf(s);
  const prev = slKlucze[i - 1], next = slKlucze[i + 1];
  const od = ws[0].data, doD = ws[ws.length - 1].data;
  const zakladki = s === 'final' ? '' : `<nav class="zakladki-sledztwa"><div class="kropki">${cfg.kategorie.map((k, j) => {
    const x = ws.find((y) => y.dzienSledztwa === j + 1);
    return x
      ? `<a class="kropka jest" href="#czesc-${j + 1}" title="${esc(`${j + 1}. ${k}: ${x.tytul}`)}"><span>${esc(k)}</span></a>`
      : `<span class="kropka czeka" title="${esc(`${j + 1}. ${k} (wkrótce)`)}"><span>${esc(k)}</span></span>`;
  }).join('')}</div></nav>`;
  const czesci = ws.map((w) => `<section class="czesc" id="czesc-${w.dzienSledztwa || 1}">
  <div class="meta">${chip(w, '../')} <span class="data">${esc(fikcja(w))}</span></div>
  <h2><a href="../${w.url}">${esc(w.tytul)}</a></h2>
  <div class="tresc">${w.html}</div>
</section>`).join('\n');
  const brak = s !== 'final' && ws.length < 7 ? `<p class="uwaga">Śledztwo w toku: ${ws.length} z 7 części.</p>` : '';
  const tresc = `<article class="sledztwo">
  <p class="nadtytul">${esc(slNazwa(s))} · ${od.getUTCDate()} ${MIESIACE[od.getUTCMonth()]}${+od !== +doD ? ` – ${doD.getUTCDate()} ${MIESIACE[doD.getUTCMonth()]}` : ''} ${cfg.rokFabularny}</p>
  <h1>${esc(o && o.tytul ? o.tytul : slNazwa(s))}</h1>
  ${o && o.html ? `<div class="wstep">${o.html}</div>` : ''}
  ${brak}
  ${zakladki}
  <p class="druk-info"><button onclick="window.print()">Drukuj śledztwo</button></p>
  ${czesci}
</article>
${zakladki ? `<script>{const t=[...document.querySelectorAll('.zakladki-sledztwa a')];const o=new IntersectionObserver((es)=>{for(const e of es){if(e.isIntersecting){for(const a of t){a.classList.toggle('tu',a.getAttribute('href')==='#'+e.target.id);}}}},{rootMargin:'-35% 0px -60% 0px'});document.querySelectorAll('.czesc').forEach((c)=>o.observe(c));}</script>` : ''}
<nav class="nawigacja">
  <span>${prev !== undefined ? `<a href="../${slUrl(prev)}">← ${esc(slNazwa(prev))}</a>` : ''}</span>
  <span>${next !== undefined ? `<a href="../${slUrl(next)}">${esc(slNazwa(next))} →</a>` : ''}</span>
</nav>`;
  zapisz(slUrl(s), strona({ tytul: slTytul(s), depth: 1, tresc, klasa: 'strona-sledztwa' }));
}
zapisz('sledztwa/index.html', strona({
  tytul: 'Śledztwa', depth: 1,
  tresc: `<h1 class="tytul-sekcji">Śledztwa</h1>
<p class="wprowadzenie">Każdy tydzień to jedno śledztwo w siedmiu częściach: ${cfg.kategorie.map(esc).join(' → ')}.</p>
${slKlucze.length ? `<ol class="lista-sledztw">${[...slKlucze].reverse().map((s) => {
    const ws = sledztwa.get(s);
    return `<li><a href="../${slUrl(s)}"><strong>${esc(slTytul(s))}</strong></a><span>${ws.map((w) => esc(w.tytul)).join(' · ')}</span></li>`;
  }).join('\n')}</ol>` : '<p class="pusto">Pierwsze śledztwo rusza 1 stycznia.</p>'}
<h2 class="tytul-sekcji">Według kategorii</h2>
<p class="wprowadzenie">Wszystkie wpisy danego rodzaju ze wszystkich śledztw – dla Strażnika, który szuka np. miejsca albo postaci na swoją sesję.</p>
<ul class="kategorie-lista">${cfg.kategorie.map((k) => `<li><a class="chip k-${slug(k)}" href="../${katUrl(k)}">${esc(k)}</a> <small>${wpisy.filter((w) => w.kategoria === k).length}</small></li>`).join('')}</ul>`,
}));

// o projekcie
const oPlik = path.join(ROOT, 'content', 'strony', 'o-projekcie.md');
if (fs.existsSync(oPlik)) {
  const { meta, body } = czytaj(oPlik);
  zapisz('o-projekcie.html', strona({ tytul: meta.tytul || 'O projekcie', depth: 0, tresc: `<article class="wpis"><h1>${esc(meta.tytul || 'O projekcie')}</h1><div class="tresc">${markdown(body)}</div></article>` }));
}

// postaci historyczne: tylko te, które pojawiły się w opublikowanych wpisach
{
  const nazwisko = (n) => n.trim().split(/\s+/).pop();
  const lista = [...postaci.entries()]
    .filter(([, p]) => p.wpisy.length)
    .sort(([, a], [, b]) => nazwisko(a.nazwa).localeCompare(nazwisko(b.nazwa), 'pl') || a.nazwa.localeCompare(b.nazwa, 'pl'));
  const hasla = lista.map(([klucz, p]) => `<section class="postac" id="${klucz}">
  <h2>${esc(p.nazwa)}${p.lata ? ` <span class="lata">(${esc(p.lata)})</span>` : ''}</h2>
  ${p.opis ? `<p>${inline(p.opis)}</p>` : ''}
  ${p.wikipedia ? `<p class="wiki"><a href="${esc(p.wikipedia)}">Wikipedia →</a></p>` : ''}
  <p class="wystepuje">Występuje w: ${[...p.wpisy].sort((a, b) => a.url.localeCompare(b.url)).map((w) => `<a href="${w.url}">${esc(w.tytul)}</a>`).join(' · ')}</p>
</section>`).join('\n');
  zapisz('postaci.html', strona({
    tytul: 'Postaci historyczne', depth: 0,
    tresc: `<h1 class="tytul-sekcji">Postaci historyczne</h1>
<p class="wprowadzenie">Prawdziwe osoby, które pojawiają się we wpisach. W tekście oznacza je małe „h”. Tutaj krótko o tym, kim były naprawdę.</p>
${hasla || '<p class="pusto">Jeszcze nic tu nie ma.</p>'}`,
  }));
}

// strona główna
{
  const ostatni = wpisy[wpisy.length - 1];
  let glowna;
  if (!ostatni) {
    const s = START;
    glowna = `<section class="powitanie"><p>Start: <strong>${fmt(s)}</strong>.</p><p>${esc(cfg.opis)}</p></section>`;
  } else {
    const biezace = ostatni.sledztwo !== null ? sledztwa.get(ostatni.sledztwo) : [];
    const plan = ostatni.sledztwo !== null && ostatni.sledztwo !== 'final'
      ? `<ol class="plan">${cfg.kategorie.map((k, i) => {
          const w = biezace.find((x) => x.dzienSledztwa === i + 1);
          return `<li class="${w ? 'jest' : 'czeka'}">${w ? `<a href="${w.url}"><span class="k">${esc(k)}</span> ${esc(w.tytul)}</a>` : `<span class="k">${esc(k)}</span> <em>wkrótce</em>`}</li>`;
        }).join('')}</ol>` : '';
    const o = opisySledztw[ostatni.sledztwo];
    glowna = `${plan ? `<section class="biezace">
  <p class="nadtytul">Bieżące śledztwo · ${esc(slNazwa(ostatni.sledztwo))}</p>
  <h1><a href="${slUrl(ostatni.sledztwo)}">${esc(o && o.tytul ? o.tytul : slNazwa(ostatni.sledztwo))}</a></h1>
  ${plan}
  <p class="ramka-start"><a href="${slUrl(ostatni.sledztwo)}">Czytaj całe śledztwo →</a></p>
</section>` : ''}
<section class="dzis">
  <p class="nadtytul">Dziś w Warszawie · ${esc(fikcja(ostatni))}</p>
  ${chip(ostatni, '')}
  <h2 class="dzis-tytul"><a href="${ostatni.url}">${esc(ostatni.tytul)}</a></h2>
  <div class="tresc">${ostatni.html}</div>
</section>
${wpisy.length > 1 ? `<section><h2 class="tytul-sekcji">Wcześniej</h2>${lista(wpisy.slice(-15, -1).reverse(), '')}</section>` : ''}`;
  }
  zapisz('index.html', strona({ tytul: '', depth: 0, tresc: glowna, klasa: 'strona-glowna' }));
}

// RSS
{
  const baza = cfg.adres.replace(/\/+$/, '');
  const items = [...wpisy].reverse().slice(0, 30).map((w) => `<item>
<title>${esc(`${w.kategoria}: ${w.tytul}`)}</title>
<link>${baza}/${w.url}</link>
<guid>${baza}/${w.url}</guid>
<pubDate>${new Date(+w.data + 5 * 3600000).toUTCString()}</pubDate>
<category>${esc(w.kategoria)}</category>
<description>${esc(w.html.split(KORZEN).join(baza + '/'))}</description>
</item>`).join('\n');
  zapisz('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${esc(cfg.tytul)}</title>
<link>${baza}/</link>
<description>${esc(cfg.opis)}</description>
<language>pl</language>
${items}
</channel></rss>
`);
}

zapisz('.nojekyll', '');
console.log(`Gotowe: ${wpisy.length} wpisów, ${slKlucze.length} śledztw → public/${WSZYSTKO ? ' (tryb podglądu: z przyszłymi wpisami)' : ` (stan na ${dzis})`}`);
for (const n of nieznanePostaci) ostrzezenia.push(`postać [[${n}]] nie ma hasła w content/postaci-historyczne.md`);
for (const o of ostrzezenia) console.warn(`UWAGA: ${o}`);
