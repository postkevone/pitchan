// ===========================================================================
// pitch-ui.js
// ===========================================================================
//
// The popup that opens over a selected word: everything the user can do to an
// entry without leaving the video.

const TYPING_TAGS = ['INPUT', 'TEXTAREA', 'SELECT'];

const LABELLED_BUTTON_KEYS = ['j', 'k', 'l'];

const OWN_UI_SELECTOR = '#ab-pitch-ui, #ab-note-editor, #ab-inflective-editor, #ab-conj-report';

function typingTarget(target) {
  if (!(target instanceof Element)) return false;
  if (TYPING_TAGS.includes(target.tagName)) return true;
  return !!target.closest('[contenteditable=""], [contenteditable="true"]');
}

const MAIN_BUTTONS_HTML = `
  <button class="cat-btn btn-0" data-val="0">0</button>
  <button class="cat-btn btn-1" data-val="1">1</button>
  <button class="cat-btn btn-2" data-val="2">2</button>
  <button class="cat-btn btn-3" data-val="3">3</button>
  <button class="cat-btn btn-inflective" id="btn-inflective">4</button>
  <button class="cat-btn btn-x" data-val="null">5</button>
  <button class="cat-btn btn-unknown" data-val="Unknown">6</button>
  <button class="cat-btn btn-set" id="btn-set">{7}</button>
  <button class="cat-btn btn-set-conj ab-hidden" id="btn-set-conj">{8}</button>
  <button class="cat-btn btn-set" id="btn-symbols">Sym</button>
  <button class="cat-btn btn-set" id="btn-note">Note</button>
  <button class="cat-btn btn-del ab-hidden" id="btn-delete">Del</button>
  <button class="cat-btn btn-esc" id="btn-close">Esc</button>
`;

class PitchUI {

  constructor(storage) {
    this.storage = storage;
    this.currentSelection = "";
    this.uiElement = null;
    this.isVisible = false;
    this.selectionTimer = null;
    this.moraPickerActive = false;

    this.setPickerActive = false;
    this.setDelimiterActive = false;
    this.setNumWords = 0;
    this.setDelimiters = [];

    this.symbolRolePickerActive = false;
    this.symbolPickerActive = false;
    this.symbolEditActive = false;
    this.symbolRole = 'suffix';
    this.symbolEditId = null;
    this.symbolEditIdx = null;
    this.pendingSymbolId = null;
    this.moraPickerMode = 'accent';

    this.currentParentSet = null;
    this.currentSetIdx = null;
    this.currentSetDepth = 0;
    this.selectedWordSpan = null;
    this.pointerOnPitchTarget = false;
    this.pointerSteppedBack = false;
    this.pointerTarget = null;

    this.conjugatorToggles = {};
    this.togglesLoaded = conjugatorLoadToggles().then(toggles => {
      this.conjugatorToggles = toggles;
    });

    this.buildUI();
    this.attachListeners();
    this.setupSettingsListener();
  }

  buildUI() {
    document.querySelectorAll('#ab-pitch-ui').forEach(el => el.remove());

    const div = document.createElement('div');
    div.id = 'ab-pitch-ui';
    div.innerHTML = `<div class="ab-ui-inner">${MAIN_BUTTONS_HTML}</div>`;
    document.body.appendChild(div);
    this.uiElement = div;
    this.delBtn = div.querySelector('#btn-delete');
    this.setBtn = div.querySelector('#btn-set');
    this.setConjBtn = div.querySelector('#btn-set-conj');
    this.symbolBtn = div.querySelector('#btn-symbols');
  }

