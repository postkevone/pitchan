# The database

Documentation for the storage layer: how the word list and its example
sentences are laid out in `chrome.storage.local`, and the handful of functions
every other part of the extension goes through to read and write them.

The code files carry no comments. Everything explaining them lives here.

The scripts are plain `<script>` injections sharing one global scope, listed in
load order in `manifest.json` and again at the bottom of `manager.html`:

| File | What it owns |
|---|---|
| `shards.js` | The shard count, the hash, and the two shapes of write |
| `word-store.js` | The pitch data |
| `conjugation-store.js` | The generated conjugations, and the merged view of both stores |
| `sentence-store.js` | The example sentences each word has been seen in |

Load order is a real constraint rather than a preference: every store calls
`pitchShardKeyList` at load time to build its key list, so `shards.js` has
to be there first. The stores are independent of one another.

This folder is loaded by the content scripts, the Manager page, the Live
Preview and the Conjugator page. It is the only place that knows shards exist —
everywhere else, each store is one flat object keyed by word.

---

# Part 1 — What the database layer does

*No programming knowledge needed for this part.*

The extension has to keep two things for every word you have ever tagged: its
pitch accent, and a few example sentences you have met it in. The browser gives
extensions a small storage area to keep such things in, and this folder is the
layer that decides how they are arranged in it.

The interesting problem is **the cost of a single edit**.

Originally the whole word list lived under one name, like one enormous
document. That meant every edit rewrote all of it. Tag one word from a video
and the browser would write the entire list back to disk, then hand a complete
copy of both the old and the new version to every video tab you had open, each
of which had to read both from start to finish and compare them to work out
which single word had changed. At twenty thousand words that is more than a
megabyte written and several megabytes read — for one keystroke.

So the list is **split into 64 pieces** instead. Which piece a word belongs to
is decided by a calculation on the word itself, so it never moves, and every
page can work it out on its own with no index to keep in step. Now an edit
rewrites only the piece holding that word — a few hundred entries — and the
browser names that piece when it announces the change, so a listening tab reads
and compares a sixty-fourth of what it used to.

Two separate collections are built on the same scheme:

- **The word store** — the pitch data. Everything in it is something you
  deliberately did, so a write here is always a real change and always worth
  redrawing the page for.
- **The sentence store** — the lines each word has been seen in. These are
  written automatically as a video plays, on almost every subtitle line, and
  they change nothing about how a word looks. Keeping them in the same place as
  the pitch data would mean repainting every caption on screen every time a
  line went past, so they are kept deliberately apart.

Both use the same calculation, so a word's pitch data and its sentences always
sit at the same numbered piece of each — but they are separate collections and
writing one never disturbs the other.

The rest of the extension sees none of this. It asks for the database and gets
one plain list back; it says which words it changed and this layer works out
which pieces to rewrite.

---

# Part 2 — The files

## `shards.js`

What both stores have in common, and nothing about either of them.

- `PITCH_DB_SHARDS` — How many pieces a store is split into.
- `64`: enough that an edit rewrites a small slice, few enough that loading a
  store is one storage read of a bounded number of keys. Changing this number
  rehashes every word in both stores, so it would need a migration of its own.

---

- `pitchShardKeyList(prefix)` — Builds the list of names one store lives under.
- Returns `"<prefix>00"` … `"<prefix>3f"`, the index in two-digit hex. Called by
  each store as it loads, which is why `shards.js` must load first.

---

- `pitchShardIndex(word)` — Works out which piece a word belongs to.
- FNV-1a over the string's code units: cheap, allocates nothing, and spreads
  the CJK range these keys are mostly drawn from evenly enough that no shard
  ends up carrying a disproportionate slice. **Whatever this returns has to
  stay stable forever** — it is the only record of where a word was put, since
  there is no index. Both stores share it, so a word's pitch data and its
  sentences always sit at the same index of each.

---

- `shardsFor(all, words, keyOf)` — Builds the write for an ordinary edit: just
  the pieces holding the words that changed.
