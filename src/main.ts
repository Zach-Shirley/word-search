import './style.css';
import { DIFFS, DIFF_CFG, Puzzle, SCRAMBLE_WORDS, Scramble, type Diff, type Placed } from './engine';
import { THEMES, type Theme } from './words';
import { RIDDLES, RIDDLE_TOTAL, pickRiddle, type Riddle } from './riddles';
import { getPrefs, setBusy, setMusic, setSfx, sfx, unlock } from './audio';
import { load, save } from './storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const K = 'word-search';
const DIFF_NAME: Record<Diff, string> = { easy: 'Small', medium: 'Medium', hard: 'Big' };
const DIFF_TIP: Record<Diff, string> = { easy: '8×8 · across, down', medium: '10×10 · + diagonal', hard: '12×12 · + backwards' };
const CAP_COLORS = ['#ffd24a', '#8fe08f', '#ff9ec7', '#9ad0ff', '#ffb36b', '#c9a6ff', '#7fe0d4', '#ff8a7a', '#d4e86a', '#a6c8ff'];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let mode: 'search' | 'scram' = 'search';
let diff: Diff = (load(`${K}.diff`) as Diff) || 'easy';
if (!DIFFS.includes(diff)) diff = 'easy';
let themePick = load(`${K}.theme`) || 'surprise';
let theme: Theme = THEMES[0];
let puzzle = new Puzzle(THEMES[0], 'easy', 1);
let scram = new Scramble(THEMES[0], 1);
let state: 'menu' | 'play' | 'paused' | 'over' = 'menu';
let elapsed = 0, penalty = 0, wordTime = 0, hints = 0;
let last = performance.now();
let lastTheme = '';
let riddle: Riddle | null = null, letterShown = false, listDone = false, bestLine = '';
const album = new Set((load(`${K}.album`) || '').split(',').filter(Boolean));
let teaching = false;   // the first puzzle ever shows how to drag

// ---------- Word Search board ----------
let cellPx = 40;
let cursor = { x: 0, y: 0, show: false };
let anchor: { x: number; y: number } | null = null;
let drag: { x: number; y: number; ex: number; ey: number; rx: number; ry: number } | null = null;
let selCap: HTMLDivElement | null = null;