  attachListeners() {
    document.addEventListener('mousedown', (e) => {
      this.pointerOnPitchTarget = !!e.target.closest(PITCH_TARGET_SELECTOR);
      this.pointerSteppedBack = false;
      if (this.editorOpen()) return;
      if (this.isVisible
        && !e.target.closest('#ab-pitch-ui')
        && !e.target.classList.contains('mora-drop')
        && !e.target.closest('.symbol-mark')
        && !this.pointerOnPitchTarget) {
        if (this.inStage()) {
          e.preventDefault();
          this.pointerSteppedBack = true;
          this.stepBack();
        } else {
          this.close();
        }
      }

      if (e.button === 0 && !e.shiftKey && e.target.closest(SUBTITLE_SELECTOR)) {
        window.getSelection().removeAllRanges();
      }
    });

    document.addEventListener('dragstart', (e) => {
      if (e.target.closest && e.target.closest(SUBTITLE_SELECTOR)) e.preventDefault();
    });

    document.addEventListener('click', (e) => {
      if (e.target.closest('#ab-pitch-ui')) return;

      if (e.target.closest('.mora-drop, .symbol-mark')) return;

      const bracket = e.target.closest('.set-bracket');
      if (bracket) {
        if (bracket.closest(SUBTITLE_SELECTOR)) this.selectWholeSet(bracket);
        return;
      }

      const clicked = e.target.closest(WORD_SPAN_SELECTOR);
      if (!clicked) return;
      const wordSpan = this.canonicalPiece(clicked);

      if (!wordSpan.closest(SUBTITLE_SELECTOR)) return;

      if (!window.getSelection().isCollapsed) return;

      if (this.isPlainClickOn(wordSpan)) {
        this.close();
        return;
      }
      this.selectWordSpan(wordSpan);
    });

    document.addEventListener('mousemove', (e) => {
      this.pointerTarget = e.target;
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (e.repeat || !SCAN_MODIFIERS.includes(e.key)) return;
      if (!this.pointerOverSubtitle()) return;
      this.close();
    }, true);

    document.addEventListener('click', (e) => {
      const marker = e.target.closest('.symbol-mark, .mora-drop');
      if (!marker) return;

      const isSymbol = marker.classList.contains('symbol-mark');
      const symbolId = isSymbol ? marker.dataset.symbolId : null;
      const symbolIdx = isSymbol ? parseInt(marker.dataset.symbolIdx, 10) : null;

      const setWord = isSymbol ? marker.dataset.setWord : undefined;
      const beside = setWord
        ? this.anchorBesideMarker(marker)
        : this.wordBesideMarker(marker);
      if (!beside) return;
      const wordSpan = this.canonicalPiece(beside);
      const isInflective = !isSymbol && wordSpan.classList.contains('inflective-word');
      if (!isSymbol && !isInflective && !wordSpan.classList.contains('pitch-n')) return;

      const word = setWord || this.wordTextOf(wordSpan);
      if (!word || !this.storage.hasWord(word)) {
        if (!wordSpan.dataset.parentSet) return;
      }

      e.stopPropagation();

      if (isInflective) {
        window.getSelection().removeAllRanges();
        this.currentSelection = word;
        this.enterSetContext(wordSpan.dataset.parentSet || null,
          wordSpan.dataset.setIdx !== undefined ? parseInt(wordSpan.dataset.setIdx, 10) : null,
          spanSetDepth(wordSpan));
        this.editInflective();
        return;
      }

      const stageOpen = isSymbol
        ? (this.symbolEditActive && this.symbolEditId === symbolId
          && this.symbolEditIdx === symbolIdx)
        : (this.moraPickerActive && this.moraPickerMode === 'accent');
      if (this.isVisible && stageOpen && this.highlightedWordSpan === wordSpan) {
        this.close();
        return;
      }

      window.getSelection().removeAllRanges();

      this.currentSelection = word;
      this.enterSetContext(wordSpan.dataset.parentSet || null,
        wordSpan.dataset.setIdx !== undefined ? parseInt(wordSpan.dataset.setIdx, 10) : null,
        spanSetDepth(wordSpan));

      this.isVisible = true;
      if (isSymbol) this.showSymbolEditPicker(symbolId, symbolIdx);
      else this.showMoraPicker();

      this.clearWordHighlight();
      this.highlightWordSpan(wordSpan);

      this.positionNear(wordSpan.getBoundingClientRect());
    });

    document.addEventListener('mouseup', (e) => {
      if (this.pointerSteppedBack) return;
      if (e.target.closest('#ab-pitch-ui')) return;
      if (e.target.classList.contains('mora-drop')) return;
      if (e.target.closest('.symbol-mark')) return;
      this.queueSelectionCheck();
    });

    document.addEventListener('selectionchange', () => this.queueSelectionCheck());

    this.uiElement.addEventListener('click', (e) => {
      const target = e.target.closest('button');
      if (!target) return;

      if (this.setDelimiterActive) {
        if (target.hasAttribute('data-char-idx')) {
          const charIdx = parseInt(target.getAttribute('data-char-idx'), 10);
          this.setDelimiters.push(charIdx);

          const buttons = this.uiElement.querySelectorAll('button[data-char-idx]');
          buttons.forEach(btn => {
            const idx = parseInt(btn.getAttribute('data-char-idx'), 10);
            if (idx <= charIdx) {
              btn.disabled = true;
              btn.style.opacity = '0.5';
            }
          });

          if (this.setDelimiters.length === this.setNumWords - 1) {
            if (this.nestingRefused(this.setDelimiters)) {
              this.restoreMainButtons();
              return;
            }
            this.saveSet(this.currentSelection, this.setDelimiters,
              this.currentParentSet, this.currentSetIdx);
            this.close();
          }
        } else if (target.id === 'btn-close') {
          /* One menu back, not all the way out: the delimiters were picked for a
             word count that is still a fair guess, so Esc returns to the count. */
          this.stepBack();
        }
        return;
      }

      if (this.setPickerActive) {
        if (target.hasAttribute('data-word-count')) {
          this.setNumWords = parseInt(target.getAttribute('data-word-count'), 10);
          this.showSetDelimiterPicker();
        } else if (target.classList.contains('btn-set-plus')) {
          this.promptSetWordInput();
        } else if (target.id === 'btn-close') {
          this.stepBack();
        }
        return;
      }

      if (this.symbolRolePickerActive) {
        if (target.hasAttribute('data-symbol-role')) {
          this.showSymbolPicker(target.getAttribute('data-symbol-role'));
        } else if (target.id === 'btn-close') {
          this.stepBack();
        }
        return;
      }

      if (this.symbolPickerActive) {
        if (target.hasAttribute('data-symbol-id')) {
          this.chooseSymbol(target.getAttribute('data-symbol-id'));
        } else if (target.id === 'btn-close') {
          this.stepBack();
        }
        return;
      }

      if (this.symbolEditActive) {
        if (target.id === 'btn-symbol-describe') {
          this.editSymbolDescription(this.symbolEditId);
        } else if (target.id === 'btn-symbol-delete') {
          this.triggerSymbolRemove(this.symbolEditId, this.symbolEditIdx);
        } else if (target.id === 'btn-close') {
          this.stepBack();
        }
        return;
      }

      if (this.moraPickerActive) {
        if (target.hasAttribute('data-mora')) {
          const mora = parseInt(target.getAttribute('data-mora'), 10);
          if (this.moraIsForSymbol()) this.triggerSymbolSave(this.pendingSymbolId, mora);
          else this.triggerSave(2, mora);
        } else if (target.classList.contains('btn-mora-plus')) {
          this.promptMoraInput();
        } else if (target.id === 'btn-close') {
          this.stepBack();
        }
        return;
      }

      if (target.hasAttribute('data-val')) {
        const val = parseAccentValue(target.getAttribute('data-val'));

        if (val === 2) {
          this.showMoraPicker();
          return;
        }

        this.triggerSave(val);
      } else if (target.id === 'btn-inflective') {
        this.editInflective();
      } else if (target.dataset.conjBase) {
        this.editConjugationBase(target.dataset.conjBase);
      } else if (target.id === 'btn-set') {
        this.showSetWordPicker();
      } else if (target.id === 'btn-set-conj') {
        this.generateSetConjugations();
      } else if (target.id === 'btn-symbols') {
        this.showSymbolRolePicker();
      } else if (target.id === 'btn-note') {
        this.editWordNote();
      } else if (target.id === 'btn-delete') {
        this.triggerDelete();
      } else if (target.id === 'btn-close') {
        this.close();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.editorOpen()) return;
      if (!this.isVisible) return;
      if (typingTarget(e.target)) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
        return;
      }

      if (this.setDelimiterActive || this.setPickerActive) {
        if (this.setPickerActive && e.key >= '2' && e.key <= '9') {
          e.preventDefault();
          e.stopPropagation();
          const count = parseInt(e.key, 10);
          if (!this.setWordChoices().includes(count)) return;
          this.setNumWords = count;
          this.showSetDelimiterPicker();
        }
        return;
      }

      if (this.symbolRolePickerActive) {
        if (['1', '2'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (e.key === '1') this.showSymbolPicker('prefix');
        else if (e.key === '2') this.showSymbolPicker('suffix');
        return;
      }

      if (this.symbolPickerActive) {
        if (['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
        }

        const index = parseInt(e.key, 10) - 1;
        if (isNaN(index) || index < 0) return;
        const choices = this.symbolsForRole(this.symbolRole);
        if (index >= choices.length) return;

        this.chooseSymbol(choices[index].id);
        return;
      }

      if (this.symbolEditActive) {
        if (['Delete', 'e', 'E'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
        }
        if (e.key === 'e' || e.key === 'E') this.editSymbolDescription(this.symbolEditId);
        else if (e.key === 'Delete') {
          this.triggerSymbolRemove(this.symbolEditId, this.symbolEditIdx);
        }
        return;
      }

      if (this.moraPickerActive) {
        const lowest = this.lowestNumber();
        const isNumberKey = /^[0-9]$/.test(e.key) && parseInt(e.key, 10) >= lowest;
        if (isNumberKey || e.key === '0') {
          e.preventDefault();
          e.stopPropagation();
        }

        const moraKey = parseInt(e.key, 10);
        const currentDrop = this.moraIsForSymbol()
          ? undefined
          : this.currentEntryState().mora;
        if (moraKey === currentDrop) return;

        if (isNumberKey) {
          if (this.moraIsForSymbol()) this.triggerSymbolSave(this.pendingSymbolId, moraKey);
          else this.triggerSave(2, moraKey);
        }
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const action = this.letterAction(e.key.toLowerCase());
        if (action) {
          e.preventDefault();
          e.stopPropagation();
          action();
          return;
        }
      }

      if (['0', '1', '2', '3', '4', '5', '6', '7', '8',
        'Delete'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
      }

      if (this.wholeSetLocked() && /^[0-6]$/.test(e.key)
        && !(e.key === '4' && this.lockedSetRoot())) return;
      if (this.accentLocked() && /^[0-35-6]$/.test(e.key)) return;

      const currentAccent = this.currentEntryState().accent;

      const keyToAccent = { '0': 0, '1': 1, '3': 3, '5': null, '6': ACCENT_UNKNOWN };

      if (keyToAccent.hasOwnProperty(e.key) && currentAccent === keyToAccent[e.key]) {
        return;
      }

      switch (e.key) {
        case '0': this.triggerSave(0); break;
        case '1': this.triggerSave(1); break;
        case '2': this.showMoraPicker(); break;
        case '3': this.triggerSave(3); break;
        case '4': this.editInflective(); break;
        case '5': this.triggerSave(null); break;
        case '6': this.triggerSave(ACCENT_UNKNOWN); break;
        case '7': if (!this.setBtn.classList.contains('ab-hidden')) this.showSetWordPicker(); break;
        case '8': if (!this.setConjBtn.classList.contains('ab-hidden')) this.generateSetConjugations(); break;
        case 'Delete': this.triggerDelete(); break;
      }
    }, true);

    document.addEventListener('click', () => {
      this.pointerOnPitchTarget = false;
    });
  }

  letterAction(letter) {
    if (letter === 's') {
      return this.symbolBtn.classList.contains('ab-hidden') ? null : () => this.showSymbolRolePicker();
    }
    if (letter === 'n') return () => this.editWordNote();

    const idx = LABELLED_BUTTON_KEYS.indexOf(letter);
    if (idx === -1) return null;
    const btn = this.labelledButtons()[idx];
    return btn ? () => btn.click() : null;
  }

  labelledButtons() {
    return [...this.uiElement.querySelectorAll('.ab-ui-inner .btn-inflective-label')]
      .filter(btn => !btn.classList.contains('ab-hidden'));
  }

  setupSettingsListener() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'local' && changes.verticalOffset) {
        VERTICAL_OFFSET = changes.verticalOffset.newValue;
      }
      if (namespace === 'local' && changes.conjugatorToggles) {
        this.conjugatorToggles = changes.conjugatorToggles.newValue || {};
      }
    });
  }

