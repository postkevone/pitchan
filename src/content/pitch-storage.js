// ===========================================================================
// pitch-storage.js
// ===========================================================================
//
// The database as this page sees it: loaded once into memory, read
// synchronously by the scanner, written back a shard at a time, and kept in
// step with edits made anywhere else.

class PitchStorage {

  constructor(onUpdateCallback) {
    this.words = {};
    this.conj = {};
    this.conjugatorToggles = {};
    this.viewCache = new Map();
    this.db = lazyPitchView(this.words, this.conj, this.viewCache);
    this.onUpdate = onUpdateCallback;

    this.counts = {};
    this.pendingCounts = new Map();
    this.countFlushTimer = null;

    this.sentences = {};
    this.pendingSentenceWords = new Set();

    this.pendingSelfWrites = [];

    this.childrenByParent = null;

    this.maxLenByFirstChar = new Map();

    this.symbols = [];

    this.ready = this.init();
  }

  async init() {
    const [data, words, verbs, sentenceStore] = await Promise.all([
      chrome.storage.local.get(["pitchCounts", "pitchSymbols", "conjugatorToggles"]),
      loadPitchDB(),
      loadPitchVerbs(),
      loadPitchSentences()
    ]);

    this.words = words;
    this.conjugatorToggles = data.conjugatorToggles || {};
    this.conj = createConjugationStore(words, this.conjugatorToggles, verbs);
    this.db = lazyPitchView(words, this.conj, this.viewCache);
    this.counts = data.pitchCounts || {};
    this.sentences = sentenceStore;
    this.symbols = (data.pitchSymbols && Array.isArray(data.pitchSymbols.list))
      ? data.pitchSymbols.list : [];
    this.recalcMaxWordLen();

    if (this.pruneUnknownSymbols()) await this.sync();

    this.onUpdate();

    const flushNow = () => this.flushCounts();
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushNow();
    });

    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace !== 'local') return;

      if (changes.pitchCounts) {
        this.counts = changes.pitchCounts.newValue || {};
      }

      for (const key of Object.keys(changes)) {
        if (!isPitchSentKey(key)) continue;
        const oldShard = changes[key].oldValue || {};
        const newShard = changes[key].newValue || {};
        for (const word in oldShard) {
          if (!newShard[word]) delete this.sentences[word];
        }
        Object.assign(this.sentences, newShard);
      }

      if (changes.conjugatorToggles) {
        this.conjugatorToggles = changes.conjugatorToggles.newValue || {};
        setConjugationToggles(this.conj, this.conjugatorToggles);
      }

      const symbolsChanged = !!changes.pitchSymbols;
      if (symbolsChanged) {
        const config = changes.pitchSymbols.newValue;
        this.symbols = config && Array.isArray(config.list) ? config.list : [];
      }

      const shardKeys = Object.keys(changes).filter(isPitchShardKey);
      const verbKeys = Object.keys(changes).filter(isPitchVerbKey);
      if (shardKeys.length === 0 && verbKeys.length === 0) {
        if (symbolsChanged) this.onUpdate();
        return;
      }

      if (this.pendingSelfWrites.length) {
        const { words } = this.pendingSelfWrites.shift();
        if (words !== null && words.size === 0 && !symbolsChanged) return;
        if (words === null) this.recalcMaxWordLen();
        if (words === null || symbolsChanged) this.onUpdate();
        else this.onUpdate(this.withDescendants(words));
        return;
      }

      const changedWords = new Set();
      const touched = new Set();
      if (shardKeys.length) this.childrenByParent = null;
      for (const key of shardKeys) {
        const oldShard = changes[key].oldValue || {};
        const newShard = changes[key].newValue || {};

        for (const word in newShard) {
          this.words[word] = newShard[word];
          touched.add(word);
          if (!entriesEqual(oldShard[word], newShard[word])) changedWords.add(word);
        }
        for (const word in oldShard) {
          if (newShard[word]) continue;
          delete this.words[word];
          touched.add(word);
          changedWords.add(word);
        }
      }

      for (const key of verbKeys) {
        const base = pitchVerbBase(key);
        const changed = mergeVerbChange(this.conj, base, changes[key].oldValue, changes[key].newValue);
        for (const term of changed) {
          touched.add(term);
          changedWords.add(term);
        }
        this.noteReach(conjugationReach(this.conj, [base]));
      }

      this.forgetViewEntries(touched);
      this.noteWordLengths(touched);

      if (symbolsChanged) this.onUpdate();
      else if (changedWords.size > 0) this.onUpdate(this.withDescendants(changedWords));
    });
  }

  withDescendants(words) {
    const found = new Set(words);
    for (const word of this.wordDescendants(words)) found.add(word);

    const starts = new Map();
    for (const word of words) {
      for (const term of conjugationTermsOf(this.conj, word) || []) found.add(term);
      for (const base in this.conj[word] || {}) {
        if (!starts.has(base)) starts.set(base, []);
        starts.get(base).push(word);
      }
    }

    for (const [base, queue] of starts) {
      const below = new Map();
      for (const term of conjugationTermsOf(this.conj, base) || []) {
        const parent = this.conj[term][base].conjugationOf;
        if (!below.has(parent)) below.set(parent, []);
        below.get(parent).push(term);
      }
      while (queue.length) {
        for (const child of below.get(queue.pop()) || []) {
          if (found.has(child)) continue;
          found.add(child);
          queue.push(child);
        }
      }
    }
    return found;
  }

  wordChildren() {
    if (this.childrenByParent) return this.childrenByParent;
    const byParent = new Map();
    for (const word in this.words) {
      const parent = this.words[word].conjugationOf;
      if (!parent || parent === word) continue;
      if (!byParent.has(parent)) byParent.set(parent, []);
      byParent.get(parent).push(word);
    }
    this.childrenByParent = byParent;
    return byParent;
  }

  wordDescendants(bases) {
    const byParent = this.wordChildren();
    const seen = new Set(bases);
    const found = [];
    const queue = [...seen].filter(word => byParent.has(word));
    while (queue.length) {
      for (const child of byParent.get(queue.pop()) || []) {
        if (seen.has(child)) continue;
        seen.add(child);
        found.push(child);
        queue.push(child);
      }
    }
    return found;
  }

  forgetViewEntries(terms) {
    for (const term of terms) this.viewCache.delete(term);
  }

  recalcMaxWordLen() {
    const byFirst = new Map();
    for (const word in this.words) {
      const seen = byFirst.get(word[0]);
      if (seen === undefined || word.length > seen) byFirst.set(word[0], word.length);
    }
    this.maxLenByFirstChar = byFirst;
    this.noteReach(conjugationReach(this.conj));
  }

  noteReach(reach) {
    const byFirst = this.maxLenByFirstChar;
    for (const [first, length] of reach) {
      if ((byFirst.get(first) || 0) < length) byFirst.set(first, length);
    }
  }

  noteWordLengths(words) {
    const byFirst = this.maxLenByFirstChar;
    for (const word of words) {
      if (!word || !this.db[word]) continue;
      const seen = byFirst.get(word[0]);
      if (seen === undefined || word.length > seen) byFirst.set(word[0], word.length);
    }
  }

  matchReachFrom(char) {
    return this.maxLenByFirstChar.get(char) || 0;
  }

  async saveWord(word, accentType, mora) {
    if (!this.applyWord(word, accentType, mora)) return;
    await this.sync(word);
  }

  applyWord(word, accentType, mora) {
    if (!word || this.setSplitLocked(word) || this.conjugationLocked(word)) return false;

    const existing = this.words[word];
    const entry = {
      accent: accentType,
      date: existing ? existing.date : Date.now(),
      modified: Date.now()
    };

    if (accentType === 2 && mora != null) {
      entry.mora = mora;
    }

    this.carryPreserved(existing, entry);
    this.words[word] = entry;
    return true;
  }

  async saveInflective(word, result) {
    const shown = this.shownRecord(word);
    if (shown) {
      if (this.applyNoun(word, result)) await this.syncConj(word, shown.base);
      return;
    }
    if (!this.applyInflective(word, result)) return;
    await this.sync(word);
  }

  shownRecord(word) {
    const entry = this.db[word];
    if (!entry || !entry.conjugationBase || this.words[word]) return null;
    const record = this.conj[word] && this.conj[word][entry.conjugationBase];
    return record ? { base: entry.conjugationBase, record } : null;
  }

  applyNoun(word, result) {
    const shown = this.shownRecord(word);
    if (!shown) return false;
    const record = shown.record;
    if (result.odaka) record.override = { odaka: true };
    else if (result.heibanNoun) record.override = { heibanNoun: true };
    else if (result.atamadakaNoun) record.override = { atamadakaNoun: true };
    else delete record.override;
    record.modified = Date.now();
    return true;
  }

  applyInflective(word, result) {
    if (!word || this.setSplitLocked(word)) return false;

    const existing = this.words[word];
    const entry = {
      accent: ACCENT_INFLECTIVE,
      date: existing ? existing.date : Date.now(),
      modified: Date.now(),
      ...inflectiveFields(result)
    };

    this.carryPreserved(existing, entry);
    this.words[word] = entry;
    return true;
  }

  async saveConjugations(entries) {
    const terms = Object.keys(entries);
    if (!terms.length) return;
    Object.assign(this.words, entries);
    await this.sync(...terms);
    this.onUpdate();
  }

  async saveConjugationRecords(base, type, records) {
    const terms = Object.keys(records);
    for (const term of terms) addConjugationRecord(this.conj, term, base, records[term]);

    const entry = this.words[base];
    const words = [];
    if (entry && entry.conjugates !== type) {
      entry.conjugates = type;
      words.push(base);
    }
    if (!terms.length && !words.length) return;
    await this.write(words, terms, [base]);
    this.onUpdate();
  }

  async setConjugationOff(term, base, off) {
    const record = this.conj[term] && this.conj[term][base];
    if (!record || !!record.off === off) return false;
    if (!off && this.words[term]) return false;

    if (off) record.off = true;
    else delete record.off;
    record.modified = Date.now();
    await this.syncConj(term, base);
    return true;
  }

  offConjugatedSet(word) {
    const entry = this.words[word];
    return !!entry && entry.accent === 'Set' && !!entry.conjugationOf && !!entry.off;
  }

  switchableSet(word) {
    const entry = this.db[word];
    return !!entry && entry.accent === 'Set' && !!entry.conjugationOf && !entry.off;
  }

  async setConjugatedSetOff(word, off) {
    const entry = this.words[word];
    if (!entry || entry.accent !== 'Set' || !entry.conjugationOf || !!entry.off === off) return false;

    if (off) entry.off = true;
    else delete entry.off;
    entry.modified = Date.now();
    await this.sync(word);
    return true;
  }

  async releaseOffSet(word) {
    if (!this.offConjugatedSet(word)) return;
    const parent = this.words[word].conjugationOf;
    const stamp = Date.now();
    const children = (this.wordChildren().get(word) || []).slice();
    for (const child of children) {
      this.words[child].conjugationOf = parent;
      this.words[child].modified = stamp;
    }
    delete this.words[word];
    await this.sync(word, ...children);
  }

  conjugationFamily(base) {
    return {
      sets: this.wordDescendants([base]),
      records: conjugationRecordsOf(this.conj, base)
    };
  }

  conjugationCount(base) {
    const family = this.conjugationFamily(base);
    return family.sets.length + family.records.length;
  }


  pruneUnknownSymbols() {
    const known = new Set(withBuiltinSymbols(this.symbols).map(sym => sym.id));
    let removed = false;

    for (const word in this.words) {
      const entry = this.words[word];
      if (!Array.isArray(entry.symbols)) continue;

      const kept = entry.symbols.filter(item => item && known.has(item.id));
      if (kept.length === entry.symbols.length) continue;

      if (kept.length) entry.symbols = kept;
      else delete entry.symbols;
      removed = true;
    }
    return removed;
  }

  getSymbol(id) {
    return withBuiltinSymbols(this.symbols).find(sym => sym.id === id);
  }

  symbolsOf(word) {
    return sharedSymbols(this.db, word, this.getEntry(word));
  }

  noteOf(word) {
    return sharedNote(this.db, word, this.getEntry(word));
  }

  noteOwner(word) {
    return sharedOwner(this.db, word, this.getEntry(word));
  }

  hasSymbol(word, id) {
    return this.symbolsOf(word).some(item => item && item.id === id);
  }

  canAddSymbol(word, id) {
    const sym = this.getSymbol(id);
    if (!sym) return false;
    if (sym.kind === 'numeric') return true;
    return !this.hasSymbol(word, id);
  }

  carryPreserved(from, to) {
    if (!from) return to;
    for (const field of PRESERVED_ENTRY_FIELDS) {
      if (from[field] !== undefined) to[field] = from[field];
    }
    return to;
  }

  async addSymbol(word, id, mora) {
    if (!word) return;
    const sym = this.getSymbol(id);
    if (!sym) return;
    if (!this.canAddSymbol(word, id)) return;

    const item = { id: id };
    if (sym.kind === 'numeric' && mora != null) item.mora = mora;

    const shown = sym === COMPOUND_DOWNSTEP ? this.shownRecord(word) : null;
    if (shown) {
      shown.record.symbols = shown.record.symbols || [];
      shown.record.symbols.push(item);
      shown.record.modified = Date.now();
      await this.syncConj(word, shown.base);
      return;
    }

    const target = sym === COMPOUND_DOWNSTEP ? word : this.noteOwner(word);
    if (!this.words[target]) {
      this.words[target] = { accent: null, date: Date.now() };
    }
    const entry = this.words[target];

    entry.symbols = entry.symbols || [];
    entry.symbols.push(item);

    entry.modified = Date.now();
    await this.sync(target);
  }

  async removeSymbol(word, id, idx) {
    const held = this.symbolsOf(word)[idx];
    if (!held || held.id !== id) return;

    const shown = isOwnSymbol(held) ? this.shownRecord(word) : null;
    const target = isOwnSymbol(held) ? word : this.noteOwner(word);
    const entry = shown ? shown.record : this.words[target];
    if (!entry || !Array.isArray(entry.symbols)) return;

    const kept = entry.symbols.filter(item => item !== held);

    if (kept.length) entry.symbols = kept;
    else delete entry.symbols;

    entry.modified = Date.now();
    if (shown) await this.syncConj(word, shown.base);
    else await this.sync(target);
  }

  compoundDownstepOf(word) {
    const entry = this.db[word];
    const held = entry && Array.isArray(entry.symbols)
      ? entry.symbols.find(item => item && item.id === COMPOUND_DOWNSTEP.id)
      : null;
    return held && held.mora != null ? held.mora : null;
  }

  hasCompoundDownsteps(base) {
    const holds = entry => !!entry && Array.isArray(entry.symbols)
      && entry.symbols.some(item => item && item.id === COMPOUND_DOWNSTEP.id);
    return holds(this.words[base])
      || conjugationRecordsOf(this.conj, base).some(({ record }) => holds(record));
  }

  stripCompoundDownstep(entry) {
    if (!entry || !Array.isArray(entry.symbols)) return false;

    const kept = entry.symbols.filter(item => !item || item.id !== COMPOUND_DOWNSTEP.id);
    if (kept.length === entry.symbols.length) return false;

    if (kept.length) entry.symbols = kept;
    else delete entry.symbols;
    return true;
  }

  async setCompoundDownsteps(base, marks) {
    const words = [];
    const terms = [];
    const mark = (entry, mora) => {
      this.stripCompoundDownstep(entry);
      entry.symbols = entry.symbols || [];
      entry.symbols.push({ id: COMPOUND_DOWNSTEP.id, mora });
      entry.modified = Date.now();
    };

    for (const term of Object.keys(marks)) {
      if (term === base) {
        if (!this.words[base]) continue;
        mark(this.words[base], marks[term]);
        words.push(base);
        continue;
      }
      const record = this.conj[term] && this.conj[term][base];
      if (!record) continue;
      mark(record, marks[term]);
      terms.push(term);
    }

    if (words.length || terms.length) await this.write(words, terms, [base]);
    return words.length + terms.length;
  }

  async removeCompoundDownsteps(base) {
    const now = Date.now();
    const words = this.stripCompoundDownstep(this.words[base]) ? [base] : [];
    const terms = conjugationRecordsOf(this.conj, base)
      .filter(({ record }) => this.stripCompoundDownstep(record))
      .map(({ term, record }) => {
        record.modified = now;
        return term;
      });
    if (words.length) this.words[base].modified = now;

    if (words.length || terms.length) await this.write(words, terms, [base]);
    return words.length + terms.length;
  }

  async setWordNote(word, note) {
    if (!word) return;

    const target = this.noteOwner(word);
    const text = (note || '').trim();
    if (!this.words[target]) {
      if (!text) return;
      this.words[target] = { accent: ACCENT_UNKNOWN, date: Date.now() };
    }
    const entry = this.words[target];

    if (text) entry.note = text;
    else delete entry.note;

    entry.modified = Date.now();
    await this.sync(target);
  }

  async setSymbolDescription(id, description) {
    const sym = this.getSymbol(id);
    if (!sym) return;
    sym.description = description;

    const data = await chrome.storage.local.get('pitchSymbols');
    const config = data.pitchSymbols;
    if (!config || !Array.isArray(config.list)) return;

    const stored = config.list.find(s => s.id === id);
    if (!stored) return;
    stored.description = description;

    await chrome.storage.local.set({ pitchSymbols: config });
  }

  getCount(word) {
    return this.counts[word] || 0;
  }

  incrementCounts(wordsArray) {
    if (!wordsArray || wordsArray.length === 0) return;

    for (const word of wordsArray) {
      if (!this.db[word]) continue;
      this.pendingCounts.set(word, (this.pendingCounts.get(word) || 0) + 1);
    }

    if (this.pendingCounts.size === 0) return;
    this.armFlush();
  }

  recordSentences(spans, text) {
    const added = [];
    const changed = new Set();
    if (!spans || spans.length === 0 || !text) return { added, changed };

    const tried = new Set();
    for (const { word, start, end } of spans) {
      if (!this.db[word]) continue;

      const line = sentenceExcerpt(text, start, end);
      if (!line || sentenceIsBare(line, word)) continue;

      const key = `${word}${SENTENCE_BREAK}${line}`;
      if (tried.has(key)) continue;
      tried.add(key);

      const merged = this.rememberSentence(word, line);
      if (!merged) continue;

      changed.add(word);
      this.pendingSentenceWords.add(word);
      if (merged.added) added.push(word);
    }

    if (changed.size) this.armFlush();
    return { added, changed };
  }

  rememberSentence(word, line) {
    const record = this.sentences[word];
    if (record && record.auto === false) return null;

    const merged = mergeSentence((record && record.list) || [], line,
      sentenceDates(record), Date.now());
    if (!merged) return null;

    const held = record || (this.sentences[word] = {});
    held.list = merged.list;
    held.dates = merged.dates;
    return merged;
  }

  armFlush() {
    if (this.countFlushTimer) return;
    this.countFlushTimer = setTimeout(() => this.flushCounts(), COUNT_FLUSH_MS);
  }

  flushCounts() {
    if (this.countFlushTimer) {
      clearTimeout(this.countFlushTimer);
      this.countFlushTimer = null;
    }
    if (this.pendingCounts.size === 0 && this.pendingSentenceWords.size === 0) return;

    const items = {};

    if (this.pendingCounts.size > 0) {
      for (const [word, added] of this.pendingCounts) {
        this.counts[word] = this.getCount(word) + added;
      }
      this.pendingCounts.clear();
      items.pitchCounts = this.counts;
    }

    if (this.pendingSentenceWords.size > 0) {
      Object.assign(items,
        pitchSentShardsFor(this.sentences, this.pendingSentenceWords));
      this.pendingSentenceWords.clear();
    }

    chrome.storage.local.set(items);
  }

  async deleteWord(word) {
    if (!word || !this.words[word]) return;
    const family = this.conjugationFamily(word);
    await this.removeWords([word, ...family.sets], family.records.map(item => item.term), word);
  }

  async deleteConjugations(base) {
    const entry = this.words[base];
    if (!base || !entry) return 0;
    const family = this.conjugationFamily(base);
    const terms = family.records.map(item => item.term);
    const kept = [];
    if (entry.conjugates) {
      delete entry.conjugates;
      entry.modified = Date.now();
      kept.push(base);
    }
    if (family.sets.length || terms.length || kept.length) {
      await this.removeWords(family.sets, terms, base, kept);
    }
    return family.sets.length + terms.length;
  }

  async removeWords(words, terms = [], base = null, kept = []) {
    for (const w of words) delete this.words[w];
    for (const t of terms) removeConjugationRecord(this.conj, t, base);

    const gone = [...new Set([...words, ...terms])].filter(w => !this.words[w] && !this.conj[w]);
    const counted = gone.filter(w => w in this.counts);
    const withSentences = gone.filter(w => this.sentences[w]);
    for (const w of gone) {
      delete this.counts[w];
      this.pendingCounts.delete(w);

      delete this.sentences[w];
      this.pendingSentenceWords.delete(w);
    }

    const patch = withSentences.length ? pitchSentShardsFor(this.sentences, withSentences) : {};
    if (counted.length) patch.pitchCounts = this.counts;
    if (Object.keys(patch).length) await chrome.storage.local.set(patch);
    await this.write([...words, ...kept], terms, base ? [base] : []);
  }

  setSplitLocked(word) {
    const entry = this.db[word];
    if (!entry || entry.accent !== 'Set') return false;
    if (entry.conjugationOf) return true;
    if (this.wordChildren().has(word)) return true;
    for (const base in this.conj[word] || {}) {
      for (const term of conjugationTermsOf(this.conj, base) || []) {
        if (term !== word && this.conj[term][base].conjugationOf === word) return true;
      }
    }
    return false;
  }

  conjugationLocked(word) {
    const entry = this.db[word];
    if (!entry || entry.accent !== ACCENT_INFLECTIVE) return false;
    return !!entry.conjugationOf || !!entry.conjugates;
  }

  async saveSet(word, delimiters, parentSet = null, parentIdx = null) {
    if (!word || this.setSplitLocked(word)) return;
    const existing = this.words[word];

    const sameSplit = existing
      && existing.accent === 'Set'
      && JSON.stringify(existing.delimiters) === JSON.stringify(delimiters);

    const entry = {
      accent: 'Set',
      date: existing ? existing.date : Date.now(),
      modified: Date.now(),
      delimiters: delimiters,
      overrides: (sameSplit && Array.isArray(existing.overrides)) ? existing.overrides : []
    };
    this.carryPreserved(existing, entry);
    this.words[word] = entry;

    if (this.dropOverride(parentSet, parentIdx)) {
      await this.sync(word, parentSet);
      return;
    }
    await this.sync(word);
  }

  nestingBelow(word, delimiters) {
    let deepest = 0;

    for (const piece of setPieces(word, delimiters)) {
      if (piece.text === word) continue;
      const entry = this.db[piece.text];
      if (!entry || entry.accent !== 'Set') continue;

      const below = 1 + this.nestingBelow(piece.text, entry.delimiters);
      if (below > deepest) deepest = below;
    }
    return deepest;
  }

  dropOverride(setWord, idx) {
    if (setWord == null || idx == null || this.setSplitLocked(setWord)) return false;
    const parent = this.words[setWord];
    if (!parent || parent.accent !== 'Set') return false;

    const override = parent.overrides && parent.overrides[idx];
    if (!override || !override.active) return false;

    override.active = false;
    parent.modified = Date.now();
    return true;
  }

  async saveSetOverride(setWord, idx, val, mora) {
    const fields = { accent: val };
    if (val === 2 && mora != null) fields.mora = mora;
    await this.writeSetOverride(setWord, idx, fields);
  }

  async saveSetInflectiveOverride(setWord, idx, result) {
    const pitch = { ...result, odaka: false, heibanNoun: false, atamadakaNoun: false };
    await this.writeSetOverride(setWord, idx,
      { accent: ACCENT_INFLECTIVE, ...inflectiveFields(pitch) });
  }

  async saveNounTail(word, result) {
    const own = this.getEntry(word);
    if (!own || own.accent !== ACCENT_INFLECTIVE) return;
    await this.saveInflective(word, {
      mora: own.mora,
      heiban: !!own.heiban,
      reading: own.reading || '',
      odaka: !!result.odaka,
      heibanNoun: !result.odaka && !!result.heibanNoun,
      atamadakaNoun: !result.odaka && !result.heibanNoun && !!result.atamadakaNoun
    });
  }

  async writeSetOverride(setWord, idx, fields) {
    const parent = this.words[setWord];
    if (!parent || parent.accent !== 'Set' || this.setSplitLocked(setWord)) return;

    parent.overrides = parent.overrides || [];
    parent.overrides[idx] = { active: true, ...fields };
    parent.modified = Date.now();
    await this.sync(setWord);
  }

  async saveWordInSet(setWord, idx, word, val, mora) {
    const parent = this.words[setWord];
    if (parent && parent.accent === 'Set' && !this.setSplitLocked(setWord)) {
      parent.overrides = parent.overrides || [];
      if (!parent.overrides[idx]) parent.overrides[idx] = {};
      parent.overrides[idx].active = false;
      parent.modified = Date.now();
    }
    if (!this.applyWord(word, val, mora)) return;
    await this.sync(setWord, word);
  }

  async saveInflectiveInSet(setWord, idx, word, result) {
    this.dropOverride(setWord, idx);
    const shown = this.shownRecord(word);
    if (shown) {
      this.applyNoun(word, result);
      await this.write([setWord], [word], [shown.base]);
      return;
    }
    if (!this.applyInflective(word, result)) return;
    await this.sync(setWord, word);
  }

  async deleteSetOverride(setWord, idx) {
    const parent = this.words[setWord];
    if (!parent || parent.accent !== 'Set' || this.setSplitLocked(setWord)) return;
    if (parent.overrides && parent.overrides[idx]) {
      parent.overrides[idx].active = false;
      parent.modified = Date.now();
    }
    await this.sync(setWord);
  }

  async sync(...changedWords) {
    await this.write(changedWords.length ? changedWords : null, []);
  }

  async syncConj(term, base) {
    await this.write([], [term], [base]);
  }

  claimTerms(words) {
    const stamp = Date.now();
    return words
      .filter(word => this.words[word] && claimConjugationTerm(this.conj, word, stamp))
      .flatMap(word => Object.keys(this.conj[word]).map(base => ({ term: word, base })));
  }

  async write(words, terms, bases = []) {
    const all = words === null;
    if (all || words.length) this.childrenByParent = null;
    const claimed = all ? [] : this.claimTerms(words);
    const conjTerms = [...new Set([...terms, ...claimed.map(item => item.term)])];
    const touched = all ? null : new Set([...words, ...conjTerms]);

    if (all) {
      this.viewCache.clear();
      this.recalcMaxWordLen();
    } else {
      this.forgetViewEntries(touched);
      this.noteWordLengths(touched);
    }

    const patch = all ? pitchAllShards(this.words)
      : (words.length ? pitchShardsFor(this.words, words) : {});
    const verbs = pitchVerbWrites(this.conj, [...bases, ...claimed.map(item => item.base)],
      this.words, this.conjugatorToggles);
    Object.assign(patch, verbs.patch);

    if (!verbs.remove.length) {
      await this.commit(() => chrome.storage.local.set(patch), touched);
      return;
    }
    if (Object.keys(patch).length) await this.commit(() => chrome.storage.local.set(patch), new Set());
    await this.commit(() => chrome.storage.local.remove(verbs.remove), touched);
  }

  async commit(run, words) {
    const mine = { words };
    this.pendingSelfWrites.push(mine);
    await run();

    setTimeout(() => {
      const at = this.pendingSelfWrites.indexOf(mine);
      if (at === -1) return;
      this.pendingSelfWrites.splice(at, 1);
      if (words === null) this.onUpdate();
      else if (words.size) this.onUpdate(this.withDescendants(words));
    }, 0);
  }

  getEntry(word) {
    const entry = this.db[word];
    return entry && entry.off ? undefined : entry;
  }

  hasWord(word) {
    return !!this.getEntry(word);
  }
}
