function conjugatorType(type) {
  return CONJUGATOR_TYPES.find(t => t.id === type) || null;
}

function conjugatorCategory(type, heiban) {
  const mode = heiban ? 'heiban' : 'kifuku';
  return CONJUGATOR_CATEGORIES.find(c => c.type === type && c.mode === mode) || null;
}

function conjugatorTypesFor(heiban) {
  return CONJUGATOR_VERB_TYPES.filter(t => conjugatorCategory(t.id, heiban));
}

function conjugatorTypeShown(typeDef, reading, term) {
  if (typeDef.exact) return typeDef.exact.terms.includes(term) && reading === typeDef.exact.reading;
  const when = typeDef.showWhen;
  const endings = when ? when.readingEndings : typeDef.endings;
  if (!term || !endings.some(e => term.endsWith(e.slice(-1)))) return false;
  if (!when) return !!reading && endings.some(e => reading.length > e.length && reading.endsWith(e));
  return !!reading && endings.some(e => reading.endsWith(e));
}

function conjugatorShownTypes(heiban, reading, term) {
  const types = conjugatorTypesFor(heiban);
  const exact = CONJUGATOR_VERB_TYPES.filter(t => t.exact && conjugatorTypeShown(t, reading, term));
  if (exact.length) return types.filter(t => exact.includes(t));
  return types.filter(t => conjugatorTypeShown(t, reading, term));
}

function conjugatorExactTypes(term) {
  return CONJUGATOR_VERB_TYPES.filter(t => t.exact && t.exact.terms.includes(term)).map(t => t.id);
}

function conjugatorTableMatches(match, ending, reading, count, drop) {
  if (match.endings && !match.endings.includes(ending)) return false;
  if (match.readingEndings && !match.readingEndings.some(e => reading.endsWith(e))) return false;
  if (match.minMorae && count < match.minMorae) return false;
  if (match.maxMorae && count > match.maxMorae) return false;
  if (match.drop !== undefined && drop !== match.drop) return false;
  return true;
}

function conjugatorPickTable(type, reading, mora, heiban) {
  const typeDef = conjugatorType(type);
  const category = conjugatorCategory(type, heiban);
  if (!typeDef || !category) return { error: 'No conjugation table for this type' };
  if (!reading) return { error: 'Add the reading to use the conjugator' };

  const ending = typeDef.endings.find(e => reading.endsWith(e));
  const needsStem = type === 'ichidan' || type === 'godan' || type === 'adjective';
  if (!ending || (needsStem && reading.length <= ending.length)) {
    return { error: `${typeDef.label} readings end in ${typeDef.endings.join(' ')}` };
  }

  const count = inflectiveUnits(reading).length;
  const drop = heiban ? undefined : count - mora;
  const choice = category.tables.find(t => conjugatorTableMatches(t, ending, reading, count, drop));
  if (!choice || !CONJUGATOR_TABLES[choice.id]) {
    return { error: `No ${typeDef.label} table for a drop ${drop} morae from the end` };
  }

  return {
    category,
    tableId: choice.id,
    rows: CONJUGATOR_TABLES[choice.id],
    ending,
    stem: reading.slice(0, reading.length - ending.length)
  };
}

function conjugatorGodan(ending, term, reading) {
  return {
    slots: GODAN_SLOTS[ending] || {},
    rules: GODAN_EXCEPTIONS.filter(ex => ex.ending === ending
      && (ex.termEndings.some(e => term.endsWith(e)) || ex.readings.includes(reading)))
  };
}

function conjugatorCellExceptions(type, term, reading) {
  const count = inflectiveUnits(reading).length;
  return CONJUGATOR_CELL_EXCEPTIONS.filter(ex => ex.type === type
    && (ex.termEndings.some(e => term.endsWith(e)) || ex.readings.includes(reading)
      || ex.morae === count));
}

function conjugatorColumnException(category, term, reading) {
  return CONJUGATOR_COLUMN_EXCEPTIONS.find(ex => ex.type === category.type
    && (!ex.mode || ex.mode === category.mode)
    && (ex.termEndings.some(e => term.endsWith(e)) || ex.readings.includes(reading))) || null;
}

