// engine.js — the rules of Word Alchemy, nothing else.
// A game starts with a 3-letter word. Every turn the player types a real
// word that keeps ALL of the current word's letters and adds exactly ONE
// new letter. Reach 8 letters and the word turns to gold. Three wrong
// guesses, or an empty timer, ends the brew.
import { WORDS } from './words.js';

export const START_LEN = 3;
export const TARGET_LEN = 8;
export const TIME_LIMIT = 150;
export const MAX_STRIKES = 3;
export const HINT_COST = 15;

/** Counts of each letter in a word, as a Map. */
export function letterCounts(word) {
  const counts = new Map();
  for (const ch of word) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  return counts;
}

/**
 * True when `next` is exactly one letter longer than `word` and holds all
 * of `word`'s letters plus one new one.
 */
export function growsInto(word, next) {
  if (next.length !== word.length + 1) return false;
  const have = letterCounts(word);
  const want = letterCounts(next);
  for (const [ch, n] of have) if ((want.get(ch) ?? 0) < n) return false;
  let added = 0;
  for (const [ch, n] of want) added += n - (have.get(ch) ?? 0);
  return added === 1;
}

/**
 * The wordbook: the words grouped by length, a fast lookup set, and the
 * "live" set — words that sit on at least one complete chain from 3 to 8
 * letters, so a game can never be steered into a dead end.
 */
export function createWordbook(words) {
  const clean = [...new Set(words.filter((w) => /^[a-z]{3,8}$/.test(w)))];
  const byLength = new Map();
  for (const w of clean) {
    if (!byLength.has(w.length)) byLength.set(w.length, []);
    byLength.get(w.length).push(w);
  }
  for (const list of byLength.values()) list.sort();
  const isWord = new Set(clean);
  const live = new Set();
  for (let len = TARGET_LEN; len >= START_LEN; len--) {
    for (const w of byLength.get(len) ?? []) {
      if (len === TARGET_LEN) { live.add(w); continue; }
      const onward = (byLength.get(len + 1) ?? []).some(
        (v) => live.has(v) && growsInto(w, v),
      );
      if (onward) live.add(w);
    }
  }
  return { byLength, isWord, live };
}

/** Every word one letter longer than `word` that grows from it and can still reach gold. */
export function liveExtensions(book, word) {
  return (book.byLength.get(word.length + 1) ?? []).filter(
    (v) => book.live.has(v) && growsInto(word, v),
  );
}

/** A random starting word: a live 3-letter word, so the game is always winnable. */
export function pickStartWord(book, random = Math.random) {
  const starts = (book.byLength.get(START_LEN) ?? []).filter((w) => book.live.has(w));
  return starts[Math.floor(random() * starts.length)];
}

/** A fresh game state. */
export function newGame(book, startWord = pickStartWord(book)) {
  return {
    book,
    current: startWord,
    chain: [startWord],
    score: 0,
    strikes: 0,
    timeLeft: TIME_LIMIT,
    status: 'playing', // 'playing' | 'won' | 'lost'
    endReason: null, // 'gold' | 'strikes' | 'time'
    guesses: 0,
    hintsUsed: 0,
    lastResult: null,
  };
}

/** One second of the timer. Returns true when time just ran out. */
export function tick(game) {
  if (game.status !== 'playing') return false;
  game.timeLeft -= 1;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    game.status = 'lost';
    game.endReason = 'time';
    return true;
  }
  return false;
}

/**
 * Judge one typed guess. Returns { accepted, code, message, points } and
 * updates the game: a good word grows the chain and scores, a bad one
 * costs a strike, three strikes end the brew.
 */
export function submitGuess(game, guessRaw) {
  const guess = guessRaw.toLowerCase().replace(/[^a-z]/g, '');
  const target = game.current.length + 1;
  const current = game.current;
  const fail = (code, message) => {
    game.strikes += 1;
    game.guesses += 1;
    const result = { accepted: false, code, message, points: 0 };
    game.lastResult = result;
    if (game.strikes >= MAX_STRIKES) {
      game.status = 'lost';
      game.endReason = 'strikes';
    }
    return result;
  };
  if (game.status !== 'playing') {
    return { accepted: false, code: 'over', message: 'This brew is finished — start a new game.', points: 0 };
  }
  if (guess.length === 0) {
    return fail('empty', 'Type a word first — then press Enter.');
  }
  if (guess.length < target) {
    return fail('wrong-length', `Too short — grow ${current.toUpperCase()} by exactly one letter (${target} letters).`);
  }
  if (guess.length > target) {
    return fail('wrong-length', `Too long — add exactly one letter to ${current.toUpperCase()} (${target} letters).`);
  }
  if (guess === current) {
    return fail('same-word', 'That is the word you already have — grow it by one letter.');
  }
  if (!game.book.isWord.has(guess)) {
    return fail('not-a-word', `"${guess.toUpperCase()}" is not in the wordbook.`);
  }
  const have = letterCounts(current);
  const want = letterCounts(guess);
  const missing = [];
  for (const [ch, n] of have) {
    if ((want.get(ch) ?? 0) < n) missing.push(ch.toUpperCase());
  }
  if (missing.length > 0) {
    return fail('missing-letter', `You dropped ${missing.join(', ')} — every letter of ${current.toUpperCase()} must stay.`);
  }
  if (!game.book.live.has(guess)) {
    return fail('dead-end', `"${guess.toUpperCase()}" is a dead end — it cannot grow into gold. Try another word.`);
  }
  game.guesses += 1;
  const points = 10 * guess.length;
  game.score += points;
  game.current = guess;
  game.chain.push(guess);
  const result = { accepted: true, code: 'ok', message: `"${guess.toUpperCase()}" grows the brew! +${points} points.`, points };
  game.lastResult = result;
  if (guess.length === TARGET_LEN) {
    game.score += game.timeLeft;
    game.status = 'won';
    game.endReason = 'gold';
    result.message = `"${guess.toUpperCase()}" — GOLD! The word is complete. Time bonus +${game.timeLeft}.`;
  }
  return result;
}

/** Reveal one word that grows from the current word. Costs points, never a strike. */
export function takeHint(game) {
  if (game.status !== 'playing') return null;
  const options = liveExtensions(game.book, game.current);
  if (options.length === 0) return null;
  const word = options[Math.floor(Math.random() * options.length)];
  game.hintsUsed += 1;
  game.score = Math.max(0, game.score - HINT_COST);
  return word;
}
