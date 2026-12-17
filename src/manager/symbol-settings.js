// ===========================================================================
// symbol-settings.js
// ===========================================================================
//
// The Symbols Settings panel: defining, editing, reordering and deleting
// symbols.

/* One button, two panels: the Set brackets open above the symbol list, since
   both are settings for what the overlay draws beside a word rather than for
   any word in the database. */
document.getElementById('symbols-settings').onclick = () => {
  document.getElementById('bracket-list-container').classList.toggle('hidden-section');
  document.getElementById('symbol-list-container').classList.toggle('hidden-section');
};

function saveSymbols(shouldRender = true, shouldUpdateCSS = true) {
  if (symbolSaveTimer) {
    clearTimeout(symbolSaveTimer);
    symbolSaveTimer = null;
  }
  symbolWriteQueued = false;
  if (shouldUpdateCSS) symbolCssQueued = false;
  if (shouldRender) symbolWordsStale = false;

  writeStorage({ pitchSymbols: symbols }, () => {
    if (shouldUpdateCSS) updateDynamicCSS();
    if (shouldRender) renderList();
  });
}

function renderSymbolList() {
  symbolWrapper.innerHTML = '';

  const fragment = document.createDocumentFragment();
  symbols.list.forEach((sym, index) => {
    const row = document.createElement('div');
    row.className = 'symbol-row';
    row.dataset.symbolId = sym.id;
    row.dataset.index = index;
    row.innerHTML = symbolRowHtml(sym);
    fragment.appendChild(row);
  });

  symbolWrapper.appendChild(fragment);
}

function symbolRowHtml(sym) {
  const numeric = sym.kind === 'numeric';

  let html = `<div class="symbol-fields">`;

  html += `<span class="symbol-drag-grip" draggable="true">⇅</span>`;
  html += `<input type="checkbox" class="symbol-filter-check" ${sym.filterOn ? 'checked' : ''}>`;

  html += `<select class="symbol-role select-input">`;
  for (const role of Object.keys(SYMBOL_ROLES)) {
    html += `<option value="${role}" ${sym.role === role ? 'selected' : ''}>` +
      `${SYMBOL_ROLES[role].glyph} ${SYMBOL_ROLES[role].label}</option>`;
  }
  html += `</select>`;

  const kindValue = numeric ? `numeric-${sym.script === 'super' ? 'super' : 'sub'}` : 'alpha';
  html += `<select class="symbol-kind select-input">`;
  for (const [value, label] of SYMBOL_KINDS) {
    html += `<option value="${value}" ${kindValue === value ? 'selected' : ''}>${label}</option>`;
  }
  html += `</select>`;

  html += `<span class="symbol-text">`;
  html += `<input type="text" class="symbol-name select-input" value="${escapeHtml(sym.name)}"` +
    ` placeholder="Name">`;
  if (!numeric) {
    html += `<input type="text" class="symbol-glyph select-input" value="${escapeHtml(sym.symbol)}"` +
      ` maxlength="4" placeholder="?">`;
  }
  html += `</span>`;

  html += `<select class="symbol-color select-input ${symbolBgClass(sym)}"` +
    ` data-symbol-id="${sym.id}">`;
  for (const [value, label] of SYMBOL_COLORS) {
    html += `<option value="${value}" ${sym.color === value ? 'selected' : ''}>${label}</option>`;
  }
  html += `</select>`;

  if (sym.color === 'custom') {
    html += `<input type="color" class="symbol-custom-color" value="${escapeHtml(sym.customColor)}">`;
  }

  html += symbolPreviewHtml(sym);

  html += `<button type="button" class="symbol-delete btn danger">Delete</button>`;
  html += `</div>`;

  html += symbolNoteHtml(sym);
  return html;
}

function symbolNoteHtml(sym) {
  const text = sym.description
    ? `<span class="symbol-note-text">${escapeHtml(sym.description)}</span>`
    : `<span class="symbol-note-text is-empty">Description displayed on hover.</span>`;

  return `<div class="symbol-note">` +
    text +
    `<button type="button" class="symbol-note-edit">✎</button>` +
    `<textarea class="symbol-description" rows="2" spellcheck="false"` +
    ` placeholder="Description displayed on hover.">${escapeHtml(sym.description)}</textarea>` +
    `<div class="symbol-note-actions">` +
    `<button type="button" class="symbol-note-cancel">Cancel</button>` +
    `<button type="button" class="symbol-note-save">Save</button>` +
    `</div>` +
    `</div>`;
}