function conjugatorAuxiliaryInsert(auxType, term, reading) {
  const rule = CONJUGATOR_AUXILIARY_STEM_EXCEPTIONS.find(ex => ex.type === auxType
    && (ex.termEndings.some(e => term.endsWith(e)) || ex.readings.includes(reading)));
  return rule ? rule.insert : '';
}

function conjugatorExtraRows(type, term, reading) {
  return CONJUGATOR_EXTRA_ROWS.filter(ex => ex.type === type
    && (ex.termEndings.some(e => term.endsWith(e)) || ex.readings.includes(reading)))
    .map(ex => ex.row);
}

function conjugatorExpand(template, godan) {
  if (!godan) return template;
  return template.replace(/\{(\w+)\}/g, (token, name, offset) => {
    const after = template.slice(offset + token.length);
    const rule = godan.rules.find(r => r.slot === name
      && (!r.before || after.startsWith(r.before))
      && (!r.alone || token === template));
    if (rule) return rule.kana;
    return godan.slots[name] !== undefined ? godan.slots[name] : token;
  });
}

function conjugatorSpeller(term, reading) {
  let shared = 0;
  while (shared < term.length && shared < reading.length
    && term[term.length - 1 - shared] === reading[reading.length - 1 - shared]) {
    shared++;
  }
  if (!shared) return spelled => spelled;

  const termPrefix = term.slice(0, term.length - shared);
  const readingPrefixLength = reading.length - shared;
  return spelled => termPrefix + spelled.slice(readingPrefixLength);
}

const CONJUGATOR_READING_AS_TERM = '{reading}';

function conjugatorMora(reading, drop) {
  const count = inflectiveUnits(reading).length;
  return drop === 'H' ? count : count - drop;
}

const CONJUGATOR_MORAIC_N = ['ん', 'ン'];

function conjugatorKifukuMora(reading, mora) {
  const units = inflectiveUnits(reading);
  let shifted = mora;
  while (Number.isInteger(shifted) && shifted >= 2 && shifted <= units.length
    && CONJUGATOR_MORAIC_N.includes(reading.slice(units[shifted - 1].start, units[shifted - 1].end))) {
    shifted--;
  }
  return shifted;
}

function conjugatorForms(base, picked) {
  const { category, rows, ending, stem } = picked;
  const columns = CONJUGATOR_COLUMNS[category.type];
  const godan = category.type === 'godan' ? conjugatorGodan(ending, base.term, base.reading) : null;
  const spell = conjugatorSpeller(base.term, base.reading);
  const exceptions = conjugatorCellExceptions(category.type, base.term, base.reading);
  const only = conjugatorColumnException(category, base.term, base.reading);
  const allRows = rows.concat(conjugatorExtraRows(category.type, base.term, base.reading));
  const kifuku = category.mode === 'kifuku';
  const forms = [];

  columns.forEach((column, i) => {
    if (only && !only.columns.includes(column.id)) return;
    for (const row of allRows) {
      const key = row[0];
      const cell = row[i + 1];
      if (!cell) continue;
      const exception = exceptions.find(ex => ex.row === key && ex.column === column.id);
      if (exception && exception.omit) continue;
      const reshaped = !!exception && exception.template !== undefined;
      const template = reshaped ? exception.template : cell[0];
      const termTemplate = reshaped ? exception.termTemplate : cell[3];
      const drop = exception && exception.drop !== undefined ? exception.drop : cell[1];
      const on = cell[2];
      const reading = stem + conjugatorExpand(template, godan);
      let term;
      if (exception && exception.term !== undefined) term = exception.term;
      else if (termTemplate === CONJUGATOR_READING_AS_TERM) term = reading;
      else term = spell(stem + conjugatorExpand(termTemplate || template, godan));
      forms.push({
        key: `${key}/${column.id}`,
        row: key,
        column: column.id,
        reading,
        term,
        drop,
        mora: kifuku && drop !== 'H'
          ? conjugatorKifukuMora(reading, conjugatorMora(reading, drop))
          : conjugatorMora(reading, drop),
        on: !!on
      });
    }
  });
  return forms;
}

const CONJUGATOR_TE_DROP = 'T';

const CONJUGATOR_AUXILIARY_HEAD_COLUMN = 'plain';

