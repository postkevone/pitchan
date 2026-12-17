// ===========================================================================
// state.js
// ===========================================================================
//
// Shared state, constants and the element references every other file uses.
// Loaded first, because the files after it attach their listeners to those
// elements as they load.

let db = {};

let conj = {};

let conjToggles = {};

let view = {};

let listMatches = () => true;

let listTextMatches = null;

let counts = {};

let sentences = {};

let conjugationIndex = { sets: new Map(), bases: new Map(), sorted: new Map(), totals: new Map(), representatives: new Map() };

let listDataStale = true;

const LIST_COLLATOR = new Intl.Collator();

const expandedConjugations = new Set();

const selectedRows = new Set();

let selectionAnchor = null;

let urlConfig = {
  disabledDefaults: [],
  customPatterns: []
};

const SET_BRACKET_LEVELS = [
  'Set',
  'Set containing a set',
  'Set containing a set containing a set'
];

let setBrackets = DEFAULT_SET_BRACKETS.map(pair => [...pair]);

let symbols = { matchMode: 'and', list: [] };

const SYMBOL_KINDS = [
  ['alpha', 'Symbol'],
  ['numeric-sub', 'Number (down)'],
  ['numeric-super', 'Number (up)']
];

const PREVIEW_MORA = 2;

const PREVIEW_WORD = 'まま';

const SYMBOL_COLORS = [
  ['0', 'Heiban'],
  ['1', 'Atamadaka'],
  ['2', 'Nakadaka'],
  ['kifuku', 'Kifuku'],
  ['3', 'Odaka'],
  ['null', 'No Downstep'],
  ['nopitch', 'Unknown'],
  ['custom', 'Custom']
];

const SAFE_SYMBOL_ID = /^[A-Za-z0-9-]{1,64}$/;

const accentFilterInput = document.getElementById('filter-accent');
const countLabel = document.getElementById('row-count');
const sortInput = document.getElementById('sort-order');
const listToggles = document.getElementById('sort-toggles');
const filterMenuBtn = document.getElementById('btn-sort-toggles');
const container = document.getElementById('list-container');
const filterInput = document.getElementById('filter');
const conjSearchInput = document.getElementById('filter-conj');
const listPagerTop = document.getElementById('list-pager-top');
const listPagerBottom = document.getElementById('list-pager-bottom');
const symbolWrapper = document.getElementById('symbol-rows-wrapper');
const bracketWrapper = document.getElementById('bracket-rows-wrapper');
const symbolMatchInput = document.getElementById('symbol-match-mode');
const selectionToast = document.getElementById('selection-toast');
const selectionCount = document.getElementById('selection-count');
const selectionCancelBtn = document.getElementById('btn-selection-cancel');
const selectionDeleteBtn = document.getElementById('btn-selection-delete');

let currentColors = { ...DEFAULT_COLORS };

const FILTER_DEBOUNCE_MS = 150;
