const INFLECTIVE_SMALL_KANA = 'ぁぃぅぇぉゃゅょゎゕゖァィゥェォャュョヮヵヶ';

function inflectiveUnits(text) {
  const units = [];
  for (let i = 0; i < text.length; i++) {
    const last = units[units.length - 1];
    if (last && INFLECTIVE_SMALL_KANA.includes(text[i])) last.end = i + 1;
    else units.push({ start: i, end: i + 1 });
  }
  return units;
}

const KANA_ONLY = /^[ぁ-ゖゝゞァ-ヺー-ヾ]+$/;

function inflectiveReading(term, reading) {
  if (reading) return reading;
  return KANA_ONLY.test(term) ? term : '';
}

function inflectiveDefaultDrop(count, heiban) {
  if (heiban) return count > 0 ? count : null;
  return count >= 2 ? count - 1 : null;
}

function inflectiveTone(entry) {
  if (entry.heiban) return 'heiban';
  if (entry.reading && entry.mora === 1) return 'atamadaka';
  return 'kifuku';
}

function inflectiveDropOf(count, entry) {
  const fallback = inflectiveDefaultDrop(count, entry.heiban) || count;
  return Math.min(Math.max(entry.mora || fallback, 1), count);
}

const INFLECTIVE_TAIL_TONES = { odaka: 'tone-odaka', heibanNoun: 'tone-heiban', atamadakaNoun: 'tone-atamadaka' };

function inflectiveTailKind(count, entry) {
  const drop = inflectiveDropOf(count, entry);
  if (entry.heiban || drop >= count) return null;
  if (entry.odaka) return 'odaka';
  if (entry.heibanNoun) return 'heibanNoun';
  if (entry.atamadakaNoun && drop > 1) return 'atamadakaNoun';
  return null;
}

function inflectiveMorae(reading, entry) {
  const units = inflectiveUnits(reading);
  const drop = inflectiveDropOf(units.length, entry);
  const tone = inflectiveTone({ heiban: entry.heiban, reading, mora: drop });
  const tail = inflectiveTailKind(units.length, entry);
  const wrap = document.createElement('span');
  units.forEach((unit, i) => {
    const mora = document.createElement('span');
    const low = tail && i === units.length - 1 ? INFLECTIVE_TAIL_TONES[tail] : 'tone-low';
    mora.className = `ab-inflective-mora ${i < drop ? `tone-${tone}` : low}`;
    mora.textContent = reading.slice(unit.start, unit.end);
    wrap.appendChild(mora);
  });
  return wrap;
}

function inflectiveTermNode(term, entry) {
  const layout = inflectiveLayout(term, entry);
  const tones = { high: `tone-${layout.tone}`, low: 'tone-low', ...INFLECTIVE_TAIL_TONES };
  const wrap = document.createElement('span');
  inflectiveSegments(term.length, layout).forEach(([from, to, kind]) => {
    const part = document.createElement('span');
    part.className = `ab-inflective-mora ${tones[kind]}`;
    part.textContent = term.slice(from, to);
    wrap.appendChild(part);
  });
  if (layout.superscript != null) {
    const sup = document.createElement('span');
    sup.className = `ab-inflective-mora tone-${layout.tone}`;
    sup.textContent = toSuperscript(layout.superscript);
    wrap.appendChild(sup);
  }
  return wrap;
}

function inflectiveTailStart(term, highEnd) {
  const units = inflectiveUnits(term);
  if (!units.length) return null;
  const start = units[units.length - 1].start;
  return start >= highEnd ? start : null;
}

function inflectiveSegments(length, layout) {
  const cut = Math.min(length, Math.max(0, layout.highEnd));
  const tail = layout.tailStart == null
    ? length
    : Math.min(length, Math.max(cut, layout.tailStart));
  return [[0, cut, 'high'], [cut, tail, 'low'], [tail, length, layout.tailKind]]
    .filter(([from, to]) => to > from);
}

