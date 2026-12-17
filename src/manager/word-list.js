// ===========================================================================
// word-list.js
// ===========================================================================
//
// The word list: what it shows, how a row is built, and how one row is
// redrawn without rebuilding the rest.

const LIST_PAGE_SIZE = 50;
const LIST_PAGER_MIN_SLOTS = 7;
let listPage = 1;

function wordPreviewLinkHtml(text, innerHtml = '') {
  if (!text) return '';
  return `<a class="word-preview-link" href="../preview/preview.html?text=${encodeURIComponent(text)}"` +
    ` target="_blank" rel="noopener">${innerHtml || escapeHtml(text)}</a>`;
}

function openWordPreview(e, link) {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  openPreviewWindow(new URL(link.href).searchParams.get('text'));
}

function inflectiveWordHtml(word, entry) {
  const layout = inflectiveLayout(word, entry);
  const classes = {
    high: `inflective-tone-${layout.tone}`,
    low: 'inflective-word-low',
    odaka: 'inflective-word-odaka',
    heibanNoun: 'inflective-tone-heiban',
    atamadakaNoun: 'inflective-tone-atamadaka'
  };
  return inflectiveSegments(word.length, layout).map(([from, to, kind]) =>
    `<span class="${classes[kind]}">${escapeHtml(word.slice(from, to))}</span>`).join('');
}

function entryDrop(word, entry) {
  if (!entry) return null;
  if (entry.accent === 2) {
    return entry.mora != null ? { mora: entry.mora, tone: 'nakadaka' } : null;
  }
  if (entry.accent !== ACCENT_INFLECTIVE) return null;

  const layout = inflectiveLayout(word, entry);
  if (layout.superscript == null || layout.tone === 'atamadaka') return null;
  return { mora: layout.superscript, tone: layout.tone };
}

function dropChipHtml(word, entry) {
  const drop = entryDrop(word, entry);
  if (!drop) return '';
  return `<span class="drop-chip drop-tone-${drop.tone}">${escapeHtml(String(drop.mora))}</span>`;
}

function subsetRunMarkHtml(runIndices, idx) {
  if (!runIndices || !runIndices.has(idx)) return '';
  return '<span class="subset-run-mark">*</span>';
}

const RECORD_KEY_SEPARATOR = '\n';

function recordKey(base, term) {
  return base + RECORD_KEY_SEPARATOR + term;
}

function rowNode(key) {
  const cut = key.indexOf(RECORD_KEY_SEPARATOR);
  if (cut === -1) return db[key] ? { key, term: key, entry: db[key], base: null, record: null } : null;

  const base = key.slice(0, cut);
  const term = key.slice(cut + 1);
  const record = conj[term] && conj[term][base];
  if (!record) return null;
  return { key, term, entry: conjugationRecordView(base, record), base, record };
}

function conjugationToggleHtml(key) {
  const open = expandedConjugations.has(key);
  return `<button class="conj-toggle-btn${open ? ' is-open' : ''}" data-key="${escapeHtml(key)}">` +
    `${conjugationDescendantCount(key)}</button>`;
}

function addChild(index, parent, child) {
  if (!index.has(parent)) index.set(parent, []);
  index.get(parent).push(child);
}

function buildConjugationIndex() {
  const index = { sets: new Map(), bases: new Map(), sorted: new Map(), totals: new Map(), representatives: new Map() };
  for (const word in db) {
    const parent = db[word].conjugationOf;
    if (!parent || parent === word || !db[parent]) continue;
    addChild(index.sets, parent, word);
  }
  return index;
}

function recordChildren(base) {
  let children = conjugationIndex.bases.get(base);
  if (children) return children;
  children = new Map();
  if (db[base]) {
    const terms = conjugationTermsOf(conj, base);
    for (const { term, record } of conjugationRecordsOf(conj, base)) {
      const parent = record.conjugationOf;
      const nested = parent !== base && terms.has(parent);
      addChild(children, nested ? recordKey(base, parent) : base, recordKey(base, term));
    }
  }
  conjugationIndex.bases.set(base, children);
  return children;
}

