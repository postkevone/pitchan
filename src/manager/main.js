// ===========================================================================
// main.js
// ===========================================================================
//
// Startup. Loaded last, so everything it calls is already defined.

Promise.all([
  chrome.storage.local.get(["pitchCounts", "colors", "urlConfig", "pitchSymbols", "setBrackets",
    "conjugatorToggles"]),
  loadPitchDB(),
  loadPitchVerbs(),
  loadPitchSentences()
]).then(([data, words, verbs, lines]) => {
    db = words;
    conjToggles = data.conjugatorToggles || {};
    conj = createConjugationStore(words, conjToggles, verbs);
    counts = data.pitchCounts || {};
    sentences = lines;

    if (data.pitchSymbols) symbols = normalizeSymbolConfig(data.pitchSymbols);
    symbolMatchInput.value = symbols.matchMode;

    setBrackets = normalizeSetBrackets(data.setBrackets);

    if (data.colors) currentColors = { ...DEFAULT_COLORS, ...data.colors };

    if (data.urlConfig) {
      urlConfig = data.urlConfig;
    } else {
      urlConfig = defaultUrlConfig();
      chrome.storage.local.set({ urlConfig: urlConfig });
    }

    initColorInputs();
    updateDynamicCSS();
    initListDelegation();
    initRowSelection();
    initSymbolDelegation();
    initBracketDelegation();
    buildAccentMatrix();
    buildSentenceCounts();
    buildConjugationTypes();
    syncFilterToggleVisibility();
    syncFilterMenuLabel();
    syncConditionalSortOptions();
    renderBracketList();
    renderSymbolList();
    renderList();
    renderUrlList();
    watchStorage();
    warmConjugations();
  });
