// Word Search rules: themed words hidden in a letter grid, plus a word-scramble mode.
import type { Theme } from './words';

export type Diff = 'easy' | 'medium' | 'hard';
export const DIFFS: Diff[] = ['easy', 'medium', 'hard'];
export const DIFF_CFG: Record<Diff, { size: number; count: number; dirs: [number, number][] }> = {
  easy: { size: 8, count: 6, dirs: [[1, 0], [0, 1]] },
  medium: { size: 10, count: 8, dirs: [[1, 0], [0, 1], [1, 1], [1, -1]] },
  hard: { size: 12, count: 10, dirs: [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] },
};

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function shuffle<T>(a: T[], r: () => number) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// fill letters roughly as common as in English, so the grid looks like real words could hide in it
const FILL = 'EEEEEEEEEEAAAAAAAARRRRRRRIIIIIIIOOOOOOOTTTTTTTNNNNNNNSSSSSSLLLLLCCCCUUUUDDDPPPMMMHHHGGBBFFYYWKVXZJQ';

export interface Placed { word: string; x: number; y: number; dx: number; dy: number; found: boolean }
export class Puzzle {
  grid: string[][] = [];
  words: Placed[] = [];
  size: number;
  /** A word hidden off the list, found from its riddle. It never counts towards finishing the puzzle. */
  secret: Placed | null = null;
  constructor(public theme: Theme, public diff: Diff, seed = Date.now(), secret = '') {
    const cfg = DIFF_CFG[diff], r = rng(seed);
    this.size = cfg.size;
    for (let attempt = 0; attempt < 60; attempt++) {
      const pool = shuffle(theme.words.filter(w => w.length <= cfg.size && !(secret && w.includes(secret))), r).slice(0, cfg.count);
      if (secret) pool.push(secret);
      if (this.tryBuild(pool.sort((a, b) => b.length - a.length), cfg.dirs, r)) break;
    }
    // fill the gaps, then re-roll any filler letters that spell a rude word or a second copy of a listed word
    const free: [number, number][] = [];
    for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) if (!this.grid[y][x]) { free.push([x, y]); this.grid[y][x] = FILL[Math.floor(r() * FILL.length)]; }
    const isFree = new Set(free.map(([x, y]) => y * this.size + x));
    const avoid = [...BLOCK, ...this.words.map(w => w.word)];
    for (let pass = 0; pass < 200; pass++) {
      const bad = findWords(this.grid, avoid).filter(cells => cells.some(([x, y]) => isFree.has(y * this.size + x)));
      if (!bad.length) break;
      for (const cells of bad) for (const [x, y] of cells) if (isFree.has(y * this.size + x)) this.grid[y][x] = FILL[Math.floor(r() * FILL.length)];
    }
    if (secret) { this.secret = this.words.find(w => w.word === secret) ?? null; this.words = this.words.filter(w => w.word !== secret); }
    this.words.sort((a, b) => a.word.localeCompare(b.word));
  }
  private tryBuild(list: string[], dirs: [number, number][], r: () => number) {
    const n = this.size;
    this.grid = Array.from({ length: n }, () => Array<string>(n).fill(''));
    this.words = [];
    for (const word of list) {
      let ok = false;
      for (let tries = 0; tries < 300 && !ok; tries++) {
        const [dx, dy] = dirs[Math.floor(r() * dirs.length)];
        const x = Math.floor(r() * n), y = Math.floor(r() * n);
        const ex = x + dx * (word.length - 1), ey = y + dy * (word.length - 1);
        if (ex < 0 || ey < 0 || ex >= n || ey >= n) continue;
        let fits = true;
        for (let i = 0; i < word.length && fits; i++) { const c = this.grid[y + dy * i][x + dx * i]; if (c && c !== word[i]) fits = false; }
        // don't let one word sit entirely on top of another
        if (fits && this.words.some(p => p.dx === dx && p.dy === dy && covers(p, x, y) && covers(p, ex, ey))) fits = false;
        if (!fits) continue;
        for (let i = 0; i < word.length; i++) this.grid[y + dy * i][x + dx * i] = word[i];
        this.words.push({ word, x, y, dx, dy, found: false });
        ok = true;
      }
      if (!ok) return false;
    }
    return true;
  }
  /** Letters along a straight line from (x0,y0) to (x1,y1), or null if it's not a straight line. */
  line(x0: number, y0: number, x1: number, y1: number) {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
    const lx = Math.abs(x1 - x0), ly = Math.abs(y1 - y0);
    if (lx && ly && lx !== ly) return null;
    const len = Math.max(lx, ly) + 1;
    const cells: [number, number][] = [];
    for (let i = 0; i < len; i++) cells.push([x0 + dx * i, y0 + dy * i]);
    return { cells, text: cells.map(([x, y]) => this.grid[y][x]).join('') };
  }
  /** Try a selection. Returns the word found, or null. Either end can be the start. */
  select(x0: number, y0: number, x1: number, y1: number): Placed | null {
    const l = this.line(x0, y0, x1, y1);
    if (!l || l.cells.length < 2) return null;
    const back = [...l.text].reverse().join('');
    const all = this.secret ? [...this.words, this.secret] : this.words;
    const hit = all.find(p => !p.found && (
      (p.x === x0 && p.y === y0 && p.x + p.dx * (p.word.length - 1) === x1 && p.y + p.dy * (p.word.length - 1) === y1) ||
      (p.x === x1 && p.y === y1 && p.x + p.dx * (p.word.length - 1) === x0 && p.y + p.dy * (p.word.length - 1) === y0)));
    // also accept the same word spelled out somewhere else by chance
    const any = hit ?? all.find(p => !p.found && (p.word === l.text || p.word === back));
    if (!any) return null;
    any.found = true;
    if (!hit) { const fwd = any.word === l.text; any.x = fwd ? x0 : x1; any.y = fwd ? y0 : y1; any.dx = Math.sign(fwd ? x1 - x0 : x0 - x1); any.dy = Math.sign(fwd ? y1 - y0 : y0 - y1); }
    return any;
  }
  get done() { return this.words.every(w => w.found); }
  get foundCount() { return this.words.filter(w => w.found).length; }
}
// rude words that random filler letters must never spell out
const BLOCK = ['FAG', 'CUM', 'RAPE', 'NAZI', 'SEX', 'FUCK', 'FUK', 'SHIT', 'PISS', 'CUNT', 'DICK', 'COCK', 'TIT', 'ASS', 'PENIS', 'SLUT', 'WHORE', 'PORN', 'BUTT', 'POOP', 'KKK', 'NIG', 'DIE', 'KILL', 'GAY', 'HOMO', 'JIZZ', 'TWAT', 'FART', 'PUS', 'BOOB', 'DAMN', 'WTF', 'HELL'];
/** Every straight-line occurrence (8 directions) of any of the words, as lists of cells. */
export function findWords(grid: string[][], words: string[]) {
  const n = grid.length, out: [number, number][][] = [];
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
  for (const w of words) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (grid[y][x] !== w[0]) continue;
    for (const [dx, dy] of dirs) {
      const ex = x + dx * (w.length - 1), ey = y + dy * (w.length - 1);
      if (ex < 0 || ey < 0 || ex >= n || ey >= n) continue;
      let ok = true;
      for (let i = 1; i < w.length && ok; i++) if (grid[y + dy * i][x + dx * i] !== w[i]) ok = false;
      if (ok) out.push(Array.from({ length: w.length }, (_, i) => [x + dx * i, y + dy * i] as [number, number]));
    }
  }
  return out;
}
export { BLOCK };
function covers(p: Placed, x: number, y: number) {
  for (let i = 0; i < p.word.length; i++) if (p.x + p.dx * i === x && p.y + p.dy * i === y) return true;
  return false;
}