- Returns a patch ready for `storage.local.set`, leaving every other key
  untouched — the whole point of the split. Each shard is rebuilt from the
  store rather than edited in place, so a word deleted since the last write is
  simply absent from what goes out. That has one consequence callers must
  respect: **a deleted word has to be named as changed like any other**, since
  it is no longer in the store to be found by any other means.

---

- `allShardsFor(all, keys, keyOf)` — Builds the write for a change that could
  have touched anything: an import or a bulk delete.
- Shards left empty are written as empty objects rather than omitted, so the
  set of keys stays fixed and a reader never has to tell "nothing here" from
  "not written yet". `keys` and `keyOf` have to belong to the same store: this
  indexes straight into the patch that `keys` built, so a `keyOf` naming
  something outside them throws rather than quietly dropping a word. The store
  comes first in the parameter list, as it does in `shardsFor` — the two differ
  only in which shards they rebuild, so they should not differ in how they are
  called.

---

## `word-store.js`

The pitch data, keyed by word:
`{ "食べる": { accent: 2, mora: 2, date, modified, note, symbols, … } }`.

`symbols` holds the marks attached to the word, each `{ id }` or
`{ id, mora }`, with `id` naming a symbol defined under `pitchSymbols`. One id
is reserved and names no stored definition: `compound-downstep`, the built-in
mark a Heiban verb and its conjugations get for the mora they drop after in a
compound verb. See `COMPOUND_DOWNSTEP` in `content/content.MD`.

A verb or i-adjective tagged as Inflective is keyed by its term the same way and
adds one field no other accent has, its optional reading:
`{ "蘇る": { accent: 'Inflective', mora: 3, reading: 'よみがえる', … } }`. It
can also carry `heiban`, `odaka`, `heibanNoun` and `atamadakaNoun`, flags that
are absent when off. The
fields are described with `inflective-editor.js` in `content/content.MD`. Nothing
about the stores changes for them.

The accent is named for being a word that inflects, not for its tone: it is in
either Kifuku or Heiban mode.

A verb the Conjugator has conjugated carries one more field, `conjugates`, the
type it was conjugated as (`'ichidan'`, `'godan'`, …). Its conjugations are
**not** in this store: they are in `conjugation-store.js`.

A conjugated Set, made by the popup's {8} button from a Set ending in a
conjugated verb, is a Set entry with the same fields:
`{ "バカにした": { accent: 'Set', delimiters: [1, 2], overrides: [{ active: true, accent: 0 }], conjugationOf: 'バカにする', conjugationType: 'suru', … } }`.
Its `delimiters` and `overrides` are copied from the Set it was made from, and
`conjugationOf`, `conjugationType` and `conjugationAux` mirror the verb's
conjugation it was made from (バカにしちゃった is a conjugation of
バカにしちゃう). When the verb's slot was overridden, that slot holds the
conjugated Inflective override instead.
The Manager lists it under that verb, and deleting the verb deletes it. See
`conjugator/conjugator.MD`.
A conjugated Set is never deleted on its own, only switched OFF: `off: true`
on its entry. An OFF Set stays in the database and in the view, so its family
(`conjugationOf`) is unbroken and a second {8} still finds it as already
generated, but `PitchStorage.getEntry` and `hasWord` treat it as absent, so the
subtitles do not draw it. The Manager imports the field with the rest of a
conjugated Set; the export carries it like any other field.
The export leaves out every conjugated Set that {8} would make again unchanged,
and the import makes them again from the base Set and the current tables, so
an import follows the tables the way a verb's conjugations do. Only a Set
switched OFF or edited is written as it is. The one time such a Set is
deleted is on import, when the verb form it was made from is no longer one of
its verb's conjugations (its row was removed from the Conjugator's tables).
See *Conjugated Sets* and `orphanConjugatedSets` in `manager/manager.MD`.