function layout() {
  if (mode !== 'search' || state === 'menu') return;
  const n = puzzle.size, tall = innerWidth / innerHeight < 1.25;
  const availW = tall ? innerWidth - 44 : innerWidth - 300;
  const availH = tall ? innerHeight - 62 - 206 : innerHeight - 64 - 44;
  cellPx = Math.max(22, Math.floor(Math.min(availW, availH, 640) / n));
  const b = $('board');
  b.style.gridTemplateColumns = `repeat(${n}, ${cellPx}px)`;
  b.style.gridAutoRows = `${cellPx}px`;
  b.style.fontSize = `${Math.round(cellPx * 0.52)}px`;
  drawCaps();
}
addEventListener('resize', () => { layout(); if (state !== 'menu') hud(); });
function buildBoard() {
  const b = $('board'); b.innerHTML = '';
  for (let y = 0; y < puzzle.size; y++) for (let x = 0; x < puzzle.size; x++) {
    const c = document.createElement('div'); c.className = 'cell'; c.textContent = puzzle.grid[y][x];
    c.dataset.x = String(x); c.dataset.y = String(y);
    b.appendChild(c);
  }
  layout(); drawWords();
}
const cellEl = (x: number, y: number) => $('board').children[y * puzzle.size + x] as HTMLElement;
function capFor(x0: number, y0: number, x1: number, y1: number, color: string, cls = 'cap') {
  const d = document.createElement('div'); d.className = cls;
  const cx0 = (x0 + 0.5) * cellPx, cy0 = (y0 + 0.5) * cellPx, cx1 = (x1 + 0.5) * cellPx, cy1 = (y1 + 0.5) * cellPx;
  const len = Math.hypot(cx1 - cx0, cy1 - cy0), th = cellPx * 0.8;
  d.style.left = `${cx0}px`; d.style.top = `${cy0 - th / 2}px`;
  d.style.width = `${len}px`; d.style.height = `${th}px`;
  d.style.marginLeft = `${-th / 2}px`; d.style.width = `${len + th}px`;
  d.style.transformOrigin = `${th / 2}px 50%`;
  d.style.transform = `rotate(${Math.atan2(cy1 - cy0, cx1 - cx0)}rad)`;
  if (color) d.style.background = color;
  return d;
}
function drawCaps() {
  const b = $('board');
  b.querySelectorAll('.cap').forEach(c => c.remove());
  puzzle.words.forEach((w, i) => {
    if (!w.found) return;
    b.appendChild(capFor(w.x, w.y, w.x + w.dx * (w.word.length - 1), w.y + w.dy * (w.word.length - 1), CAP_COLORS[foundOrder.indexOf(w.word) % CAP_COLORS.length] ?? CAP_COLORS[i % CAP_COLORS.length]));
  });
  const m = puzzle.secret;
  if (m?.found) b.appendChild(capFor(m.x, m.y, m.x + m.dx * (m.word.length - 1), m.y + m.dy * (m.word.length - 1), '', 'cap secret'));
  if (teaching) { const w = puzzle.words[0]; b.appendChild(capFor(w.x, w.y, w.x + w.dx * (w.word.length - 1), w.y + w.dy * (w.word.length - 1), '', 'cap demo')); }
  selCap = null;
  drawSel();
}
const foundOrder: string[] = [];
function drawSel() {
  selCap?.remove(); selCap = null;
  const b = $('board');
  if (drag && (drag.ex !== drag.x || drag.ey !== drag.y)) { selCap = capFor(drag.x, drag.y, drag.ex, drag.ey, '', 'cap sel'); b.appendChild(selCap); }
  b.querySelectorAll('.cell.anchor, .cell.cur').forEach(c => c.classList.remove('anchor', 'cur'));
  if (anchor) cellEl(anchor.x, anchor.y).classList.add('anchor');
  if (drag) cellEl(drag.x, drag.y).classList.add('anchor');
  if (cursor.show && state === 'play') cellEl(cursor.x, cursor.y).classList.add('cur');
}
function drawWords() {
  const w = $('words');
  const m = puzzle.secret;
  $('clue').hidden = !m;
  if (m && riddle) {
    $('clue-pic').textContent = m.found ? riddle.pic : '❓';
    $('clue-text').textContent = riddle.clue;
    $('clue-word').innerHTML = [...m.word].map((c, i) => `<i>${m.found || (letterShown && !i) ? c : ''}</i>`).join('');
    $('clue-done').hidden = !listDone || m.found;
  }
  w.innerHTML = `<h3>${theme.emoji} Find these</h3>` + [...puzzle.words].sort((a, b) => a.word.localeCompare(b.word))
    .map(p => `<span class="wchip${p.found ? ' found' : ''}">${p.word}</span>`).join('');
}
function cellFromPoint(e: PointerEvent) {
  const r = $('board').getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / cellPx), y = Math.floor((e.clientY - r.top) / cellPx);
  return { x: Math.max(0, Math.min(puzzle.size - 1, x)), y: Math.max(0, Math.min(puzzle.size - 1, y)), inside: x >= 0 && y >= 0 && x < puzzle.size && y < puzzle.size };
}
/** Snap a drag to the nearest of the 8 straight directions. */
function snap(x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0, dy = y1 - y0;
  if (!dx && !dy) return { x: x0, y: y0 };
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const ux = Math.round(Math.cos(a)), uy = Math.round(Math.sin(a));
  let len = Math.max(Math.abs(dx), Math.abs(dy));
  while (len > 0 && (x0 + ux * len < 0 || y0 + uy * len < 0 || x0 + ux * len >= puzzle.size || y0 + uy * len >= puzzle.size)) len--;
  return { x: x0 + ux * len, y: y0 + uy * len };
}
/** Try a selection. If the snapped line misses, a sloppy drag also counts for the next-nearest direction. */
function trySelect(x0: number, y0: number, x1: number, y1: number, rx = x1, ry = y1) {
  let hit: Placed | null = puzzle.select(x0, y0, x1, y1);
  if (!hit && (rx !== x1 || ry !== y1)) {
    const a = Math.atan2(ry - y0, rx - x0), len = Math.max(Math.abs(rx - x0), Math.abs(ry - y0));
    const dirs = [0, 1, 2, 3, 4, 5, 6, 7].map(i => i * Math.PI / 4)
      .sort((p, q) => angDist(p, a) - angDist(q, a)).slice(1, 2);
    for (const d of dirs) {
      const ux = Math.round(Math.cos(d)), uy = Math.round(Math.sin(d));
      for (const l of [len, len - 1, len + 1]) {
        const ex = x0 + ux * l, ey = y0 + uy * l;
        if (l < 1 || ex < 0 || ey < 0 || ex >= puzzle.size || ey >= puzzle.size) continue;
        hit = puzzle.select(x0, y0, ex, ey);
        if (hit) break;
      }
      if (hit) break;
    }
  }
  if (hit && hit === puzzle.secret) {
    const isNew = !album.has(hit.word);
    album.add(hit.word); save(`${K}.album`, [...album].join(','));
    sfx('best'); banner(`${riddle!.pic} ${hit.word}! ${isNew ? 'New picture' : 'Solved'}`);
    drawCaps(); drawWords(); hud();
    if (listDone) endSearch();
    return true;
  }
  if (hit) {
    teaching = false;
    foundOrder.push(hit.word);
    sfx('found', foundOrder.length);
    banner(hit.word);
    drawCaps(); drawWords(); hud();
    if (puzzle.done) finishSearch();
    return true;
  } else if (Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) > 0) sfx('wrong');
  return false;
}
const angDist = (p: number, q: number) => { const d = Math.abs(p - q) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
let lastLen = 0;
$('board').addEventListener('pointerdown', e => {
  if (state !== 'play' || mode !== 'search') return;
  e.preventDefault(); unlock();
  const c = cellFromPoint(e); if (!c.inside) return;
  cursor.show = false;
  drag = { x: c.x, y: c.y, ex: c.x, ey: c.y, rx: c.x, ry: c.y }; lastLen = 0;
  $('board').setPointerCapture(e.pointerId);
  sfx('tick', 0); drawSel();
});
$('board').addEventListener('pointermove', e => {
  if (!drag) return;
  const c = cellFromPoint(e), s = snap(drag.x, drag.y, c.x, c.y);
  drag.rx = c.x; drag.ry = c.y;
  if (s.x !== drag.ex || s.y !== drag.ey) {
    drag.ex = s.x; drag.ey = s.y;
    const len = Math.max(Math.abs(s.x - drag.x), Math.abs(s.y - drag.y));
    if (len !== lastLen) { sfx('tick', len); lastLen = len; }
    drawSel();
  }
});
function endDrag() {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.ex === d.x && d.ey === d.y) {
    // a tap: the first letter, or the last letter after an earlier tap (tap the same letter again to cancel)
    if (anchor && (anchor.x !== d.x || anchor.y !== d.y)) {
      const s = snap(anchor.x, anchor.y, d.x, d.y), a = anchor; anchor = null; drawSel();
      if (!trySelect(a.x, a.y, s.x, s.y, d.x, d.y)) { anchor = { x: d.x, y: d.y }; drawSel(); }
      return;
    }
    anchor = anchor ? null : { x: d.x, y: d.y };
    drawSel(); return;
  }
  anchor = null; drawSel();
  trySelect(d.x, d.y, d.ex, d.ey, d.rx, d.ry);
}
$('board').addEventListener('pointerup', endDrag);
$('board').addEventListener('pointercancel', () => { drag = null; drawSel(); });