function termOfKey(key) {
  const cut = key.indexOf(RECORD_KEY_SEPARATOR);
  return cut === -1 ? key : key.slice(cut + 1);
}

function unsortedConjugationsOf(key) {
  const cut = key.indexOf(RECORD_KEY_SEPARATOR);
  if (cut !== -1) return recordChildren(key.slice(0, cut)).get(key) || [];
  const sets = conjugationIndex.sets.get(key) || [];
  const records = ownRecordCount(key) ? recordChildren(key).get(key) || [] : [];
  return records.length ? sets.concat(records) : sets;
}

function ownRecordCount(key) {
  if (!db[key] || !conj) return 0;
  return storedConjugationCount(conj, key);
}

function hasConjugations(key) {
  if (key.indexOf(RECORD_KEY_SEPARATOR) !== -1) return unsortedConjugationsOf(key).length > 0;
  return conjugationIndex.sets.has(key) || ownRecordCount(key) > 0;
}

function conjugationDescendantCount(key) {
  if (key.indexOf(RECORD_KEY_SEPARATOR) !== -1) return conjugationDescendants(key).length;
  const sets = conjugationIndex.sets.get(key) || [];
  return sets.reduce((sum, child) => sum + 1 + conjugationDescendantCount(child), ownRecordCount(key));
}

function conjugationTotal(key) {
  const totals = conjugationIndex.totals;
  if (totals.has(key)) return totals.get(key);
  totals.set(key, 0);
  const total = unsortedConjugationsOf(key)
    .reduce((sum, child) => sum + conjugationTotal(child), readCount(termOfKey(key)));
  totals.set(key, total);
  return total;
}

function isAuxiliaryKey(key) {
  const cut = key.indexOf(RECORD_KEY_SEPARATOR);
  if (cut === -1) return db[key] && db[key].conjugationAux ? 1 : 0;
  const term = key.slice(cut + 1);
  const record = conj[term] && conj[term][key.slice(0, cut)];
  return record && record.conjugationAux ? 1 : 0;
}

function isListedConjugation(word) {
  const parent = db[word] && db[word].conjugationOf;
  return !!parent && parent !== word && !!db[parent];
}

function conjugationsOf(key) {
  const sorted = conjugationIndex.sorted;
  if (sorted.has(key)) return sorted.get(key);
  const children = unsortedConjugationsOf(key);
  const keys = new Map(children.map(child =>
    [child, { aux: isAuxiliaryKey(child), total: conjugationTotal(child), term: termOfKey(child) }]));
  const list = children.slice().sort((a, b) => {
    const x = keys.get(a);
    const y = keys.get(b);
    return (y.aux - x.aux) || (y.total - x.total) || LIST_COLLATOR.compare(x.term, y.term);
  });
  sorted.set(key, list);
  return list;
}

function conjugationDescendants(key, seen = new Set([key])) {
  const found = [];
  for (const child of unsortedConjugationsOf(key)) {
    if (seen.has(child)) continue;
    seen.add(child);
    found.push(child, ...conjugationDescendants(child, seen));
  }
  return found;
}

const CONJUGATION_NOUN_FILTERS = [
  { filter: 'conj-noun-atamadaka', flag: 'atamadakaNoun' },
  { filter: 'conj-noun-heiban', flag: 'heibanNoun' },
  { filter: 'conj-noun-odaka', flag: 'odaka' }
];

function askedConjugationNouns() {
  return CONJUGATION_NOUN_FILTERS.filter(item => listFilterOn(item.filter)).map(item => item.flag);
}

function recordSignature(record) {
  if (!record.off && !record.override && !record.symbols) return '';
  const symbolIds = Array.isArray(record.symbols) ? record.symbols.map(item => item.id).join(',') : '';
  return `${record.off ? 1 : 0}|${record.override ? JSON.stringify(record.override) : ''}|${symbolIds}`;
}

function setDescendants(word, seen = new Set([word])) {
  const found = [];
  for (const child of conjugationIndex.sets.get(word) || []) {
    if (seen.has(child)) continue;
    seen.add(child);
    found.push(child, ...setDescendants(child, seen));
  }
  return found;
}