This is the store an edit writes to, so a write here is always a real change
and always worth redrawing for — the things that change as a video plays live
elsewhere, in `sentence-store.js` and under the `pitchCounts` key.

- `PITCH_DB_PREFIX` / `PITCH_DB_KEYS` — The names the word database lives
  under.
- `pitchDB_00` … `pitchDB_3f`, built from the prefix at load time.

---

- `pitchShardKey(word)` — The name of the piece holding one word.
- Indexes `PITCH_DB_KEYS` by the shared hash.

---

- `isPitchShardKey(key)` — Is this one of the word database's names?
- Used to pick the relevant entries out of a storage change, which may also
  carry counts, colors, symbols or example sentences.

---

- `loadPitchDB()` — Reads the whole database back as one flat list.
- One storage call over every shard, merged.

---

- `pitchShardsFor(db, words)` — The write for an ordinary edit.
- `shardsFor` bound to this store's key function. A deleted word has to be
  named like any other.

---

- `pitchAllShards(db)` — The write for an import or a bulk delete.
- `allShardsFor` bound to this store's keys and key function.

---

## `conjugation-store.js`

The conjugations the Conjugator generated, keyed by term and then by the verb
they belong to:
`{ "食べない": { "食べる": { mora: 2, reading: 'たべない', conjugationOf: '食べる', conjugationType: 'ichidan', date, modified } } }`.

They live apart from the word store because the word store has one entry per
term, and a conjugation has to be able to share its term:
- with a **custom entry** the user made with the same text, and
- with **another verb's conjugation** spelled the same way (行った from 行く
  and from 行う, a *conflict*).

The verb is the second key, so the pair (term, verb) is unique. The verb is
always a word of the word store, the top of the family, even for a 〜ちゃう
form, whose `conjugationOf` is its head (食べちゃった → 食べちゃう).

A record's fields:

| Field | Holds |
|---|---|
| `mora` | The drop the Conjugator generated. Never edited |
| `reading` | Left out when it is the term itself |
| `heiban` | The verb's mode, when Heiban |
| `conjugationOf` | The verb, or the 〜ちゃう head a form was built on |
| `conjugationType` | The verb's type, or `'auxiliary'` for a 〜ちゃう form |
| `conjugationAux` | On a 〜ちゃう head: `'chau'`, `'chimau'` or `'toku'` |
| `date`, `modified` | When it was created and last changed. `date` orders conflicts |
| `off` | `true` when the conjugation is switched OFF. Absent when ON |
| `override` | `{ odaka }`, `{ heibanNoun }` or `{ atamadakaNoun }`: the conjugation set as a noun in the Inflective popup. The only thing about a conjugation that can be edited; its drop never is (switch it OFF and make a custom entry instead). A `mora` an older record still holds here is ignored |
| `symbols` | The record's own compound downstep, and nothing else |

**One rule holds across the two stores: a term with a custom entry has all its
records OFF.** A record created for such a term is created OFF, writing a
custom entry switches its term's records OFF, and a record cannot be switched
ON while the custom entry exists.

### One key per verb, holding only what generation cannot redo

In memory the store is keyed by term, as above. In storage it is keyed by
**verb**: one key per verb, `pitchForms_<verb>` (`pitchForms_食べる`). This
store does not use the 64 shards. Keyed by verb, a Generate writes one key, a
Delete removes one, and an OFF switch, an override or a compound downstep
rewrites only its own verb's key.

**A verb's records are not stored, only how they differ from what the
Conjugator generates.** A verb has about 2,100 conjugations, and almost all of
them are exactly what `conjugatorPlan` produces from the verb's entry and the
Conjugator's switches. One database (6,106 words, 422 verbs, 901,448 records)
took 38.6 MB stored in full and had to be read, parsed and indexed by every
page and frame before anything could be drawn: about 1.8 s even with the lazy
view, plus Chrome's own read of the 38.6 MB. Stored as differences it is 32 KB;
only 31 of its records differ from what the engine generates. Pages now load in
tens of milliseconds and generate a verb only when one of its forms can be on
screen (see *The store in memory* below).