  triggerSave(val, mora) {
    this.saveCurrent(val, mora);
    this.close();
  }

  async claimTerm(word) {
    if (!this.storage.offConjugatedSet(word)) return true;
    if (!confirm(replaceOffSetQuestion(word))) return false;
    await this.storage.releaseOffSet(word);
    return true;
  }

  async saveSet(word, delimiters, parentSet, parentIdx) {
    if (!(await this.claimTerm(word))) return;
    await this.storage.saveSet(word, delimiters, parentSet, parentIdx);
  }

  async saveCurrent(val, mora) {
    const word = this.currentSelection;
    const parentSet = this.currentParentSet;
    const setIdx = this.currentSetIdx;

    if (parentSet == null || setIdx == null) {
      if (!(await this.claimTerm(word))) return;
      await this.storage.saveWord(word, val, mora);
      return;
    }

    if (this.storage.hasWord(word)) {
      await this.storage.saveSetOverride(parentSet, setIdx, val, mora);
    } else {
      if (!(await this.claimTerm(word))) return;
      await this.storage.saveWordInSet(parentSet, setIdx, word, val, mora);
    }
  }

  async triggerSymbolSave(id, mora) {
    const word = this.currentSelection;
    const claimed = this.claimTerm(this.storage.noteOwner(word));
    this.close();
    if (!(await claimed)) return;
    await this.storage.addSymbol(word, id, mora);
  }

  triggerSymbolRemove(id, idx) {
    this.storage.removeSymbol(this.currentSelection, id, idx);
    this.close();
  }

  firstSymbolIdx(id) {
    return this.storage.symbolsOf(this.currentSelection).findIndex(item => item && item.id === id);
  }

  symbolsForRole(role) {
    return this.storage.symbols.filter(sym => sym.role === role);
  }

  chooseSymbol(id) {
    const sym = this.storage.getSymbol(id);
    if (!sym) return;

    if (!this.storage.canAddSymbol(this.currentSelection, id)) {
      this.showSymbolEditPicker(id, this.firstSymbolIdx(id));
      return;
    }

    if (sym.kind === 'numeric') this.showMoraPicker(id);
    else this.triggerSymbolSave(id);
  }

  editWordNote() {
    const word = this.currentSelection;
    if (!word) return;

    noteEditor.edit(this.storage.noteOwner(word), this.storage.noteOf(word), 'Note for').then(async text => {
      if (text === null) return;
      if (!(await this.claimTerm(this.storage.noteOwner(word)))) return;
      this.storage.setWordNote(word, text);
    });
  }