// ---------------- Word Scramble ----------------
export const SCRAMBLE_WORDS = 10;
export function scramble(word: string, r: () => number) {
  if (new Set(word).size < 2) return word;
  for (let i = 0; i < 20; i++) { const s = shuffle([...word], r).join(''); if (s !== word) return s; }
  return [...word].reverse().join('');
}
export class Scramble {
  list: string[];
  index = 0;
  score = 0;
  streak = 0;
  bestStreak = 0;
  solved = 0;
  hintsUsed = 0;    // letters given away at the start of the current word
  hintCount = 0;    // hints asked for on the current word (each costs points)
  shown: string;
  private r: () => number;
  constructor(public theme: Theme, seed = Date.now()) {
    this.r = rng(seed);
    this.list = shuffle([...new Set(theme.words)], this.r).slice(0, SCRAMBLE_WORDS);
    this.shown = scramble(this.list[0], this.r);
  }
  get word() { return this.list[this.index]; }
  get done() { return this.index >= this.list.length; }
  /** Check an answer. secs = time spent on this word. Returns points earned, -1 if wrong, -2 if it's an anagram that isn't the word. */
  guess(answer: string, secs: number) {
    if (this.done) return -1;
    const up = answer.toUpperCase();
    if (up !== this.word) {
      // the right letters in another order might be a real word too (LEMON / MELON): no penalty for that
      if ([...up].sort().join('') === [...this.word].sort().join('')) return -2;
      this.streak = 0; return -1;
    }
    const speed = Math.max(0, Math.round(50 - secs * 4));
    const mult = 1 + Math.min(4, this.streak) * 0.25;
    const pts = Math.max(10, Math.round((100 + speed - this.hintCount * 30) * mult));
    this.score += pts; this.solved++; this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.next();
    return pts;
  }
  /** Give away one more letter. `known` = letters the player already has right, so the hint shows the next one. */
  hint(known = 0) {
    const have = Math.max(this.hintsUsed, Math.min(known, this.word.length));
    if (this.done || have >= this.word.length - 1) return 0;
    this.hintsUsed = have + 1; this.hintCount++;
    return this.hintsUsed;
  }
  skip() { if (this.done) return; this.streak = 0; this.next(); }
  private next() { this.index++; this.hintsUsed = 0; this.hintCount = 0; if (!this.done) this.shown = scramble(this.word, this.r); }
}