The value is a **JSON string** of this shape:

```
{ p: '食', l: 12, n: 2136, d: 1792…, m: 1792…,
  r?: { 食べた: { …full record… }, … },
  x?: ['食べさせ…', …] }
```

- `p` — The longest prefix every one of the verb's terms starts with, how a
  page knows which verbs a piece of text could be a form of without generating
  them. Almost always 1 to 5 characters; empty only for ある, くる and する.
- `l` — The length of its longest term, so the scanner's search bound
  (`conjugationReach`) is right before anything is generated.
- `n` — How many records it has, so the Manager can show the count of a verb it
  has not generated.
- `d` / `m` — The `date` and `modified` most of its records share. A Generate
  gives all its records one stamp.
- `r` — Every record that is not exactly the generated one with `d` and `m`,
  in full: OFF switches, overrides, compound downsteps, other dates. An OFF set
  because a custom entry exists is stored here too, never inferred from the
  word store, so deleting the custom entry later leaves it OFF, as before.
- `x` — Generated terms the verb does not have. Empty in practice (a Generate
  saves every planned form and the Conjugator page's Apply keeps them in step
  with the switches); kept so a write never loses or gains a record.
- A string rather than the object itself because Chrome reads a nested
  object into storage values node by node, which was several times slower than
  reading a string and `JSON.parse`-ing it. A value that is not a string, or
  has no `p`, is not read.
- Generating depends on the conjugation rules, so **a record that was never
  changed follows the current rules**, as an import always did: a change to a
  table reaches every verb on its next load, and only records in `r` stay as
  they were.

- `PITCH_VERB_PREFIX` — `'pitchForms_'`. `pitchVerbKey(base)`,
  `isPitchVerbKey(key)` and `pitchVerbBase(key)` convert between a verb and its
  key.
- `PITCH_RETIRED_VERB_PREFIXES` — `pitchVerb_` (full records, one key per
  verb) and `pitchConj_` (term shards), the two layouts this replaced.
  `pitchAllVerbWrites` removes their keys. They are not read: a database is
  moved over by exporting it with the old version and importing it with this
  one.
- `loadPitchVerbs()` — Lists the keys (`storage.local.getKeys`), reads every
  `pitchForms_` one and returns a `Map` from verb to its parsed value. Nothing
  is generated here.
- `readVerb(text)` / `readVerbPatch(patch)` — Parse one stored value (`null`
  when it is not one), or every value of a write, into that same `Map`.
- `verbBaseline(base, words, toggles, date, modified)` — The records the
  Conjugator would generate for a verb today: `conjugatorPlan` on its entry,
  each form through `conjugatorRecord`, stamped with `date` and `modified`.
  Empty when the verb's entry cannot conjugate.
- `packVerb(conj, base, words, toggles)` — The stored value of one verb: its
  records compared with the baseline (`sameRecord`, every field; objects such
  as `override` by their JSON). `null` for a verb with no records.
- `expandVerb(base, info, words, toggles)` — The other direction: the baseline
  without `x`, with `r` laid over it as copies.
- `pitchVerbWrites(conj, bases, words, toggles)` — `{ patch, remove }` for the
  named verbs: each one's packed value as a JSON string, or its key to remove
  when it has no records. Callers `set` the patch and `remove` the keys. The
  `words` and `toggles` are the ones the records belong to, which for the
  Conjugator page's Apply are the new switches. It also hands each verb's new
  value to the store, so its prefix, length and count stay current.
- `pitchAllVerbWrites(conj, words, toggles)` — The same for every verb, used by
  the Manager's import. It also removes every stored `pitchForms_` key it does
  not write and every key of a retired layout.

### The store in memory

`createConjugationStore(words, toggles, verbs)` builds the term-keyed object
everything reads, as a `Proxy` that **generates a verb the first time a term
it could produce is asked for**. Code reads it exactly as a plain object —
`conj[term]`, `conj[term][base]`, `term in conj` — and never has to ask for a
verb first.

