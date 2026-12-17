const EXPORT_VERSION = 8;

const EXPORT_ENTRY_NAME = 'pitch_db.json';

const EXPORT_SETTING_KEYS = [
  'pitchSymbols', 'setBrackets', 'colors', 'urlConfig', 'captionOpacity',
  'overlaySize', 'verticalOffset', 'scanModifiers', 'hideVideoControls',
  'conjugatorToggles', 'previewSettings'
];

const ACCENT_TO_CODE = new Map([
  [0, '0'], [1, '1'], [2, '2'], [3, '3'],
  [null, 'x'], ['Unknown', 'u'], ['Set', 's']
]);
const CODE_TO_ACCENT = new Map([...ACCENT_TO_CODE].map(([accent, code]) => [code, accent]));
const ACCENT_UNSET_CODE = '-';

function isTimestamp(value) {
  return Number.isSafeInteger(value);
}

function packExport(data) {
  const entries = data.entries || {};
  const conjugations = data.conjugations || {};
  const setPack = packConjugatedSets(entries, conjugations);
  const dateOf = (word) => {
    const entry = entries[word];
    return entry && isTimestamp(entry.date) ? entry.date : -Infinity;
  };
  const words = Object.keys(entries).filter(word => !setPack.omitted.has(word)).sort((a, b) => {
    const da = dateOf(a);
    const dateB = dateOf(b);
    return da === dateB ? 0 : (da < dateB ? -1 : 1);
  });

  let accents = '';
  const dates = [];
  const modified = [];
  const counts = [];
  const extras = [];
  const sentenceTable = [];
  const sentenceIndex = new Map();
  const sentenceRows = [];
  let prevDate = 0;
  let prevExtra = 0;
  let prevSentence = 0;

  words.forEach((word, i) => {
    const entry = entries[word] || {};
    const { accent, date, modified: changed, ...rest } = entry;
    const unset = [];

    if (accent !== undefined && ACCENT_TO_CODE.has(accent)) {
      accents += ACCENT_TO_CODE.get(accent);
    } else {
      accents += ACCENT_UNSET_CODE;
      if (accent !== undefined) rest.accent = accent;
    }

    const base = isTimestamp(date) ? date : 0;
    if (isTimestamp(date)) {
      dates.push(date - prevDate);
      prevDate = date;
    } else {
      dates.push(0);
      if (date === undefined) unset.push('date');
      else rest.date = date;
    }

    if (isTimestamp(changed)) {
      modified.push(changed - base);
    } else {
      modified.push(0);
      if (changed === undefined) unset.push('modified');
      else rest.modified = changed;
    }

    const count = data.counts && data.counts[word];
    counts.push(typeof count === 'number' && Number.isFinite(count) ? count : 0);

    if (unset.length) rest._ = unset;
    if (Object.keys(rest).length) {
      extras.push([i - prevExtra, rest]);
      prevExtra = i;
    }

    const record = data.sentences && data.sentences[word];
    if (!record || typeof record !== 'object') return;

    const stamps = sentenceDates(record);
    const kept = (Array.isArray(record.list) ? record.list : [])
      .map((line, k) => ({ line, date: stamps[k] }))
      .filter(item => typeof item.line === 'string');

    const list = kept.map(({ line }) => {
      let k = sentenceIndex.get(line);
      if (k === undefined) {
        k = sentenceTable.length;
        sentenceTable.push(line);
        sentenceIndex.set(line, k);
      }
      return k;
    });
    if (!list.length && record.auto !== false) return;

    const row = [i - prevSentence, list];
    const seenDates = kept.map(item => item.date);
    const hasDates = seenDates.some(date => Number.isFinite(date));
    if (hasDates || record.auto === false) {
      row.push(hasDates ? seenDates.map(date => (Number.isFinite(date) ? date - base : null)) : null);
    }
    if (record.auto === false) row.push(0);
    sentenceRows.push(row);
    prevSentence = i;
  });

  while (counts.length && counts[counts.length - 1] === 0) counts.pop();

  const conjCounts = {};
  const conjSentences = {};
  const unlisted = [...Object.keys(conjugations).filter(term => !entries[term]), ...setPack.omitted];
  for (const term of unlisted) {
    const count = data.counts && data.counts[term];
    if (typeof count === 'number' && Number.isFinite(count) && count) conjCounts[term] = count;
    const record = data.sentences && data.sentences[term];
    if (record && typeof record === 'object') conjSentences[term] = record;
  }

  return {
    v: EXPORT_VERSION,
    x: data.exported,
    g: data.settings,
    w: words,
    a: accents,
    d: dates,
    m: modified,
    c: counts,
    e: extras,
    t: sentenceTable,
    q: sentenceRows,
    k: packConjugations(conjugations, entries, (data.settings || {}).conjugatorToggles),
    kt: setPack.packed,
    kc: conjCounts,
    ks: conjSentences
  };
}