function conjugatorFamilyMora(reading, drop, te, kifuku) {
  if (drop === CONJUGATOR_TE_DROP) return te.mora;
  const mora = conjugatorMora(reading, drop);
  return kifuku && drop !== 'H' ? conjugatorKifukuMora(reading, mora) : mora;
}

function conjugatorAuxiliaryFamily(aux, source, te, rows, allowed, kifuku, insert = '') {
  const last = te.reading.slice(-1);
  const readingStem = te.reading.slice(0, -1) + insert + aux.te[last];
  const termStem = te.term.slice(0, -1) + insert + (aux.termTe || aux.te)[last];
  const godan = conjugatorGodan(aux.ending, termStem + aux.ending, readingStem + aux.ending);
  const keepDrop = !aux.ownDrops && te.drop !== 'H';
  const forms = [];

  CONJUGATOR_COLUMNS[aux.type].forEach((column, i) => {
    if (source.columns && !source.columns.includes(column.id)) return;
    if (allowed && !allowed.includes(column.id)) return;
    for (const row of rows) {
      const cell = row[i + 1];
      if (!cell || (source.omitRows && source.omitRows.includes(row[0]))) continue;
      const reading = readingStem + conjugatorExpand(cell[0], godan);
      const drop = keepDrop ? CONJUGATOR_TE_DROP : cell[1];
      forms.push({
        key: `${row[0]}/${aux.keyPrefix}${column.id}`,
        row: row[0],
        column: column.id,
        aux: aux.id,
        reading,
        term: termStem + conjugatorExpand(cell[3] || cell[0], godan),
        drop,
        mora: conjugatorFamilyMora(reading, drop, te, kifuku),
        on: !!cell[2]
      });
    }
  });
  return forms;
}

function conjugatorAuxiliaryForms(base, picked, verbForms) {
  const typeDef = conjugatorType(picked.category.type);
  if (!typeDef || !typeDef.auxiliaries) return [];

  const heiban = picked.category.mode === 'heiban';
  const only = conjugatorColumnException(picked.category, base.term, base.reading);
  const families = [];
  for (const aux of CONJUGATOR_AUXILIARIES) {
    if (!typeDef.auxiliaries.includes(aux.type)) continue;
    const allowed = only ? only.auxiliaries[aux.type] || [] : null;
    if (allowed && !allowed.length) continue;
    const category = conjugatorCategory(aux.type, heiban);
    const rows = category && CONJUGATOR_TABLES[category.tables[0].id];
    if (!rows) continue;
    const insert = conjugatorAuxiliaryInsert(aux.type, base.term, base.reading);

    for (const source of CONJUGATOR_AUXILIARY_BASES[aux.type]) {
      const te = verbForms.find(form => form.row === source.row && form.column === source.column);
      const last = te ? te.reading.slice(-1) : '';
      if (!te || !aux.te[last] || !te.term.endsWith(last)) continue;
      const forms = conjugatorAuxiliaryFamily(aux, source, te, rows, allowed, !heiban, insert);
      families.push({ aux, source, category, rows, forms });
    }
  }
  return families;
}

function conjugatorAllForms(base, picked) {
  const verbForms = conjugatorForms(base, picked);
  const families = conjugatorAuxiliaryForms(base, picked, verbForms);
  return verbForms.concat(...families.map(family => family.forms));
}

function conjugatorIsOn(form, overrides) {
  if (overrides && typeof overrides[form.key] === 'boolean') return overrides[form.key];
  return form.on;
}