function inflectiveLayout(term, entry) {
  const reading = inflectiveReading(term, entry.reading || '');
  const units = inflectiveUnits(reading || term);
  if (!units.length) {
    return { highEnd: term.length, tone: inflectiveTone(entry), superscript: null, tailStart: null, tailKind: null };
  }

  const drop = inflectiveDropOf(units.length, entry);
  const tone = inflectiveTone({ heiban: entry.heiban, reading, mora: drop });
  const dropEnd = units[drop - 1].end;
  const tailKind = inflectiveTailKind(units.length, entry);
  const layout = (highEnd, superscript) => {
    const tailStart = tailKind ? inflectiveTailStart(term, highEnd) : null;
    return { highEnd, tone, superscript, tailStart, tailKind: tailStart == null ? null : tailKind };
  };

  if (!reading) return layout(dropEnd, null);

  let shared = 0;
  while (shared < term.length && shared < reading.length
    && term[term.length - 1 - shared] === reading[reading.length - 1 - shared]) {
    shared++;
  }

  if (dropEnd >= reading.length - shared) {
    return layout(term.length - (reading.length - dropEnd), null);
  }
  return layout(term.length - shared, drop);
}

function conjugationsLabel(count) {
  return `${count} ${count === 1 ? 'conjugation' : 'conjugations'}`;
}

function deleteEntryQuestion(word, count) {
  return count
    ? `Delete "${word}" and its ${conjugationsLabel(count)}?`
    : `Delete "${word}"?`;
}

function deleteConjugationsQuestion(word, count) {
  return `Delete the ${conjugationsLabel(count)} of "${word}"?`;
}

function replaceOffSetQuestion(word) {
  return `"${word}" is a conjugated Set switched OFF. Replace it with your own entry?`;
}

function generateSetConjugationsQuestion(root, count) {
  return `Generate ${count} conjugated ${count === 1 ? 'Set' : 'Sets'} for "${root}"?`;
}

function inflectiveFields(result) {
  const fields = { mora: result.mora };
  if (result.heiban) fields.heiban = true;
  if (result.reading) fields.reading = result.reading;
  if (result.odaka) fields.odaka = true;
  if (result.heibanNoun) fields.heibanNoun = true;
  if (result.atamadakaNoun) fields.atamadakaNoun = true;
  return fields;
}

function inflectivePitchChanged(entry, result) {
  if (!entry || entry.accent !== ACCENT_INFLECTIVE) return true;
  return (entry.mora ?? null) !== result.mora
    || !!entry.heiban !== !!result.heiban
    || (entry.reading || '') !== (result.reading || '');
}

function inflectiveEditorRules(c) {
  return `
    .ab-inflective-unit.tone-kifuku, .ab-inflective-mora.tone-kifuku { color: ${c.kifuku}; }
    .ab-inflective-unit.tone-atamadaka, .ab-inflective-mora.tone-atamadaka { color: ${c[1]}; }
    .ab-inflective-unit.tone-heiban, .ab-inflective-mora.tone-heiban { color: ${c[0]}; }
    .ab-inflective-unit.tone-low, .ab-inflective-mora.tone-low { color: ${c.null}; }
    .ab-inflective-unit.tone-odaka, .ab-inflective-mora.tone-odaka { color: ${c[3]}; }
    .btn-inflective.btn-inflective-label { border-color: ${c.kifuku}; }
    .ab-inflective-mode.is-active[data-inflective-mode="kifuku"] { border-color: ${c.kifuku}; color: ${c.kifuku}; }
    .ab-inflective-mode.is-active[data-inflective-mode="heiban"] { border-color: ${c[0]}; color: ${c[0]}; }`;
}

class InflectiveEditor {

  constructor() {
    this.overlay = null;
    this.resolve = null;
    this.heiban = false;
    this.mora = null;
    this.modeDrops = {};
    this.odaka = false;
    this.heibanNoun = false;
    this.atamadakaNoun = false;
    this.conjType = null;
    this.isConjugation = false;
    this.noConjugate = false;
    this.conjugatedTerms = [];
    this.countConjugations = null;
    this.compound = null;
    this.compoundTerm = '';
    this.conjugationCount = 0;
    this.baseForm = false;
    this.setEntry = false;
    this.frozen = false;
  }