- It holds the stored value of each verb, a `Map` from prefix `p` to the verbs
  with that prefix, and the set of verbs generated so far. Verbs with an empty
  prefix (ある, くる, する) are generated straight away, about 9 ms.
- Reading a term (`get`, `has`) first generates every verb not yet generated
  whose prefix starts the term: at most five `Map` lookups, one per prefix
  length. A verb takes about 5 ms. On 4,344 real subtitle lines a line seen
  first needed 6 verbs at the median (about 30 ms), 16 at worst, and a verb
  stays generated for the life of the page.
- Listing the keys (`Object.keys`, `for … in`) generates every verb, about
  1.8 s for the database above, so only what truly needs all of them may
  iterate the store: the export, the Manager's conjugation search and its
  override / OFF filters, the Conjugator page's Apply.
- The store's own generation writes straight into the object behind the
  `Proxy`, so filling one verb never triggers the generation of another.
- `generateStoredVerb`, `dropStoredVerb`, `setStoredVerb`,
  `ensureConjugationTerm`, `ensureStoredVerb`, `ensureStoredVerbs` — The
  pieces of the above, on the store's private state.
- `ensureAllConjugations(conj)` — Generates every verb. Does nothing on a plain
  object.
- `setConjugationToggles(conj, toggles)` — The switches later generation uses.
  A page calls it when `conjugatorToggles` changes, before it merges the verb
  keys that arrived in the same change.
- `conjugationBases(conj)` — Every verb the store holds, from the stored
  values, without generating.
- `conjugationTermsOf(conj, base)` — The `Set` of one verb's terms, generating
  the verb first.
- `storedConjugationCount(conj, base)` — How many records a verb has: `n` for
  one not generated yet, the real count otherwise.
- `conjugationReach(conj, bases)` — A `Map` from first character to the longest
  term starting with it, for the named verbs or all of them, from `p` and `l`
  without generating (from the terms themselves for a verb with no prefix).
- `mergeVerbChange(conj, base, oldText, newText)` — Applies one
  `storage.onChanged` entry for a verb's key and returns the terms that
  changed. A verb this page has generated is generated again from the new
  value, and the terms whose record differs are returned. One it has not
  generated has never been on screen here, so only its stored value is
  replaced; a verb that is new is generated, and all its terms returned, since
  captions on screen may hold its forms.

---

- `lazyPitchView(words, conj, cache)` — The merged view everything that draws
  a word reads: `words`, plus, for each term `words` does not have, the
  conjugation shown for it. It is a `Proxy` that works each term out when it is
  first read, not a table built up front. A database can hold close to a
  million generated conjugation records (6,106 words gave 901,448), and
  building every one of their entries on load took about 1.25 s and the memory
  of a million objects, on every page and every frame the content scripts run
  in, while a page only ever reads the few terms on screen. A custom entry is
  returned straight from `words`, a term with no records is `undefined` at
  once, and only an entry built from a record is kept in `cache`, so the
  scanner's many failed lookups cost nothing and are not stored. Only
  `view[term]` works: the view lists no keys and `in` is always false, so
  nothing may iterate it.
- `pitchViewEntry(term, words, conj)` decides one term: the custom entry when
  there is one; otherwise the newest record (by `date`) that is not `off`
  (`shownConjugation`); otherwise nothing. A record becomes a view entry
  through `conjugationRecordView(base, record)`: `accent: 'Inflective'`, the
  record's fields, the override's drop and noun flags in place of the
  generated ones, and `conjugationBase`, the verb. `off` and `override` are
  left out, deleted only from the views of records that hold them, so the
  ordinary view keeps the fast object shape.
- The owner of the view passes in the `cache` `Map` so it can drop the terms a
  write or an outside change touched (`PitchStorage.forgetViewEntries`), or
  all of them (`cache.clear()`). Every write and every outside change has to.

---

