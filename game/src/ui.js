// ui.js — everything the player sees and touches: the three screens,
// the letter tiles, the typed guess, the feedback line, the on-screen
// keyboard, and the timer. The rules live in engine.js; this file only
// shows them.
import {
  HINT_COST,
  MAX_STRIKES,
  TARGET_LEN,
  liveExtensions,
  newGame,
  submitGuess,
  takeHint,
  tick,
} from './engine.js';

const $ = (id) => document.getElementById(id);
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

/** The on-screen keyboard: three rows of letter buttons. */
function buildKeyboard() {
  const board = $('keyboard');
  board.innerHTML = '';
  for (const row of KEY_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'key-row';
    for (const ch of row) {
      const key = document.createElement('button');
      key.type = 'button';
      key.className = 'key';
      key.textContent = ch;
      key.setAttribute('aria-label', `letter ${ch}`);
      key.addEventListener('click', () => pressLetter(ch.toLowerCase()));
      rowEl.appendChild(key);
    }
    board.appendChild(rowEl);
  }
}

/** The word tiles for a word, with `filled` tiles lit and the rest empty. */
function tileRow(word, filled) {
  const row = document.createElement('div');
  row.className = 'tiles';
  for (let i = 0; i < word.length; i++) {
    const tile = document.createElement('span');
    tile.className = 'tile' + (i < filled ? ' tile-lit' : '');
    tile.textContent = i < filled ? word[i].toUpperCase() : '';
    row.appendChild(tile);
  }
  return row;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createUi(book) {
  let game = newGame(book);
  let typed = '';
  let timerId = null;
  let best = 0;
  try {
    best = Number(window.localStorage.getItem('word-alchemy-best') ?? 0) || 0;
  } catch {
    best = 0;
  }

  function showScreen(name) {
    for (const screen of document.querySelectorAll('.screen')) {
      screen.classList.toggle('screen-active', screen.id === `screen-${name}`);
    }
  }

  function renderHeader() {
    $('score').textContent = game.score;
    $('best').textContent = Math.max(best, game.score);
    $('timer').textContent = formatTime(game.timeLeft);
    $('timer').classList.toggle('timer-low', game.timeLeft <= 30 && game.status === 'playing');
    $('lives').textContent = '♥'.repeat(MAX_STRIKES - game.strikes) + '♡'.repeat(game.strikes);
    $('round-label').textContent = `Round: ${game.current.length} → ${TARGET_LEN} letters`;
  }

  function renderChain() {
    const trail = $('chain');
    trail.innerHTML = '';
    game.chain.forEach((word, i) => {
      if (i > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'chain-arrow';
        arrow.textContent = '→';
        trail.appendChild(arrow);
      }
      const chip = document.createElement('span');
      chip.className = 'chain-word' + (i === game.chain.length - 1 ? ' chain-word-current' : '');
      chip.textContent = word.toUpperCase();
      trail.appendChild(chip);
    });
    const ways = liveExtensions(book, game.current).length;
    $('grow-count').textContent = game.status === 'playing'
      ? `${ways} word${ways === 1 ? '' : 's'} can grow from ${game.current.toUpperCase()}`
      : '';
  }

  function renderCurrent() {
    const box = $('current-word');
    box.innerHTML = '';
    box.appendChild(tileRow(game.current, game.current.length));
    $('current-length').textContent = `${game.current.length} letters`;
  }

  function renderGuess() {
    const target = game.current.length + 1;
    const box = $('guess-box');
    box.innerHTML = '';
    const padded = (typed + ' '.repeat(target)).slice(0, target);
    box.appendChild(tileRow(padded, typed.length));
    $('guess-hint').textContent = `Type a ${target}-letter word`;
    $('btn-submit').disabled = typed.length !== target || game.status !== 'playing';
  }

  function renderFeedback(message, kind) {
    const line = $('feedback');
    line.textContent = message;
    line.className = `feedback feedback-${kind}`;
  }

  function renderAll() {
    renderHeader();
    renderChain();
    renderCurrent();
    renderGuess();
  }

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    timerId = window.setInterval(() => {
      if (tick(game)) {
        endGame();
      }
      renderHeader();
    }, 1000);
  }

  function saveBest() {
    if (game.score > best) {
      best = game.score;
      try {
        window.localStorage.setItem('word-alchemy-best', String(best));
      } catch {
        /* best score is a nicety, never a failure */
      }
    }
  }

  function endGame() {
    stopTimer();
    saveBest();
    const title = $('end-title');
    const detail = $('end-detail');
    const chainEl = $('end-chain');
    chainEl.innerHTML = '';
    game.chain.forEach((word, i) => {
      if (i > 0) {
        const arrow = document.createElement('span');
        arrow.className = 'chain-arrow';
        arrow.textContent = '→';
        chainEl.appendChild(arrow);
      }
      const chip = document.createElement('span');
      chip.className = 'chain-word';
      chip.textContent = word.toUpperCase();
      chainEl.appendChild(chip);
    });
    if (game.status === 'won') {
      title.textContent = 'GOLD! You did it!';
      title.className = 'end-title end-title-win';
      detail.textContent = `You grew ${game.chain[0].toUpperCase()} into ${game.current.toUpperCase()} in ${game.guesses} guesses, with ${game.timeLeft}s to spare. Final score: ${game.score} (best: ${best}).`;
    } else if (game.endReason === 'time') {
      title.textContent = 'Out of time!';
      title.className = 'end-title end-title-lose';
      detail.textContent = `The timer ran out at ${game.current.toUpperCase()} (${game.current.length} letters). Final score: ${game.score} (best: ${best}).`;
    } else {
      title.textContent = 'Three strikes — the brew fizzles!';
      title.className = 'end-title end-title-lose';
      detail.textContent = `Three wrong guesses ended the brew at ${game.current.toUpperCase()} (${game.current.length} letters). Final score: ${game.score} (best: ${best}).`;
    }
    showScreen('end');
    renderHeader();
  }

  function startGame() {
    game = newGame(book);
    typed = '';
    renderAll();
    renderFeedback(`Grow ${game.current.toUpperCase()} — type a ${game.current.length + 1}-letter word that keeps all its letters and adds one new letter.`, 'info');
    showScreen('play');
    startTimer();
  }

  function pressLetter(ch) {
    if (game.status !== 'playing') return;
    const target = game.current.length + 1;
    if (typed.length < target) {
      typed += ch;
      renderGuess();
    }
  }

  function eraseLetter() {
    typed = typed.slice(0, -1);
    renderGuess();
  }

  function submitTyped() {
    if (game.status !== 'playing') return;
    if (typed.length === 0) {
      renderFeedback('Type a word first — then press Enter.', 'info');
      return;
    }
    const result = submitGuess(game, typed);
    typed = '';
    renderAll();
    renderFeedback(result.message, result.accepted ? 'good' : 'bad');
    if (game.status !== 'playing') endGame();
  }

  function hint() {
    if (game.status !== 'playing') return;
    const word = takeHint(game);
    if (word === null) {
      renderFeedback('No hint available right now.', 'info');
      return;
    }
    renderAll();
    renderFeedback(`Hint (−${HINT_COST} pts): try ${word.toUpperCase()}.`, 'info');
  }

  // Wire the controls: mouse and keyboard alike.
  $('btn-start').addEventListener('click', startGame);
  $('btn-again').addEventListener('click', startGame);
  $('btn-submit').addEventListener('click', submitTyped);
  $('btn-clear').addEventListener('click', eraseLetter);
  $('btn-hint').addEventListener('click', hint);
  $('btn-howto').addEventListener('click', () => {
    stopTimer();
    showScreen('howto');
  });
  $('btn-back').addEventListener('click', () => {
    if (game.status === 'playing') startTimer();
    showScreen('play');
  });
  $('btn-new').addEventListener('click', startGame);
  document.addEventListener('keydown', (event) => {
    if ($('screen-play').classList.contains('screen-active')) {
      if (/^[a-zA-Z]$/.test(event.key)) pressLetter(event.key.toLowerCase());
      else if (event.key === 'Backspace') eraseLetter();
      else if (event.key === 'Enter') submitTyped();
    } else if (event.key === 'Enter' && $('screen-howto').classList.contains('screen-active')) {
      startGame();
    }
  });

  buildKeyboard();
  renderAll();
  renderFeedback('Press Start Brew to play.', 'info');
  showScreen('howto');

  // A small handle for honest testing and screenshots: the real game,
  // driven through its own public functions, nothing scripted or faked.
  window.__alchemy = { book, getGame: () => game, startGame, submitTyped, pressLetter, submitGuess, newGame };
}
