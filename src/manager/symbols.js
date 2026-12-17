// ===========================================================================
// symbols.js
// ===========================================================================
//
// The symbol model as the word list uses it: definitions, the marks a word
// carries, and the chips they are drawn as.

function normalizeSymbolConfig(raw) {
  const config = {
    matchMode: raw && raw.matchMode === 'or' ? 'or' : 'and',
    list: Array.isArray(raw && raw.list) ? raw.list : []
  };
  config.list = config.list
    .filter(sym => sym && typeof sym === 'object')
    .map(sym => ({
      id: SAFE_SYMBOL_ID.test(sym.id) && sym.id !== COMPOUND_DOWNSTEP.id ? sym.id : newSymbolId(),
      role: sym.role === 'prefix' ? 'prefix' : 'suffix',
      kind: sym.kind === 'numeric' ? 'numeric' : 'alpha',
      script: sym.script === 'super' ? 'super' : 'sub',
      name: typeof sym.name === 'string' ? sym.name : '',
      symbol: typeof sym.symbol === 'string' ? sym.symbol : '',
      color: SYMBOL_COLORS.some(([v]) => v === sym.color) ? sym.color : '0',
      customColor: typeof sym.customColor === 'string' ? sym.customColor : SYMBOL_CUSTOM_DEFAULT,
      description: typeof sym.description === 'string' ? sym.description : '',
      filterOn: !!sym.filterOn
    }));
  return config;
}

function newSymbolId() {
  return `sym-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function symbolListHtml(entry) {
  return attachedSymbols(entry, symbols.list)
    .map(({ sym, held }) => symbolChipHtml(sym, held)).join('');
}

function symbolChipHtml(sym, held) {
  const glyph = SYMBOL_ROLES[sym.role].glyph;
  const title = sym.description ? ` title="${escapeHtml(sym.description)}"` : '';

  let html = `<span class="symbol-chip-group"${title}>`;
  html += `<span class="symbol-chip" data-symbol-id="${sym.id}">` +
    `<span class="symbol-chip-role">${glyph}</span>` +
    `<span class="symbol-chip-label">${escapeHtml(symbolLabel(sym))}</span>` +
    `</span>`;

  if (sym.kind === 'numeric') {
    html += `<span class="symbol-chip-mora" data-symbol-id="${sym.id}">` +
      `${held.mora != null ? held.mora : ''}</span>`;
  }
  html += `</span>`;
  return html;
}

function symbolMatchesFilter(word, entry = view[word]) {
  const ticked = symbols.list.filter(sym => sym.filterOn);
  if (ticked.length === 0) return true;

  const held = new Set(sharedSymbols(view, word, entry).map(item => item.id));

  return symbols.matchMode === 'or'
    ? ticked.some(sym => held.has(sym.id))
    : ticked.every(sym => held.has(sym.id));
}

function findSymbol(id) {
  return symbols.list.find(sym => sym.id === id);
}