- `conjugationBaseIndex(conj)` — The verb index: a `Map` from verb to the set
  of its terms, kept in a `WeakMap` beside the `conj` object it describes. It
  is built on first use and then kept up to date by `addConjugationRecord` and
  `removeConjugationRecord`, so **every change to `conj` must go through those
  two**. Replacing `conj` with a new object (a load, an import) gets a
  new index automatically. On a store it generates every verb first, since the
  index is only complete then; ask `conjugationTermsOf` for one verb instead.
- `conjugationRecordsOf(conj, base)` — Every `{ term, record }` of one verb,
  read from the index, so it costs the verb's size, not the store's.
- `addConjugationRecord`, `removeConjugationRecord` — Put or take one record,
  dropping the term when it has none left, and keep the verb index in step.
  On a store, adding first generates the verb if it is stored, so its other
  records are not lost, and marks a new verb as generated.
- `claimConjugationTerm(conj, term, stamp)` — Switches every record of the
  term OFF, for a custom entry written over it. Returns whether any changed.

---

## `sentence-store.js`

The lines each word has been seen in:
`{ "食べる": { list: ["ご飯を食べる", …], dates: [1740000000000, …], auto: false } }`.

Sharded exactly like the word store and by the same hash, but kept apart from
it, because these are written on almost every subtitle line and change nothing
about how a word is drawn. `auto` is left out entirely while it is on, which is
the default, so a store of ordinary words carries nothing but their sentences
and when each was met.

`dates` holds when each sentence was met, one timestamp per entry of `list`
and in the same order. The latest of them is when the word was last met, which
is what the Manager's **Last seen** sort orders by. A position can be `null`
when a sentence has no recorded date.

The dates sit here rather than beside the word's own `modified` date for the
reason this store exists at all: a stamp on the entry would put a word shard
through storage on every subtitle line and broadcast the pitch data with it,
while here it rides along in a write that was already happening. A date is
written at the one moment its sentence is added, which is also what keeps it in
step with the counter — both move together or neither does.

- `PITCH_SENT_PREFIX` / `PITCH_SENT_KEYS` — The names the example sentences
  live under.
- `pitchSent_00` … `pitchSent_3f`.

---

- `SENTENCE_HISTORY` — How many example sentences a word keeps.
- `5`, most recently discovered first. A sentence the word already holds —
  whole, or as part of a longer one — is ignored outright: not stored twice,
  and not moved back to the front. So the list can never hold the same sentence
  twice, and its order is when each was first met rather than last seen.
  Declared here because both sides need it: the content script enforces it as
  lines go past, and the Manager trims an imported file to the same length.

  This limit also bounds how well the extension can tell a re-play from a fresh
  sighting, since a word's occurrence count now rises only when its list gains
  a line: a sentence that rotates out of the five is new again if it comes
  back. Raising it makes both the examples and the counts more faithful, at the
  cost of a larger sentence store. See `countLine` in `content.MD`.

---

- `SENTENCE_CONTEXT` — How much text around a word its example may hold.
- `100` characters, on top of the word itself, so the longest example is
  100 + the word's length. Half of it belongs to each side of the word; a side
  that cannot use its half hands the rest to the other. See `sentenceExcerpt`.

---

- `SENTENCE_ENDERS` / `SENTENCE_CLOSERS` — Where a sentence ends.
- An ender is `。` `｡` `！` `？` `!` `?`. Subtitles rarely carry `。`, which is why
  the exclamation and question marks count too. A closer is a closing bracket
  or quote (`」` `』` `）` …): directly after an ender it belongs to the sentence
  that just ended, so 「暑い。」と言った。 splits after the `」`, not before it.
  The straight quotes `"` and `'` are left out because they open as often as
  they close.

---

- `SENTENCE_BREAK` / `SENTENCE_JOIN` — What a line break becomes in the text a
  sentence is cut from.