function conjugatorPlan(source, type, storedToggles) {
  const base = Object.assign({}, source, { reading: inflectiveReading(source.term, source.reading) });
  const picked = conjugatorPickTable(type, base.reading, base.mora, base.heiban);
  if (picked.error) return { error: picked.error, base, forms: [], skipped: [] };

  const overrides = (storedToggles && storedToggles[picked.category.id]) || {};
  const forms = [];
  const byTerm = new Map();
  const skipped = [];

  const place = (form, parent, fields) => {
    const skip = reason => skipped.push({ term: form.term, reading: form.reading, reason });
    const twin = byTerm.get(form.term);
    if (twin && twin.reading === form.reading && twin.mora === form.mora) return twin.conjugationOf === parent;

    if (form.mora < 1) skip('Drop out of range');
    else if (twin) skip('Duplicate of another conjugation');
    else {
      const item = Object.assign({
        term: form.term,
        reading: form.reading,
        mora: form.mora,
        conjugationOf: parent
      }, fields);
      forms.push(item);
      byTerm.set(form.term, item);
      return true;
    }
    return false;
  };

  const verbForms = conjugatorForms(base, picked);
  for (const form of verbForms) {
    if (!conjugatorIsOn(form, overrides)) continue;
    if (form.term === base.term) continue;
    place(form, base.term, { conjugationType: type });
  }

  for (const family of conjugatorAuxiliaryForms(base, picked, verbForms)) {
    const auxOverrides = (storedToggles && storedToggles[family.category.id]) || {};
    const head = family.forms.find(form => form.row === family.aux.head
      && form.column === CONJUGATOR_AUXILIARY_HEAD_COLUMN);
    if (!head || !conjugatorIsOn(head, auxOverrides)) continue;
    if (head.term === base.term) continue;
    if (!place(head, base.term, { conjugationType: type, conjugationAux: family.aux.id })) continue;
    for (const form of family.forms) {
      if (form.term === head.term || form.term === base.term || !conjugatorIsOn(form, auxOverrides)) continue;
      place(form, head.term, { conjugationType: 'auxiliary' });
    }
  }
  return { base, picked, forms, skipped };
}

function conjugatorRecord(form, base, created) {
  const record = {
    mora: form.mora,
    date: created,
    modified: created,
    conjugationOf: form.conjugationOf,
    conjugationType: form.conjugationType
  };
  if (form.conjugationAux) record.conjugationAux = form.conjugationAux;
  if (form.reading !== form.term) record.reading = form.reading;
  if (base.heiban) record.heiban = true;
  return record;
}

function conjugatorGenerate(source, type, storedToggles, words, conj) {
  const plan = conjugatorPlan(source, type, storedToggles);
  if (plan.error) return { error: plan.error, records: {}, skipped: [] };

  const records = {};
  const skipped = plan.skipped.slice();
  const stamp = Date.now();

  for (const form of plan.forms) {
    const report = (reason, off) => skipped.push({ term: form.term, reading: form.reading, reason, off });
    if (conj[form.term] && conj[form.term][plan.base.term]) {
      report('Already generated');
      continue;
    }
    const record = conjugatorRecord(form, plan.base, stamp);
    if (words[form.term]) {
      record.off = true;
      report('Custom entry exists, added OFF', true);
    }
    records[form.term] = record;
  }
  return { records, skipped };
}

function conjugatorSupportedBases(words) {
  return Object.keys(words).filter(term => {
    const entry = words[term];
    return !!entry && entry.accent === ACCENT_INFLECTIVE && !!entry.conjugates && !entry.conjugationOf;
  });
}

function conjugatorApplyChanges(oldToggles, newToggles, words, conj) {
  const add = [];
  const remove = [];
  const stamp = Date.now();

  for (const base of conjugatorSupportedBases(words)) {
    const entry = words[base];
    const source = { term: base, reading: entry.reading || '', mora: entry.mora, heiban: !!entry.heiban };
    const before = conjugatorPlan(source, entry.conjugates, oldToggles);
    const after = conjugatorPlan(source, entry.conjugates, newToggles);
    if (before.error || after.error) continue;

    const was = new Set(before.forms.map(form => form.term));
    const now = new Set(after.forms.map(form => form.term));

    for (const term of was) {
      if (now.has(term)) continue;
      const record = conj[term] && conj[term][base];
      if (record) remove.push({ term, base, record });
    }

    for (const form of after.forms) {
      if (was.has(form.term) || (conj[form.term] && conj[form.term][base])) continue;
      const record = conjugatorRecord(form, after.base, stamp);
      if (words[form.term]) record.off = true;
      add.push({ term: form.term, base, record });
    }
  }
  return { add, remove };
}

