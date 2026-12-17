// ===========================================================================
// colors.js
// ===========================================================================
//
// The user's palette, and the stylesheet generated from it.

const COLOR_INPUTS = {
  'col-0': 0, 'col-1': 1, 'col-2': 2, 'col-kifuku': 'kifuku', 'col-3': 3,
  'col-null': 'null', 'col-nopitch': 'nopitch'
};

function initColorInputs() {
  Object.keys(COLOR_INPUTS).forEach(id => {
    const key = COLOR_INPUTS[id];
    const input = document.getElementById(id);

    input.value = currentColors[key];

    input.oninput = (e) => {
      currentColors[key] = e.target.value;
      updateDynamicCSS();
    };

    input.onchange = () => {
      chrome.storage.local.set({ colors: currentColors });
    };
  });
}

function updateDynamicCSS() {
  let style = document.getElementById('ab-dynamic-styles');
  if (!style) {
    style = document.createElement('style');
    style.id = 'ab-dynamic-styles';
    document.head.appendChild(style);
  }

  const c = currentColors;

  style.textContent = `
    .opt-0 { color: ${c[0]}; }
    .opt-1 { color: ${c[1]}; }
    .opt-2 { color: ${c[2]}; }
    .opt-3 { color: ${c[3]}; }
    .opt-k { color: ${c.kifuku}; }
    .opt-x { color: #bbbbbb; }
    .opt-unknown { color: ${c.nopitch}; }

    .note-chip { color: ${c.null}; }

    ${rowTintRules()}

    .list-row.conj-child { --conj-child-edge: ${c.kifuku}; }

    .inflective-tone-heiban { color: ${c[0]}; }
    .inflective-tone-atamadaka { color: ${c[1]}; }
    .inflective-tone-kifuku { color: ${c.kifuku}; }
    .inflective-word-low { color: ${c.null}; }
    .inflective-word-odaka { color: ${c[3]}; }

    .drop-chip.drop-tone-nakadaka { border-color: ${c[2]}; }
    .drop-chip.drop-tone-heiban { border-color: ${c[0]}; }
    .drop-chip.drop-tone-kifuku { border-color: ${c.kifuku}; }

    ${symbolBgRules()}

    ${symbolColorRules()}
  `;
}

function rowTintRules() {
  const c = currentColors;
  const tints = {
    0: hexToRgba(c[0], 0.15),
    1: hexToRgba(c[1], 0.15),
    2: hexToRgba(c[2], 0.15),
    3: hexToRgba(c[3], 0.15),
    k: hexToRgba(c.kifuku, 0.15),
    n: hexToRgba(c.null, 0.15),
    x: 'transparent'
  };
  return Object.keys(tints).map(key =>
    `.bg-${key} { background-color: ${tints[key]}; --tint-own: ${tints[key]}; }\n`
    + `    .over-${key} { --tint-over: ${tints[key]}; }`).join('\n    ');
}

function symbolColorRules() {
  return withBuiltinSymbols(symbols.list).map(sym => {
    const color = symbolColor(sym, currentColors);
    const idSel = `[data-symbol-id="${sym.id}"]`;
    return `
    .symbol-chip${idSel} { color: ${color}; border-color: ${color}; }
    .symbol-chip${idSel} .symbol-chip-role { border-color: ${color}; }
    .symbol-chip-mora${idSel} { border-color: ${color}; }
    .symbol-preview${idSel} .symbol-preview-btn { color: ${color}; border-color: ${color}; }
    .symbol-preview${idSel} .symbol-preview-glyph { color: ${color}; }
    .symbol-color.symbol-bg-custom${idSel} { background-image: ${symbolTint(color)}; }`;
  }).join('');
}

function symbolBgRules() {
  const c = currentColors;
  return ['0', '1', '2', 'kifuku', '3', 'null', 'nopitch']
    .map(key => `.symbol-color.symbol-bg-${key} { background-image: ${symbolTint(c[key])}; }`)
    .join('\n    ');
}

function symbolTint(color) {
  const wash = hexToRgba(color, 0.15);
  return `linear-gradient(${wash}, ${wash})`;
}

document.querySelector('.layout-grid').addEventListener('click', (e) => {
  const btn = e.target.closest('.color-reset-btn');
  if (!btn) return;

  const key = btn.dataset.colorKey;
  currentColors[key] = DEFAULT_COLORS[key];

  const input = document.getElementById(`col-${key}`);
  if (input) input.value = currentColors[key];

  updateDynamicCSS();
  chrome.storage.local.set({ colors: currentColors });
});