  build() {
    if (this.overlay) return;

    const overlay = document.createElement('div');
    overlay.id = 'ab-inflective-editor';
    overlay.innerHTML = `
      <div class="ab-note-panel ab-inflective-panel" tabindex="-1">
        <div class="ab-inflective-modes">
          <button class="ab-inflective-mode" data-inflective-mode="heiban">Heiban</button>
          <button class="ab-inflective-mode" data-inflective-mode="kifuku">Kifuku</button>
        </div>
        <div class="ab-inflective-field">
          <input type="text" data-inflective-field="term" spellcheck="false">
          <div class="ab-inflective-set-label"></div>
        </div>
        <div class="ab-inflective-field ab-inflective-reading">
          <input type="text" data-inflective-field="reading" spellcheck="false" placeholder="Reading">
        </div>
        <div class="ab-inflective-preview"></div>
        <div class="ab-inflective-conj">
          <div class="ab-inflective-nouns">
            <button class="ab-inflective-noun" data-inflective-action="atamadaka-noun">Set Atamadaka noun</button>
            <button class="ab-inflective-noun" data-inflective-action="heiban-noun">Set Heiban noun</button>
            <button class="ab-inflective-noun" data-inflective-action="odaka">Set Odaka noun</button>
          </div>
          <div class="ab-inflective-conj-types">
            ${CONJUGATOR_VERB_TYPES.map(t => `<button class="ab-inflective-conj-type" data-conj-type="${t.id}">${t.label}</button>`).join('')}
          </div>
          <button class="ab-inflective-conj-generate" data-inflective-action="generate">Generate conjugations</button>
          <button class="ab-inflective-delete-entry" data-inflective-action="delete-entry">Delete entry</button>
          <button class="ab-inflective-compound" data-inflective-action="compound">Generate compound downsteps</button>
        </div>
        <div class="ab-note-actions">
          <button data-inflective-action="cancel">Cancel</button>
          <button data-inflective-action="save">Save</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    this.overlay = overlay;
    this.panel = overlay.querySelector('.ab-inflective-panel');
    this.setLabelEl = overlay.querySelector('.ab-inflective-set-label');
    this.termInput = overlay.querySelector('[data-inflective-field="term"]');
    this.readingInput = overlay.querySelector('[data-inflective-field="reading"]');
    this.preview = overlay.querySelector('.ab-inflective-preview');
    this.modeButtons = overlay.querySelectorAll('.ab-inflective-mode');
    this.saveBtn = overlay.querySelector('[data-inflective-action="save"]');
    this.conjSection = overlay.querySelector('.ab-inflective-conj');
    this.conjTypes = overlay.querySelector('.ab-inflective-conj-types');
    this.conjButtons = overlay.querySelectorAll('.ab-inflective-conj-type');
    this.nounRow = overlay.querySelector('.ab-inflective-nouns');
    this.odakaBtn = overlay.querySelector('[data-inflective-action="odaka"]');
    this.heibanNounBtn = overlay.querySelector('[data-inflective-action="heiban-noun"]');
    this.atamadakaNounBtn = overlay.querySelector('[data-inflective-action="atamadaka-noun"]');
    this.generateBtn = overlay.querySelector('[data-inflective-action="generate"]');
    this.compoundBtn = overlay.querySelector('[data-inflective-action="compound"]');
    this.deleteEntryBtn = overlay.querySelector('[data-inflective-action="delete-entry"]');

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        this.close(null);
        return;
      }
      const btn = e.target.closest('button');
      if (!btn) return;

      if (btn.dataset.inflectiveAction === 'cancel') this.close(null);
      else if (btn.dataset.inflectiveAction === 'save') this.save();
      else if (btn.dataset.inflectiveAction === 'generate') {
        if (e.detail !== 0) this.generate();
      }
      else if (btn.dataset.inflectiveAction === 'compound') this.applyCompound();
      else if (btn.dataset.inflectiveAction === 'delete-entry') this.deleteEntry();
      else if (btn.dataset.inflectiveAction === 'odaka') {
        this.odaka = !this.odaka;
        if (this.odaka) {
          this.heibanNoun = false;
          this.atamadakaNoun = false;
        }
        this.render();
      }
      else if (btn.dataset.inflectiveAction === 'heiban-noun') {
        this.heibanNoun = !this.heibanNoun;
        if (this.heibanNoun) {
          this.odaka = false;
          this.atamadakaNoun = false;
        }
        this.render();
      }
      else if (btn.dataset.inflectiveAction === 'atamadaka-noun') {
        this.atamadakaNoun = !this.atamadakaNoun;
        if (this.atamadakaNoun) {
          this.odaka = false;
          this.heibanNoun = false;
        }
        this.render();
      }
      else if (btn.dataset.inflectiveMode) this.setMode(btn.dataset.inflectiveMode === 'heiban');
      else if (btn.dataset.conjType) {
        this.conjType = btn.dataset.conjType;
        this.render();
      }
      else if (btn.dataset.unit !== undefined) {
        this.mora = parseInt(btn.dataset.unit, 10);
        this.render();
      }
    });

    overlay.addEventListener('input', () => {
      this.modeDrops = {};
      this.mora = this.defaultDrop();
      this.render();
    });

    overlay.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close(null);
      }
      if (e.key === 'Enter') e.preventDefault();
    }, true);
  }

  previewText() {
    return this.readingInput.value.trim() || this.termInput.value.trim();
  }

  unitCount() {
    return inflectiveUnits(this.previewText()).length;
  }

  defaultDrop() {
    return inflectiveDefaultDrop(this.unitCount(), this.heiban);
  }

  openedTerm() {
    return this.termInput.value.trim() === this.compoundTerm;
  }

  conjugationTerm() {
    return this.isConjugation && this.openedTerm();
  }

  validDrop(mora) {
    const count = this.unitCount();
    if (!Number.isInteger(mora) || mora < 1 || mora > count) return false;
    return this.heiban || this.conjugationTerm() || mora < count;
  }

  manualTerm() {
    return !this.isConjugation && !this.noConjugate && !this.setEntry && !this.frozen
      && !(this.conjugationCount > 0 && this.openedTerm());
  }

  nounTailAvailable() {
    return (this.conjugationTerm() || this.manualTerm()) && !this.heiban
      && this.mora !== null && this.mora < this.unitCount();
  }

  atamadakaNounAvailable() {
    return this.nounTailAvailable() && this.mora > 1;
  }

  nounTailShown() {
    return this.nounTailAvailable() && !this.baseForm;
  }

  modeKey() {
    return this.heiban ? 'heiban' : 'kifuku';
  }

  setMode(heiban) {
    if (heiban === this.heiban || this.frozen) return;

    this.modeDrops[this.modeKey()] = this.mora;
    this.heiban = heiban;
    const kept = this.modeDrops[this.modeKey()];
    this.mora = this.validDrop(kept) ? kept : this.defaultDrop();
    this.render();
  }

  render() {
    const text = this.previewText();
    const units = inflectiveUnits(text);
    const tone = inflectiveTone({
      heiban: this.heiban,
      reading: inflectiveReading(this.termInput.value.trim(), this.readingInput.value.trim()),
      mora: this.mora
    });

    const nounTailAvailable = this.nounTailAvailable();
    const odaka = this.odaka && nounTailAvailable;
    const heibanNoun = this.heibanNoun && nounTailAvailable;
    const atamadakaNoun = this.atamadakaNoun && this.atamadakaNounAvailable();
    const tailTone = odaka ? 'tone-odaka'
      : (heibanNoun ? 'tone-heiban' : (atamadakaNoun ? 'tone-atamadaka' : 'tone-low'));

    this.preview.textContent = '';
    units.forEach((unit, i) => {
      const n = i + 1;
      const btn = document.createElement('button');
      const high = this.mora !== null && n <= this.mora;
      const low = n === units.length ? tailTone : 'tone-low';
      btn.className = `ab-inflective-unit ${high ? `tone-${tone}` : low}`;
      if (n === this.mora) btn.classList.add('is-drop');
      btn.dataset.unit = n;
      btn.textContent = text.slice(unit.start, unit.end);
      btn.disabled = this.conjugationTerm() || (!this.heiban && n === units.length);
      this.preview.appendChild(btn);
    });

    for (const btn of this.modeButtons) {
      btn.classList.toggle('is-active', (btn.dataset.inflectiveMode === 'heiban') === this.heiban);
      btn.disabled = this.frozen;
    }

    this.nounRow.classList.toggle('is-hidden', !this.nounTailShown());
    this.atamadakaNounBtn.classList.toggle('is-hidden', !this.atamadakaNounAvailable());
    this.atamadakaNounBtn.textContent = atamadakaNoun ? 'Remove Atamadaka noun' : 'Set Atamadaka noun';
    this.heibanNounBtn.textContent = heibanNoun ? 'Remove Heiban noun' : 'Set Heiban noun';
    this.odakaBtn.textContent = odaka ? 'Remove Odaka noun' : 'Set Odaka noun';

    this.saveBtn.disabled = !this.termInput.value.trim() || !this.validDrop(this.mora);
    this.renderConjugator();
  }

  renderConjugator() {
    const term = this.termInput.value.trim();
    const reading = inflectiveReading(term, this.readingInput.value.trim());
    const conjugated = this.conjugatedTerms.includes(term) ? conjugatorExactTypes(term) : [];
    const available = conjugatorShownTypes(this.heiban, reading, term)
      .map(t => t.id)
      .filter(id => !conjugated.includes(id));
    if (!available.includes(this.conjType)) this.conjType = null;

    const offered = !this.conjugationTerm() && !(this.noConjugate && this.openedTerm()) && available.length > 0;
    const deleting = this.deletingConjugations();
    this.conjTypes.classList.toggle('is-hidden',
      !offered || this.setEntry || (deleting && !this.compoundOffered()));
    this.generateBtn.classList.toggle('is-hidden', (!offered || this.setEntry) && !deleting);
    this.generateBtn.classList.toggle('is-danger', deleting);
    this.deleteEntryBtn.classList.toggle('is-hidden', !this.entryDeletable());

    for (const btn of this.conjButtons) {
      btn.classList.toggle('is-hidden', !available.includes(btn.dataset.conjType));
      btn.classList.toggle('is-active', btn.dataset.conjType === this.conjType);
    }

    const ready = !!reading && !!this.conjType
      && !this.saveBtn.disabled
      && !conjugatorPickTable(this.conjType, reading, this.mora, this.heiban).error;
    this.generateBtn.textContent = deleting
      ? `Delete ${conjugationsLabel(this.conjugationCount)}`
      : `Generate ${ready && this.countConjugations
        ? conjugationsLabel(this.countConjugations(this.conjugationSource(), this.conjType))
        : 'conjugations'}`;
    this.generateBtn.disabled = !deleting && !ready;

    const removing = this.compoundOffered() && this.compound.exists;
    this.compoundBtn.classList.toggle('is-hidden',
      !this.compoundOffered() || (!removing && (this.heiban || !offered)));
    this.compoundBtn.textContent = removing
      ? 'Remove compound downsteps'
      : 'Generate compound downsteps';
    this.compoundBtn.disabled = !removing && !ready;

    this.conjSection.classList.toggle('is-hidden', !offered && !deleting
      && !this.nounTailShown() && !this.entryDeletable()
      && this.compoundBtn.classList.contains('is-hidden'));
  }

  conjugationSource() {
    return {
      term: this.termInput.value.trim(),
      reading: this.readingInput.value.trim(),
      mora: this.mora,
      heiban: this.heiban
    };
  }

  compoundOffered() {
    return !!this.compound && this.openedTerm();
  }

  deletingConjugations() {
    return this.conjugationCount > 0 && (!this.isConjugation || this.baseForm)
      && !this.noConjugate && this.openedTerm();
  }

  entryDeletable() {
    return this.baseForm && this.openedTerm();
  }

  deleteEntry() {
    if (!this.entryDeletable()) return;
    if (!confirm(deleteEntryQuestion(this.compoundTerm, this.conjugationCount))) return;
    this.close({ deleteEntry: true, term: this.compoundTerm });
  }

  applyCompound() {
    if (this.compoundBtn.disabled || !this.compoundOffered()) return;

    const term = this.compoundTerm;
    if (this.compound.exists) {
      this.close({ compound: 'remove', term });
      return;
    }
    this.close({
      compound: 'add',
      term,
      reading: this.readingInput.value.trim(),
      mora: this.mora,
      type: this.conjType
    });
  }

  edit(term, entry = null, options = {}) {
    this.build();

    if (this.resolve) this.close(null);

    this.termInput.value = term || '';
    this.frozen = !!options.frozen;
    this.termInput.disabled = !!options.lockTerm || this.frozen;
    this.readingInput.disabled = this.frozen;
    this.readingInput.value = (entry && entry.reading) || '';
    this.heiban = !!(entry && entry.heiban);
    this.isConjugation = !!(options.conjugation || (entry && entry.conjugationOf));
    this.noConjugate = !!options.noConjugate;
    this.conjugatedTerms = options.conjugatedTerms || [];
    this.countConjugations = options.countConjugations || null;
    this.compound = options.compound || null;
    this.conjugationCount = options.conjugationCount || 0;
    this.baseForm = !!options.baseForm;
    this.setEntry = !!options.setEntry;
    this.panel.classList.toggle('is-set-entry', this.setEntry);
    this.setLabelEl.textContent = '';
    if (options.setLabel) this.setLabelEl.appendChild(options.setLabel);
    this.compoundTerm = term || '';
    this.modeDrops = {};
    if (this.compound && this.compound.mora != null) this.modeDrops.kifuku = this.compound.mora;
    this.odaka = !!(entry && entry.odaka);
    this.heibanNoun = !this.odaka && !!(entry && entry.heibanNoun);
    this.atamadakaNoun = !this.odaka && !this.heibanNoun && !!(entry && entry.atamadakaNoun);
    this.conjType = null;
    this.mora = entry && this.validDrop(entry.mora) ? entry.mora : this.defaultDrop();
    this.render();

    this.overlay.classList.add('is-open');
    if (this.setEntry || this.frozen) this.panel.focus();
    else (options.lockTerm || options.focusReading ? this.readingInput : this.termInput).focus();

    return new Promise(resolve => { this.resolve = resolve; });
  }

  save(conjugate = null) {
    if (this.saveBtn.disabled || this.setEntry) return;
    const nounTail = this.nounTailAvailable() && !conjugate;
    const result = {
      term: this.termInput.value.trim(),
      reading: this.readingInput.value.trim(),
      mora: this.mora,
      heiban: this.heiban,
      odaka: this.odaka && nounTail,
      heibanNoun: this.heibanNoun && nounTail,
      atamadakaNoun: this.atamadakaNoun && nounTail && this.mora > 1,
      nounTail
    };
    if (conjugate) result.conjugate = conjugate;
    this.close(result);
  }

  generate() {
    if (this.generateBtn.disabled) return;
    if (this.deletingConjugations()) {
      if (!confirm(deleteConjugationsQuestion(this.compoundTerm, this.conjugationCount))) return;
      this.close({ deleteConjugations: true, term: this.compoundTerm });
      return;
    }
    this.save(this.conjType);
  }

  close(value) {
    if (this.overlay) this.overlay.classList.remove('is-open');
    const resolve = this.resolve;
    this.resolve = null;
    if (resolve) resolve(value);
  }

  get isOpen() {
    return !!this.resolve;
  }
}

const inflectiveEditor = new InflectiveEditor();
