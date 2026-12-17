const CONJUGATOR_MODES = [
  { id: 'heiban', label: 'Heiban' },
  { id: 'kifuku', label: 'Kifuku' }
];

const CONJUGATOR_PAGE_ROWS_FIRST = ['語幹'];

const CONJUGATOR_PAGE_SORT_AS = { '(ゃ)': 'や' };

const conjPageCollator = new Intl.Collator('ja');

const conjPage = {
  mode: 'heiban',
  type: 'ichidan',
  saved: {},
  draft: {},
  forms: new Map(),
  busy: false
};

const modesEl = document.getElementById('conj-modes');
const typesEl = document.getElementById('conj-types');
const tableWrap = document.getElementById('conj-table-wrap');
const tableEl = document.getElementById('conj-table');
const pendingEl = document.getElementById('conj-pending');
const applyBtn = document.getElementById('conj-apply');
const cancelBtn = document.getElementById('conj-cancel');
const dialogEl = document.getElementById('conj-dialog');
const dialogTitle = document.getElementById('conj-dialog-title');
const dialogText = document.getElementById('conj-dialog-text');

function segmentHtml(name, value, label, checked, tone, disabled) {
  return `<label class="segment${tone ? ` tone-${tone}` : ''}"><input type="radio" name="${name}" class="segment-check"` +
    ` value="${value}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}>${label}</label>`;
}

function currentCategory() {
  if (!conjPage.mode || !conjPage.type) return null;
  return conjugatorCategory(conjPage.type, conjPage.mode === 'heiban');
}

function typeModes(type) {
  return CONJUGATOR_MODES.filter(mode => conjugatorCategory(type, mode.id === 'heiban')).map(mode => mode.id);
}

function renderModes() {
  const available = typeModes(conjPage.type);
  modesEl.innerHTML = CONJUGATOR_MODES
    .map(mode => segmentHtml('conj-mode', mode.id, mode.label, mode.id === conjPage.mode, mode.id,
      !available.includes(mode.id)))
    .join('');
}

function renderTypes() {
  typesEl.innerHTML = CONJUGATOR_TYPES
    .map(type => segmentHtml('conj-type', type.id, type.label, type.id === conjPage.type))
    .join('');
}

function pitchNode(form, heiban) {
  const wrap = document.createElement('span');
  wrap.className = 'conj-pitch';

  const tone = heiban ? 'heiban' : (form.mora === 1 ? 'atamadaka' : 'kifuku');
  inflectiveUnits(form.reading).forEach((unit, i) => {
    const mora = document.createElement('span');
    mora.className = `conj-mora ${i < form.mora ? `tone-${tone}` : 'tone-low'}`;
    mora.textContent = form.reading.slice(unit.start, unit.end);
    wrap.appendChild(mora);
  });
  return wrap;
}

function cellNode(form, on, modified, pending, heiban) {
  const label = document.createElement('label');
  label.className = 'toggle conj-cell';
  if (modified) label.classList.add('is-modified');
  if (pending) label.classList.add('is-pending');

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.className = 'toggle-check';
  check.dataset.key = form.key;
  check.checked = on;

  const face = document.createElement('span');
  face.className = 'toggle-face';

  const text = document.createElement('span');
  text.className = 'conj-form';

  const term = document.createElement('span');
  term.className = 'conj-term';
  term.textContent = form.term;

  text.append(term, pitchNode(form, heiban));
  label.append(check, face, text);
  return label;
}

function headerRow(columns) {
  const tr = document.createElement('tr');
  const corner = document.createElement('th');
  corner.className = 'conj-row-head';
  corner.textContent = '活用';
  tr.appendChild(corner);
  for (const column of columns) {
    const th = document.createElement('th');
    th.textContent = column.label;
    tr.appendChild(th);
  }
  return tr;
}

function pageRows(rows) {
  const sortKey = row => CONJUGATOR_PAGE_SORT_AS[row[0]] || row[0];
  const isFirst = row => CONJUGATOR_PAGE_ROWS_FIRST.includes(row[0]);
  return rows.slice().sort((a, b) => (isFirst(b) - isFirst(a))
    || conjPageCollator.compare(sortKey(a), sortKey(b)));
}