  editInflective() {
    const root = this.lockedSetRoot();
    if (root) {
      this.openInflectiveEditor(root, null, null, true);
      return;
    }
    this.openInflectiveEditor(this.currentSelection, this.currentParentSet, this.currentSetIdx);
  }

  editConjugationBase(base) {
    const { entry } = this.currentEntry();
    if (!entry || !this.conjugationChain(entry).includes(base)) return;
    this.openInflectiveEditor(base, null, null, true);
  }

  conjugationChain(entry) {
    const chain = [];
    const seen = new Set([this.currentSelection]);
    let word = entry.conjugationOf;
    while (word && !seen.has(word)) {
      chain.push(word);
      seen.add(word);
      const parent = this.storage.getEntry(word);
      word = parent && parent.conjugationOf;
    }
    const base = entry.conjugationBase;
    if (base && !seen.has(base)) chain.push(base);
    return chain;
  }

  openInflectiveEditor(word, setWord, setIdx, asBase = false) {
    if (!word) return;

    const inSet = setWord != null && setIdx != null;
    const own = this.storage.getEntry(word);
    const asOverride = inSet && !!own;

    const entry = inSet ? this.currentEntry().entry : own;
    const drawn = entry && entry.accent === ACCENT_INFLECTIVE ? entry : null;
    const held = drawn && asOverride
      ? {
        ...drawn,
        odaka: !!own.odaka,
        heibanNoun: !own.odaka && !!own.heibanNoun,
        atamadakaNoun: !own.odaka && !own.heibanNoun && !!own.atamadakaNoun
      }
      : drawn;
    const compoundBase = !asOverride && !!own && own.accent === ACCENT_INFLECTIVE
      && !!own.heiban && !own.conjugationOf;
    const setVerbSlot = inSet && this.isLastSetPiece(setWord, setIdx)
      && conjugatorExactTypes(word).length > 0;
    const options = {
      lockTerm: asBase && !!own && own.accent === 'Set',
      focusReading: inSet,
      noConjugate: asOverride,
      conjugatedTerms: setVerbSlot ? [] : this.conjugatedExactTerms(),
      conjugation: !!(own && own.conjugationOf),
      frozen: !asOverride && this.storage.conjugationLocked(word),
      setEntry: asBase && !!own && own.accent === 'Set',
      setLabel: asBase && !!own && own.accent === 'Set' ? this.setPiecesNode(word, 0) : null,
      conjugationCount: !asOverride && !!own
        && (asBase || (own.accent === ACCENT_INFLECTIVE && !own.conjugationOf))
        ? this.storage.conjugationCount(word) : 0,
      baseForm: asBase && !!own && !own.conjugationBase,
      compound: compoundBase
        ? {
          exists: this.storage.hasCompoundDownsteps(word),
          mora: this.storage.compoundDownstepOf(word)
        }
        : null,
      countConjugations: (source, type) => this.plannedConjugations(source, type).count
    };

    inflectiveEditor.edit(word, held, options).then(async result => {
      if (result === null) return;
      if (result.deleteConjugations) {
        await this.deleteConjugations(result.term);
        return;
      }
      if (result.deleteEntry) {
        await this.deleteEntry(result.term);
        return;
      }
      if (result.compound) {
        await this.applyCompoundDownsteps(result);
        return;
      }
      const asPiece = inSet && result.term === word;
      if (asOverride && asPiece) {
        const nounChanged = result.nounTail && (!!result.odaka !== !!own.odaka
          || !!result.heibanNoun !== !!own.heibanNoun
          || !!result.atamadakaNoun !== !!own.atamadakaNoun);
        if (nounChanged) await this.storage.saveNounTail(word, result);
        if (!nounChanged || inflectivePitchChanged(drawn, result)) {
          await this.storage.saveSetInflectiveOverride(setWord, setIdx, result);
        }
        return;
      }
      if (!(await this.claimTerm(result.term))) return;
      if (asPiece) await this.storage.saveInflectiveInSet(setWord, setIdx, result.term, result);
      else await this.storage.saveInflective(result.term, result);
      if (result.conjugate) await this.generateConjugations(result);
    });
  }

  isLastSetPiece(setWord, setIdx) {
    const set = this.storage.getEntry(setWord);
    if (!set || set.accent !== 'Set') return false;
    const pieces = setPieces(setWord, set.delimiters);
    return pieces.length > 0 && pieces[pieces.length - 1].idx === setIdx;
  }

  conjugatedExactTerms() {
    return CONJUGATOR_VERB_TYPES
      .flatMap(t => (t.exact ? t.exact.terms : []))
      .filter(term => this.storage.conjugationCount(term) > 0);
  }

  plannedConjugations(source, type) {
    const planned = conjugatorGenerate(source, type, this.conjugatorToggles,
      this.storage.words, this.storage.conj);
    return Object.assign(planned, { count: Object.keys(planned.records).length });
  }

  async generateConjugations(result) {
    await this.togglesLoaded;
    const { records, skipped, error, count } = this.plannedConjugations(result, result.conjugate);
    if (error) return;
    await this.storage.saveConjugationRecords(result.term, result.conjugate, records);
    if (skipped.length) conjugationReport.show(result.term, count, skipped);
  }

  async deleteConjugations(base) {
    if (!this.storage.conjugationCount(base)) return;
    await this.storage.deleteConjugations(base);
  }

  async deleteEntry(word) {
    await this.storage.deleteWord(word);
  }

  confirmWordDelete(word, count) {
    return !count || confirm(deleteEntryQuestion(word, count));
  }

  async generateSetConjugations() {
    const word = this.currentSelection;
    this.close();
    const { entries, skipped, error, root } = conjugatorSetConjugations(word, this.storage.db,
      this.storage.conj);
    if (error) return;

    const count = Object.keys(entries).length;
    if (count && !confirm(generateSetConjugationsQuestion(root, count))) return;
    await this.storage.saveConjugations(entries);
    conjugationToast.show(
      `${count} conjugated ${count === 1 ? 'Set' : 'Sets'} generated for ${root}`);
    if (skipped.length) conjugationReport.show(root, count, skipped);
  }