function searchHint() {
  if (state !== 'play' || mode !== 'search') return;
  const left = puzzle.words.filter(w => !w.found);
  if (!left.length) {
    // only the mystery word is left: first its first letter, then where it starts. No time to lose by now.
    const m = puzzle.secret; if (!m || m.found) return;
    sfx('hint');
    if (!letterShown) { letterShown = true; drawWords(); return; }
    const el = cellEl(m.x, m.y); el.classList.remove('hint'); void el.offsetWidth; el.classList.add('hint');
    return;
  }
  const w = left[Math.floor(Math.random() * left.length)];
  penalty += 15; hints++;
  const el = cellEl(w.x, w.y); el.classList.remove('hint'); void el.offsetWidth; el.classList.add('hint');
  sfx('hint'); banner(`Look for ${w.word} (+15 s)`);
  hud();
}

// ---------- Word Scramble ----------
let slots: { ch: string; tile: number; given: boolean }[] = [];
let tilesUsed: boolean[] = [];
function buildScram() {
  if (scram.done) return finishScram();
  const shown = scram.shown;
  slots = []; tilesUsed = Array(shown.length).fill(false);
  wordTime = 0;
  $('s-prompt').textContent = `Word ${scram.index + 1} of ${SCRAMBLE_WORDS}: unscramble this ${theme.name.toLowerCase()} word`;
  renderScram();
}
function giveHints() {
  // hinted letters are fixed at the start of the answer
  const keep = scram.hintsUsed;
  slots = []; tilesUsed = Array(scram.shown.length).fill(false);
  for (let i = 0; i < keep; i++) {
    const ch = scram.word[i], tile = [...scram.shown].findIndex((c, j) => c === ch && !tilesUsed[j]);
    tilesUsed[tile] = true; slots.push({ ch, tile, given: true });
  }
}
function renderScram() {
  const shown = scram.shown;
  $('tiles').innerHTML = [...shown].map((c, i) => `<button class="tile${tilesUsed[i] ? ' used' : ''}" type="button" data-i="${i}">${c}</button>`).join('');
  $('slots').innerHTML = [...scram.word].map((_, i) => { const s = slots[i]; return `<div class="slot${s ? ' filled' : ''}${s?.given ? ' given' : ''}">${s ? s.ch : ''}</div>`; }).join('');
  hud();
}
function placeTile(i: number) {
  if (state !== 'play' || mode !== 'scram' || tilesUsed[i] || slots.length >= scram.word.length) return;
  tilesUsed[i] = true; slots.push({ ch: scram.shown[i], tile: i, given: false });
  sfx('tile', slots.length);
  renderScram();
  if (slots.length === scram.word.length) setTimeout(checkScram, 120);
}
function backTile() {
  const s = slots[slots.length - 1];
  if (!s || s.given) return;
  slots.pop(); tilesUsed[s.tile] = false; sfx('back'); renderScram();
}
function clearTiles() { while (slots.length && !slots[slots.length - 1].given) { const s = slots.pop()!; tilesUsed[s.tile] = false; } renderScram(); }
function checkScram() {
  if (slots.length !== scram.word.length || state !== 'play') return;
  const ans = slots.map(s => s.ch).join('');
  const pts = scram.guess(ans, wordTime);
  if (pts < 0) {
    sfx('wrong');
    if (pts === -2) banner(`Close! Same letters, but not the ${theme.name.toLowerCase()} word`);
    const el = $('slots'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    setTimeout(() => { clearTiles(); }, 380);
    return;
  }
  sfx('right');
  const el = $('slots'); el.classList.add('good');
  banner(`${ans} +${pts}${scram.streak >= 3 ? ` · ${scram.streak} in a row!` : ''}`);
  state = 'over';   // brief lock while the right answer shows
  setTimeout(() => { el.classList.remove('good'); if (state === 'over' && !$('end').hidden) return; state = 'play'; buildScram(); }, 650);
}
function scramHint() {
  if (state !== 'play' || mode !== 'scram') return;
  let known = 0; while (known < slots.length && slots[known].ch === scram.word[known]) known++;
  if (!scram.hint(known)) { sfx('wrong'); return; }
  sfx('hint'); giveHints(); renderScram();
  if (slots.length === scram.word.length) setTimeout(checkScram, 120);
}
function scramSkip() {
  if (state !== 'play' || mode !== 'scram') return;
  const w = scram.word; scram.skip(); sfx('skip'); banner(`It was ${w}`);
  buildScram();
}
$('tiles').addEventListener('click', e => { const b = (e.target as HTMLElement).closest('.tile') as HTMLElement | null; if (b) { unlock(); placeTile(Number(b.dataset.i)); } });
$('slots').addEventListener('click', () => backTile());

// ---------- loop ----------
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000)); last = now;
  if (state === 'play') { if (!listDone) elapsed += dt; wordTime += dt; }
  if (state === 'play' || state === 'paused') $('h-time').textContent = fmt(elapsed + penalty);
}
requestAnimationFrame(frame);
function hud() {
  const narrow = innerWidth < 520;
  $('h-theme').textContent = narrow ? theme.emoji : `${theme.emoji} ${theme.name}`;
  $('h-progress').textContent = mode === 'search' ? `${puzzle.foundCount}/${puzzle.words.length}${narrow ? '' : ' found'}` : `${scram.score} pts`;
  $('h-hint').textContent = narrow ? '💡' : '💡 Hint';
  $('h-time').textContent = fmt(elapsed + penalty);
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

// ---------- flow ----------
function pickTheme() {
  if (themePick !== 'surprise') return THEMES.find(t => t.id === themePick) ?? THEMES[0];
  const pool = THEMES.filter(t => t.id !== lastTheme);
  return pool[Math.floor(Math.random() * pool.length)];
}
function start() {
  theme = pickTheme(); lastTheme = theme.id;
  elapsed = 0; penalty = 0; hints = 0; anchor = null; drag = null; foundOrder.length = 0; listDone = false; letterShown = false;
  cursor = { x: 0, y: 0, show: false };
  state = 'play';
  hideAll();
  $('hud').hidden = false;
  $('search').hidden = mode !== 'search'; $('scram').hidden = mode !== 'scram';
  document.body.classList.toggle('in-search', mode === 'search');
  setBusy(true);
  if (mode === 'search') {
    riddle = pickRiddle(theme.id, album, Math.random);
    puzzle = new Puzzle(theme, diff, (Math.random() * 1e9) | 0, riddle.word);
    teaching = !load(`${K}.solved`);
    buildBoard();
  }
  else { scram = new Scramble(theme, (Math.random() * 1e9) | 0); buildScram(); }
  banner(mode === 'search' ? teaching ? `Drag across ${puzzle.words[0].word}` : `${theme.emoji} ${theme.name}: find ${puzzle.words.length} words` : `${theme.emoji} ${theme.name} scramble`);
  last = performance.now();
  hud();
}
/** Every listed word is found: the time stops and counts. The mystery word can still be hunted, with no clock. */
function finishSearch() {
  listDone = true;
  const total = elapsed + penalty;
  const key = `${K}.best.${diff}`, prev = Number(load(key) || 0);
  const isBest = !prev || total < prev;
  if (isBest) save(key, String(Math.round(total)));
  save(`${K}.solved`, String(Number(load(`${K}.solved`) || 0) + 1));
  bestLine = isBest ? (prev ? `New best time! (was ${fmt(prev)})` : 'First one done!') : `Your best for ${DIFF_NAME[diff]} is ${fmt(prev)}.`;
  sfx('done'); if (isBest && prev) sfx('best');
  if (puzzle.secret && !puzzle.secret.found) { banner('List done! Now the mystery word'); drawWords(); return; }
  endSearch();
}
function endSearch() {
  state = 'over'; setBusy(false);
  const total = elapsed + penalty, m = puzzle.secret;
  setTimeout(() => {
    $('end-pic').textContent = m?.found ? riddle!.pic : '';
    $('end-title').textContent = 'All found!';
    $('end-score').textContent = fmt(total);
    $('end-text').innerHTML = `${theme.emoji} ${theme.name} · ${DIFF_NAME[diff]} · ${puzzle.words.length} words${hints ? ` · ${hints} hint${hints === 1 ? '' : 's'} (+${hints * 15} s)` : ''}<br>` +
      `${bestLine}<br>` + (m?.found ? `Mystery word: <b>${m.word}</b> · album ${album.size}/${RIDDLE_TOTAL}` : 'The mystery word got away. It will be back!');
    $('end-primary').textContent = 'Next puzzle';
    show('end');
  }, 700);
}
function finishScram() {
  state = 'over'; setBusy(false);
  const key = `${K}.scrambleBest`, prev = Number(load(key) || 0), isBest = scram.score > prev;
  if (isBest) save(key, String(scram.score));
  sfx('done'); if (isBest && prev) sfx('best');
  setTimeout(() => {
    $('end-pic').textContent = '';
    $('end-title').textContent = scram.solved === SCRAMBLE_WORDS ? 'All unscrambled!' : 'Round over';
    $('end-score').textContent = String(scram.score);
    $('end-text').innerHTML = `${theme.emoji} ${theme.name} · ${scram.solved}/${SCRAMBLE_WORDS} words · best streak ${scram.bestStreak} · ${fmt(elapsed)}<br>` +
      (isBest ? (prev ? `New best score! (was ${prev})` : 'First round done!') : `Your best score is ${prev}.`);
    $('end-primary').textContent = 'Play again';
    show('end');
  }, 500);
}
function pause() { if (state !== 'play') return; state = 'paused'; setBusy(false); show('paused'); }
function resume() { if (state !== 'paused') return; state = 'play'; setBusy(true); hideAll(); last = performance.now(); }

// ---------- overlays ----------
const OVERLAYS = ['album', 'menu', 'setup', 'how', 'paused', 'end'];
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end') (document.activeElement as HTMLElement | null)?.blur();
  else (($(id).querySelector('#start') || $(id).querySelector('.btn.primary') || $(id).querySelector('button')) as HTMLElement | null)?.focus({ preventScroll: true });
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openMenu() {
  state = 'menu'; setBusy(false);
  $('hud').hidden = true; $('search').hidden = true; $('scram').hidden = true;
  const solved = Number(load(`${K}.solved`) || 0), sb = Number(load(`${K}.scrambleBest`) || 0);
  const parts = [];
  if (solved) parts.push(`Puzzles solved ${solved}`);
  for (const d of DIFFS) { const b = Number(load(`${K}.best.${d}`) || 0); if (b) parts.push(`${DIFF_NAME[d]} best ${fmt(b)}`); }
  if (sb) parts.push(`Scramble best ${sb}`);
  $('records').textContent = parts.join(' · ');
  $('album-btn').textContent = `🖼 Mystery album ${album.size}/${RIDDLE_TOTAL}`;
  syncToggles();
  show('menu');
}
function openAlbum() {
  $('album-count').textContent = `${album.size} of ${RIDDLE_TOTAL} found. Every puzzle hides one more word, with a riddle to help.`;
  $('album-list').innerHTML = THEMES.map(t => `<div class="album-row"><b>${t.emoji} ${t.name}</b><div>${RIDDLES[t.id].map(x => album.has(x.word) ? `<span class="got"><i>${x.pic}</i><small>${x.word}</small></span>` : '<span><i>?</i></span>').join('')}</div></div>`).join('');
  show('album');
}
function openSetup(m: 'search' | 'scram') {
  mode = m;
  $('setup-title').textContent = m === 'search' ? '🔎 Word Search' : '🔀 Word Scramble';
  $('diff-wrap').hidden = m !== 'search';
  $('diffs').innerHTML = DIFFS.map(d => `<button class="choice" type="button" data-diff="${d}" aria-pressed="${d === diff}"><b>${DIFF_NAME[d]}</b><em>${DIFF_TIP[d]}</em></button>`).join('');
  $('themes').innerHTML = [`<button class="choice" type="button" data-theme="surprise" aria-pressed="${themePick === 'surprise'}"><span>🎁</span><b>Surprise</b></button>`,
    ...THEMES.map(t => `<button class="choice" type="button" data-theme="${t.id}" aria-pressed="${themePick === t.id}"><span>${t.emoji}</span><b>${t.name}</b></button>`)].join('');
  show('setup');
}
$('diffs').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('[data-diff]') as HTMLElement | null; if (!b) return;
  unlock(); sfx('click'); diff = b.dataset.diff as Diff; save(`${K}.diff`, diff);
  $('diffs').querySelectorAll('.choice').forEach(c => c.setAttribute('aria-pressed', String((c as HTMLElement).dataset.diff === diff)));
});
$('themes').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest('[data-theme]') as HTMLElement | null; if (!b) return;
  unlock(); sfx('click'); themePick = b.dataset.theme!; save(`${K}.theme`, themePick);
  $('themes').querySelectorAll('.choice').forEach(c => c.setAttribute('aria-pressed', String((c as HTMLElement).dataset.theme === themePick)));
});

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('go-search', () => openSetup('search'));
click('go-scram', () => openSetup('scram'));
click('setup-back', openMenu);
click('start', start);
click('album-btn', openAlbum);
click('album-close', openMenu);
click('clue-done', () => { if (listDone && state === 'play') endSearch(); });
click('how-btn', () => show('how'));
click('how-close', () => { save(`${K}.seenHow`, '1'); openMenu(); });
click('pause', pause);
click('resume', resume);
click('restart', start);
click('quit', openMenu);
click('end-primary', start);
click('end-secondary', openMenu);
$('h-hint').addEventListener('click', () => { unlock(); if (mode === 'search') searchHint(); else scramHint(); ($('h-hint') as HTMLElement).blur(); });
$('s-hint').addEventListener('click', () => { unlock(); scramHint(); ($('s-hint') as HTMLElement).blur(); });
$('s-clear').addEventListener('click', () => { unlock(); clearTiles(); sfx('back'); });
$('s-skip').addEventListener('click', () => { unlock(); scramSkip(); ($('s-skip') as HTMLElement).blur(); });
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