function isPackedExport(parsed) {
  return !!parsed && typeof parsed === 'object' && parsed.v === EXPORT_VERSION
    && Array.isArray(parsed.w) && typeof parsed.a === 'string';
}

function unpackExport(packed) {
  const words = packed.w;
  const dates = Array.isArray(packed.d) ? packed.d : [];
  const modified = Array.isArray(packed.m) ? packed.m : [];
  const counts = Array.isArray(packed.c) ? packed.c : [];
  const table = Array.isArray(packed.t) ? packed.t : [];

  const extras = new Map();
  let at = 0;
  for (const [delta, fields] of Array.isArray(packed.e) ? packed.e : []) {
    at += delta;
    extras.set(at, fields);
  }

  const rows = new Map();
  at = 0;
  for (const row of Array.isArray(packed.q) ? packed.q : []) {
    at += row[0];
    rows.set(at, row);
  }

  const entries = {};
  const countMap = {};
  const sentences = {};
  let date = 0;

  words.forEach((word, i) => {
    date += dates[i] || 0;
    const { _: unset = [], ...fields } = extras.get(i) || {};
    const ownDate = !unset.includes('date') && !('date' in fields);
    const base = ownDate ? date : 0;

    const entry = {};
    const code = packed.a[i];
    if (CODE_TO_ACCENT.has(code)) entry.accent = CODE_TO_ACCENT.get(code);
    if (ownDate) entry.date = date;
    if (!unset.includes('modified') && !('modified' in fields)) {
      entry.modified = base + (modified[i] || 0);
    }
    Object.assign(entry, fields);

    entries[word] = entry;
    countMap[word] = counts[i] || 0;

    const row = rows.get(i);
    if (!row) return;
    const stamps = Array.isArray(row[2]) ? row[2] : null;
    const kept = (Array.isArray(row[1]) ? row[1] : [])
      .map((key, k) => ({
        line: table[key],
        date: stamps && typeof stamps[k] === 'number' ? base + stamps[k] : null
      }))
      .filter(item => typeof item.line === 'string');

    const record = { list: kept.map(item => item.line) };
    if (stamps) record.dates = kept.map(item => item.date);
    if (row[3] === 0) record.auto = false;
    sentences[word] = record;
  });

  const settings = packed.g && typeof packed.g === 'object' ? packed.g : {};
  const conjugations = unpackConjugations(packed.k, entries, settings.conjugatorToggles);
  unpackConjugatedSets(packed.kt, entries, conjugations);
  const present = term => !!entries[term] || !!conjugations[term];
  if (packed.kc && typeof packed.kc === 'object') {
    for (const term in packed.kc) {
      if (present(term)) countMap[term] = packed.kc[term];
    }
  }
  if (packed.ks && typeof packed.ks === 'object') {
    for (const term in packed.ks) {
      if (present(term) && !sentences[term]) sentences[term] = packed.ks[term];
    }
  }
  for (const word of orphanConjugatedSets(entries, conjugations)) {
    delete entries[word];
    delete countMap[word];
    delete sentences[word];
  }

  return {
    exported: packed.x,
    settings,
    entries,
    conjugations,
    counts: countMap,
    sentences
  };
}