function representativeConjugations(word) {
  const cache = conjugationIndex.representatives;
  if (cache.has(word)) return cache.get(word);
  const keys = setDescendants(word);
  if (ownRecordCount(word)) {
    const seen = new Set();
    for (const { term, record } of conjugationRecordsOf(conj, word)) {
      if (!db[term] && !sentences[term]) {
        const signature = recordSignature(record);
        if (seen.has(signature)) continue;
        seen.add(signature);
      }
      keys.push(recordKey(word, term));
    }
  }
  cache.set(word, keys);
  return keys;
}

function anyConjugationMatches(word, test) {
  return representativeConjugations(word).some(test);
}

function anyConjugationTermMatches(word, test) {
  if (setDescendants(word).some(test)) return true;
  if (!ownRecordCount(word)) return false;
  for (const term of conjugationTermsOf(conj, word) || []) {
    if (test(term)) return true;
  }
  return false;
}

function warmConjugations() {
  const store = conj;
  const bases = conjugationBases(store);
  let next = 0;
  const step = () => {
    if (conj !== store || next >= bases.length) return;
    conjugationTermsOf(store, bases[next++]);
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

function conjugationFocusOn() {
  return listFilterOn('conj-off') || listFilterOn('conj-off-blocked') || askedConjugationNouns().length > 0;
}

function listedChildren(key) {
  const children = conjugationsOf(key);
  const focus = conjugationFocusOn();
  const searching = conjugationSearchOn() && !!listTextMatches;
  if (!focus && !searching) return children;
  const keep = child => (!focus || listMatches(child)) && (!searching || listTextMatches(child));
  return children.filter(child => keep(child) || conjugationDescendants(child).some(keep));
}

function appendConjugationRows(target, key, seen = new Set([key])) {
  if (!expandedConjugations.has(key)) return;
  for (const child of listedChildren(key)) {
    if (seen.has(child)) continue;
    seen.add(child);
    target.appendChild(buildRow(child));
    appendConjugationRows(target, child, seen);
  }
}

function rowOf(key) {
  return [...container.querySelectorAll('.list-row[data-row-key]')]
    .find(row => row.dataset.rowKey === key) || null;
}

function conjugationRows(key) {
  const keys = new Set(conjugationDescendants(key));
  return [...container.querySelectorAll('.conj-child')]
    .filter(row => keys.has(row.dataset.rowKey));
}

function toggleConjugations(key) {
  const row = rowOf(key);
  if (!row) return;

  if (expandedConjugations.has(key)) {
    expandedConjugations.delete(key);
    conjugationRows(key).forEach(child => child.remove());
  } else {
    expandedConjugations.add(key);
    const fragment = document.createDocumentFragment();
    appendConjugationRows(fragment, key);
    row.after(fragment);
  }

  row.replaceWith(buildRow(key));
}

function switchConjugatedSet(box) {
  const word = box.dataset.setWord;
  const entry = db[word];
  if (!entry) return;

  if (box.checked) delete entry.off;
  else entry.off = true;
  entry.modified = Date.now();
  saveDBWords([word]);

  const row = rowOf(word);
  if (row) row.replaceWith(buildRow(word));
}

function switchConjugation(box) {
  if (box.dataset.setWord !== undefined) return switchConjugatedSet(box);
  const { word, base } = box.dataset;
  const record = conj[word] && conj[word][base];
  if (!record) return;
  if (box.checked && db[word]) {
    box.checked = false;
    return;
  }

  if (box.checked) delete record.off;
  else record.off = true;
  record.modified = Date.now();
  saveConjBases([base]);

  for (const other of Object.keys(conj[word] || {})) {
    const row = rowOf(recordKey(other, word));
    if (row) row.replaceWith(buildRow(recordKey(other, word)));
  }
}

function listFilterOn(name) {
  const box = listToggles.querySelector(`[data-filter="${name}"]`);
  return !!box && box.checked;
}

const SET_ACCENTS = [
  { key: '0', accent: 0, label: 'Heiban', cls: 'opt-0' },
  { key: '1', accent: 1, label: 'Atamadaka', cls: 'opt-1' },
  { key: '2', accent: 2, label: 'Nakadaka', cls: 'opt-2' },
  { key: 'kh', accent: ACCENT_INFLECTIVE, heiban: true, label: 'Inflective', mode: 'Heiban', modeCls: 'opt-0', cls: 'opt-k' },
  { key: 'kk', accent: ACCENT_INFLECTIVE, heiban: false, label: 'Inflective', mode: 'Kifuku', modeCls: 'opt-k', cls: 'opt-k' },
  { key: '3', accent: 3, label: 'Odaka', cls: 'opt-3' },
  { key: 'x', accent: null, label: 'No Downstep', cls: 'opt-x' },
  { key: 'u', accent: ACCENT_UNKNOWN, label: 'Unknown', cls: 'opt-unknown' },
  { key: 'n', missing: true, ownOnly: true, label: 'Undefined', cls: 'opt-unknown' }
];

function accentLabelHtml(item) {
  if (!item.mode) return item.label;
  return `${item.label} <span class="filter-matrix-mode">(<span class="${item.modeCls}">${item.mode}</span>)</span>`;
}

function accentCellHtml(kind, item) {
  return `<label class="matrix-cell">`
    + `<input type="checkbox" class="list-filter-check" data-filter="accent-${kind}-${item.key}">`
    + `</label>`;
}

function buildAccentMatrix() {
  document.getElementById('accent-matrix').insertAdjacentHTML('beforeend',
    SET_ACCENTS.map(item =>
      `<span class="filter-matrix-label ${item.cls}">${accentLabelHtml(item)}</span>`
      + accentCellHtml('own', item)
      + (item.ownOnly ? '<span class="matrix-cell"></span>' : accentCellHtml('over', item))).join(''));
}

function buildSentenceCounts() {
  let html = '';
  for (let n = 0; n <= SENTENCE_HISTORY; n++) {
    html += `<label class="count-btn">`
      + `<input type="checkbox" class="list-filter-check" data-filter="sentences-${n}">${n}`
      + `</label>`;
  }
  document.getElementById('sentence-count-row').innerHTML = html;
}

function conjugationTypeModes(type) {
  return Object.keys(INFLECTIVE_FILTERS).filter(value => conjugatorCategory(type, INFLECTIVE_FILTERS[value]));
}

function buildConjugationTypes() {
  const none = `<label class="count-btn type-btn">`
    + `<input type="checkbox" class="list-filter-check" data-filter="conj-none">None`
    + `</label>`;
  document.getElementById('conj-type-row').innerHTML = none + CONJUGATOR_VERB_TYPES.map(type =>
    `<label class="count-btn type-btn" data-when="all Set ${conjugationTypeModes(type.id).join(' ')}">`
    + `<input type="checkbox" class="list-filter-check" data-filter="conj-${type.id}">${type.label}`
    + `</label>`).join('');
}

function syncConjugationLocks() {
  const none = listToggles.querySelector('[data-filter="conj-none"]');
  const types = CONJUGATOR_VERB_TYPES.map(type => listToggles.querySelector(`[data-filter="conj-${type.id}"]`));
  none.disabled = types.some(box => box.checked);
  types.forEach(box => { box.disabled = none.checked; });
}

function askedConjugationTypes() {
  return CONJUGATOR_VERB_TYPES.map(type => type.id).filter(id => listFilterOn(`conj-${id}`));
}

function conjugationTypeOf(word) {
  const entry = db[word];
  if (entry && entry.accent === ACCENT_INFLECTIVE) return entry.conjugates || null;
  const children = unsortedConjugationsOf(word);
  if (!children.length) return null;
  return conjugatorTypeOf(db, children);
}

function conjugatable(word, entry) {
  if (isListedConjugation(word)) return false;
  if (entry.accent === ACCENT_INFLECTIVE) return true;
  return entry.accent === 'Set' && (hasConjugations(word)
    || !!conjugatorSetVerb(view, word));
}

function askedSentenceCounts() {
  const wanted = [];
  for (let n = 0; n <= SENTENCE_HISTORY; n++) {
    if (listFilterOn(`sentences-${n}`)) wanted.push(n);
  }
  return wanted;
}

function syncFilterToggleVisibility() {
  const accent = accentFilterInput.value;

  for (const block of listToggles.querySelectorAll('[data-when]')) {
    const applies = block.dataset.when.split(' ').includes(accent);
    block.classList.toggle('hidden-control', !applies);
    if (applies) continue;

    block.querySelectorAll('.list-filter-check').forEach(box => { box.checked = false; });
  }

  syncConjugationLocks();
}

const SET_FLAGS = [
  { name: 'set-subset', test: hasSubset },
  { name: 'set-redundant', test: hasRedundantOverride },
  { name: 'set-nestable', test: couldHoldSubset }
];

function askedSetFlags() {
  return SET_FLAGS
    .map(flag => ({
      test: flag.test,
      yes: listFilterOn(flag.name),
      no: listFilterOn(`${flag.name}-none`)
    }))
    .filter(flag => flag.yes || flag.no);
}

const INFLECTIVE_FILTERS = {
  'Inflective-heiban': true,
  'Inflective-kifuku': false
};

function conjugationSearchOn() {
  return conjSearchInput.checked;
}

function makeTextPredicate() {
  const filterText = filterInput.value;
  if (!filterText) return null;

  let filterRegex = null;
  try {
    filterRegex = new RegExp(filterText, 'i');
  } catch (e) {
    filterRegex = null;
  }
  const filterLower = filterText.toLowerCase();

  return key => {
    const term = termOfKey(key);
    if (filterRegex) return filterRegex.test(term);
    return term.toLowerCase().includes(filterLower);
  };
}

function makeFilterPredicate() {
  const filterAccent = accentFilterInput.value;
  const wantNote = listFilterOn('note-has');
  const wantNoNote = listFilterOn('note-none');
  const wantManual = listFilterOn('manual');
  const wantAuto = listFilterOn('auto');
  const wantSymbol = listFilterOn('symbol-has');
  const wantNoSymbol = listFilterOn('symbol-none');
  const wantNoConj = listFilterOn('conj-none');
  const wantOff = listFilterOn('conj-off');
  const wantBlocked = listFilterOn('conj-off-blocked');
  const wantNouns = askedConjugationNouns();
  const wantConjTypes = askedConjugationTypes();
  const setFlags = askedSetFlags();
  const wantCounts = askedSentenceCounts();
  const wantOwn = SET_ACCENTS.filter(item => listFilterOn(`accent-own-${item.key}`));
  const wantOver = SET_ACCENTS.filter(item => listFilterOn(`accent-over-${item.key}`));

  return key => {
    const node = rowNode(key);
    if (!node) return false;
    const word = node.term;
    const entry = node.entry;

    const accent = entry.accent;
    if (filterAccent !== 'all') {
      if (filterAccent === 'null') {
        if (accent !== null) return false;
      } else if (filterAccent in INFLECTIVE_FILTERS) {
        if (accent !== ACCENT_INFLECTIVE) return false;
        if (!!entry.heiban !== INFLECTIVE_FILTERS[filterAccent]) return false;
      } else if (filterAccent === 'Set' || filterAccent === ACCENT_UNKNOWN) {
        if (accent !== filterAccent) return false;
      } else {
        if (accent !== parseInt(filterAccent, 10)) return false;
      }
    }

    if (wantNouns.length && !(node.record && node.record.override
      && wantNouns.some(flag => node.record.override[flag]))) return false;
    if (wantOff && !(node.record ? node.record.off && !db[word] : isConjugatedSet(word) && entry.off)) return false;
    if (wantBlocked && !(node.record && node.record.off && db[word])) return false;

    const shown = sharedView(view, word, entry);
    if (wantNote && !shown.note) return false;
    if (wantNoNote && shown.note) return false;
    if (wantManual && sentenceAutoOn(word)) return false;
    if (wantAuto && !sentenceAutoOn(word)) return false;
    if (wantCounts.length && !wantCounts.includes(sentenceCount(word))) return false;
    const marked = !!(shown.symbols && shown.symbols.length);
    if (wantSymbol && !marked) return false;
    if (wantNoSymbol && marked) return false;

    if (!symbolMatchesFilter(word, entry)) return false;

    if ((wantNoConj || wantConjTypes.length) && node.record) return false;

    if (wantNoConj) {
      if (!conjugatable(word, entry)) return false;
      if (hasConjugations(word)) return false;
    }

    if (wantConjTypes.length) {
      if (!conjugatable(word, entry)) return false;
      if (!wantConjTypes.includes(conjugationTypeOf(word))) return false;
    }

    for (const flag of setFlags) {
      if (accent !== 'Set') return false;
      const held = flag.test(word, entry);
      if (flag.yes && !held) return false;
      if (flag.no && held) return false;
    }

    for (const item of wantOwn) {
      if (!setHoldsAccent(word, entry, item, false)) return false;
    }
    for (const item of wantOver) {
      if (!setHoldsAccent(word, entry, item, true)) return false;
    }

    return true;
  };
}

function renderList() {
  const sortMode = sortInput.value;

  container.innerHTML = '';

  if (listDataStale) {
    view = lazyPitchView(db, conj);
    conjugationIndex = buildConjugationIndex();
    listDataStale = false;
  }
  listMatches = makeFilterPredicate();
  listTextMatches = makeTextPredicate();
  const searchConjugations = conjugationSearchOn();
  const textPasses = word => !listTextMatches || (searchConjugations
    ? anyConjugationTermMatches(word, listTextMatches)
    : listTextMatches(word));
  const matches = Object.keys(db).filter(word => !isListedConjugation(word)
    && textPasses(word)
    && (listMatches(word) || anyConjugationMatches(word, listMatches)));

  matches.sort((a, b) => {
    const entryA = db[a];
    const entryB = db[b];
    const dateA = entryA.date || 0;
    const dateB = entryB.date || 0;
    const modA = entryA.modified || 0;
    const modB = entryB.modified || 0;
    const countA = readCount(a);
    const countB = readCount(b);
    const seenA = readSeen(a);
    const seenB = readSeen(b);

    switch (sortMode) {
      case 'created-desc': return dateB - dateA;
      case 'created-asc': return dateA - dateB;
      case 'modified-desc': return modB - modA;
      case 'modified-asc': return modA - modB;
      case 'seen-desc': return (seenB - seenA) || (dateB - dateA);
      case 'seen-asc': return ((seenA || Infinity) - (seenB || Infinity)) || (dateB - dateA);
      case 'alpha-asc': return LIST_COLLATOR.compare(a, b);
      case 'alpha-desc': return LIST_COLLATOR.compare(b, a);
      case 'len-asc': return (a.length - b.length) || LIST_COLLATOR.compare(a, b);
      case 'len-desc': return (b.length - a.length) || LIST_COLLATOR.compare(a, b);
      case 'count-desc': return (countB - countA) || (dateB - dateA);
      case 'count-asc': return (countA - countB) || (dateB - dateA);
      case 'mora-asc': return ((entryA.mora || 0) - (entryB.mora || 0)) || (dateB - dateA);
      case 'mora-desc': return ((entryB.mora || 0) - (entryA.mora || 0)) || (dateB - dateA);
      case 'setwords-asc': return (setWordCount(entryA) - setWordCount(entryB)) || (dateB - dateA);
      case 'setwords-desc': return (setWordCount(entryB) - setWordCount(entryA)) || (dateB - dateA);
      default: return dateB - dateA;
    }
  });

  if (countLabel) countLabel.textContent = matches.length;

  const pageCount = Math.max(1, Math.ceil(matches.length / LIST_PAGE_SIZE));
  listPage = Math.min(Math.max(1, listPage), pageCount);
  renderListPagers(pageCount);

  const start = (listPage - 1) * LIST_PAGE_SIZE;
  const visibleItems = matches.slice(start, start + LIST_PAGE_SIZE);
  const fragment = document.createDocumentFragment();

  visibleItems.forEach(word => {
    fragment.appendChild(buildRow(word));
    appendConjugationRows(fragment, word);
  });

  container.appendChild(fragment);
  pruneSelection();
}

function listPagerItems(page, count, slots) {
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (count <= slots) return range(1, count);

  const width = slots - 4;
  const lo = page - Math.floor((width - 1) / 2);
  const hi = lo + width - 1;
  if (lo <= 3) return [...range(1, slots - 2), null, count];
  if (hi >= count - 2) return [1, null, ...range(count - slots + 3, count)];
  return [1, null, ...range(lo, hi), null, count];
}

function listPagerSlots(count) {
  listPagerTop.innerHTML = listPagerButtonHtml(count, count, false, false);
  const itemWidth = listPagerTop.firstElementChild.getBoundingClientRect().width;
  const gap = parseFloat(getComputedStyle(listPagerTop).columnGap) || 0;
  const fit = Math.floor((listPagerTop.clientWidth + gap) / (itemWidth + gap));
  return Math.max(LIST_PAGER_MIN_SLOTS, fit - 2);
}

function listPagerButtonHtml(label, page, disabled, current) {
  const state = current ? ' aria-current="page"' : '';
  return `<button type="button" class="btn list-pager-btn" data-page="${page}"`
    + `${state}${disabled ? ' disabled' : ''}>${label}</button>`;
}

function renderListPagers(count) {
  const hidden = count <= 1;
  let html = '';
  let full = false;
  if (!hidden) {
    listPagerTop.classList.remove('is-hidden', 'is-full');
    const slots = listPagerSlots(count);
    full = count >= slots;
    html += listPagerButtonHtml('&lsaquo;', listPage - 1, listPage === 1, false);
    for (const n of listPagerItems(listPage, count, slots)) {
      html += n === null
        ? '<span class="list-pager-gap">&hellip;</span>'
        : listPagerButtonHtml(n, n, false, n === listPage);
    }
    html += listPagerButtonHtml('&rsaquo;', listPage + 1, listPage === count, false);
  }
  for (const pager of [listPagerTop, listPagerBottom]) {
    pager.innerHTML = html;
    pager.classList.toggle('is-hidden', hidden);
    pager.classList.toggle('is-full', full);
  }
}

function goToListPage(page) {
  if (!Number.isInteger(page) || page === listPage) return;
  listPage = page;
  renderList();
  if (listPagerTop.getBoundingClientRect().top < 0) listPagerTop.scrollIntoView({ block: 'start' });
}

function noteChipHtml(entry) {
  if (!entry.note) return '';
  return `<span class="note-chip" title="${escapeHtml(entry.note)}">Note</span>`;
}

function subsetTagHtml(subset) {
  if (!subset) return '';
  return '<span class="set-piece-tag">SUBSET</span>';
}

function undefinedTagHtml(own) {
  if (own) return '';
  return '<span class="set-piece-tag">UNDEFINED</span>';
}

function buildSubrow(word, entry, piece, idx, runIndices) {
  const subStr = piece ? piece.text : '';
  const own = view[subStr];
  const override = (entry.overrides || [])[idx];
  const overriding = !!(override && override.active);
  const drawn = drawnPiece(word, entry, idx, subStr);

  const subrow = document.createElement('div');
  subrow.className = `set-subrow list-row ${getBgClass(own ? own.accent : undefined)}`;

  if (overriding) subrow.classList.add('is-overridden', getOverClass(override.accent));

  if (isRedundantOverride(override, own)) subrow.classList.add('override-redundant');

  const subCount = overriding
    ? ''
    : (own ? `(${readCount(subStr)})` : '(0)');

  subrow.innerHTML = `
    <div class="col-word">
      ${wordPreviewLinkHtml(subStr, drawn && drawn.accent === ACCENT_INFLECTIVE ? inflectiveWordHtml(subStr, drawn) : '')}&nbsp;
      <span class="col-count"${overriding ? '' : ` data-count-word="${escapeHtml(subStr)}"`}>${subCount}</span>
    </div>
    <div class="set-subrow-drop set-subrow-drop-own">${overriding ? dropChipHtml(subStr, own) : ''}</div>
    <div class="set-subrow-drop">${dropChipHtml(subStr, drawn)}</div>
    <div class="set-subrow-flags">${subsetTagHtml(isSubsetPiece(word, subStr))}${undefinedTagHtml(own)}${subsetRunMarkHtml(runIndices, idx)}</div>
  `;
  return subrow;
}

function conjugationSwitchHtml(word, base, record) {
  const locked = !!record.off && !!db[word];
  return `<input type="checkbox" class="conj-switch" data-word="${escapeHtml(word)}"` +
    ` data-base="${escapeHtml(base)}"${record.off ? '' : ' checked'}${locked ? ' disabled' : ''}>`;
}

function conjugatedSetSwitchHtml(word, entry) {
  return `<input type="checkbox" class="conj-switch" data-set-word="${escapeHtml(word)}"`
    + `${entry.off ? '' : ' checked'}>`;
}

function isConjugatedSet(word) {
  return isListedConjugation(word) && db[word].accent === 'Set';
}

function buildRow(key) {
  const node = rowNode(key);
  const word = node.term;
  const entry = node.entry;
  const accent = entry.accent;
  const dateStr = formatDate(entry.date);
  const modifiedStr = formatDate(entry.modified);
  const count = readCount(word);

  const row = document.createElement('div');
  row.className = `list-row ${getBgClass(accent)}`;
  row.dataset.rowKey = key;
  if (selectedRows.has(key)) row.classList.add('is-selected');

  if (node.record) {
    row.classList.add('conj-child');
    if (node.record.conjugationOf !== node.base) row.classList.add('conj-grandchild');
    if (node.record.off) row.classList.add('is-off');
  } else if (isListedConjugation(word)) {
    row.classList.add('conj-child');
    if (isListedConjugation(entry.conjugationOf)) row.classList.add('conj-grandchild');
    if (entry.off) row.classList.add('is-off');
  }

  let action = `<button class="delete-btn btn danger" data-word="${escapeHtml(word)}">Delete</button>`;
  if (node.record) action = conjugationSwitchHtml(word, node.base, node.record);
  else if (isConjugatedSet(word)) action = conjugatedSetSwitchHtml(word, entry);

  row.innerHTML = `
    <div class="col-word">
      ${hasConjugations(key) ? conjugationToggleHtml(key) : ''}
      ${wordPreviewLinkHtml(word, accent === ACCENT_INFLECTIVE ? inflectiveWordHtml(word, entry) : '')}&nbsp;
      <span class="col-count" data-count-word="${escapeHtml(word)}">(${count})</span>
    </div>
    <div class="col-date">
      <div>CREATED: &nbsp;${dateStr}</div>
      <div class="col-date-modified">MODIFIED: ${modifiedStr}</div>
    </div>
    <div class="symbol-list">
      ${dropChipHtml(word, entry)}${noteChipHtml(entry)}${symbolListHtml(entry)}
    </div>
    <div class="col-action">${action}</div>
  `;

  if (accent !== 'Set') return row;

  const numWords = setWordCount(entry);
  const pieces = setPieces(word, entry.delimiters || []);
  const runIndices = listFilterOn('set-nestable')
    ? subsetRunIndices(word, entry)
    : null;

  const subrowsContainer = document.createElement('div');
  subrowsContainer.className = 'set-subrows span-full';

  for (let i = 0; i < numWords; i++) {
    subrowsContainer.appendChild(buildSubrow(word, entry, pieces[i], i, runIndices));
  }
  row.appendChild(subrowsContainer);

  return row;
}

function initListDelegation() {
  container.addEventListener('change', (e) => {
    if (e.target.classList.contains('conj-switch')) switchConjugation(e.target);
  });

  container.addEventListener('click', (e) => {
    const el = e.target;
    if (el.classList.contains('delete-btn')) return handleDelete(el);
    if (el.classList.contains('conj-toggle-btn')) return toggleConjugations(el.dataset.key);
    if (el.classList.contains('col-count') && el.dataset.countWord) {
      return openSentenceViewer(el.dataset.countWord);
    }
    const previewLink = el.closest('.word-preview-link');
    if (previewLink) return openWordPreview(e, previewLink);
  });
}