addEventListener('keydown', e => {
  unlock();
  const k = e.key.toLowerCase();
  if (state === 'play' && mode === 'search') {
    const mv: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (k in mv) {
      e.preventDefault();
      cursor.x = Math.max(0, Math.min(puzzle.size - 1, cursor.x + mv[k][0])); cursor.y = Math.max(0, Math.min(puzzle.size - 1, cursor.y + mv[k][1]));
      cursor.show = true; drawSel(); return;
    }
    if (k === ' ' || k === 'enter') {
      e.preventDefault(); cursor.show = true;
      if (!anchor) { anchor = { x: cursor.x, y: cursor.y }; sfx('tick', 0); drawSel(); }
      else { const a = anchor; anchor = null; drawSel(); const s = snap(a.x, a.y, cursor.x, cursor.y); if (s.x === a.x && s.y === a.y) return; trySelect(a.x, a.y, s.x, s.y); }
      return;
    }
    if (k === 'h') return searchHint();
    if (k === 'escape' && anchor) { anchor = null; drawSel(); return; }
  }
  if (state === 'play' && mode === 'scram') {
    if (/^[a-z]$/.test(k)) {
      const ch = k.toUpperCase(), i = [...scram.shown].findIndex((c, j) => c === ch && !tilesUsed[j]);
      if (i >= 0) placeTile(i); else sfx('wrong');
      return;
    }
    if (k === 'backspace') { e.preventDefault(); return backTile(); }
    if (k === '1') return scramHint();
    if (k === '2') return scramSkip();
  }
  if (k === 'escape' || (k === 'p' && mode === 'search')) {
    if (state === 'play') return pause();
    if (state === 'paused') return resume();
    if (k === 'escape' && !$('how').hidden) { save(`${K}.seenHow`, '1'); return openMenu(); }
    if (k === 'escape' && (!$('setup').hidden || !$('album').hidden)) return openMenu();
    if (k === 'escape' && !$('end').hidden) return openMenu();
  }
  if (!$('end').hidden && k === 'enter' && document.activeElement === document.body) { e.preventDefault(); $('end-primary').click(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('blur', () => pause());

openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__words = {
  get puzzle() { return puzzle; },
  get scram() { return scram; },
  get state() { return state; },
  get cellPx() { return cellPx; },
  start, setMode(m: 'search' | 'scram') { mode = m; }, setDiff(d: Diff) { diff = d; },
  DIFF_CFG,
};
