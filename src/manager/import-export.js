async function buildExport() {
  const settings = await chrome.storage.local.get(EXPORT_SETTING_KEYS);
  settings.pitchSymbols = symbols;
  settings.setBrackets = setBrackets;
  return {
    exported: Date.now(),
    settings,
    entries: db,
    conjugations: conj,
    counts: exportCounts(),
    sentences: sentences
  };
}

function exportCounts() {
  const out = {};
  for (const word in db) out[word] = readCount(word);
  for (const term in conj) out[term] = readCount(term);
  return out;
}

document.getElementById('btn-export').onclick = async () => {
  const btn = document.getElementById('btn-export');
  btn.disabled = true;
  try {
    const now = new Date();
    const blob = await zipText(EXPORT_ENTRY_NAME, JSON.stringify(packExport(await buildExport())), now);

    const pad = (n) => n.toString().padStart(2, '0');
    const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
      + `_${pad(now.getHours())}${pad(now.getMinutes())}`;

    downloadBlob(blob, `pitchan_${timestamp}.zip`);
  } catch (err) {
    alert('Could not write the export file: ' + err.message);
  } finally {
    btn.disabled = false;
  }
};

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

document.getElementById('btn-import').onclick = () => {
  document.getElementById('file-input').click();
};

async function readImportData(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isZip(bytes)) throw new Error('not a zip archive');

  const parsed = JSON.parse(await unzipText(bytes));
  if (!isPackedExport(parsed)) throw new Error('not an export of this version of the extension');

  return unpackExport(parsed);
}

document.getElementById('file-input').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;

  let data;
  try {
    data = await readImportData(file);
  } catch (err) {
    alert('Could not read that file: ' + err.message
      + '\n\nExpected a database exported from this extension.');
    return;
  }

  const wordCount = Object.keys(data.entries).length;
  if (!confirm(`Import "${file.name}" (${wordCount} words)?\n\n`
    + 'Your entire database and all settings will be replaced.')) return;

  await applyImport(data);
};

async function applyImport(data) {
  db = data.entries;
  conjToggles = data.settings.conjugatorToggles || {};
  const verbs = await pitchAllVerbWrites(data.conjugations, db, conjToggles);
  conj = createConjugationStore(db, conjToggles, readVerbPatch(verbs.patch));
  counts = data.counts;
  sentences = data.sentences;
  listDataStale = true;

  saveCounts();
  saveSentencesAll();
  writeVerbs(verbs);
  saveDB(false);

  applyImportedSettings(data.settings);
  renderList();
}

function applyImportedSettings(settings) {
  symbols = normalizeSymbolConfig(settings.pitchSymbols);
  setBrackets = normalizeSetBrackets(settings.setBrackets);
  urlConfig = settings.urlConfig || defaultUrlConfig();
  currentColors = { ...DEFAULT_COLORS, ...(settings.colors || {}) };

  const incoming = { ...settings, pitchSymbols: symbols, setBrackets, urlConfig };
  const present = {};
  const missing = [];
  for (const key of EXPORT_SETTING_KEYS) {
    if (incoming[key] === undefined) missing.push(key);
    else present[key] = incoming[key];
  }
  writeStorage(present);
  if (missing.length) removeStorage(missing);

  symbolMatchInput.value = symbols.matchMode;
  initColorInputs();
  updateDynamicCSS();
  renderBracketList();
  renderSymbolList();
  renderUrlList();
}
