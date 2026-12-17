// ===========================================================================
// constants.js
// ===========================================================================
//
// Values shared by everything else here, and the few small helpers that
// belong beside the constants they read. No state and no DOM.

const ACCENT_TYPES = {
  0: { id: 0, label: "Heiban", class: "pitch-0" },
  1: { id: 1, label: "Atamadaka", class: "pitch-1" },
  2: { id: 2, label: "Nakadaka", class: "pitch-n" },
  3: { id: 3, label: "Odaka", class: "pitch-o" },
  Inflective: { id: "Inflective", label: "Inflective", class: "pitch-k" },
  null: { id: null, label: "No Downstep", class: "pitch-x" },
  Unknown: { id: "Unknown", label: "Unknown", class: "no-pitch" }
};

const ACCENT_UNKNOWN = 'Unknown';

const ACCENT_INFLECTIVE = 'Inflective';

function parseAccentValue(raw) {
  if (raw === 'null') return null;
  if (raw === ACCENT_UNKNOWN) return ACCENT_UNKNOWN;
  return parseInt(raw, 10);
}

const SUPERSCRIPT_DIGITS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
function toSuperscript(n) {
  return String(n).split('').map(d => SUPERSCRIPT_DIGITS[d]).join('');
}

const SUBSCRIPT_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
function toSubscript(n) {
  return String(n).split('').map(d => SUBSCRIPT_DIGITS[d]).join('');
}

const SYMBOL_ROLES = {
  prefix: { glyph: 'B', side: 'before', label: '' },
  suffix: { glyph: 'A', side: 'after', label: '' }
};

function symbolLabel(sym) {
  if (!sym) return '?';
  if (sym.name) return sym.name;
  if (sym.kind !== 'numeric' && sym.symbol) return sym.symbol;
  return sym.kind === 'numeric' ? '#' : '?';
}

const COMPOUND_DOWNSTEP = {
  id: 'compound-downstep',
  role: 'prefix',
  kind: 'numeric',
  script: 'sub',
  name: 'Compound',
  symbol: '',
  color: 'kifuku',
  description: ''
};

function withBuiltinSymbols(list) {
  return [...list, COMPOUND_DOWNSTEP];
}

function attachedSymbols(entry, list) {
  const held = entry && Array.isArray(entry.symbols) ? entry.symbols : [];
  const defs = new Map(withBuiltinSymbols(list)
    .map((sym, order) => [sym.id, { sym, order }]));

  return held
    .map((item, idx) => ({ item, idx, def: item && defs.get(item.id) }))
    .filter(({ def }) => def)
    .map(({ item, idx, def }) => ({ sym: def.sym, held: item, idx, order: def.order }))
    .sort((a, b) => a.order - b.order);
}

function sharedOwner(db, word, entry = db[word]) {
  if (entry && entry.conjugationBase) return db[entry.conjugationBase] ? entry.conjugationBase : word;
  if (!entry || !entry.conjugationOf || !db[entry.conjugationOf]) return word;
  const base = conjugatorBaseOf(db, entry.conjugationOf);
  return base && base !== word ? base : word;
}

function isOwnSymbol(item) {
  return !!item && item.id === COMPOUND_DOWNSTEP.id;
}

function sharedSymbols(db, word, entry = db[word]) {
  const own = entry && Array.isArray(entry.symbols) ? entry.symbols : [];
  const owner = sharedOwner(db, word, entry);
  if (owner === word) return own;
  const base = db[owner];
  const shared = base && Array.isArray(base.symbols) ? base.symbols : [];
  return [...shared.filter(item => !isOwnSymbol(item)), ...own.filter(isOwnSymbol)];
}

function sharedNote(db, word, entry = db[word]) {
  const owner = sharedOwner(db, word, entry);
  const held = owner === word ? entry : db[owner];
  return (held && held.note) || '';
}

function sharedView(db, word, entry = db[word]) {
  if (!entry || sharedOwner(db, word, entry) === word) return entry;
  const view = Object.assign({}, entry, { symbols: sharedSymbols(db, word, entry) });
  const note = sharedNote(db, word, entry);
  if (note) view.note = note;
  else delete view.note;
  return view;
}

