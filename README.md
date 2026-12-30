# Word Search

**Status: Finished (v1.1, December 2026).** Playable on desktop and phones, installable, plays offline.

Two word games in one. **Word Search** hides themed words in a letter grid: drag across each one to circle it. **Word Scramble** is the anagram race: ten jumbled words from a theme, unscrambled as fast as you can. There are twelve themes (animals, space, food, ocean, sports, weather, music, school, nature, games, the body and travel) and three puzzle sizes.

**Play:** https://zach-shirley.github.io/word-search/

![Word Search: a 12×12 space puzzle with four words circled in highlighter colours](docs/screenshot.png)

## How to play

- **Word Search:** pick a size and a theme (or Surprise), then find every word in the list. Drag from a word's first letter to its last, or tap the first letter and then the last.
  - Small: 8×8, 6 words, across and down.
  - Medium: 10×10, 8 words, adds diagonals.
  - Big: 12×12, 10 words, adds backwards words.
- **Mystery word:** every puzzle also hides one word that isn't on the list, with a riddle for a clue. Find it and its picture goes in your album (72 to collect). The clock stops when the list is done, so you can hunt it in your own time, or press Finish.
- **Hint** flashes the first letter of a word you haven't found and adds 15 seconds to your time. Your best time for each size is saved.
- **Word Scramble:** tap the letter tiles (or type them) in the right order. When the answer is full it's checked straight away.
  - Points: 100 for each word, plus up to 50 for speed, more for a streak, and 30 less for each hint.
  - **Hint** fixes the next letter in place. **Skip** moves on (and breaks your streak). Your best score is saved.
- **Keyboard, Word Search:** arrows move, Space marks the first letter, Space again on the last letter, H for a hint.
- **Keyboard, Word Scramble:** type letters, Backspace takes one back, 1 for a hint, 2 to skip.
- Esc pauses (P also pauses in Word Search). Enter plays again from the end screen.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5551
npm test
npm run build      # base "/"
BASE_PATH=/play/word-search/ npm run build   # or: npx vite build --base=/play/word-search/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`. The live site is built by GitHub Actions (`.github/workflows/pages.yml`) with `BASE_PATH=/word-search/`.

## How it works

Vite and TypeScript with no runtime dependencies. The grid is plain HTML, with the found-word highlighter strokes drawn as rotated rounded bars. The word lists live in `src/words.ts`, written for this game.
- **Puzzles:** `src/engine.ts` builds them by placing the longest words first in random allowed directions. Words may cross where their letters match, but one word never sits entirely on top of another. The gaps are filled with letters weighted like everyday English.
- **Selecting:** a drag snaps to the nearest straight line, and a word counts in either direction.
- **Word Scramble:** each word is shuffled until it differs from the answer.
- **Sound:** all music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original mellow electric-piano loop, rising ticks as you drag, and chimes for each word.
- **Offline:** `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (8 tests):
  - every theme has 20+ valid words;
  - every theme and size places all its words on 25 seeds, spelled right, only in that size's allowed directions;
  - selecting finds a word end to end or backwards, ignores bent lines and doesn't count a word twice, and finding every word finishes the puzzle;
  - scrambles are real shuffles and never the answer;
  - Scramble scoring covers speed, streaks, hints, skips and misses;
  - filler letters never spell a blocked rude word or a second copy of a listed word (900 puzzles);
  - a Scramble hint reveals the letter after the ones already typed right.
- Headless Chromium (Playwright):
  - how-to, menu and setup;
  - a Big puzzle solved with real mouse drags (one backwards), a tap-tap pick and a keyboard pick, after a wrong drag and a hint;
  - the end screen, with a saved best time, and Space can't press a button;
  - a full Scramble round played with typing, tile clicks, a hint, a skip and a wrong answer;
  - phone portrait and landscape with touch drags. The setup panel, grid and word list fit without overlapping.
  - No console errors.
- Haiku play-test on the live site (mouse, keyboard, phone touch). It found that the Pause and Hint buttons couldn't be clicked (a screen layer sat on top of them), that a Scramble hint erased typed letters, that a stray tap swallowed the next drag, that sloppy drags on short words missed, that real anagrams (AMONG for MANGO) were silently rejected, and that random filler letters could spell rude words or repeat listed words. v1.1 fixes all of these. The fixes were re-checked in headless Chromium.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- The themed word lists are fixed (about 24 words each), so words repeat after many rounds.
- Best times and scores are stored per device (localStorage).

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Word searches and word scrambles are familiar puzzles. This game's own pieces are the word lists, the highlighter look, the hint and scoring rules and the music.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, word lists, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts and emoji come from the visitor's own system.

## License

All rights reserved; source is public to read.