function symbolPreviewHtml(sym) {
  const word = `<span class="symbol-preview-word">${PREVIEW_WORD}</span>`;
  const glyph = `<span class="symbol-preview-glyph">${escapeHtml(symbolMarkText(sym))}</span>`;
  const mark = sym.role === 'prefix' ? glyph + word : word + glyph;

  return `<span class="symbol-preview" data-symbol-id="${sym.id}">` +
    `<span class="symbol-preview-btn">${escapeHtml(symbolLabel(sym))}</span>` +
    `<span class="symbol-preview-mark">${mark}</span>` +
    `</span>`;
}

function symbolMarkText(sym) {
  if (sym.kind !== 'numeric') return sym.symbol || '?';
  return sym.script === 'super'
    ? toSuperscript(PREVIEW_MORA)
    : toSubscript(PREVIEW_MORA);
}

function symbolBgClass(sym) {
  if (sym.color === 'custom') return 'symbol-bg-custom';
  return `symbol-bg-${sym.color}`;
}

function initSymbolDelegation() {
  const container = document.getElementById('symbol-list-container');

  container.addEventListener('change', (e) => {
    const sym = symbolFromEvent(e);
    if (!sym) return;
    const el = e.target;

    if (el.classList.contains('symbol-role')) {
      sym.role = el.value;
      saveSymbols();
      renderSymbolList();
      return;
    }

    if (el.classList.contains('symbol-kind')) {
      const [kind, script] = el.value.split('-');
      sym.kind = kind === 'numeric' ? 'numeric' : 'alpha';
      if (script) sym.script = script;
      saveSymbols();
      renderSymbolList();
      return;
    }

    if (el.classList.contains('symbol-color')) {
      sym.color = el.value;
      if (sym.color === 'custom' && !sym.customColor) sym.customColor = SYMBOL_CUSTOM_DEFAULT;
      saveSymbols();
      renderSymbolList();
      return;
    }

    if (el.classList.contains('symbol-filter-check')) {
      sym.filterOn = el.checked;
      listPage = 1;
      saveSymbols();
    }
  });

  container.addEventListener('input', (e) => {
    const sym = symbolFromEvent(e);
    if (!sym) return;
    const el = e.target;

    let changedColor = false;
    if (el.classList.contains('symbol-name')) sym.name = el.value;
    else if (el.classList.contains('symbol-glyph')) sym.symbol = el.value;
    else if (el.classList.contains('symbol-custom-color')) {
      sym.customColor = el.value;
      changedColor = true;
    }
    else return;

    repaintSymbolPreview(e.target.closest('.symbol-row'), sym);

    saveSymbolsDebounced(changedColor);
  });

  container.addEventListener('focusout', (e) => {
    const el = e.target;
    if (!el.classList.contains('symbol-name') &&
      !el.classList.contains('symbol-glyph') &&
      !el.classList.contains('symbol-custom-color')) return;
    flushSymbolEdits();
  });

  container.addEventListener('click', (e) => {
    const el = e.target;

    if (el.classList.contains('symbol-delete')) {
      const sym = symbolFromEvent(e);
      if (sym) deleteSymbol(sym);
      return;
    }

    const note = el.closest('.symbol-note');
    if (!note) return;

    if (el.classList.contains('symbol-note-edit')) return openSymbolNote(note);
    if (el.classList.contains('symbol-note-cancel')) return closeSymbolNote(note, symbolFromEvent(e));
    if (el.classList.contains('symbol-note-save')) return saveSymbolNote(note, symbolFromEvent(e));
  });

  container.addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('symbol-description')) return;
    const note = e.target.closest('.symbol-note');
    if (!note) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeSymbolNote(note, symbolFromEvent(e));
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      saveSymbolNote(note, symbolFromEvent(e));
    }
  });

  initSymbolDragAndDrop(container);
}