function categoryTable(category) {
  const heiban = category.mode === 'heiban';
  const example = category.example;
  const type = example.type || category.type;
  const picked = conjugatorPickTable(type, example.reading, example.mora, heiban);
  if (picked.error) return null;

  const forms = conjugatorForms(example, picked);
  const columns = CONJUGATOR_COLUMNS[category.type];
  if (!conjugatorType(category.type).auxiliary) {
    return { rows: picked.rows, forms, columns: columns.map(column => ({ key: column.id, label: column.label })) };
  }

  const source = CONJUGATOR_AUXILIARY_BASES[category.type][0];
  const families = conjugatorAuxiliaryForms(example, picked, forms)
    .filter(family => family.aux.type === category.type && family.source === source);
  if (!families.length) return null;
  const named = families.length > 1;
  return {
    rows: families[0].rows,
    forms: [].concat(...families.map(family => family.forms)),
    columns: [].concat(...families.map(family => columns.map(column => ({
      key: family.aux.keyPrefix + column.id,
      label: named ? `${family.aux.label} ${column.label}` : column.label
    }))))
  };
}

function hideTable() {
  tableWrap.classList.add('is-hidden');
}

function renderTable() {
  const category = currentCategory();
  conjPage.forms = new Map();

  if (!category) {
    hideTable();
    return;
  }

  const heiban = category.mode === 'heiban';
  const table = categoryTable(category);
  if (!table) {
    hideTable();
    return;
  }

  const forms = table.forms;
  const overrides = conjPage.draft[category.id] || {};
  const saved = conjPage.saved[category.id] || {};
  const columns = table.columns;
  forms.forEach(form => conjPage.forms.set(form.key, form));

  const thead = document.createElement('thead');
  thead.appendChild(headerRow(columns));

  const tbody = document.createElement('tbody');
  for (const row of pageRows(table.rows)) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.className = 'conj-row-head';
    th.textContent = row[0];
    tr.appendChild(th);

    for (const column of columns) {
      const td = document.createElement('td');
      const form = conjPage.forms.get(`${row[0]}/${column.key}`);
      if (form) {
        const on = conjugatorIsOn(form, overrides);
        const modified = typeof overrides[form.key] === 'boolean' && overrides[form.key] !== form.on;
        const pending = overrides[form.key] !== saved[form.key];
        td.appendChild(cellNode(form, on, modified, pending, heiban));
      } else {
        td.className = 'conj-cell-empty';
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  tableEl.textContent = '';
  tableEl.append(thead, tbody);

  tableWrap.classList.remove('is-hidden');
}

function withToggle(toggles, categoryId, key, value) {
  const overrides = Object.assign({}, toggles[categoryId]);
  if (value === undefined) delete overrides[key];
  else overrides[key] = value;

  const next = Object.assign({}, toggles);
  if (Object.keys(overrides).length) next[categoryId] = overrides;
  else delete next[categoryId];
  return next;
}

function setToggle(category, form, on) {
  conjPage.draft = withToggle(conjPage.draft, category.id, form.key, on === form.on ? undefined : on);
}

function pendingChanges() {
  const changes = [];
  const ids = new Set([...Object.keys(conjPage.saved), ...Object.keys(conjPage.draft)]);
  for (const id of ids) {
    const saved = conjPage.saved[id] || {};
    const draft = conjPage.draft[id] || {};
    for (const key of new Set([...Object.keys(saved), ...Object.keys(draft)])) {
      if (saved[key] !== draft[key]) changes.push({ id, key, value: draft[key] });
    }
  }
  return changes;
}

function renderActions() {
  const count = pendingChanges().length;
  pendingEl.textContent = count ? `${count} pending ${count === 1 ? 'change' : 'changes'}` : '';
  applyBtn.disabled = conjPage.busy || count === 0;
  cancelBtn.disabled = conjPage.busy || count === 0;
}

function render() {
  renderTable();
  renderActions();
}

function entriesLabel(count) {
  return `${count} conjugation ${count === 1 ? 'entry' : 'entries'}`;
}

function confirmRemoval(remove) {
  dialogTitle.textContent = 'Delete conjugations';
  dialogText.textContent = `${entriesLabel(remove.length)} will be deleted from the database.`;

  dialogEl.classList.add('is-open');
  dialogEl.querySelector('[data-dialog="cancel"]').focus();

  return new Promise(resolve => {
    const finish = answer => {
      dialogEl.classList.remove('is-open');
      dialogEl.removeEventListener('click', onClick);
      dialogEl.removeEventListener('keydown', onKey);
      resolve(answer);
    };
    const onClick = (e) => {
      if (e.target === dialogEl || e.target.dataset.dialog === 'cancel') finish(false);
      else if (e.target.dataset.dialog === 'confirm') finish(true);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      finish(false);
    };
    dialogEl.addEventListener('click', onClick);
    dialogEl.addEventListener('keydown', onKey);
  });
}

async function applyChanges() {
  if (conjPage.busy || !pendingChanges().length) return;
  conjPage.busy = true;
  renderActions();

  try {
    const [words, stored, sentences, data] = await Promise.all([
      loadPitchDB(),
      loadPitchVerbs(),
      loadPitchSentences(),
      chrome.storage.local.get(['pitchCounts', 'conjugatorToggles'])
    ]);
    const conj = createConjugationStore(words, data.conjugatorToggles || {}, stored);
    const draft = conjPage.draft;
    const { add, remove } = conjugatorApplyChanges(conjPage.saved, draft, words, conj);
    if (remove.length && !(await confirmRemoval(remove))) return;

    for (const item of remove) removeConjugationRecord(conj, item.term, item.base);
    for (const item of add) addConjugationRecord(conj, item.term, item.base, item.record);

    const verbs = pitchVerbWrites(conj, [...remove, ...add].map(item => item.base), words, draft);
    const patch = Object.assign({ conjugatorToggles: draft }, verbs.patch);

    const gone = [...new Set(remove.map(item => item.term))].filter(term => !words[term] && !conj[term]);
    const counts = data.pitchCounts || {};
    const counted = gone.filter(term => term in counts);
    if (counted.length) {
      counted.forEach(term => delete counts[term]);
      patch.pitchCounts = counts;
    }
    const withSentences = gone.filter(term => sentences[term]);
    if (withSentences.length) {
      withSentences.forEach(term => delete sentences[term]);
      Object.assign(patch, pitchSentShardsFor(sentences, withSentences));
    }

    conjPage.saved = draft;
    await chrome.storage.local.set(patch);
    if (verbs.remove.length) await chrome.storage.local.remove(verbs.remove);
    conjugationToast.show(`${add.length} ${add.length === 1 ? 'conjugation' : 'conjugations'} added, `
      + `${remove.length} deleted`);
  } finally {
    conjPage.busy = false;
    render();
  }
}

function cancelChanges() {
  if (conjPage.busy) return;
  conjPage.draft = conjPage.saved;
  render();
}

modesEl.addEventListener('change', (e) => {
  if (!e.target.classList.contains('segment-check')) return;
  conjPage.mode = e.target.value;
  render();
});

typesEl.addEventListener('change', (e) => {
  if (!e.target.classList.contains('segment-check')) return;
  conjPage.type = e.target.value;
  const available = typeModes(conjPage.type);
  if (!available.includes(conjPage.mode)) conjPage.mode = available[0];
  renderModes();
  render();
});

tableEl.addEventListener('change', (e) => {
  const check = e.target;
  if (!check.classList.contains('toggle-check')) return;
  const category = currentCategory();
  const form = conjPage.forms.get(check.dataset.key);
  if (!category || !form) return;
  setToggle(category, form, check.checked);
  render();
});

applyBtn.addEventListener('click', applyChanges);
cancelBtn.addEventListener('click', cancelChanges);

chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace !== 'local' || !changes.conjugatorToggles) return;
  const incoming = changes.conjugatorToggles.newValue || {};
  if (JSON.stringify(incoming) === JSON.stringify(conjPage.saved)) return;
  const pending = pendingChanges();
  conjPage.saved = incoming;
  conjPage.draft = pending.reduce((toggles, change) =>
    withToggle(toggles, change.id, change.key, change.value), incoming);
  render();
});

conjugatorLoadToggles().then(toggles => {
  conjPage.saved = toggles;
  conjPage.draft = toggles;
  renderModes();
  renderTypes();
  render();
});