function conjugatedSetRoots(entries) {
  const roots = new Set();
  for (const word in entries) {
    const entry = entries[word];
    if (!entry || entry.accent !== 'Set' || !entry.conjugationOf) continue;
    const root = conjugatorBaseOf(entries, word);
    if (root && root !== word) roots.add(root);
  }
  return roots;
}

const GENERATED_SET_FIELDS = ['date', 'modified', 'conjugationOf', 'conjugationType', 'conjugationAux'];

function sameSetFields(a, b) {
  const keys = entry => Object.keys(entry).filter(key => !GENERATED_SET_FIELDS.includes(key));
  const own = keys(a);
  return own.length === keys(b).length
    && own.every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]));
}

function packConjugatedSets(entries, conj) {
  const packed = {};
  const omitted = new Set();
  for (const root of conjugatedSetRoots(entries)) {
    const family = conjugatorDescendants(entries, root);
    const others = Object.assign({}, entries);
    for (const word of family) delete others[word];
    const expected = conjugatorSetConjugations(root, others, conj);
    if (expected.error) continue;

    const regenerable = family.filter(word => expected.entries[word]
      && sameSetFields(entries[word], expected.entries[word]));
    if (!regenerable.length) continue;
    for (const word of regenerable) omitted.add(word);

    const dates = regenerable.map(word => entries[word].date).filter(isTimestamp);
    packed[root] = dates.length ? { d: Math.min(...dates) } : {};
  }
  return { packed, omitted };
}

function unpackConjugatedSets(packed, entries, conj) {
  const listed = packed && typeof packed === 'object' ? packed : {};
  for (const root in listed) {
    if (!entries[root]) continue;
    const pack = listed[root] || {};
    const made = conjugatorSetConjugations(root, entries, conj, isTimestamp(pack.d) ? pack.d : Date.now());
    if (made.error) continue;
    for (const word in made.entries) {
      if (!entries[word]) entries[word] = made.entries[word];
    }
  }
}

function orphanConjugatedSets(entries, conj) {
  const orphans = [];
  for (const word in entries) {
    const entry = entries[word];
    if (!entry || entry.accent !== 'Set' || !entry.conjugationOf) continue;
    const root = conjugatorBaseOf(entries, word);
    if (!root || root === word) continue;
    const found = conjugatorSetVerb(entries, root);
    if (!found) continue;
    const prefix = root.slice(0, found.piece.start);
    if (!word.startsWith(prefix)) continue;
    const form = word.slice(prefix.length);
    if (form === found.verb || (conj[form] && conj[form][found.verb])) continue;
    orphans.push(word);
  }
  return [...new Set([...orphans, ...conjugatorDescendantsOfAll(entries, orphans)])];
}

function expectedConjugations(base, entries, toggles) {
  const entry = entries[base];
  if (!entry || entry.accent !== ACCENT_INFLECTIVE || !entry.conjugates || entry.conjugationOf) return null;

  const source = { term: base, reading: entry.reading || '', mora: entry.mora, heiban: !!entry.heiban };
  const plan = conjugatorPlan(source, entry.conjugates, toggles || {});
  if (plan.error) return null;

  const expected = {};
  for (const form of plan.forms) {
    const record = conjugatorRecord(form, plan.base, 0);
    if (entries[form.term]) record.off = true;
    expected[form.term] = record;
  }
  return expected;
}

function sameRecordFields(a, b) {
  const keys = record => Object.keys(record).filter(key => key !== 'date' && key !== 'modified');
  const own = keys(a);
  return own.length === keys(b).length && own.every(key => a[key] === b[key]);
}

