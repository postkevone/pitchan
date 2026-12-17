// ===========================================================================
// settings.js
// ===========================================================================
//
// The handful of settings the popup writes, held in module-level variables
// and kept current as they change.

const DEFAULT_SCAN_MODIFIERS = ['Alt'];
let SCAN_MODIFIERS = [...DEFAULT_SCAN_MODIFIERS];

const SELECTION_SETTLE_MS = 0;

let VERTICAL_OFFSET = 10;

chrome.storage.local.get(['verticalOffset', 'scanModifiers', 'setBrackets'], (data) => {
    if (data.verticalOffset !== undefined) VERTICAL_OFFSET = data.verticalOffset;
    if (Array.isArray(data.scanModifiers)) SCAN_MODIFIERS = data.scanModifiers;
    if (data.setBrackets) SET_BRACKETS = normalizeSetBrackets(data.setBrackets);
  });

chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace !== 'local') return;

  if (changes.scanModifiers) {
    const next = changes.scanModifiers.newValue;
    SCAN_MODIFIERS = Array.isArray(next) ? next : [...DEFAULT_SCAN_MODIFIERS];
  }

  /* The brackets are drawn into the captions, so changing them has to redraw
     what is already on screen — a full refresh, since every Set on the line is
     wearing the old pair. `scanner` is null until the page's subtitles turn up,
     and a scanner starting later reads the value set here. */
  if (changes.setBrackets) {
    SET_BRACKETS = normalizeSetBrackets(changes.setBrackets.newValue);
    scanner?.refresh();
  }
});
