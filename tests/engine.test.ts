import { describe, expect, it } from 'vitest';
import { BLOCK, DIFFS, DIFF_CFG, Puzzle, SCRAMBLE_WORDS, Scramble, findWords, scramble, rng } from '../src/engine';
import { THEMES } from '../src/words';
import { RIDDLES, RIDDLE_TOTAL, pickRiddle } from '../src/riddles';

describe('word lists', () => {
  it('every theme has at least 20 different A–Z words of 3–9 letters', () => {
    for (const t of THEMES) {
      expect(new Set(t.words).size, t.name).toBeGreaterThanOrEqual(20);
      for (const w of t.words) expect(w, t.name).toMatch(/^[A-Z]{3,9}$/);
    }
  });
});

describe('puzzles', () => {
  it('every theme and difficulty places all its words on many seeds, spelled right, in allowed directions', () => {
    for (const t of THEMES) for (const d of DIFFS) for (let seed = 1; seed <= 25; seed++) {
      const p = new Puzzle(t, d, seed * 7919);
      const cfg = DIFF_CFG[d];
      expect(p.words.length, `${t.name} ${d} ${seed}`).toBe(cfg.count);
      expect(p.grid.length).toBe(cfg.size);
      for (const row of p.grid) { expect(row.length).toBe(cfg.size); for (const c of row) expect(c).toMatch(/^[A-Z]$/); }
      for (const w of p.words) {
        expect(cfg.dirs.some(([dx, dy]) => dx === w.dx && dy === w.dy)).toBe(true);
        let s = ''; for (let i = 0; i < w.word.length; i++) s += p.grid[w.y + w.dy * i][w.x + w.dx * i];
        expect(s).toBe(w.word);
      }
    }
  }, 120000);
  it('selecting a word end to end finds it, in either direction; wrong lines do nothing', () => {
    const p = new Puzzle(THEMES[0], 'hard', 42);
    const w = p.words[0], ex = w.x + w.dx * (w.word.length - 1), ey = w.y + w.dy * (w.word.length - 1);
    expect(p.select(w.x, w.y, ex, ey)?.word).toBe(w.word);
    expect(p.select(w.x, w.y, ex, ey)).toBeNull();   // already found
    const v = p.words[1], vx = v.x + v.dx * (v.word.length - 1), vy = v.y + v.dy * (v.word.length - 1);
    expect(p.select(vx, vy, v.x, v.y)?.word).toBe(v.word);   // backwards drag
    expect(p.line(0, 0, 2, 1)).toBeNull();                    // not a straight line
    expect(p.foundCount).toBe(2);
  });
  it('finding every word finishes the puzzle', () => {
    const p = new Puzzle(THEMES[3], 'medium', 9);
    for (const w of [...p.words]) p.select(w.x, w.y, w.x + w.dx * (w.word.length - 1), w.y + w.dy * (w.word.length - 1));
    expect(p.done).toBe(true);
  });
});

describe('word scramble', () => {
  it('scrambles are a real shuffle of the word and never the word itself', () => {
    const r = rng(5);
    for (const t of THEMES) for (const w of t.words) {
      const s = scramble(w, r);
      expect([...s].sort().join('')).toBe([...w].sort().join(''));
      expect(s).not.toBe(w);
    }
  });
  it('a round is 10 words; right answers score more when quick, hints cost, skips and misses break the streak', () => {
    const g = new Scramble(THEMES[1], 3);
    expect(g.list.length).toBe(SCRAMBLE_WORDS);
    expect(g.guess('nope', 1)).toBe(-1);
    const other = [...g.word].reverse().join('');
    if (other !== g.word) { const st = g.streak; expect(g.guess(other, 1)).toBe(-2); expect(g.streak).toBe(st); }
    const fast = g.guess(g.word, 1);
    const slow = g.guess(g.word, 30);
    expect(fast).toBeGreaterThan(slow - 30);   // the second one has a streak bonus
    g.hint(); g.hint();
    const hinted = g.guess(g.word, 30);
    expect(hinted).toBeLessThan(slow * 1.6);
    expect(g.streak).toBe(3);
    g.skip(); expect(g.streak).toBe(0);
    while (!g.done) g.guess(g.word, 5);
    expect(g.solved).toBe(SCRAMBLE_WORDS - 1);
  });
  it('filler letters never spell a rude word or a second copy of a listed word', () => {
    for (const theme of THEMES) for (const diff of DIFFS) for (let seed = 1; seed <= 25; seed++) {
      const p = new Puzzle(theme, diff, seed * 7717);
      const wordCells = new Set(p.words.flatMap(w => Array.from({ length: w.word.length }, (_, i) => (w.y + w.dy * i) * p.size + w.x + w.dx * i)));
      const bad = findWords(p.grid, [...BLOCK, ...p.words.map(w => w.word)]).filter(cells => cells.some(([x, y]) => !wordCells.has(y * p.size + x)));
      expect(bad.map(c => c.map(([x, y]) => p.grid[y][x]).join(''))).toEqual([]);
    }
  }, 120000);
  it('a scramble hint shows the next letter after the ones already typed right, and costs once', () => {
    const s = new Scramble(THEMES[2], 5);
    const w = s.word;
    expect(s.hint(2)).toBe(3);          // typed two right letters: the hint reveals the third
    expect(s.hintCount).toBe(1);
    expect(s.hint(0)).toBe(4);
    expect(s.hintCount).toBe(2);
    expect(s.guess(w, 3)).toBeGreaterThan(0);
    expect(s.hintsUsed).toBe(0);
  });
});

describe('mystery words', () => {
  it('every theme has riddles, each answer is used once, fits the small grid and is not given away by its clue', () => {
    const all = THEMES.flatMap(t => RIDDLES[t.id]);
    expect(all.length).toBe(RIDDLE_TOTAL);
    expect(new Set(all.map(x => x.word)).size).toBe(all.length);
    for (const x of all) { expect(x.word).toMatch(/^[A-Z]{3,8}$/); expect(x.clue.toUpperCase()).not.toContain(x.word); expect(x.pic.length).toBeGreaterThan(0); }
  });
  it('hides every answer in every size, off the list, once, and it is optional', () => {
    for (const t of THEMES) for (const x of RIDDLES[t.id]) for (const d of DIFFS) for (let seed = 1; seed <= 4; seed++) {
      const p = new Puzzle(t, d, seed * 6007, x.word);
      expect(p.words.length, `${x.word} ${d}`).toBe(DIFF_CFG[d].count);
      expect(p.words.some(w => w.word.includes(x.word))).toBe(false);
      expect(findWords(p.grid, [x.word]).length, `${x.word} ${d}`).toBeGreaterThan(0);   // a chance second copy counts too
      for (const w of [...p.words]) p.select(w.x, w.y, w.x + w.dx * (w.word.length - 1), w.y + w.dy * (w.word.length - 1));
      expect(p.done).toBe(true);
      const m = p.secret!;
      expect(p.select(m.x, m.y, m.x + m.dx * (m.word.length - 1), m.y + m.dy * (m.word.length - 1))).toBe(m);
    }
  }, 120000);
  it('unsolved riddles come first', () => {
    const solved = new Set(RIDDLES.food.slice(1).map(x => x.word));
    for (let i = 0; i < 20; i++) expect(pickRiddle('food', solved, Math.random).word).toBe(RIDDLES.food[0].word);
    solved.add(RIDDLES.food[0].word);
    expect(RIDDLES.food).toContain(pickRiddle('food', solved, Math.random));
  });
});