function conjugatorCompoundDownsteps(source, type, conj) {
  const base = Object.assign({}, source, { reading: inflectiveReading(source.term, source.reading) });
  const picked = conjugatorPickTable(type, base.reading, base.mora, false);
  if (picked.error) return { error: picked.error, marks: {}, missed: [] };

  const forms = conjugatorAllForms(base, picked);
  const marks = { [base.term]: base.mora };
  const missed = [];

  for (const { term, record } of conjugationRecordsOf(conj, base.term)) {
    const reading = record.reading;
    const form = forms.find(f => f.term === term && f.mora >= 1
      && (!reading || f.reading === reading));
    if (form) marks[term] = form.mora;
    else missed.push({ term, reading: reading || '', reason: 'No Kifuku form' });
  }
  return { marks, missed };
}

function conjugatorChildren(db, base) {
  return Object.keys(db).filter(word => word !== base && db[word] && db[word].conjugationOf === base);
}

function conjugatorDescendants(db, base) {
  return conjugatorDescendantsOfAll(db, [base]);
}

function conjugatorDescendantsOfAll(db, bases) {
  const byParent = new Map();
  for (const word in db) {
    const parent = db[word] && db[word].conjugationOf;
    if (!parent || parent === word) continue;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(word);
  }

  const seen = new Set(bases);
  const found = [];
  const queue = [...bases];
  while (queue.length) {
    for (const word of byParent.get(queue.shift()) || []) {
      if (seen.has(word)) continue;
      seen.add(word);
      found.push(word);
      queue.push(word);
    }
  }
  return found;
}

function conjugatorTypeOf(db, children) {
  return children.map(child => db[child] && db[child].conjugationType)
    .find(type => type && type !== 'auxiliary') || null;
}

function conjugatorBaseOf(db, word) {
  const own = db[word];
  if (own && own.conjugationBase) return db[own.conjugationBase] ? own.conjugationBase : word;
  const seen = new Set([word]);
  let current = word;
  while (db[current] && db[current].conjugationOf && db[db[current].conjugationOf]) {
    const parent = db[current].conjugationOf;
    if (seen.has(parent)) return null;
    seen.add(parent);
    current = parent;
  }
  return current;
}

function conjugatorHasConjugations(db, verb) {
  return !!db[verb] && !!db[verb].conjugates;
}

function conjugatorSetVerb(db, setWord) {
  const entry = db[setWord];
  if (!entry || entry.accent !== 'Set' || entry.conjugationOf) return null;

  const pieces = setPieces(setWord, entry.delimiters);
  const piece = pieces[pieces.length - 1];
  if (!piece || piece.start === 0) return null;

  const last = db[piece.text];
  if (!last || last.accent !== ACCENT_INFLECTIVE) return null;

  const verb = conjugatorBaseOf(db, piece.text);
  if (!verb || !db[verb] || db[verb].accent !== ACCENT_INFLECTIVE) return null;
  if (!conjugatorHasConjugations(db, verb)) return null;
  return { piece, verb, last: piece.text };
}

function conjugatorSlotForms(db, verb, last, override) {
  const entry = db[verb];
  const inflective = override.accent === ACCENT_INFLECTIVE;
  const heiban = inflective ? !!override.heiban : true;
  const ownReading = inflective && last === verb && override.reading;
  const reading = inflectiveReading(verb, ownReading || entry.reading || '');
  const type = entry.conjugates;

  const build = mora => {
    const base = { term: verb, reading, mora, heiban };
    const picked = conjugatorPickTable(type, reading, mora, heiban);
    if (picked.error) return picked;
    const own = heiban ? inflectiveUnits(reading).length : mora;
    return { heiban, mora: own, reading, forms: conjugatorAllForms(base, picked) };
  };

  if (heiban) return build(entry.mora);
  if (last === verb) return build(override.mora);

  const candidates = entry.heiban ? [] : [entry.mora];
  for (let mora = inflectiveUnits(reading).length; mora >= 1; mora--) {
    if (!candidates.includes(mora)) candidates.push(mora);
  }
  for (const mora of candidates) {
    const built = build(mora);
    if (built.error) continue;
    const form = built.forms.find(f => f.term === last);
    if (form && form.mora === override.mora) return built;
  }
  return { error: 'No Kifuku drop of the verb gives this override' };
}

function conjugatorShownRecords(conj, verb) {
  return conjugationRecordsOf(conj, verb)
    .filter(({ record }) => !record.off)
    .sort((a, b) => (a.record.conjugationOf !== verb) - (b.record.conjugationOf !== verb));
}