  async applyCompoundDownsteps(result) {
    const words = count => `${count} ${count === 1 ? 'word' : 'words'}`;

    if (result.compound === 'remove') {
      const removed = await this.storage.removeCompoundDownsteps(result.term);
      conjugationToast.show(`Compound downsteps removed from ${words(removed)}`);
      return;
    }

    const { marks, missed, error } = conjugatorCompoundDownsteps(
      result, result.type, this.storage.conj);
    if (error) return;

    const added = await this.storage.setCompoundDownsteps(result.term, marks);
    conjugationToast.show(`Compound downsteps added to ${words(added)}`);
    if (missed.length) conjugationReport.show(result.term, added, missed);
  }

  editSymbolDescription(id) {
    const sym = this.storage.getSymbol(id);
    if (!sym || sym === COMPOUND_DOWNSTEP) return;

    noteEditor.edit(symbolLabel(sym), sym.description || '').then(text => {
      if (text === null) return;
      this.storage.setSymbolDescription(id, text.trim());
    });
  }

  moraIsForSymbol() {
    return this.moraPickerMode === 'symbol';
  }

  lowestNumber() {
    return this.moraIsForSymbol() ? 0 : 2;
  }
  showMoraPicker(symbolId = null) {
    this.clearModes();
    this.moraPickerActive = true;
    this.moraPickerMode = symbolId ? 'symbol' : 'accent';
    this.pendingSymbolId = symbolId;
    const inner = this.emptyInner();

    const forSymbol = this.moraIsForSymbol();

    const currentMora = forSymbol ? undefined : this.currentEntryState().mora;

    for (let i = this.lowestNumber(); i <= 9; i++) {
      if (i === currentMora) continue;

      const btn = document.createElement('button');
      btn.className = 'cat-btn btn-mora';
      btn.setAttribute('data-mora', i);
      btn.textContent = i;
      if (forSymbol) btn.dataset.symbolId = symbolId;
      inner.appendChild(btn);
    }

    const plusBtn = document.createElement('button');
    plusBtn.className = 'cat-btn btn-esc btn-mora-plus';
    plusBtn.textContent = '+';
    if (forSymbol) plusBtn.dataset.symbolId = symbolId;
    inner.appendChild(plusBtn);

    this.appendEscButton(inner);
  }

  leaveMoraPicker() {
    if (this.moraIsForSymbol()) this.showSymbolPicker(this.symbolRole);
    else this.restoreMainButtons();
  }

  showSymbolRolePicker() {
    this.clearModes();
    this.symbolRolePickerActive = true;

    const inner = this.emptyInner();

    for (const role of Object.keys(SYMBOL_ROLES)) {
      const btn = document.createElement('button');
      btn.className = 'cat-btn btn-set';
      btn.setAttribute('data-symbol-role', role);
      btn.textContent = role === 'prefix' ? 'Before' : 'After';
      inner.appendChild(btn);
    }

    this.appendEscButton(inner);
  }

  showSymbolPicker(role = this.symbolRole) {
    this.symbolRole = role;
    this.clearModes();
    this.symbolPickerActive = true;

    const inner = this.emptyInner();

    for (const sym of this.symbolsForRole(role)) {
      const spent = !this.storage.canAddSymbol(this.currentSelection, sym.id);
      const btn = document.createElement('button');
      btn.className = `cat-btn btn-symbol${spent ? ' is-attached' : ''}`;
      btn.setAttribute('data-symbol-id', sym.id);
      if (sym.description) btn.title = sym.description;
      btn.textContent = symbolLabel(sym);
      inner.appendChild(btn);
    }

    this.appendEscButton(inner);
  }

  showSymbolEditPicker(id, idx) {
    const sym = this.storage.getSymbol(id);
    if (!sym) return;

    this.clearModes();
    this.symbolEditActive = true;
    this.symbolEditId = id;
    this.symbolEditIdx = idx;
    this.symbolRole = sym.role;

    const inner = this.emptyInner();

    const label = document.createElement('button');
    label.className = 'cat-btn btn-symbol is-attached';
    label.setAttribute('data-symbol-id', id);
    label.disabled = true;
    if (sym.description) label.title = sym.description;
    label.textContent = symbolLabel(sym);
    inner.appendChild(label);

    if (sym !== COMPOUND_DOWNSTEP) {
      const describeBtn = document.createElement('button');
      describeBtn.className = 'cat-btn btn-set';
      describeBtn.id = 'btn-symbol-describe';
      describeBtn.textContent = '✎';
      inner.appendChild(describeBtn);
    }

    const delBtn = document.createElement('button');
    delBtn.className = 'cat-btn btn-del';
    delBtn.id = 'btn-symbol-delete';
    delBtn.textContent = 'Del';
    inner.appendChild(delBtn);

    this.appendEscButton(inner);
  }

  existingSetWordCount() {
    const entry = this.storage.getEntry(this.currentSelection);
    if (!entry || entry.accent !== 'Set' || !Array.isArray(entry.delimiters)) return 0;
    return entry.delimiters.length + 1;
  }

  maxSetWords() {
    return this.currentSelection.length;
  }

  setWordChoices() {
    const spent = this.existingSetWordCount();
    const highest = Math.min(this.maxSetWords(), SET_WORD_BUTTON_LIMIT);
    const choices = [];
    for (let i = MIN_SET_LENGTH; i <= highest; i++) {
      if (i === spent && spent >= this.maxSetWords()) continue;
      choices.push(i);
    }
    return choices;
  }

  noSetOptions() {
    return this.setWordChoices().length === 0
      && this.maxSetWords() <= SET_WORD_BUTTON_LIMIT;
  }

  showSetWordPicker() {
    this.setPickerActive = true;
    this.setDelimiterActive = false;
    const inner = this.emptyInner();

    for (const count of this.setWordChoices()) {
      const btn = document.createElement('button');
      btn.className = 'cat-btn btn-set';
      btn.setAttribute('data-word-count', count);
      btn.textContent = count;
      inner.appendChild(btn);
    }

    if (this.maxSetWords() > SET_WORD_BUTTON_LIMIT) {
      const plusBtn = document.createElement('button');
      plusBtn.className = 'cat-btn btn-esc btn-set-plus';
      plusBtn.textContent = '+';
      inner.appendChild(plusBtn);
    }

    this.appendEscButton(inner);
  }

  showSetDelimiterPicker() {
    this.setPickerActive = false;
    this.setDelimiterActive = true;
    this.setDelimiters = [];
    const inner = this.emptyInner();

    for (let i = 0; i < this.currentSelection.length - 1; i++) {
      const btn = document.createElement('button');
      btn.className = 'cat-btn btn-set';
      btn.setAttribute('data-char-idx', i);
      btn.textContent = this.currentSelection[i];
      inner.appendChild(btn);
    }

    this.appendEscButton(inner);
  }