const RENDERED_ENTRY_FIELDS = ['accent', 'mora', 'heiban', 'reading', 'odaka', 'heibanNoun', 'atamadakaNoun', 'note'];

function entriesEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  for (const field of RENDERED_ENTRY_FIELDS) {
    if (!Object.is(a[field], b[field])) return false;
  }
  if (a.symbols || b.symbols) {
    if (JSON.stringify(a.symbols) !== JSON.stringify(b.symbols)) return false;
  }
  if (a.accent === 'Set' || b.accent === 'Set') {
    if (JSON.stringify(a.delimiters) !== JSON.stringify(b.delimiters)) return false;
    if (JSON.stringify(a.overrides) !== JSON.stringify(b.overrides)) return false;
  }
  return true;
}

const PRESERVED_ENTRY_FIELDS = ['symbols', 'note', 'conjugationOf', 'conjugationType', 'conjugationAux', 'conjugates'];

const DEFAULT_COLORS = {
  0: '#4dabf7',
  1: '#fa5252',
  2: '#ffd43b',
  3: '#69db7c',
  null: '#eeeeee',
  nopitch: '#888888',
  kifuku: '#9775fa'
};

function hexToRgba(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatDate(timestamp) {
  if (!timestamp) return '';
  const d = new Date(timestamp);
  const pad = (n) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const SYMBOL_CUSTOM_DEFAULT = '#eeeeee';

function symbolColor(sym, colors) {
  if (sym.color === 'custom') return sym.customColor || SYMBOL_CUSTOM_DEFAULT;
  return colors[sym.color] || colors[0];
}

const DEFAULT_PATTERNS = [
  "animebook\\.github\\.io",
  "killergerbah\\.github\\.io",
  "app\\.asbplayer\\.dev",
  "www\\.amazon\\..+|www\\.primevideo\\.com",
  "www\\.b-ch\\.com",
  "www\\.bilibili\\.tv",
  "(www\\.)?crunchyroll\\.com",
  "www\\.disneyplus\\..+",
  "www\\.apps\\.disneyplus\\..+",
  "app\\.dreaming\\.com",
  "(jellyfin.*)|(emby.*)|(:8096$)",
  "play\\.(hbo)?max\\.com",
  "www\\.hulu\\.(?!jp)",
  "www\\.hulu\\.jp",
  "archive\\.org",
  "www\\.iwanttfc\\.com",
  "nijapanese\\.com",
  "www\\.netflix\\.com",
  "tv\\.nrk\\.no",
  "ok\\.ru",
  "osnplus\\.com",
  "(plex.*)|(:32400$)",
  "(www\\.)?rutube\\.ru",
  "web\\.stremio\\.com",
  "www\\.svtplay\\.se",
  "tver\\.jp",
  "www\\.twitch\\.tv",
  "video\\.unext\\.jp",
  "urplay\\.se",
  ".+\\.viki\\.(io|com)",
  "vkvideo\\.ru",
  "areena\\.yle\\.fi",
  "(m|www)\\.youtube\\.com"
];

const WORD_SPAN_SELECTOR = '.pitch-0, .pitch-1, .pitch-n, .pitch-o, .pitch-k, .pitch-x, .no-pitch';
const PITCH_TARGET_SELECTOR = `${WORD_SPAN_SELECTOR}, .set-bracket`;

const SET_GROUP_CLASS = 'set-group';

/* The group container has to be in this list too. It carries none of the
   classes below it, so a sweep without it would take every piece out of a Set
   and leave the empty container standing on every redraw. Removing it first
   detaches its pieces with it, which is why the entries after it can go on
   matching nodes that are already gone: removing a detached node does
   nothing. */
const RENDERED_SPAN_SELECTOR = `span.${SET_GROUP_CLASS}, `
  + 'span.pitch-0, span.pitch-1, span.pitch-2, '
  + 'span.pitch-3, span.pitch-n, span.pitch-o, span.pitch-k, span.pitch-x, span.no-pitch, '
  + 'span.mora-drop, span.symbol-mark, span.set-bracket';

const SUBTITLE_SELECTOR = '.current-caption, .subtitle-line, .asbplayer-subtitles, .pitch-clone';

const MIN_SET_LENGTH = 2;

const SET_WORD_BUTTON_LIMIT = 9;

/* One pair per nesting level, counted from the inside out the way `bracketsFor`
   counts them — the first pair is the innermost Set's, and each one after it
   belongs to a Set wrapped around that. The order matters twice over: the
   Manager stores its rows against these same indexes, so a list written the
   other way round would have the renderer draw every level in another level's
   braces.
   The user can replace them from the Manager, so this is the fallback rather
   than the value: settings.js overwrites SET_BRACKETS from storage and again
   whenever it changes. A pair per level and not one pair reused, because the
   levels have to be told apart at a glance — a subset drawn in its parent's
   braces reads as the parent. */
const DEFAULT_SET_BRACKETS = [['(', ')'], ['[', ']'], ['{', '}']];

let SET_BRACKETS = DEFAULT_SET_BRACKETS.map(pair => [...pair]);

/* Stored brackets are whatever was last typed into the Manager, so every slot
   is checked and anything missing or empty falls back to the default for that
   level. The result is always the full set of levels, which is what the
   renderer indexes into. */
function normalizeSetBrackets(stored) {
  return DEFAULT_SET_BRACKETS.map((pair, level) => {
    const held = Array.isArray(stored) ? stored[level] : null;
    const open = Array.isArray(held) && held[0] ? String(held[0]) : pair[0];
    const close = Array.isArray(held) && held[1] ? String(held[1]) : pair[1];
    return [open, close];
  });
}

const SET_NEST_DEPTH = 2;

/* How many marks can ever stack under one piece of a flattened Set, and so how
   many layers `styles.css` spells out and how many rows `StyleManager` colors.
   One per level that can hand a piece a reading, plus the reading it has on its
   own: the top-level Set is never overridden, so the deepest flattened group
   starts one level in, which leaves SET_NEST_DEPTH levels of Set above the
   leaves and its own accent below them. */
const MARK_ROWS_MAX = SET_NEST_DEPTH + 1;

/* The class carrying row k's color. One name built in one place, because the
   scanner writes it and StyleManager defines it, and a drift between the two
   shows up as a mark that is simply not drawn. */
function markColorClass(row, key) {
  return `mk${row}-${key}`;
}

const SET_PIECE_LIMIT = 100;

const DEFAULT_OVERLAY_SIZE = 30;

function spanSetDepth(span) {
  const held = span && span.dataset ? span.dataset.setDepth : undefined;
  const depth = parseInt(held, 10);
  return isNaN(depth) ? 0 : depth;
}

function setTooDeepMessage(word, levels) {
  return `This split of "${word}" would nest ${levels} levels of subsets deep, `
    + `and the limit is ${SET_NEST_DEPTH}.\n\n`
    + `A Set can hold a subset, and that subset can hold one more — no deeper. `
    + `Break up one of the Sets inside it first.`;
}

function setPieces(word, delimiters) {
  const list = delimiters || [];
  const out = [];
  let cursor = 0;

  while (cursor < word.length) {
    const idx = out.length;
    let next = list[idx] !== undefined ? list[idx] + 1 : word.length;
    if (next > word.length) next = word.length;
    if (next <= cursor) break;

    out.push({ text: word.slice(cursor, next), start: cursor, end: next, idx });
    cursor = next;
    if (idx >= SET_PIECE_LIMIT) break;
  }
  return out;
}

function isSubsetEntry(word, subText, subEntry, depth) {
  return depth < SET_NEST_DEPTH
    && subText !== word
    && !!subEntry
    && subEntry.accent === 'Set';
}

function accentClassOf(val) {
  if (val === null) return ACCENT_TYPES.null.class;
  if (val === undefined) return 'no-pitch';
  return ACCENT_TYPES[val] ? ACCENT_TYPES[val].class : 'pitch-x';
}

const COUNT_FLUSH_MS = 10000;

const SUBTITLE_POLL_MS = 250;

const TARGETED_REFRESH_LIMIT = 50;
