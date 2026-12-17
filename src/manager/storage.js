// ===========================================================================
// storage.js
// ===========================================================================
//
// Everything that reads or writes chrome.storage, and the cross-page syncing
// that goes with it.

function watchStorage() {
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace !== 'local') return;

    if (changes.pitchCounts) {
      const echo = isSelfWrite('pitchCounts');
      counts = changes.pitchCounts.newValue || {};
      listDataStale = true;
      if (!echo) repaintCounts();
    }

    if (changes.conjugatorToggles) {
      conjToggles = changes.conjugatorToggles.newValue || {};
      setConjugationToggles(conj, conjToggles);
    }

    if (changes.pitchSymbols && !isSelfWrite('pitchSymbols')) {
      symbols = normalizeSymbolConfig(changes.pitchSymbols.newValue);
      symbolMatchInput.value = symbols.matchMode;
      if (symbolWriteQueued) reapplyEditedField();
      if (!isEditingSymbols()) renderSymbolList();
      updateDynamicCSS();
    }

    /* Another Manager tab changed the braces. Redrawn unless a field here is
       being typed into, the way the symbol rows are: replacing the row under
       the cursor would take the edit with it. */
    if (changes.setBrackets && !isSelfWrite('setBrackets')) {
      setBrackets = normalizeSetBrackets(changes.setBrackets.newValue);
      if (!document.activeElement?.closest('#bracket-list-container')) {
        renderBracketList();
      }
    }

    const sentKeys = Object.keys(changes).filter(isPitchSentKey);
    if (sentKeys.length > 0) {
      let echo = false;
      for (const key of sentKeys) {
        if (isSelfWrite(key)) echo = true;
      }
      if (!echo) {
        for (const key of sentKeys) {
          const oldShard = changes[key].oldValue || {};
          const newShard = changes[key].newValue || {};
          for (const word in oldShard) {
            if (!newShard[word]) delete sentences[word];
          }
          Object.assign(sentences, newShard);
        }
        listDataStale = true;
        renderSentenceViewer();
      }
    }

    const shardKeys = Object.keys(changes).filter(isPitchShardKey);
    const verbKeys = Object.keys(changes).filter(isPitchVerbKey);
    if (shardKeys.length === 0 && verbKeys.length === 0) return;

    let echo = false;
    for (const key of [...shardKeys, ...verbKeys]) {
      if (isSelfWrite(key)) echo = true;
    }
    if (echo) return;

    for (const key of shardKeys) {
      const oldShard = changes[key].oldValue || {};
      const newShard = changes[key].newValue || {};
      for (const word in oldShard) {
        if (!newShard[word]) delete db[word];
      }
      Object.assign(db, newShard);
    }
    for (const key of verbKeys) {
      mergeVerbChange(conj, pitchVerbBase(key), changes[key].oldValue, changes[key].newValue);
    }

    listDataStale = true;
    renderList();
  });
}

function reapplyEditedField() {
  const el = document.activeElement;
  if (!el || el === document.body) return;

  const row = el.closest('.symbol-row');
  if (!row) return;
  const sym = findSymbol(row.dataset.symbolId);
  if (!sym) return;

  if (el.classList.contains('symbol-name')) sym.name = el.value;
  else if (el.classList.contains('symbol-glyph')) sym.symbol = el.value;
  else if (el.classList.contains('symbol-custom-color')) sym.customColor = el.value;
}

function isEditingSymbols() {
  const el = document.activeElement;
  return !!el && el !== document.body && !!el.closest('#symbol-list-container');
}

function repaintCounts() {
  container.querySelectorAll('.col-count[data-count-word]').forEach(badge => {
    const word = badge.dataset.countWord;
    badge.textContent = db[word] || conj[word] ? `(${readCount(word)})` : '(0)';
  });
}

window.addEventListener('pagehide', () => {
  writeQueuedSymbols();
});

function readCount(word) {
  return counts[word] || 0;
}

function readSeen(word) {
  return sentenceLastSeen(sentences[word]);
}

function saveCounts() {
  listDataStale = true;
  writeStorage({ pitchCounts: counts });
}

const selfWrites = Object.create(null);

function writeStorage(items, callback) {
  trackSelfWrites(Object.keys(items), done => chrome.storage.local.set(items, done), callback);
}

function removeStorage(keys, callback) {
  trackSelfWrites(keys, done => chrome.storage.local.remove(keys, done), callback);
}

function trackSelfWrites(keys, run, callback) {
  for (const key of keys) selfWrites[key] = (selfWrites[key] || 0) + 1;
  run(() => {
    setTimeout(() => {
      for (const key of keys) if (selfWrites[key]) selfWrites[key]--;
    }, 0);
    if (callback) callback();
  });
}

function isSelfWrite(key) {
  if (!selfWrites[key]) return false;
  selfWrites[key]--;
  return true;
}

function saveSentences(words) {
  writeStorage(pitchSentShardsFor(sentences, words));
}

function saveSentencesAll() {
  writeStorage(pitchAllSentShards(sentences));
}

function saveDB(shouldRender = true) {
  listDataStale = true;
  writeStorage(pitchAllShards(db), () => {
    if (shouldRender) renderList();
  });
}

function saveDBWords(words, shouldRender = false) {
  listDataStale = true;
  writeStorage(pitchShardsFor(db, words), () => {
    if (shouldRender) renderList();
  });
}

function saveConjBases(bases) {
  listDataStale = true;
  writeVerbs(pitchVerbWrites(conj, bases, db, conjToggles));
}

function writeVerbs({ patch, remove }) {
  if (Object.keys(patch).length) writeStorage(patch);
  if (remove.length) removeStorage(remove);
}

const TYPING_DEBOUNCE_MS = 400;