  setLevel() {
    return this.currentParentSet != null ? this.currentSetDepth + 1 : 0;
  }

  nestingRefused(delimiters) {
    const total = this.setLevel()
      + this.storage.nestingBelow(this.currentSelection, delimiters);
    if (total <= SET_NEST_DEPTH) return false;

    alert(setTooDeepMessage(this.currentSelection, total));
    return true;
  }

  clearModes() {
    this.moraPickerActive = false;
    this.setPickerActive = false;
    this.setDelimiterActive = false;
    this.symbolRolePickerActive = false;
    this.symbolPickerActive = false;
    this.symbolEditActive = false;
    this.moraPickerMode = 'accent';
    this.pendingSymbolId = null;
  }

  emptyInner() {
    const inner = this.uiElement.querySelector('.ab-ui-inner');
    inner.innerHTML = '';
    return inner;
  }

  appendEscButton(inner) {
    const escBtn = document.createElement('button');
    escBtn.className = 'cat-btn btn-esc';
    escBtn.id = 'btn-close';
    escBtn.textContent = 'Esc';
    inner.appendChild(escBtn);
  }

  positionNear(rect) {
    this.uiElement.style.display = 'block';
    const uiHeight = this.uiElement.getBoundingClientRect().height;
    const below = rect.top > window.innerHeight / 2;
    const top = below ? rect.bottom + VERTICAL_OFFSET : rect.top - uiHeight - VERTICAL_OFFSET;

    this.uiElement.style.top = `${top}px`;
    this.uiElement.style.left = `${rect.left}px`;
  }

  restoreMainButtons() {
    this.clearModes();
    const inner = this.uiElement.querySelector('.ab-ui-inner');
    inner.innerHTML = MAIN_BUTTONS_HTML;
    this.delBtn = inner.querySelector('#btn-delete');
    this.setBtn = inner.querySelector('#btn-set');
    this.setConjBtn = inner.querySelector('#btn-set-conj');
    this.symbolBtn = inner.querySelector('#btn-symbols');

    const { hasEntry, accent: currentAccent } = this.currentEntryState();

    this.setConjBtn.classList.toggle('ab-hidden', this.currentParentSet != null
      || this.storage.setSplitLocked(this.currentSelection)
      || !conjugatorSetVerb(this.storage.db, this.currentSelection));

    const nestBlocked = this.currentParentSet != null && this.currentSetDepth >= SET_NEST_DEPTH;
    const tooShort = this.currentSelection.length < MIN_SET_LENGTH;
    this.setBtn.classList.toggle('ab-hidden', nestBlocked || tooShort || this.noSetOptions()
      || this.storage.setSplitLocked(this.currentSelection));

    this.symbolBtn.classList.toggle('ab-hidden', this.storage.symbols.length === 0);
    this.labelInflectiveButton(inner.querySelector('#btn-inflective'));

    if (hasEntry) {
      this.delBtn.classList.remove('ab-hidden');
      if (this.conjugationSwitchable()) this.delBtn.textContent = 'OFF';
      const buttons = inner.querySelectorAll('button[data-val]');
      buttons.forEach(btn => {
        const btnVal = parseAccentValue(btn.getAttribute('data-val'));
        if (btnVal === currentAccent && btnVal !== 2) btn.classList.add('ab-hidden');
      });
    }

    if (this.wholeSetLocked()) {
      inner.querySelectorAll('button[data-val]').forEach(btn => btn.classList.add('ab-hidden'));
      const inflectiveBtn = inner.querySelector('#btn-inflective');
      const root = this.lockedSetRoot();
      if (root) this.labelSetButton(inflectiveBtn, root);
      else inflectiveBtn.classList.add('ab-hidden');
    }

    if (this.accentLocked()) {
      inner.querySelectorAll('button[data-val]').forEach(btn => btn.classList.add('ab-hidden'));
    }
  }

  conjugationSwitchable() {
    if (this.currentEntryState().fromOverride) return false;
    return !!this.storage.shownRecord(this.currentSelection) || this.setSwitchable();
  }

  setSwitchable() {
    return this.currentParentSet == null && this.storage.switchableSet(this.currentSelection);
  }

  accentLocked() {
    return this.currentParentSet == null && this.storage.conjugationLocked(this.currentSelection);
  }

  lockedSetRoot() {
    if (!this.wholeSetLocked()) return null;
    const root = conjugatorBaseOf(this.storage.db, this.currentSelection);
    const entry = root && this.storage.getEntry(root);
    return entry && entry.accent === 'Set' ? root : null;
  }

  labelSetButton(btn, word) {
    btn.textContent = '';
    btn.classList.add('btn-inflective-label');
    btn.appendChild(this.setPiecesNode(word, 0));
  }

  setPiecesNode(word, depth) {
    const wrap = document.createElement('span');
    const entry = this.storage.getEntry(word);

    setPieces(word, entry.delimiters || []).forEach((piece, i) => {
      if (i > 0) {
        const dot = document.createElement('span');
        dot.className = 'btn-inflective-base';
        dot.textContent = '・';
        wrap.appendChild(dot);
      }

      const subEntry = this.storage.getEntry(piece.text);
      const override = (entry.overrides || [])[piece.idx];
      const overridden = !!override && override.active;
      if (!overridden && isSubsetEntry(word, piece.text, subEntry, depth)) {
        wrap.appendChild(this.setPiecesNode(piece.text, depth + 1));
        return;
      }

      const drawn = overridden ? override : subEntry;
      if (drawn && drawn.accent === ACCENT_INFLECTIVE) {
        wrap.appendChild(inflectiveTermNode(piece.text, drawn));
        return;
      }
      const plain = document.createElement('span');
      plain.className = accentClassOf(drawn ? drawn.accent : undefined);
      plain.textContent = piece.text;
      wrap.appendChild(plain);
    });
    return wrap;
  }

  wholeSetLocked() {
    return this.currentParentSet == null && this.storage.setSplitLocked(this.currentSelection);
  }

  enterSetContext(set, idx, depth) {
    const locked = set != null && this.storage.setSplitLocked(set);
    this.currentParentSet = locked ? null : set;
    this.currentSetIdx = locked ? null : idx;
    this.currentSetDepth = locked ? 0 : depth;
  }