- `SENTENCE_BREAK` is `\n` and ends a sentence, exactly like an ender, without
  being kept. `SENTENCE_JOIN` is a single space and is ordinary text. Which of
  the two a caller writes at a line break is its own decision — see
  `SubtitleScanner.sentenceSource` in `content.MD` — and that is the whole
  difference between a caption (lines wrap mid-sentence, so they are joined)
  and the Live Preview (lines are pasted text, so they are separated).

---

- `SENTENCE_FILLER` — What does not count as text when asking whether an
  example says anything: whitespace, punctuation and symbols. Used by
  `sentenceIsBare` only.

---

- `sentenceExcerpt(text, start, end)` — The example for the word at
  `start`–`end` of `text`: its sentence, or a window on it when the sentence is
  too long.
- The sentence runs from the nearest boundary before the word to the nearest
  one after it. A boundary is an ender, a `SENTENCE_BREAK`, or the edge of the
  text; the ender itself, and any enders and closers directly after it, are
  kept at the end.

  **One rule covers every length.** Each side starts with half of
  `SENTENCE_CONTEXT` and takes what its side of the sentence has, up to that.
  Whatever is still unspent is then offered to the left, and after that to the
  right. A sentence that fits is therefore kept whole; a long text with no
  boundary near gets 50 characters each side; and a word with a boundary close
  on one side gets the remainder on the other — up to the full 100, or to that
  side's own boundary, whichever comes first.

  `sentenceReachBefore` and `sentenceReachAfter` are the two scans, each
  returning how many characters its side has to give. Neither looks further
  than `SENTENCE_CONTEXT` characters from the word, since nothing beyond that
  could be kept anyway. That is what keeps a pasted page of text without a
  single `。` from being walked end to end once per word.

  The cut never lands inside a surrogate pair (`sentenceSplitsPair`) — it gives
  up that one character instead — and whitespace at either end is trimmed. The
  enders and closers count toward the 100 like any other character.

---

- `sentenceIsBare(line, word)` — Is this example nothing but the word?
- True when the line has no more text than the word once `SENTENCE_FILLER` is
  taken out of both: 食べる, 「食べる。」. Such a line shows the word in no
  context, so it is neither kept nor counted — which also means a caption that
  is one word and nothing else does not raise that word's count. `ー` is a
  letter, not punctuation, and is never taken out.

---

- `mergeSentence(list, line, dates, stamp)` — Where a new example goes in a
  word's list, and what date it takes.
- `dates` is the list's dates, position for position (`sentenceDates` supplies
  it), and `stamp` is the date a genuinely new sentence is given. Three
  outcomes, and the caller counts the word on the last one only:
  - **A held sentence contains it** — `null`. This covers the exact repeat and
    the shorter cut of a sentence already held. Nothing changes, and nothing is
    moved back to the front.
  - **It contains held sentences** — `{ list, dates, added: false }`. It is the
    longer version of them, so it takes the place of the first and the others
    are dropped. The same sentence, so not a new sighting: it keeps the date of
    the one it replaced, and `stamp` is not used.
  - **Neither** — `{ list, dates, added: true }`, with the line at the front
    carrying `stamp`, and both arrays cut to `SENTENCE_HISTORY`.

  The two arrays are built from one list of `{ text, date }` pairs, so they
  cannot come out of step. Returns new arrays rather than changing the ones it
  was given. A held sentence with no date keeps `null`.

---

- `sentenceDates(record)` — The date of each sentence in a record, position for
  position with `list`.
- The one reader of `dates`, so everything else can treat the two arrays as
  aligned without checking. A position with no number is `null`, and so is
  every position of a record with no `dates`.

---

- `sentenceLastSeen(record)` — When the word was last met: the latest of its
  sentence dates, or 0.
- The latest, not the first: a longer cut of an old sentence keeps the old
  date and its place, so the newest date is usually at the front but is not
  guaranteed to be.

---

- `pitchSentKey(word)` — The name of the piece holding one word's sentences.
- The counterpart of `pitchShardKey`, over the same hash — which is why a
  word's pitch data and its sentences share an index.