function packConjugations(conj, entries, toggles) {
  const packed = {};
  for (const [base] of conjugationBaseIndex(conj)) {
    const items = conjugationRecordsOf(conj, base);
    if (!items.length) continue;

    const expected = expectedConjugations(base, entries, toggles) || {};
    const pack = {
      d: mostFrequent(items.map(({ record }) => record.date)),
      m: mostFrequent(items.map(({ record }) => record.modified))
    };
    const explicit = {};
    for (const { term, record } of items) {
      const regenerable = expected[term] && sameRecordFields(record, expected[term])
        && record.date === pack.d && record.modified === pack.m;
      if (!regenerable) explicit[term] = record;
    }

    if (Object.keys(explicit).length) pack.r = explicit;
    packed[base] = pack;
  }
  return packed;
}

function unpackConjugations(packed, entries, toggles) {
  const conj = {};
  const listed = packed && typeof packed === 'object' ? packed : {};
  const stamp = Date.now();
  const bases = new Set([...Object.keys(listed), ...conjugatorSupportedBases(entries)]);

  for (const base of bases) {
    const pack = listed[base] || { d: stamp, m: stamp };
    const expected = expectedConjugations(base, entries, toggles) || {};
    for (const term in expected) {
      const record = expected[term];
      if (pack.d === undefined) delete record.date;
      else record.date = pack.d;
      if (pack.m === undefined) delete record.modified;
      else record.modified = pack.m;
      addConjugationRecord(conj, term, base, record);
    }
    const explicit = pack.r && typeof pack.r === 'object' ? pack.r : {};
    for (const term in explicit) {
      if (expected[term]) addConjugationRecord(conj, term, base, explicit[term]);
    }
  }
  return conj;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

async function transformBytes(bytes, transform) {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function zipText(name, text, when = new Date()) {
  const raw = new TextEncoder().encode(text);
  const deflated = await transformBytes(raw, new CompressionStream('deflate-raw'));
  const useDeflate = deflated.length < raw.length;
  const body = useDeflate ? deflated : raw;
  const nameBytes = new TextEncoder().encode(name);

  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2);
  const day = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const crc = crc32(raw);
  const method = useDeflate ? 8 : 0;

  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(4, 20, true);
  local.setUint16(6, 0x0800, true);
  local.setUint16(8, method, true);
  local.setUint16(10, time, true);
  local.setUint16(12, day, true);
  local.setUint32(14, crc, true);
  local.setUint32(18, body.length, true);
  local.setUint32(22, raw.length, true);
  local.setUint16(26, nameBytes.length, true);
  local.setUint16(28, 0, true);

  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true);
  central.setUint16(4, 20, true);
  central.setUint16(6, 20, true);
  central.setUint16(8, 0x0800, true);
  central.setUint16(10, method, true);
  central.setUint16(12, time, true);
  central.setUint16(14, day, true);
  central.setUint32(16, crc, true);
  central.setUint32(20, body.length, true);
  central.setUint32(24, raw.length, true);
  central.setUint16(28, nameBytes.length, true);
  central.setUint32(42, 0, true);

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, 1, true);
  end.setUint16(10, 1, true);
  end.setUint32(12, 46 + nameBytes.length, true);
  end.setUint32(16, 30 + nameBytes.length + body.length, true);

  return new Blob([local, nameBytes, body, central, nameBytes, end], { type: 'application/zip' });
}

function isZip(bytes) {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

async function unzipText(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xFFFF); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error('not a zip archive');

  const files = [];
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error('damaged zip archive');
    const nameLength = view.getUint16(at + 28, true);
    files.push({
      name: new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)),
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true)
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }

  const usable = files.filter(file => !file.name.endsWith('/') && !file.name.startsWith('__MACOSX/'));
  const file = usable.find(candidate => candidate.name.toLowerCase().endsWith('.json')) || usable[0];
  if (!file) throw new Error('the zip archive is empty');

  const start = file.offset + 30 + view.getUint16(file.offset + 26, true) + view.getUint16(file.offset + 28, true);
  const data = bytes.subarray(start, start + file.size);

  if (file.method === 0) return new TextDecoder().decode(data);
  if (file.method === 8) {
    return new TextDecoder().decode(await transformBytes(data, new DecompressionStream('deflate-raw')));
  }
  throw new Error('unsupported zip compression method');
}
