const SELECTION_IGNORED = 'a, button, input, label, span';

function isSelectableRow(row) {
  return !!row && row.dataset.rowKey !== undefined && !!row.querySelector(':scope > .col-action > .delete-btn');
}

function selectableRows() {
  return [...container.querySelectorAll('.list-row[data-row-key]')].filter(isSelectableRow);
}

function pointOnText(el, x, y) {
  for (const node of el.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true;
    }
  }
  return false;
}

function emptySpotRow(e) {
  const el = e.target;
  if (!(el instanceof Element) || el.closest(SELECTION_IGNORED)) return null;
  if (pointOnText(el, e.clientX, e.clientY)) return null;
  const row = el.closest('.list-row[data-row-key]');
  return isSelectableRow(row) ? row : null;
}

function selectionModifier(e) {
  return e.shiftKey || e.metaKey || e.ctrlKey;
}

function markRow(row, selected) {
  if (selected) selectedRows.add(row.dataset.rowKey);
  else selectedRows.delete(row.dataset.rowKey);
  row.classList.toggle('is-selected', selected);
}

function toggleRow(row) {
  markRow(row, !selectedRows.has(row.dataset.rowKey));
  selectionAnchor = row.dataset.rowKey;
}

function selectRange(row) {
  const rows = selectableRows();
  const from = rows.findIndex(item => item.dataset.rowKey === selectionAnchor);
  const to = rows.indexOf(row);
  if (from === -1) {
    markRow(row, true);
    selectionAnchor = row.dataset.rowKey;
    return;
  }
  const [start, end] = from < to ? [from, to] : [to, from];
  rows.slice(start, end + 1).forEach(item => markRow(item, true));
}

function syncSelection() {
  const count = selectedRows.size;
  container.classList.toggle('is-selecting', count > 0);
  selectionToast.classList.toggle('is-visible', count > 0);
  selectionCount.textContent = count === 1 ? '1 entry selected' : `${count} entries selected`;
}

function clearSelection() {
  selectedRows.clear();
  selectionAnchor = null;
  container.querySelectorAll('.list-row.is-selected').forEach(row => row.classList.remove('is-selected'));
  syncSelection();
}

function pruneSelection() {
  const shown = new Set(selectableRows().map(row => row.dataset.rowKey));
  for (const key of [...selectedRows]) {
    if (!shown.has(key)) selectedRows.delete(key);
  }
  if (selectionAnchor !== null && !shown.has(selectionAnchor)) selectionAnchor = null;
  syncSelection();
}

function selectAllRows() {
  const rows = selectableRows();
  if (!rows.length) return false;
  rows.forEach(row => markRow(row, true));
  selectionAnchor = rows[0].dataset.rowKey;
  syncSelection();
  return true;
}

function isSelectAllKey(e) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return false;
  if (/^[a-z]$/i.test(e.key)) return e.key.toLowerCase() === 'a';
  return e.code === 'KeyA';
}

function selectAllBlocked(e) {
  const el = e.target;
  if (el instanceof Element && el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return true;
  return !!document.querySelector('#ab-sentence-viewer.is-open');
}

function deleteSelected() {
  const words = [...selectedRows].filter(word => db[word]);
  if (!words.length) return clearSelection();

  let conjugations = 0;
  for (const word of words) {
    const { sets, records } = deletionOf(word);
    conjugations += sets.length + records.length;
  }
  if (!confirm(deleteEntriesQuestion(words.length, conjugations))) return;

  selectedRows.clear();
  selectionAnchor = null;
  deleteEntries(words);
  syncSelection();
}

function initRowSelection() {
  container.addEventListener('mousedown', (e) => {
    if (selectionModifier(e) && emptySpotRow(e)) e.preventDefault();
  });

  container.addEventListener('click', (e) => {
    if (!selectionModifier(e)) return;
    const row = emptySpotRow(e);
    if (!row) return;
    if (e.shiftKey) selectRange(row);
    else toggleRow(row);
    syncSelection();
  });

  document.addEventListener('keydown', (e) => {
    if (!isSelectAllKey(e) || selectAllBlocked(e)) return;
    if (selectAllRows()) e.preventDefault();
  });

  selectionCancelBtn.addEventListener('click', clearSelection);
  selectionDeleteBtn.addEventListener('click', deleteSelected);
}