function conjugatorSetConjugations(setWord, db, conj, stamp = Date.now()) {
  const found = conjugatorSetVerb(db, setWord);
  if (!found) return { error: 'The Set does not end in a conjugated verb', entries: {}, skipped: [] };

  const set = db[setWord];
  const { piece, verb, last } = found;
  const prefix = setWord.slice(0, piece.start);
  const root = prefix + verb;
  const slot = piece.idx;
  const override = set.overrides && set.overrides[slot];
  const conjugated = !!override && override.active
    && (override.accent === ACCENT_INFLECTIVE || override.accent === 0);

  let slotForms = null;
  if (conjugated) {
    slotForms = conjugatorSlotForms(db, verb, last, override);
    if (slotForms.error) return { error: slotForms.error, entries: {}, skipped: [] };
  }

  const type = db[verb].conjugates;
  const entries = {};
  const skipped = [];
  const placed = new Set();
  const verbOverride = (mora, reading, text) => {
    const item = { active: true, accent: ACCENT_INFLECTIVE, mora };
    if (reading !== text) item.reading = reading;
    if (slotForms.heiban) item.heiban = true;
    return item;
  };
  const copyOverrides = () => (set.overrides || []).map(item => (item ? Object.assign({}, item) : item));
  const stampOf = () => stamp + Object.keys(entries).length;
  const newSet = (overrides, fields = {}) => {
    const created = stampOf();
    return Object.assign({
      accent: 'Set',
      date: created,
      modified: created,
      delimiters: (set.delimiters || []).slice(),
      overrides
    }, fields);
  };

  let handOver = false;
  if (root === setWord || (db[root] && db[root].accent === 'Set')) {
    placed.add(root);
  } else if (db[root]) {
    skipped.push({ term: root, reading: '', reason: 'Already in the database' });
    return { entries, skipped, root };
  } else {
    const overrides = copyOverrides();
    if (conjugated) overrides[slot] = verbOverride(slotForms.mora, slotForms.reading, verb);
    else if (override && override.active) overrides[slot] = Object.assign({}, override);
    entries[root] = newSet(overrides);
    conjugatorHandOverShared(set, entries[root]);
    handOver = true;
    placed.add(root);
  }

  for (const { term: word, record: child } of conjugatorShownRecords(conj, verb)) {
    const term = prefix + word;
    const parent = child.conjugationOf === verb ? root : prefix + child.conjugationOf;
    if (!placed.has(parent)) continue;

    const fields = { conjugationOf: parent, conjugationType: child.conjugationType || type };
    if (child.conjugationAux) fields.conjugationAux = child.conjugationAux;

    if (term === setWord) {
      entries[term] = Object.assign({}, set, fields, { modified: stamp });
      if (handOver) conjugatorDropShared(entries[term]);
      placed.add(term);
      continue;
    }

    const skip = reason => skipped.push({ term, reading: child.reading || '', reason });
    if (db[term]) {
      const ours = db[term].conjugationOf === parent;
      skip(ours ? 'Already generated' : 'Already in the database');
      if (ours) placed.add(term);
      continue;
    }

    const overrides = copyOverrides();
    if (conjugated) {
      const form = slotForms.forms.find(f => f.term === word && f.mora >= 1
        && (!child.reading || f.reading === child.reading));
      if (!form) {
        skip('No form in the override\'s mode');
        continue;
      }
      overrides[slot] = verbOverride(form.mora, form.reading, word);
    }

    entries[term] = newSet(overrides, fields);
    placed.add(term);
  }
  return { entries, skipped, root };
}

function conjugatorHandOverShared(from, to) {
  if (from.note) to.note = from.note;
  const shared = (from.symbols || []).filter(item => !isOwnSymbol(item));
  if (shared.length) to.symbols = shared.map(item => Object.assign({}, item));
}

function conjugatorDropShared(entry) {
  delete entry.note;
  const own = (entry.symbols || []).filter(isOwnSymbol);
  if (own.length) entry.symbols = own;
  else delete entry.symbols;
}

function conjugatorLoadToggles() {
  return new Promise(resolve => {
    chrome.storage.local.get('conjugatorToggles', data => resolve(data.conjugatorToggles || {}));
  });
}