function openSymbolNote(note) {
  note.classList.add('is-editing');
  const textarea = note.querySelector('.symbol-description');
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

function closeSymbolNote(note, sym) {
  note.classList.remove('is-editing');
  if (sym) note.querySelector('.symbol-description').value = sym.description || '';
}

function saveSymbolNote(note, sym) {
  if (!sym) return;
  const text = note.querySelector('.symbol-description').value.trim();
  const changed = text !== sym.description;
  sym.description = text;

  const label = note.querySelector('.symbol-note-text');
  label.textContent = text || 'Description displayed on hover.';
  label.classList.toggle('is-empty', !text);

  note.classList.remove('is-editing');

  if (changed) saveSymbols();
}

let symbolSaveTimer = null;
let symbolWriteQueued = false;
let symbolCssQueued = false;
let symbolWordsStale = false;

function saveSymbolsDebounced(changedColor = false) {
  symbolWriteQueued = true;
  symbolWordsStale = true;
  if (changedColor) symbolCssQueued = true;

  if (symbolSaveTimer) clearTimeout(symbolSaveTimer);
  symbolSaveTimer = setTimeout(writeQueuedSymbols, TYPING_DEBOUNCE_MS);
}

function writeQueuedSymbols() {
  if (symbolSaveTimer) {
    clearTimeout(symbolSaveTimer);
    symbolSaveTimer = null;
  }
  if (!symbolWriteQueued) return;

  symbolWriteQueued = false;
  const css = symbolCssQueued;
  symbolCssQueued = false;
  saveSymbols(false, css);
}

function flushSymbolEdits() {
  writeQueuedSymbols();
  if (!symbolWordsStale) return;
  symbolWordsStale = false;
  renderList();
}

function repaintSymbolPreview(row, sym) {
  if (!row) return;
  const btn = row.querySelector('.symbol-preview-btn');
  const glyph = row.querySelector('.symbol-preview-glyph');
  if (btn) btn.textContent = symbolLabel(sym);
  if (glyph) glyph.textContent = symbolMarkText(sym);
}

function symbolFromEvent(e) {
  const row = e.target.closest('.symbol-row');
  if (!row) return null;
  return findSymbol(row.dataset.symbolId);
}

function deleteSymbol(sym) {
  const used = Object.keys(db).filter(word =>
    (db[word].symbols || []).some(item => item.id === sym.id)).length;

  const warning = used
    ? `\n\nIt is used by ${used} ${used === 1 ? 'entry' : 'entries'}, which will lose it.`
    : '';
  if (!confirm(`Delete the symbol "${symbolLabel(sym)}"?${warning}`)) return;

  symbols.list = symbols.list.filter(s => s.id !== sym.id);

  let changed = false;
  for (const word in db) {
    const held = db[word].symbols;
    if (!held) continue;
    const kept = held.filter(item => item.id !== sym.id);
    if (kept.length === held.length) continue;
    if (kept.length) db[word].symbols = kept;
    else delete db[word].symbols;
    changed = true;
  }

  saveSymbols(false);
  renderSymbolList();
  if (changed) saveDB(true);
  else renderList();
}

document.getElementById('btn-add-symbol').onclick = () => {
  symbols.list.push({
    id: newSymbolId(),
    role: 'suffix',
    kind: 'alpha',
    script: 'sub',
    name: '',
    symbol: '',
    color: '0',
    customColor: SYMBOL_CUSTOM_DEFAULT,
    description: '',
    filterOn: false
  });

  saveSymbols();
  renderSymbolList();

  const rows = symbolWrapper.querySelectorAll('.symbol-row');
  const last = rows[rows.length - 1];
  if (last) {
    const glyph = last.querySelector('.symbol-glyph');
    if (glyph) glyph.focus();
  }
};

function initSymbolDragAndDrop(container) {
  let draggedId = null;

  container.addEventListener('dragstart', (e) => {
    if (!e.target.classList.contains('symbol-drag-grip')) return;
    const row = e.target.closest('.symbol-row');
    if (!row) return;

    draggedId = row.dataset.symbolId;
    row.classList.add('is-dragging');
    e.dataTransfer.setData('text/plain', draggedId);
    e.dataTransfer.effectAllowed = 'move';
  });

  container.addEventListener('dragover', (e) => {
    if (!draggedId) return;
    const row = e.target.closest('.symbol-row');
    if (!row || row.dataset.symbolId === draggedId) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const rect = row.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    row.classList.toggle('drop-after', after);
    row.classList.toggle('drop-before', !after);
  });

  container.addEventListener('dragleave', (e) => {
    const row = e.target.closest('.symbol-row');
    if (row) row.classList.remove('drop-before', 'drop-after');
  });

  container.addEventListener('drop', (e) => {
    if (!draggedId) return;
    const row = e.target.closest('.symbol-row');
    if (!row || row.dataset.symbolId === draggedId) return;
    e.preventDefault();

    const rect = row.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;

    const from = symbols.list.findIndex(s => s.id === draggedId);
    if (from === -1) return;
    const [moved] = symbols.list.splice(from, 1);

    const target = symbols.list.findIndex(s => s.id === row.dataset.symbolId);
    symbols.list.splice(after ? target + 1 : target, 0, moved);

    draggedId = null;
    saveSymbols();
    renderSymbolList();
  });

  container.addEventListener('dragend', () => {
    draggedId = null;
    symbolWrapper.querySelectorAll('.symbol-row').forEach(row => {
      row.classList.remove('is-dragging', 'drop-before', 'drop-after');
    });
  });
}
