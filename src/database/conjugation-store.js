const PITCH_VERB_PREFIX = 'pitchForms_';

const PITCH_RETIRED_VERB_PREFIXES = ['pitchVerb_', 'pitchConj_'];

function pitchVerbKey(base) {
  return PITCH_VERB_PREFIX + base;
}

function isPitchVerbKey(key) {
  return key.startsWith(PITCH_VERB_PREFIX);
}

function pitchVerbBase(key) {
  return key.slice(PITCH_VERB_PREFIX.length);
}

function isRetiredVerbKey(key) {
  return PITCH_RETIRED_VERB_PREFIXES.some(prefix => key.startsWith(prefix));
}

async function loadPitchVerbs() {
  const keys = (await chrome.storage.local.getKeys()).filter(isPitchVerbKey);
  const stored = keys.length ? await chrome.storage.local.get(keys) : {};
  const verbs = new Map();
  for (const key of keys) {
    const info = readVerb(stored[key]);
    if (info) verbs.set(pitchVerbBase(key), info);
  }
  return verbs;
}

function readVerb(text) {
  if (typeof text !== 'string') return null;
  const value = JSON.parse(text);
  return value && typeof value === 'object' && typeof value.p === 'string' ? value : null;
}

function readVerbPatch(patch) {
  const verbs = new Map();
  for (const key in patch) {
    const info = readVerb(patch[key]);
    if (info) verbs.set(pitchVerbBase(key), info);
  }
  return verbs;
}