  labelInflectiveButton(btn) {
    const term = this.currentSelection;
    const { entry } = this.currentEntry();
    if (!entry || entry.accent !== ACCENT_INFLECTIVE) return;

    const base = entry.conjugationOf;
    const reading = inflectiveReading(term, entry.reading);

    if (reading) {
      btn.textContent = '';
      btn.classList.add('btn-inflective-label');
      btn.appendChild(inflectiveMorae(reading, entry));
    }
    if (base) btn.after(...this.conjugationChain(entry).map(word => this.conjugationBaseButton(word)));
  }

  conjugationBaseButton(base) {
    const btn = document.createElement('button');
    btn.className = 'cat-btn btn-inflective';
    btn.dataset.conjBase = base;
    this.labelBaseButton(btn, base);
    return btn;
  }

  labelBaseButton(btn, base) {
    btn.textContent = '';
    btn.classList.add('btn-inflective-label');
    const baseEntry = this.storage.getEntry(base);
    if (baseEntry && baseEntry.accent === ACCENT_INFLECTIVE) {
      btn.appendChild(inflectiveTermNode(base, baseEntry));
    } else {
      const baseEl = document.createElement('span');
      baseEl.className = 'btn-inflective-base';
      baseEl.textContent = base;
      btn.appendChild(baseEl);
    }
  }

  currentEntry() {
    if (this.currentParentSet != null && this.currentSetIdx != null) {
      const parentEntry = this.storage.getEntry(this.currentParentSet);
      const override = parentEntry && parentEntry.overrides && parentEntry.overrides[this.currentSetIdx];
      if (override && override.active) return { entry: override, fromOverride: true };
    }
    return { entry: this.storage.getEntry(this.currentSelection), fromOverride: false };
  }

  currentEntryState() {
    const { entry, fromOverride } = this.currentEntry();

    if (!entry) {
      return { hasEntry: false, fromOverride: false, accent: undefined, mora: undefined };
    }
    return { hasEntry: true, fromOverride, accent: entry.accent, mora: entry.mora };
  }

  promptMoraInput() {
    if (this.moraIsForSymbol()) {
      const raw = prompt('Enter the number this symbol carries:');
      if (raw === null) return;

      const digits = raw.trim();
      if (!/^\d+$/.test(digits) || !Number.isSafeInteger(Number(digits))) {
        alert('Please enter a whole number, 0 or more.');
        return;
      }
      this.triggerSymbolSave(this.pendingSymbolId, Number(digits));
      return;
    }

    const input = prompt('Enter the mora number where the pitch drops (2–99):');
    if (input === null) return;

    const num = parseInt(input, 10);
    if (isNaN(num) || num < 2 || num > 99) {
      alert('Please enter a valid number between 2 and 99.');
      return;
    }
    this.triggerSave(2, num);
  }

  promptSetWordInput() {
    const highest = this.maxSetWords();
    const input = prompt(`Enter how many words this splits into (2–${highest}):`);
    if (input === null) return;

    const num = parseInt(input, 10);
    if (isNaN(num) || num < MIN_SET_LENGTH || num > highest) {
      alert(`Please enter a valid number between 2 and ${highest}.`);
      return;
    }
    if (num === this.existingSetWordCount() && num >= highest) {
      alert('This selection is already split into that many words, and with one '
        + 'character in each there is no other way to split it.');
      return;
    }
    this.setNumWords = num;
    this.showSetDelimiterPicker();
  }

  triggerDelete() {
    if (!this.delBtn.classList.contains('ab-hidden')) {
      if (this.currentEntryState().fromOverride) {
        this.storage.deleteSetOverride(this.currentParentSet, this.currentSetIdx);
      } else if (this.setSwitchable()) {
        this.storage.setConjugatedSetOff(this.currentSelection, true);
      } else if (this.conjugationSwitchable()) {
        const word = this.currentSelection;
        this.storage.setConjugationOff(word, this.storage.shownRecord(word).base, true);
      } else {
        const word = this.currentSelection;
        if (!this.confirmWordDelete(word, this.storage.conjugationCount(word))) return;
        this.storage.deleteWord(word);
      }
      this.close();
    }
  }

  pointerOverSubtitle() {
    const el = this.pointerTarget;
    return !!el && typeof el.closest === 'function' && !!el.closest(SUBTITLE_SELECTOR);
  }

  spanPieces(span) {
    const uid = span && span.dataset ? span.dataset.pieceUid : null;
    if (!uid) return span ? [span] : [];
    const found = document.querySelectorAll(`[data-piece-uid="${uid}"]`);
    return found.length ? Array.from(found) : [span];
  }

  canonicalPiece(span) {
    return this.spanPieces(span)[0] || span;
  }

  wordTextOf(span) {
    if (!span) return '';
    return (span.dataset && span.dataset.word) || span.textContent;
  }

