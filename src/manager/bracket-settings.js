// ===========================================================================
// bracket-settings.js
// ===========================================================================
//
// The Set Brackets panel: the pair of braces the overlay draws around a Set,
// one pair per nesting level.

let bracketSaveTimer = null;

function saveSetBrackets() {
  if (bracketSaveTimer) {
    clearTimeout(bracketSaveTimer);
    bracketSaveTimer = null;
  }
  writeStorage({ setBrackets: setBrackets });
}

function saveSetBracketsDebounced() {
  if (bracketSaveTimer) clearTimeout(bracketSaveTimer);
  bracketSaveTimer = setTimeout(saveSetBrackets, TYPING_DEBOUNCE_MS);
}

function renderBracketList() {
  bracketWrapper.innerHTML = '';

  const fragment = document.createDocumentFragment();
  SET_BRACKET_LEVELS.forEach((name, index) => {
    const row = document.createElement('div');
    row.className = 'bracket-row';
    row.dataset.level = index;
    row.innerHTML = bracketRowHtml(name, index);
    fragment.appendChild(row);
  });

  bracketWrapper.appendChild(fragment);
}

function bracketRowHtml(name, index) {
  const [open, close] = bracketPairAt(index);

  return `
    <span class="bracket-level">${escapeHtml(name)}</span>
    <span class="bracket-inputs">
      <input type="text" class="bracket-open select-input" maxlength="2"
        value="${escapeHtml(open)}" placeholder="?">
      <input type="text" class="bracket-close select-input" maxlength="2"
        value="${escapeHtml(close)}" placeholder="?">
    </span>
    ${bracketPreviewHtml(index)}
  `;
}

/* What each level's row previews, as the caption would draw it. A nested array
   is `[level, ...children]` and a string is plain text, so `[その(まま)]` is
   `[1, 'その', [0, 'まま']]`.

   A pair is shown where it actually occurs rather than on its own: the levels
   are counted from the inside out, so a row's pair is only ever seen with every
   shallower pair inside it — which is exactly the case the choice has to
   survive, two or three pairs on one line still telling each other apart. */
const BRACKET_PREVIEWS = [
  [0, 'まま'],
  [1, 'その', [0, 'まま']],
  [2, [1, 'その', [0, 'まま']], 'です']
];

function bracketPreviewHtml(index) {
  return `<span class="bracket-preview">` +
    bracketNodeHtml(BRACKET_PREVIEWS[index], index) +
    `</span>`;
}

/* `own` is the level the row is for: its braces are drawn in the page's text
   color and the levels around it stay muted, so a preview showing three pairs
   still says which two of the six characters the row edits. */
function bracketNodeHtml(node, own) {
  if (typeof node === 'string') {
    return `<span class="bracket-preview-word">${escapeHtml(node)}</span>`;
  }

  const [level, ...children] = node;
  const [open, close] = bracketPairAt(level);
  const cls = `bracket-preview-glyph${level === own ? ' is-own' : ''}`;

  return `<span class="${cls}">${escapeHtml(open)}</span>` +
    children.map(child => bracketNodeHtml(child, own)).join('') +
    `<span class="${cls}">${escapeHtml(close)}</span>`;
}

/* A field cleared mid-edit has no brace to draw, so the preview falls back to
   the default the field will be given when it is left. */
function bracketPairAt(level) {
  const held = setBrackets[level] || [];
  const fallback = DEFAULT_SET_BRACKETS[level];
  return [held[0] || fallback[0], held[1] || fallback[1]];
}

/* Every preview, not just the edited row's: each one draws the levels above it
   too, so a change to the outermost pair shows up in all three. */
function repaintBracketPreviews() {
  bracketWrapper.querySelectorAll('.bracket-row').forEach(row => {
    const level = parseInt(row.dataset.level, 10);
    const preview = row.querySelector('.bracket-preview');
    if (preview) preview.innerHTML = bracketNodeHtml(BRACKET_PREVIEWS[level], level);
  });
}

function bracketSlotFromEvent(e) {
  const row = e.target.closest('.bracket-row');
  if (!row) return null;

  const slot = e.target.classList.contains('bracket-open') ? 0
    : e.target.classList.contains('bracket-close') ? 1 : -1;
  if (slot === -1) return null;

  return { row, level: parseInt(row.dataset.level, 10), slot };
}

function initBracketDelegation() {
  const container = document.getElementById('bracket-list-container');

  container.addEventListener('input', (e) => {
    const target = bracketSlotFromEvent(e);
    if (!target) return;

    setBrackets[target.level][target.slot] = e.target.value;
    repaintBracketPreviews();
    saveSetBracketsDebounced();
  });

  /* An empty field is not a bracket, so leaving one takes that level's default
     back rather than saving nothing. It is also the whole of the reset: clearing
     a field is how a pair is put back, which is why the panel carries no
     Defaults button of its own. */
  container.addEventListener('focusout', (e) => {
    const target = bracketSlotFromEvent(e);
    if (!target) return;

    if (!e.target.value.trim()) {
      const fallback = DEFAULT_SET_BRACKETS[target.level][target.slot];
      setBrackets[target.level][target.slot] = fallback;
      e.target.value = fallback;
      repaintBracketPreviews();
    }
    saveSetBrackets();
  });
}