function mostFrequent(values) {
  const tally = new Map();
  let best;
  let bestCount = 0;
  for (const value of values) {
    const count = (tally.get(value) || 0) + 1;
    tally.set(value, count);
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

function commonPrefix(terms) {
  let prefix = terms.length ? terms[0] : '';
  for (const term of terms) {
    let i = 0;
    while (i < prefix.length && i < term.length && prefix[i] === term[i]) i++;
    if (i < prefix.length) prefix = prefix.slice(0, i);
    if (!prefix) break;
  }
  return prefix;
}

function sameRecord(a, b) {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every(key => a[key] === b[key]
    || (typeof a[key] === 'object' && a[key] !== null && JSON.stringify(a[key]) === JSON.stringify(b[key])));
}

function verbBaseline(base, words, toggles, date, modified) {
  const records = {};
  const entry = words[base];
  if (!entry || entry.accent !== ACCENT_INFLECTIVE || !entry.conjugates || entry.conjugationOf) return records;

  const source = { term: base, reading: entry.reading || '', mora: entry.mora, heiban: !!entry.heiban };
  const plan = conjugatorPlan(source, entry.conjugates, toggles || {});
  if (plan.error) return records;

  for (const form of plan.forms) {
    const record = conjugatorRecord(form, plan.base, 0);
    if (date === undefined) delete record.date;
    else record.date = date;
    if (modified === undefined) delete record.modified;
    else record.modified = modified;
    records[form.term] = record;
  }
  return records;
}

function packVerb(conj, base, words, toggles) {
  const items = conjugationRecordsOf(conj, base);
  if (!items.length) return null;

  const terms = items.map(item => item.term);
  const date = mostFrequent(items.map(({ record }) => record.date));
  const modified = mostFrequent(items.map(({ record }) => record.modified));
  const baseline = verbBaseline(base, words, toggles, date, modified);

  const packed = { p: commonPrefix(terms), l: Math.max(...terms.map(term => term.length)), n: items.length };
  if (date !== undefined) packed.d = date;
  if (modified !== undefined) packed.m = modified;

  const explicit = {};
  for (const { term, record } of items) {
    if (!baseline[term] || !sameRecord(record, baseline[term])) explicit[term] = record;
  }
  const present = new Set(terms);
  const missing = Object.keys(baseline).filter(term => !present.has(term));
  if (Object.keys(explicit).length) packed.r = explicit;
  if (missing.length) packed.x = missing;
  return packed;
}

function expandVerb(base, info, words, toggles) {
  if (!info) return {};
  const records = verbBaseline(base, words, toggles, info.d, info.m);
  for (const term of info.x || []) delete records[term];
  if (info.r) Object.assign(records, JSON.parse(JSON.stringify(info.r)));
  return records;
}

function pitchVerbWrites(conj, bases, words, toggles) {
  const patch = {};
  const remove = [];
  const state = conjugationStores.get(conj);
  for (const base of new Set(bases)) {
    const packed = packVerb(conj, base, words, toggles);
    const key = pitchVerbKey(base);
    if (packed) patch[key] = JSON.stringify(packed);
    else remove.push(key);
    if (state) setStoredVerb(state, base, packed ? readVerb(patch[key]) : null);
  }
  return { patch, remove };
}

async function pitchAllVerbWrites(conj, words, toggles) {
  const { patch } = pitchVerbWrites(conj, conjugationBases(conj), words, toggles);
  const stored = await chrome.storage.local.getKeys();
  const remove = stored.filter(key => (isPitchVerbKey(key) && !(key in patch)) || isRetiredVerbKey(key));
  return { patch, remove };
}

const conjugationStores = new WeakMap();

function createConjugationStore(words, toggles, verbs = new Map()) {
  const target = {};
  const state = {
    target,
    index: new Map(),
    words,
    toggles: toggles || {},
    verbs: new Map(),
    byPrefix: new Map(),
    longestPrefix: 0,
    generated: new Set()
  };
  const conj = new Proxy(target, {
    get(held, term) {
      if (typeof term === 'string') ensureConjugationTerm(state, term);
      return held[term];
    },
    has(held, term) {
      if (typeof term === 'string') ensureConjugationTerm(state, term);
      return term in held;
    },
    ownKeys(held) {
      ensureStoredVerbs(state);
      return Reflect.ownKeys(held);
    },
    getOwnPropertyDescriptor(held, term) {
      if (typeof term === 'string') ensureConjugationTerm(state, term);
      return Reflect.getOwnPropertyDescriptor(held, term);
    }
  });
  conjugationStores.set(conj, state);
  conjugationBaseIndexes.set(conj, state.index);

  for (const [base, info] of verbs) setStoredVerb(state, base, info);
  for (const base of state.byPrefix.get('') || []) generateStoredVerb(state, base);
  return conj;
}

function setStoredVerb(state, base, info) {
  const old = state.verbs.get(base);
  if (old) {
    const group = state.byPrefix.get(old.p);
    if (group) {
      group.delete(base);
      if (!group.size) state.byPrefix.delete(old.p);
    }
    state.verbs.delete(base);
  }
  if (!info) return;
  state.verbs.set(base, info);
  if (!state.byPrefix.has(info.p)) state.byPrefix.set(info.p, new Set());
  state.byPrefix.get(info.p).add(base);
  state.longestPrefix = Math.max(state.longestPrefix, info.p.length);
}

function generateStoredVerb(state, base) {
  state.generated.add(base);
  const records = expandVerb(base, state.verbs.get(base), state.words, state.toggles);
  for (const term in records) {
    if (!state.target[term]) state.target[term] = {};
    state.target[term][base] = records[term];
    if (!state.index.has(base)) state.index.set(base, new Set());
    state.index.get(base).add(term);
  }
}

function dropStoredVerb(state, base) {
  for (const term of state.index.get(base) || []) {
    const held = state.target[term];
    if (!held) continue;
    delete held[base];
    if (!Object.keys(held).length) delete state.target[term];
  }
  state.index.delete(base);
  state.generated.delete(base);
}

function ensureConjugationTerm(state, term) {
  const reach = Math.min(term.length, state.longestPrefix);
  for (let k = 1; k <= reach; k++) {
    const bases = state.byPrefix.get(term.slice(0, k));
    if (!bases) continue;
    for (const base of bases) {
      if (!state.generated.has(base)) generateStoredVerb(state, base);
    }
  }
}

function ensureStoredVerb(state, base) {
  if (state.generated.has(base)) return;
  if (state.verbs.has(base)) generateStoredVerb(state, base);
  else state.generated.add(base);
}

function ensureStoredVerbs(state) {
  for (const base of state.verbs.keys()) {
    if (!state.generated.has(base)) generateStoredVerb(state, base);
  }
}

function ensureAllConjugations(conj) {
  const state = conjugationStores.get(conj);
  if (state) ensureStoredVerbs(state);
}

function setConjugationToggles(conj, toggles) {
  const state = conjugationStores.get(conj);
  if (state) state.toggles = toggles || {};
}

function conjugationBases(conj) {
  const state = conjugationStores.get(conj);
  if (!state) return [...conjugationBaseIndex(conj).keys()];
  return [...new Set([...state.verbs.keys(), ...state.index.keys()])];
}

function conjugationTermsOf(conj, base) {
  const state = conjugationStores.get(conj);
  if (!state) return conjugationBaseIndex(conj).get(base);
  ensureStoredVerb(state, base);
  return state.index.get(base);
}

function storedConjugationCount(conj, base) {
  const state = conjugationStores.get(conj);
  if (state && !state.generated.has(base)) {
    const info = state.verbs.get(base);
    return info ? info.n : 0;
  }
  const terms = conjugationTermsOf(conj, base);
  return terms ? terms.size : 0;
}

function conjugationReach(conj, bases = null) {
  const reach = new Map();
  const note = (term, length) => {
    if (term && (reach.get(term[0]) || 0) < length) reach.set(term[0], length);
  };
  const state = conjugationStores.get(conj);
  if (!state) {
    for (const term in conj) note(term, term.length);
    return reach;
  }
  for (const base of bases || conjugationBases(conj)) {
    const info = state.verbs.get(base);
    if (info && info.p) note(info.p, info.l);
    else for (const term of state.index.get(base) || []) note(term, term.length);
  }
  return reach;
}

function mergeVerbChange(conj, base, oldText, newText) {
  const state = conjugationStores.get(conj);
  const info = readVerb(newText);
  const changed = new Set();

  if (!state.generated.has(base)) {
    setStoredVerb(state, base, info);
    if (info && !readVerb(oldText)) {
      generateStoredVerb(state, base);
      for (const term of state.index.get(base) || []) changed.add(term);
    }
    return changed;
  }

  const before = new Map([...(state.index.get(base) || [])]
    .map(term => [term, JSON.stringify(state.target[term][base])]));
  dropStoredVerb(state, base);
  setStoredVerb(state, base, info);
  if (info) generateStoredVerb(state, base);

  const after = state.index.get(base) || new Set();
  for (const term of after) {
    if (before.get(term) !== JSON.stringify(state.target[term][base])) changed.add(term);
  }
  for (const term of before.keys()) {
    if (!after.has(term)) changed.add(term);
  }
  return changed;
}

const conjugationBaseIndexes = new WeakMap();

function conjugationBaseIndex(conj) {
  ensureAllConjugations(conj);
  let index = conjugationBaseIndexes.get(conj);
  if (index) return index;
  index = new Map();
  for (const term in conj) {
    for (const base in conj[term]) {
      if (!index.has(base)) index.set(base, new Set());
      index.get(base).add(term);
    }
  }
  conjugationBaseIndexes.set(conj, index);
  return index;
}

function conjugationRecordView(base, record) {
  const view = Object.assign({ accent: ACCENT_INFLECTIVE }, record, { conjugationBase: base });
  if (record.off !== undefined) delete view.off;
  if (record.override !== undefined) delete view.override;
  if (record.override) {
    if (record.override.odaka) view.odaka = true;
    if (record.override.heibanNoun) view.heibanNoun = true;
    if (record.override.atamadakaNoun) view.atamadakaNoun = true;
  }
  return view;
}

function shownConjugation(records) {
  let shown = null;
  for (const base in records || {}) {
    const record = records[base];
    if (!record || record.off) continue;
    if (!shown || (record.date || 0) > (shown.record.date || 0)) shown = { base, record };
  }
  return shown;
}

function pitchViewEntry(term, words, conj) {
  if (words[term]) return words[term];
  const shown = shownConjugation(conj[term]);
  return shown ? conjugationRecordView(shown.base, shown.record) : undefined;
}

function lazyPitchView(words, conj, cache = new Map()) {
  return new Proxy(Object.create(null), {
    get(target, term) {
      if (typeof term !== 'string') return undefined;
      if (words[term]) return words[term];
      if (!conj[term]) return undefined;
      if (!cache.has(term)) cache.set(term, pitchViewEntry(term, words, conj));
      return cache.get(term);
    }
  });
}

function conjugationRecordsOf(conj, base) {
  const terms = conjugationTermsOf(conj, base);
  if (!terms) return [];
  const state = conjugationStores.get(conj);
  const held = state ? state.target : conj;
  return [...terms].map(term => ({ term, record: held[term][base] }));
}

function addConjugationRecord(conj, term, base, record) {
  const state = conjugationStores.get(conj);
  if (state) ensureStoredVerb(state, base);
  if (!conj[term]) conj[term] = {};
  conj[term][base] = record;
  const index = conjugationBaseIndexes.get(conj);
  if (!index) return;
  if (!index.has(base)) index.set(base, new Set());
  index.get(base).add(term);
}

function removeConjugationRecord(conj, term, base) {
  if (!conj[term] || !conj[term][base]) return;
  delete conj[term][base];
  if (!Object.keys(conj[term]).length) delete conj[term];
  const index = conjugationBaseIndexes.get(conj);
  const terms = index && index.get(base);
  if (!terms) return;
  terms.delete(term);
  if (!terms.size) index.delete(base);
}

function claimConjugationTerm(conj, term, stamp = Date.now()) {
  let changed = false;
  for (const base in conj[term] || {}) {
    const record = conj[term][base];
    if (record.off) continue;
    record.off = true;
    record.modified = stamp;
    changed = true;
  }
  return changed;
}
