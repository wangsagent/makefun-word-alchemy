// main.js — the entry point: build the wordbook and hand the game to the UI.
import { WORDS } from './words.js';
import { createWordbook } from './engine.js';
import { createUi } from './ui.js';

const book = createWordbook(WORDS);
createUi(book);