  selectWordSpan(wordSpan) {
    this.clearWordHighlight();

    const pieces = this.spanPieces(wordSpan);
    this.selectedWordSpan = pieces[0];

    const range = this.rangeOverSpans(pieces);
    if (!range) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  rangeOverSpans(spans) {
    if (!spans.length) return null;
    const first = spans[0].firstChild;
    const last = spans[spans.length - 1].firstChild;
    if (!first || !last) return null;

    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(last, last.length);
    return range;
  }

  highlightWordSpan(span) {
    for (const piece of this.spanPieces(span)) {
      piece.classList.add('mora-highlight');
    }
    this.highlightedWordSpan = this.canonicalPiece(span);
  }

  clearWordHighlight() {
    if (this.highlightedWordSpan) {
      for (const piece of this.spanPieces(this.highlightedWordSpan)) {
        piece.classList.remove('mora-highlight');
      }
      this.highlightedWordSpan = null;
    }
  }

  isPlainClickOn(el) {
    return this.isVisible
      && this.selectedWordSpan === el
      && window.getSelection().isCollapsed;
  }

  selectWholeSet(bracket) {
    const uid = bracket.dataset.setGroup;
    if (!uid) return;
    const parts = Array.from(document.querySelectorAll(`[data-set-uid~="${uid}"]`));

    const spans = parts.filter(el => el.dataset.parentSet !== undefined
      && !el.classList.contains('mora-drop')
      && !el.classList.contains('symbol-mark'));
    if (!spans.length) return;

    const anchor = parts.find(el => el.classList.contains('set-bracket')) || bracket;

    if (this.isVisible && this.selectedWordSpan === anchor) {
      this.close();
      return;
    }
    this.clearWordHighlight();
    this.selectedWordSpan = anchor;

    const range = this.rangeOverSpans(spans);
    if (!range) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  setPieceFor(commonEl, startEl, endEl) {
    if (commonEl && commonEl.dataset.parentSet !== undefined) return commonEl;

    const start = startEl && startEl.closest(WORD_SPAN_SELECTOR);
    const end = endEl && endEl.closest(WORD_SPAN_SELECTOR);
    if (!start || !end) return null;
    if (start.dataset.parentSet === undefined) return null;
    if (!start.dataset.pieceUid) return null;
    if (start.dataset.pieceUid !== end.dataset.pieceUid) return null;
    return start;
  }

  ownerSlotFor(text, startEl) {
    const span = startEl && startEl.closest(WORD_SPAN_SELECTOR);
    if (!span || span.dataset.ownerChain === undefined) return null;

    let chain;
    try {
      chain = JSON.parse(span.dataset.ownerChain);
    } catch (err) {
      return null;
    }
    if (!Array.isArray(chain)) return null;

    let group = span.dataset.parentSet;
    for (let k = 0; k < chain.length; k++) {
      const [set, idx] = chain[k];
      if (text === group) {
        return { set, idx: parseInt(idx, 10), depth: Math.max(spanSetDepth(span) - 1 - k, 0) };
      }
      group = set;
    }
    return null;
  }

  wordBesideMarker(marker) {
    const node = this.anchorBesideMarker(marker);
    return node && node.matches(WORD_SPAN_SELECTOR) ? node : null;
  }

  anchorBesideMarker(marker) {
    const forward = marker.classList.contains('affix-before');
    const step = forward ? 'nextElementSibling' : 'previousElementSibling';

    for (let node = marker[step]; node; node = node[step]) {
      if (node.classList.contains('mora-drop') || node.classList.contains('symbol-mark')) continue;
      return node;
    }
    return null;
  }

  wordFromMarker(el) {
    if (!el || !el.classList) return el;
    if (el.classList.contains('symbol-mark') || el.classList.contains('mora-drop')) {
      return this.wordBesideMarker(el) || el;
    }
    return el;
  }

  editorOpen() {
    return noteEditor.isOpen || inflectiveEditor.isOpen || conjugationReport.isOpen;
  }

  isYomitanPopupFocused() {
    const el = document.activeElement;
    return !!el && el.tagName === 'IFRAME' && el.classList.contains('yomitan-popup');
  }

  queueSelectionCheck() {
    if (this.selectionTimer) clearTimeout(this.selectionTimer);
    this.selectionTimer = setTimeout(() => {
      this.selectionTimer = null;
      this.handleSelection();
    }, SELECTION_SETTLE_MS);
  }

  handleSelection() {
    if (this.editorOpen()) return;
    const sel = window.getSelection();
    if (sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);

    const startNode = range.startContainer;
    const startEl = this.wordFromMarker(startNode.nodeType === 1 ? startNode : startNode.parentElement);
    const endNode = range.endContainer;
    const endEl = this.wordFromMarker(endNode.nodeType === 1 ? endNode : endNode.parentElement);
    const commonNode = range.commonAncestorContainer;
    const commonEl = this.wordFromMarker(commonNode.nodeType === 1 ? commonNode : commonNode.parentElement);

    if (sel.isCollapsed && this.pointerOnPitchTarget) return;
    if (startEl && startEl.closest && startEl.closest(OWN_UI_SELECTOR)) return;

    if (!startEl || !commonEl || !startEl.closest(SUBTITLE_SELECTOR)) {
      if (this.isVisible && !this.isYomitanPopupFocused()) {
        this.isVisible = false;
        this.uiElement.style.display = 'none';
      }
      return;
    }

    const text = sel.toString().trim();
    if (!text || /[\r\n]/.test(text)) {
      if (this.isVisible && !this.isYomitanPopupFocused()) this.close();
      return;
    }

    this.currentSelection = text;

    const startWordSpan = startEl.closest(WORD_SPAN_SELECTOR);
    if (startWordSpan) {
      this.selectedWordSpan = this.canonicalPiece(startWordSpan);
    } else if (this.selectedWordSpan && !this.selectedWordSpan.classList.contains('set-bracket')) {
      this.selectedWordSpan = null;
    }

    const subWord = this.setPieceFor(commonEl, startEl, endEl);
    const owner = this.ownerSlotFor(text, startEl);

    if (subWord && text !== subWord.dataset.parentSet) {
      this.enterSetContext(subWord.dataset.parentSet,
        parseInt(subWord.dataset.setIdx, 10), spanSetDepth(subWord));
    } else if (owner) {
      this.enterSetContext(owner.set, owner.idx, owner.depth);
    } else {
      this.enterSetContext(null, null, 0);
    }

    this.isVisible = true;

    this.restoreMainButtons();

    this.positionNear(range.getBoundingClientRect());
  }

  keepOpenThrough(refresh) {
    const sel = window.getSelection();
    const held = this.isVisible ? sel.toString() : '';

    refresh();

    if (!this.isVisible) return;
    if (held && sel.toString() !== held) {
      sel.removeAllRanges();
      this.selectedWordSpan = null;
    }
    if (!this.inStage()) this.restoreMainButtons();
  }

  stepBack() {
    if (this.setDelimiterActive) this.showSetWordPicker();
    else if (this.setPickerActive || this.symbolRolePickerActive) this.restoreMainButtons();
    else if (this.symbolPickerActive) this.showSymbolRolePicker();
    else if (this.symbolEditActive) this.showSymbolPicker(this.symbolRole);
    else if (this.moraPickerActive) this.leaveMoraPicker();
    else this.close();
  }

  inStage() {
    return this.moraPickerActive || this.setPickerActive || this.setDelimiterActive
      || this.symbolRolePickerActive || this.symbolPickerActive || this.symbolEditActive;
  }

  close() {
    this.isVisible = false;
    this.clearModes();
    this.symbolEditId = null;
    this.symbolEditIdx = null;
    this.currentSetDepth = 0;
    this.selectedWordSpan = null;
    this.uiElement.style.display = 'none';
    this.clearWordHighlight();
    window.getSelection().removeAllRanges();
  }
}
