// ===========================================================================
// word-editing.js
// ===========================================================================
//
// The handler behind the one control left on a word row.

function deletionOf(word) {
  return {
    sets: conjugatorDescendants(db, word),
    records: conjugationRecordsOf(conj, word)
  };
}

function deleteEntriesQuestion(count, conjugations) {
  const entries = count === 1 ? '1 entry' : `${count} entries`;
  return conjugations
    ? `Delete ${entries} and their ${conjugationsLabel(conjugations)}?`
    : `Delete ${entries}?`;
}

function deleteEntries(targets) {
  const words = new Set();
  const terms = new Set();
  const bases = new Set();

  for (const word of targets) {
    const { sets, records } = deletionOf(word);
    for (const w of [word, ...sets]) delete db[w];
    for (const { term } of records) removeConjugationRecord(conj, term, word);
    if (records.length) bases.add(word);

    [word, ...sets].forEach(w => words.add(w));
    records.forEach(item => terms.add(item.term));
    [word, ...sets].forEach(w => expandedConjugations.delete(w));
    for (const key of [...expandedConjugations]) {
      if (key.startsWith(recordKey(word, ''))) expandedConjugations.delete(key);
    }
  }

  const gone = [...new Set([...words, ...terms])].filter(w => !db[w] && !conj[w]);
  for (const w of gone) {
    delete counts[w];
    delete sentences[w];
  }
  saveCounts();
  saveSentences(gone);
  saveConjBases([...bases]);
  saveDBWords([...words], true);
}

function handleDelete(btn) {
  const word = btn.dataset.word;
  const { sets, records } = deletionOf(word);
  const total = sets.length + records.length;
  if (!confirm(deleteEntryQuestion(word, total))) return;

  deleteEntries([word]);
}
