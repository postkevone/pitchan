// ===========================================================================
// toolbar.js
// ===========================================================================
//
// The controls around the list: search, filters, sort and the page menus.

let filterTimer = null;
filterInput.oninput = () => {
  if (filterTimer) clearTimeout(filterTimer);
  filterTimer = setTimeout(() => {
    filterTimer = null;
    listPage = 1;
    renderList();
  }, FILTER_DEBOUNCE_MS);
};
conjSearchInput.onchange = () => {
  filterInput.placeholder = conjSearchInput.checked
    ? 'Search conjugations [regexp enabled]'
    : 'Search [regexp enabled]';
  listPage = 1;
  renderList();
};

accentFilterInput.onchange = () => {
  listPage = 1;
  syncFilterToggleVisibility();
  syncFilterMenuLabel();
  syncConditionalSortOptions();
  renderList();
};

symbolMatchInput.onchange = () => {
  symbols.matchMode = symbolMatchInput.value;
  listPage = 1;
  saveSymbols(false);
  renderList();
};

const CONDITIONAL_SORTS = [
  {
    applies: () => accentFilterInput.value === '2',
    options: [
      { value: 'mora-asc', label: 'Downstep (low to high)' },
      { value: 'mora-desc', label: 'Downstep (high to low)' }
    ]
  },
  {
    applies: () => accentFilterInput.value === 'Set',
    options: [
      { value: 'setwords-asc', label: 'Words in Set (shortest to longest)' },
      { value: 'setwords-desc', label: 'Words in Set (longest to shortest)' }
    ]
  }
];

function syncConditionalSortOptions() {
  CONDITIONAL_SORTS.forEach(group => {
    const applies = group.applies();

    group.options.forEach(({ value, label }) => {
      const existing = sortInput.querySelector(`option[value="${value}"]`);

      if (applies) {
        if (existing) return;
        const opt = document.createElement('option');
        opt.value = value;
        opt.textContent = label;
        sortInput.appendChild(opt);
      } else if (existing) {
        if (existing.selected) sortInput.value = 'created-desc';
        existing.remove();
      }
    });
  });
}

sortInput.onchange = () => {
  listPage = 1;
  renderList();
};

listToggles.addEventListener('change', (e) => {
  if (!e.target.classList.contains('list-filter-check')) return;
  const single = e.target.closest('.filter-single-row');
  if (single && e.target.checked) {
    for (const box of single.querySelectorAll('.list-filter-check')) {
      if (box !== e.target) box.checked = false;
    }
  }
  listPage = 1;
  syncConjugationLocks();
  syncFilterMenuLabel();
  renderList();
});

function syncFilterMenuLabel() {
  const on = listToggles.querySelectorAll('.list-filter-check:checked').length;
  filterMenuBtn.textContent = on ? `Toggles (${on})` : 'Toggles';
  filterMenuBtn.classList.toggle('is-active', on > 0);
}

function openFilterMenu() {
  listToggles.classList.add('is-open');
  filterMenuBtn.setAttribute('aria-expanded', 'true');
  document.addEventListener('mousedown', onFilterMenuOutside, true);
  document.addEventListener('keydown', onFilterMenuKey, true);
}

function closeFilterMenu() {
  if (!listToggles.classList.contains('is-open')) return;
  listToggles.classList.remove('is-open');
  filterMenuBtn.setAttribute('aria-expanded', 'false');
  document.removeEventListener('mousedown', onFilterMenuOutside, true);
  document.removeEventListener('keydown', onFilterMenuKey, true);
}

function onFilterMenuOutside(e) {
  if (listToggles.contains(e.target) || filterMenuBtn.contains(e.target)) return;
  closeFilterMenu();
}

function onFilterMenuKey(e) {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  closeFilterMenu();
  filterMenuBtn.focus();
}

filterMenuBtn.onclick = () => {
  if (listToggles.classList.contains('is-open')) closeFilterMenu();
  else openFilterMenu();
};

function onListPagerClick(e) {
  const btn = e.target.closest('.list-pager-btn');
  if (!btn || btn.disabled) return;
  goToListPage(Number(btn.dataset.page));
}

listPagerTop.addEventListener('click', onListPagerClick);
listPagerBottom.addEventListener('click', onListPagerClick);