---

- `isPitchSentKey(key)` — Is this one of the sentence store's names?
- The counterpart of `isPitchShardKey`, used the same way.

---

- `loadPitchSentences()` — Reads the whole sentence store back as one flat
  list.
- One storage call over every shard, merged. A key that is not there simply
  means no sentences have been recorded in that shard yet.

---

- `pitchSentShardsFor(sentences, words)` — The write for the words just seen on
  screen.
- `shardsFor` bound to this store's key function. A deleted word has to be
  named like any other.

---

- `pitchAllSentShards(sentences)` — The write for an import or a bulk delete.
- `allShardsFor` bound to this store's keys and key function.

---

# Part 3 — Reference

## Storage keys this folder owns

| Key | Holds | Written by |
|---|---|---|
| `pitchDB_00` … `pitchDB_3f` | The pitch data, a shard at a time | `PitchStorage.sync`, and the Manager |
| `pitchForms_<verb>` | How one verb's conjugation records differ from the generated ones | `PitchStorage.write`, the Manager, and the Conjugator page's **Apply** |
| `pitchSent_00` … `pitchSent_3f` | The example sentences | `PitchStorage.flushCounts`, and the Manager |

Keys the rest of the extension keeps beside these, which this folder does not
touch: `pitchCounts`, `pitchSymbols`, `colors`, `urlConfig`,
`conjugatorToggles` (the Conjugator's switches), and the popup's five settings.

## Who calls this

| Caller | Uses |
|---|---|
| `content/pitch-storage.js` | `loadPitchDB`, `loadPitchVerbs`, `createConjugationStore`, `setConjugationToggles`, `pitchVerbWrites`, `mergeVerbChange`, `conjugationTermsOf`, `conjugationReach`, `lazyPitchView`, `claimConjugationTerm`, `loadPitchSentences`, `pitchShardsFor`, `pitchAllShards`, `pitchSentShardsFor`, `isPitchShardKey`, `isPitchSentKey`, `sentenceExcerpt`, `sentenceIsBare`, `mergeSentence`, `sentenceDates`, `SENTENCE_BREAK` |
| `manager/storage.js` and the import/export path | the same loads and writes, plus `storedConjugationCount`, `readVerbPatch`, `pitchAllVerbWrites` and `pitchAllSentShards`; the import also cuts and merges with `sentenceExcerpt`, `sentenceIsBare` and `mergeSentence`; `sentenceDates` and `sentenceLastSeen` for the viewer, the Last seen sort and the export |
| `content/subtitle-scanner.js` | `SENTENCE_JOIN` |
| `preview/preview.js` | `SENTENCE_BREAK` |
| `manager/word-list.js` | `SENTENCE_HISTORY` |
| `conjugator/conjugator.js` | `loadPitchVerbs`, `createConjugationStore`, `pitchVerbWrites` |

## If you change the database layer

- Keep the code comment-free and update this document instead.
- **`pitchShardIndex` is frozen.** Changing the hash, or `PITCH_DB_SHARDS`,
  moves every word to a different key and orphans everything already stored. A
  change to either needs a migration written first.
- Any write must name every word it changed, deletions included — `shardsFor`
  rebuilds a shard from the store, so a deleted word is only removed from
  storage if its shard is among the ones being rewritten. For conjugations the
  same holds per verb: a write names every verb whose records changed, and
  `pitchVerbWrites` rebuilds each of their keys from the store.
- Change `conj` only through `addConjugationRecord` and
  `removeConjugationRecord` (or replace the whole object), or the verb index
  goes stale.
- A new store built on this scheme goes in its own file, gets its own prefix,
  and loads after `shards.js`. Give it its own `is…Key` predicate, or storage
  listeners elsewhere cannot tell its changes from another store's.
- Anything written here reaches every frame of every tab. Before adding a store
  that changes as a video plays, check that its listeners will not repaint on
  it — that is exactly why the sentences are not in the word store.
