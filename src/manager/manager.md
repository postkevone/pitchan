# The Database Manager

Documentation for the scripts behind the full-page word list that opens from
the popup's **Database Manager** button: the place where every word you have
tagged can be searched, looked over, filtered, imported and exported. An entry
is not edited on its row: clicking the word opens the Live Preview on it, and
that window is the one place an entry is changed from here.

The code files carry no comments. Everything explaining them lives here.

The page is built from seventeen scripts sharing one global scope, listed in
load order at the bottom of `manager.html`. Before them it loads the three
`database/` files and `content/constants.js`, the constants and small pure
helpers this page shares with the content scripts and the Live Preview (accent
names, default colors and site patterns, Set limits and braces, symbol helpers,
`formatDate`, and the preview frame's message names). See `content/content.MD`.
One more script is borrowed from the content scripts,
`content/inflective-editor.js`, loaded straight after `helpers.js`: the list
reads `inflectiveLayout` from it, the rule for where an Inflective word's pitch
drops, to colour such a word the way a subtitle does. The popup the same file
holds is never opened by this page. See `content/content.MD`. The Conjugator's
files (`conjugator/registry.js`, `godan-endings.js`, `rules/*.js`, `engine.js`,
`report.js`) load just before it, and `conjugator/panel.css` after
`manager.css`. Of those the page calls `conjugatorDescendants`, when a verb is
deleted, `CONJUGATOR_VERB_TYPES`, `conjugatorCategory` and `conjugatorTypeOf`
for the **Has conjugations** toggles, and `conjugatorSetVerb` to tell which
Sets can be conjugated. See
`conjugator/conjugator.MD`. It also loads `database/conjugation-store.js`, the
conjugation records it lists under each verb and the merged view it reads Set
pieces from (`database/database.MD`).

| File | What it owns |
|---|---|
| `state.js` | Shared state, constants, and the cached element references |
| `helpers.js` | Small pure helpers with no state of their own |
| `storage.js` | Every read and write of storage, and cross-page syncing |
| `colors.js` | The palette pickers, and the stylesheet generated from them |
| `sets.js` | Sets: words split into sub-words that can override their own pitch |
| `symbols.js` | The symbol model as the word list uses it, and the chips a word's marks are drawn as |
| `word-list.js` | What the list shows and how a row is built |
| `word-editing.js` | Deleting a word, the one change a row still makes itself |
| `row-selection.js` | Selecting several rows with Ctrl/Cmd and Shift, and deleting them together |
| `preview-window.js` | The Live Preview window, opened from a word in the list: the only editor |
| `sentences.js` | The example-sentence viewer, opened from a word's count |
| `toolbar.js` | Search, filters, sort and the page menus |
| `export-format.js` | The compact shape an export is written in, and the zip it is packed into |
| `import-export.js` | Writing the whole database and every setting out as one file, and reading one back over them |
| `url-settings.js` | Which sites the extension runs on |
| `bracket-settings.js` | The braces drawn around a Set, one pair per nesting level |
| `symbol-settings.js` | Defining, editing, reordering and deleting symbols |
| `main.js` | Startup |

Load order is a real constraint rather than a preference: `content/constants.js`
goes before this page's own files because they read its names as they load,
`state.js` goes first among them because every file after it attaches listeners
to the elements it caches, and
`main.js` goes last because it calls into almost all of them.

---

# Part 1 — What the Manager does

*No programming knowledge needed for this part.*

The Manager is the full view of your word list. The video overlay lets you tag
a word in one click while watching; this page is where you go to look at what
you have collected. It shows every word, when you added it, when you last
edited it, how many times you have seen it, the sentences you met it in and
when you met each one, whether it has a note, and every mark you have attached
to it.

**A row is for reading, not for editing.** It has no dropdowns and no fields.
To change a word, click it: the Live Preview opens on that word in a window of its own,
with the same popup the video overlay uses, and whatever you change there is
shown in the list straight away. There is one way to edit an entry, so a change
to how editing works is made in one place. The only thing a row does on its own
is **Delete**.

What a row tells you without opening anything:

- **Its tint is its accent.** Blue, red, yellow, green and purple are Heiban,
  Atamadaka, Nakadaka, Odaka and Inflective, in the colors you picked. A **No
  Downstep** word has a pale grey-white tint; an **Unknown** word and a **Set**
  have none, which is how those are told apart from No Downstep.
- **A drop chip** comes first among its marks when the word has a mora drop
  that cannot be read off the word itself: a Nakadaka word, and an Inflective
  word whose pitch drops inside its kanji. It holds the number of the mora the
  pitch drops after, and its border is the color that drop is drawn in over a
  video. A Nakadaka word saved without a drop has no chip. Neither has an
  Inflective word whose drop is on its first mora: it is drawn in the
  Atamadaka color, and that color already says where it drops.
- **A `Note` chip** follows when the word has a note. Hover it to read the
  note. A word without a note has no chip.
- **Its symbols** follow, four to a line, as chips in their own colors. A
  numeric symbol shows the number it carries on that word. They are labels
  only; clicking one does nothing.
- **A Set lists its sub-words underneath.** A sub-word the Set overrides is
  painted in two halves: the left half is the color of the word's own entry,
  the right half the color the Set draws it in. A red frame around the right
  half means the override repeats what the entry already says and can be
  removed. `SUBSET`, at the right end under the Delete button, marks a sub-word
  that is a Set of its own.
- **A sub-word's drop chip is under the drop chips of the rows**, in the column
  that starts under the Kifuku color at the top of the page. It is the drop the
  Set draws the sub-word with: the entry's own, or the override's when there is
  one. When an override replaced a drop, the one it replaced is shown too, in
  the left half, ending under the right edge of the Nakadaka color. So `3` on
  the left and `2` on the right reads as a drop moved from the third mora to
  the second.

Three ideas run through all of the files:

- **The database is held in memory and written back in pieces.** The page reads
  the whole word list once at startup and works on that copy. A write to
  storage names only the words that changed.
- **Another page is editing the same database at the same time.** The Live
  Preview window is one, a video tab is another, and all of them write to the
  same storage. The page follows those outside changes as they happen, and has
  to tell them apart from the echo of its own writes.
- **Typing in a settings field does not save on every keystroke.** The symbol
  and bracket settings update the in-memory copy immediately, but the write
  behind them waits for you to stop typing.

The page is also where three settings live that have nowhere else to go: the
color of each accent, which sites the extension runs on, and the symbols you
define — the marks you can attach to a word, which this page is the only place
to create.

Each color has a small ↺ button beside its name. It puts that one color back to
its default and leaves the others alone.

Verbs and i-adjectives tagged as **Inflective** are listed like any other word.
- Their row has a purple tint, and the word itself is colored by its pitch, the
  way a subtitle draws it. A drop that falls inside the kanji cannot be shown
  by coloring, and is given by the drop chip instead.
- Their mode, reading and drop are changed in the Live Preview window, like
  everything else about an entry.
- The accent filter has two Inflective entries under Nakadaka, one per mode:
  **Inflective (Heiban)** and **Inflective (Kifuku)**. The mode is the one
  picked in the Inflective popup, not the color the word ends up drawn in: a
  Kifuku-mode verb whose drop is on its first mora is drawn in the Atamadaka
  color and is still listed under Kifuku.
- The Toggles menu has a **Has conjugations** row, shown while the accent
  filter reads All, either Inflective option or Set: one toggle per conjugator
  type, 一段 五段 する くる ある イ形容詞. Each one lists the Inflective words
  and the Sets whose conjugations were generated as that type (a Set's type
  is its last verb's, so バカにする is する); several can be on at once,
  and a word then needs to match only one of them. Any of them leaves out every
  other accent and every word without conjugations. Under Inflective (Heiban)
  only 一段 五段 する イ形容詞 are offered, since くる and ある have no Heiban
  tables; under Set all six are. A **None** button, the first in the row,
  lists the Inflective words that have no conjugations, and the Sets that end
  in a conjugated verb but have no conjugations yet: the Sets the popup's {8}
  button could still be used on. A Set that does not end in a verb is never
  listed. None and the type toggles
  exclude each other: while None is on the types cannot be ticked, and while
  any type is on None cannot be ticked.


**Conjugations are switched, never deleted one by one.** A verb's conjugations
are listed under it as records of the conjugation store, and each row has an
ON/OFF switch where other rows have Delete.
- An OFF row is dimmed, and its form is not drawn in captions. When another
  verb has a conjugation spelled the same way (a *conflict*, 行った from 行く
  and 行う), the newest one that is ON is drawn.
- The switch is disabled while the conjugation is OFF and a custom entry with
  the same text exists: that entry has to be deleted before the conjugation
  can be switched ON again.
- Which conjugations exist is decided on the Conjugator page (**Apply**), and
  deleting the verb deletes them all.
- The Toggles menu has two rows for conjugations, shown while the accent
  filter reads All or either Inflective option. **Conjugations toggled OFF**:
  **Can be turned ON** lists the verbs and Sets that have a conjugation or a
  conjugated Set switched OFF that its switch can turn ON again, and **Blocked
  by manual entry** the verbs that have a conjugation switched OFF whose
  switch is disabled, because a custom entry with the same text exists (that
  entry has to be deleted first). One at a time. **Conjugations set as nouns**: **Atamadaka**,
  **Heiban** and **Odaka** list the verbs that have a conjugation set as that
  kind of noun, one at a time. While any of them is on, opening a verb lists
  only the conjugations that match (and the 〜ちゃう heads they hang under).

---

# Part 2 — The files

## `state.js`

Shared state, constants, and the cached element references. Loaded first, so
nothing below can reach for an element that has not been looked up yet — the
startup path runs from a storage callback and cannot rely on where in the file
it happens to land.

### Mutable state

| Name | What it holds |
|---|---|
| `db` | The word database: `{ word: { accent, date, modified, … } }`. `date` is written once when the word is added, `modified` on every edit |
| `conj` | The conjugation store: `{ term: { base: record } }`, a store that generates each verb when it is first read (`createConjugationStore`, `database/conjugation-store.js`) |
| `conjToggles` | The Conjugator's switches (`conjugatorToggles`), which the store generates with and every verb write is packed against |
| `view` | `lazyPitchView(db, conj)`, replaced by the first `renderList` after a data change (`listDataStale`). Each term's entry is worked out the first time it is read. Read wherever the question is how a term is drawn: Set pieces (`sets.js`, `buildSubrow`), `sharedView` and `symbolMatchesFilter` |
| `listMatches` | The predicate of the last `renderList`, used again when a verb is opened while a Conjugations toggle is on |
| `listTextMatches` | The search-text predicate of the last `renderList` (`makeTextPredicate`), or `null` while the search box is empty. Used again when a verb is opened while **Conjugations only** is ticked |
| `counts` | Occurrence counts, in their own storage key, because they change on nearly every subtitle line while the pitch data does not |
| `sentences` | The lines each word was last seen in, held apart for the same reason |
| `urlConfig` | Which default patterns are switched off, and the user's own |
| `symbols` | The symbol definitions, `{ matchMode, list }`. List order is the order everything renders in |
| `currentColors` | The active palette: defaults merged with the user's |
| `conjugationIndex` | The row key → conjugations index, `{ sets, bases, sorted, totals }`, replaced with `view` and filled in one verb at a time as rows ask for it |
| `listDataStale` | Whether `view` and `conjugationIndex` need rebuilding. Set by every save, every change from another page and every count change; cleared by `renderList` |
| `expandedConjugations` | The row keys whose conjugations are listed under them. Kept across renders, so an edit does not fold the list back up |
| `selectedRows` | The row keys of the selected rows (`row-selection.js`). Kept across renders, but pruned by each one to the rows it drew |
| `selectionAnchor` | The row key a Shift+click measures its range from: the last row toggled, or the first row selected by Shift |

### Constants

| Name | What it holds |
|---|---|
| `SYMBOL_KINDS` | What a symbol is, and for a numeric one how its number is drawn. The two numeric forms share the kind control rather than taking a select of their own: picking Numeric always means picking one of them |
| `SYMBOL_COLORS` | The color choices a symbol can take; all but `custom` track a picker at the top of the page. A custom color with nothing chosen falls back to `SYMBOL_CUSTOM_DEFAULT` (`content/constants.js`) |
| `SAFE_SYMBOL_ID` | The only id shape accepted from a file — letters, digits and dashes cannot close a CSS selector or an HTML attribute, which is where an id ends up |
| `PREVIEW_WORD` / `PREVIEW_MORA` | The stand-in word and number the symbol preview hangs its mark off |
| `FILTER_DEBOUNCE_MS` | How long the search box waits after the last keystroke |
| `LIST_COLLATOR` | One shared `Intl.Collator` for every alphabetical comparison in the list. Same order as `localeCompare`, without its cost per call |

Shared with the content scripts and read from `content/constants.js`:
`DEFAULT_COLORS`, `DEFAULT_PATTERNS`, `DEFAULT_SET_BRACKETS`, `SYMBOL_ROLES`,
`COMPOUND_DOWNSTEP` / `withBuiltinSymbols(list)`, and `toSubscript(n)` /
`toSuperscript(n)` for the symbol preview. The compound downstep is not in
`symbols.list`, so it has no row in Symbols Settings and no filter box.

---

## `helpers.js`

`ACCENT_UNKNOWN`, `ACCENT_INFLECTIVE`, `hexToRgba` and `formatDate` come from
`content/constants.js`.

---

- `accentTintKey(accent)` — The one-character key an accent's tint is filed
  under.
- `0`–`3` for the four numbered accents, `k` for Inflective, `n` for No Downstep
  (`null`), and `x` for everything that takes no tint: Unknown, Set, and a
  sub-word with no entry at all. `colors.js` writes one pair of rules per key,
  so the key is all the two functions below have to agree on.

---

- `getBgClass(accent)` / `getOverClass(accent)` — The class that tints a row by
  its accent, and the one that names the accent an override draws in.
- `bg-` and `over-` plus the tint key. A row carries `bg-*` for the accent of
  its own entry. An overridden Set sub-row carries both: `bg-*` for the entry
  and `over-*` for the override, which is what lets it be painted half and half.
  No Downstep has a tint of its own, `bg-n`, so it does not look like an Unknown
  word, which stays untinted on `bg-x`.

---

- `escapeHtml(text)` — Makes text safe to build into markup.
- Escapes `&`, `<`, `>`, `"` and `'`. Rows are built as HTML strings, so every
  value that came from the user or from a file goes through this on the way in.

---

## `storage.js`

Every read and write of storage, and the cross-page syncing that goes with it.

- `watchStorage()` — Follows the database as other pages change it.
- Without this the copy held here goes stale the moment a word is tagged from a
  video, and the next save writes that stale copy back — silently dropping the
  new word. Each kind of change gets the lightest reaction that is correct:
  - **counts** touch one number per row, so the visible cells are patched in
    place rather than re-rendered.
  - **symbols** change every chip and every color, so the definitions and the
    word list are both rebuilt.
  - **sentences** are drawn only in the sentence viewer, so the copy is
    brought up to date, the list is left alone, and the viewer is redrawn
    (`renderSentenceViewer`, which does nothing while it is shut).
  - **word shards** are merged one at a time, so the rest of the database is
    left as it is. A word's shard is fixed by its spelling, so a word never
    moves between two: everything that happened to it is visible in the one.
  - **verb keys** (`pitchForms_<verb>`, one per verb) are merged into `conj`
    with `mergeVerbChange`, which regenerates only the verb that changed, and
    only if this page had generated it.
  - **`conjugatorToggles`** is kept in `conjToggles` and handed to the store
    (`setConjugationToggles`) before the verb keys are merged.

  Any change to the database or the counts marks the list's cached data stale
  (`listDataStale`), so the next `renderList` rebuilds it.

  Two guards run over all of it. The echo of this page's own write is
  recognised and dropped — and **every** key of a multi-shard write has to be
  consumed, not just the first, or a mark left behind would silence the next
  real change to that shard. A word-shard change redraws the list at once and
  unconditionally: the list holds nothing that is typed into, so there is no
  edit a redraw could interrupt, and the change is usually the one the user
  just made in the Live Preview window and is waiting to see. Only the symbol
  and bracket settings, which do hold fields, still check for focus first.

---

- `reapplyEditedField()` — Puts the symbol field currently being typed into
  back onto the data now held, after an outside edit replaced the object it was
  written to.
- Reads the field itself rather than remembering what was typed: the field is
  what the user is looking at, so its value is the one that has to end up
  stored. At most one field has focus, so only one can be mid-edit at a time.

---

- `isEditingSymbols()` — Is the user in the middle of using a control in
  Symbols Settings?
- The guard that holds a redraw of the symbol definitions back — redrawing
  under a focused description textarea would take the text out from under the
  user mid-sentence. The word list has no such guard, having no fields.

---

- `repaintCounts()` — Updates just the occurrence numbers already on screen.
- Rebuilding the list for a count would throw away the scroll position several
  times a minute. Only badges carrying a word track a count: an overridden Set
  piece shows none, and is left alone by having no `data-count-word` to find.

---

- `readSeen(word)` — When a word was last met in a subtitle, as a timestamp.
- The date of its most recent example sentence: `sentenceLastSeen` over the
  word's sentence record (`database/sentence-store.js`). The content script
  dates a sentence at the one moment the word's example list gains it, so this
  date, the counter and the newest example always agree. Zero for a word that
  has never been met.
- Only the "Date last seen" sort reads it. No row shows it, so nothing has to
  be repainted when a sentence shard changes; the list is in the order it was
  sorted into until the next render, as with every other sort.

---

- `readCount(word)` — How many distinct sentences a word has been met in.
- Not how many times it was on screen: the content script raises a word's
  counter only when that word's example list gains a line, so re-watching a
  scene does not move it. See `countLine` in `content.MD`. Falls back to
  **zero** — a word
  no counter has been written for has been met in no sentence, and reporting one
  would both overstate it and, since the content script adds to whatever this
  returns, leave every newly tagged word one ahead for good.

---

- `saveCounts()` — Writes the counts on their own, and marks the list data
  stale, since the conjugation order depends on the counts.
- Separate from `saveDB`, so editing a count-adjacent thing never rewrites the
  whole pitch database.

---

- `writeStorage(items, callback)` / `removeStorage(keys, callback)` /
  `isSelfWrite(key)` / `selfWrites` — Write or remove keys, and mark the change
  so its own echo can be recognised. Both go through `trackSelfWrites`, since a
  removed key fires `onChanged` like a written one.
- `chrome.storage.onChanged` fires for every write including our own, so a save
  used to be followed by the full reaction to an outside edit — symbol rows
  rebuilt, dynamic CSS re-emitted, word list redrawn a second time — all of it
  work this page had just done. Marks are **counted** rather than flagged, since
  several writes to one key can be in flight at once. A mark still standing
  after the write callback is cleared on a timeout: it belongs to a write the
  listener never reported, and leaving it would silence the next real change
  from another page.

---

- `saveSentences(words)` / `saveSentencesAll()` — Write the example sentences,
  either for named words or the whole store.
- The sentence-store counterparts of `saveDBWords` and `saveDB`.

---

- `saveDB(shouldRender)` — Writes the whole database. Like every save below,
  it marks the list data stale.
- For a change that could have touched anything — an import or a bulk delete —
  where naming the changed words would mean listing most of them anyway.

---

- `saveDBWords(words, shouldRender)` — Writes only the shards holding these
  words.
- A deleted word has to be named here like any other: it is no longer in `db`
  to be found, and its shard is only rebuilt because it was asked for.

---

- `saveConjBases(bases)` — Writes the conjugations of the named verbs
  (`pitchVerbWrites`, packed against `db` and `conjToggles`) through
  `writeVerbs`: a verb that still has records is written, one left with none
  has its key removed.

---

- `TYPING_DEBOUNCE_MS` — How long a typed-in setting waits before it is
  written, 400 ms.
- Defined here because it is about storage, and read by `symbol-settings.js`
  and `bracket-settings.js`, the two places a field is still typed into. This
  file no longer debounces anything itself: the word list writes only on
  Delete, which is one click and one write. Nothing here dates an entry either
  — `modified` is stamped by whichever page made the edit.

---

## `colors.js`

- `COLOR_INPUTS` — Which picker holds which palette key.
- One map, read by both `initColorInputs` and the reset buttons. The pickers'
  ids are `col-` plus the key, which is how a reset button finds its picker.

---

- `initColorInputs()` — Binds the seven color pickers to the palette.
- Each picker previews live on `oninput` — re-emitting the stylesheet as the
  user drags — but only writes to storage on `onchange`, when the mouse is
  released.

---

- `updateDynamicCSS()` — Writes the page's generated stylesheet from the
  current palette.
- Cheaper and cleaner than putting a `style=""` on every row. Emits the
  accent label colors (`opt-*`), the `Note` chip's color, the row tints (from
  `rowTintRules`), the edge of a conjugation row (as `--conj-child-edge`, which
  `manager.css` draws the box-shadow from, falling back to the muted grey until
  this has run), the Inflective word's pitch colours in the list (the Odaka
  color of `inflective-word-odaka` among them, and the Heiban color of
  `inflective-tone-heiban`, which a Heiban noun's last character also takes,
  and the Atamadaka color of `inflective-tone-atamadaka`, which an Atamadaka
  noun's last character takes),
  the drop chip's border, the symbol color-select tints and one rule per defined symbol.
  Inflective's label and tint classes are `opt-k` and `bg-k`. The `Note` chip
  takes the No Downstep color, the brightest neutral in the palette.
- The drop chip's border is one rule per tone, `.drop-chip.drop-tone-*`:
  `nakadaka` is the Nakadaka color, and `heiban` and `kifuku` are the two
  colors an Inflective word with a chip can be drawn in. There is no rule for
  the Atamadaka tone, since such a word gets no chip (`entryDrop`). The number
  inside keeps the page's text color, as the number on a numeric symbol chip
  does.

---

- `rowTintRules()` — The 15% washes a row is tinted with, two rules per tint
  key.
- `.bg-K` paints the row and also records the wash as `--tint-own`; `.over-K`
  paints nothing and records it as `--tint-over`. An ordinary row uses only the
  first. An overridden Set sub-row carries one of each, and `manager.css` draws
  a gradient from the two variables: `--tint-own` up to the middle, `--tint-over`
  from the middle on. The colors have to reach the stylesheet as variables
  because the split is between two palette colors, and writing a rule for every
  pair would be forty-nine of them.
- The keys are `accentTintKey`'s. `n`, No Downstep, is the palette's `null`
  color at the same 15%, which on this page's dark background is a pale grey.
  `x` is `transparent`, so an Unknown word, a Set and a missing entry are all
  bare, and a half of a split that is one of those shows the page through.

---

- The color a symbol renders in comes from `symbolColor(sym, currentColors)`
  (`content/constants.js`): one of the accent pickers, or its own swatch for
  `custom`. `content/style-manager.js` calls the same function for the marks
  drawn over a video.

---

- `symbolColorRules()` — The color rules for every defined symbol, keyed by id,
  and for the built-in compound downstep (`withBuiltinSymbols`).
- The chip's text and border take the color; the number seamed onto a
  numeric chip takes the border, so the two read as one piece; the preview
  takes it on both halves, since showing the color is most of what a preview is
  for. Written as CSS rather than inline because a color that tracks the
  pickers has to be re-emitted when they move, and a chip is rebuilt far more
  often than the palette changes.

---

- `symbolBgRules()` — Tints for the color select, one per named palette entry.
- The same 15% wash the word rows take, so a symbol's color reads the same way
  here as an accent does there. Kept apart from the row tints because these
  are painted as a `background-image`, for the reason `symbolTint` gives, and
  because this list has an Unknown entry that takes a wash where a row takes
  none.

---

- `symbolTint(color)` — The wash laid over the select's own dark background.
- A gradient rather than a translucent `background-color`: the native option
  list takes its color from `background-color`, so tinting that turned the open
  dropdown into a pale sheet with unreadable text. Painting the tint as an
  image leaves `background-color` at the dark value the list reads.

---

- The **reset buttons** (↺) — Put one color back to its default.
- One per color, next to its name; they replace the single Defaults button that
  reset the whole palette at once. A click restores that key from
  `DEFAULT_COLORS`, writes it back into its picker, re-emits the stylesheet and
  saves. Nothing asks for confirmation, since a single swatch is all it
  touches. Bound once by delegation on the page grid rather than per button.

---

## `sets.js`

A Set is one database entry split into several sub-words, each able to override
the pitch stored for it.

`MIN_SET_LENGTH`, `SET_NEST_DEPTH`, `SET_PIECE_LIMIT` and `setPieces(word,
delimiters)` come from `content/constants.js`, the same ones the video overlay
draws with, so a subrow always shows the piece the caption paints. Splitting is
done in the Live Preview, so the limits on a split are enforced there.

---

- `setWordCount(entry)` — How many words a Set is split into.
- One more than the number of delimiters, since the last word needs none.
  `MIN_SET_LENGTH` for a Set stored without delimiters.

---

- `setSubWords(word, entry)` — The sub-word each subrow covers, in order.
- `setPieces` with the text alone, which is all most callers want.

---

- `setNestingBelow(word, delimiters)` — How deep the subsets under a split go,
  measured against `SET_NEST_DEPTH`.
- Two levels of subsets: a Set may hold one, and that one may hold another.
  `setNestingBelow` walks the pieces a split would make, and for each piece that
  is a Set, walks that Set's pieces too — so it answers how far the chain under
  a word actually goes. It ends without a guard, since every piece is shorter
  than the word it came from.

  Here it only feeds `subsetRunIndices`, which will not suggest a subset that
  would nest too deep.
  Refusing a split that does is the editor's job, and the editor is the content
  script running in the preview window.

---

- `isSubsetPiece(word, sub)` — Is this sub-word a Set of its own?
- A **subset**: a Set entry standing as a piece of another Set, which the video
  overlay draws in its own brackets — `[(我 先 に)逃げる]`. Nothing marks it as
  one; it is a subset for exactly as long as a piece of the outer Set spells a
  word that happens to be a Set. `sub === word` is excluded because a Set left
  with a single piece would otherwise be a piece of itself. See `content.MD` for
  how it is drawn and what the one-level limit is.

---

- `drawnPiece(word, entry, idx, sub)` — The entry a subrow actually renders
  from.
- An active override, or else the sub-word's own entry. The same order the
  overlay's renderer uses. `buildSubrow` asks it one thing: whether the piece is
  drawn from an Inflective entry, and so should be colored by its pitch. The
  sub-row's tint does not come from here, since an overridden one shows both the
  entry's color and the override's.

---

- `hasSubset(word, entry)` / `couldHoldSubset(word, entry)` /
  `subsetRunIndices(word, entry)` — What the two subset toggles filter on, and
  which pieces the second one is pointing at.
- Because nesting is not stored, moving a boundary can silently make a subset or
  unmake one: these are the two ways to find where that stands. `hasSubset` is
  any piece that is a Set today.

  `couldHoldSubset` is the other side: somewhere in this Set, **joining
  neighbouring pieces would spell a Set already stored**. It walks every run of
  two or more adjacent pieces and asks whether the text they spell is a Set — so
  `{我 先 に 逃げる}` answers true while `我先に` is stored as a Set, because
  merging its first three pieces would turn that into a subset. The whole word is
  excluded, since a Set cannot be a subset of itself.

  Runs, not single pieces: a *single* piece that is a Set is already a subset,
  which is what `hasSubset` reports. And a run is only worth listing when the
  Set it spells exists — the question is which Sets a subset could be made in
  with the entries actually in the database, not which have a piece long enough
  to be split, which is nearly all of them.

  **It searches every level, and it respects the limit**, which is what two
  levels of nesting turned it into. A Set that already holds a subset is still a
  candidate — the chance may sit *inside* that subset — so it recurses through
  the pieces that are Sets, carrying the level it has reached, and stops at
  `SET_NEST_DEPTH`. A run only counts when the Set it spells would fit whole:
  the level it would land at plus `setNestingBelow` of its own chain must stay
  within the limit, so nothing is offered here that the editor would then
  refuse as too deep. This is why the two subset toggles are no longer mutually
  exclusive — a Set can hold one subset and still have room for another.

  **`subsetRunIndices` names the pieces that are the reason a Set answered
  "might contain a subset"**, and it is where that search actually lives:
  `couldHoldSubset` is it asked for a yes or no — the boolean is defined as the
  index set being non-empty rather than as a second copy of the walk. The set
  holds every piece of a qualifying run, plus any single piece that is a subset
  with a chance of its own inside it, which is the recursion above. Keeping one
  implementation matters here because the list *marks* those indices: a mark
  standing beside a piece the filter did not actually count would be worse than
  no mark, and drift is the only way that could happen.

---

- `setHoldsAccent(word, entry, item, overridden, level)` — Does this Set hold
  a piece drawn in this accent, either from the piece's own entry or from an
  override? `item` is a row of `SET_ACCENTS`; a piece matches it through
  `pieceHasAccent`, which compares the accent and, for the two Inflective rows,
  the `heiban` flag too, so an Inflective piece answers under Inflective
  (Heiban) or Inflective (Kifuku) by the mode its entry or override was given.
  The Undefined row (`missing: true`) matches a piece with no entry instead.
- What the accent matrix in the filter menu asks, once per ticked box.
  `overridden` picks which of the two the caller means: an active override whose
  accent matches, or an entry whose accent matches with **no** override over it.
  The two never overlap, so a Set with one piece overridden away from Odaka does
  not answer to Odaka under *Own* — it is not what the caption draws.

  It searches the Set as drawn, so it descends into subsets rather than testing
  them: a piece that is a Set has no accent of its own to match. `level` carries
  how deep it has gone and stops at `SET_NEST_DEPTH`, matching what the renderer
  will actually draw. An **overridden** subset is the exception, and stops the
  descent: it is drawn as one word in the override's accent, so it answers under
  *Override* like any other overridden piece, and its pieces answer nothing —
  they are not on screen.

---

- `isRedundantOverride(override, entry)` — Does this override merely repeat
  what the database already says?
- True when it applies exactly the pitch the sub-word already carries, in which
  case the Set renders identically without it. Nakadaka also compares the drop
  position, and Inflective compares the drop, the Heiban-mode flag, the
  reading and the three noun flags (`odaka`, `heibanNoun`, `atamadakaNoun`), since two Inflective
  readings of one word differ in exactly those. `buildSubrow` frames the right half of such a sub-row in red.

---

- `hasRedundantOverride(word, entry)` — Does this Set carry any such override?
- What the `set-redundant` toggle filters on.

---

## `symbols.js`

The symbol model as the word list uses it: definitions, the marks a word
carries, and the chips they are drawn as. Attaching a mark, removing one and
changing a numeric mark's number are all done in the Live Preview window.

- `normalizeSymbolConfig(raw)` — Fills in anything a stored config is missing,
  so every reader can assume the shape rather than testing for it.
- Also the one place an imported file is made safe to use. Every field is
  coerced to a known value, and an id that does not match `SAFE_SYMBOL_ID` is
  replaced: an id ends up inside a CSS selector and a data attribute, and an
  imported one carrying a quote would break every rule `updateDynamicCSS`
  emits, not just its own. A definition carrying the reserved id
  `compound-downstep` gets a new id as well: that id names the built-in mark,
  and a user symbol under it would take over every compound downstep.

---

- `newSymbolId()` — Mints an id for a new symbol.
- Timestamp plus randomness. Ids only have to be unique within one database,
  and they are never reused — deleting a symbol and adding another must not
  resurrect the old one's places.

---

- `symbolListHtml(entry)` — A word's symbols, as chips.
- A word carries any number of the defined symbols, drawn in the definition
  list's order. A Set's chips describe the whole group; its pieces keep their
  own, on their own rows. `buildRow` puts the drop chip and the `Note` chip in
  front of these, in the same grid.

---

- `attachedSymbols(entry, symbols.list)` — The symbols on an entry, in
  definition-list order. The function is in `content/constants.js`, shared with
  the marks drawn over a video, which pass their own copy of the list.
- The definitions it reads are `withBuiltinSymbols(list)`, so a
  compound downstep on a word is drawn as a chip too, last among its symbols:
  the 前 glyph and the number, in the Kifuku color.
- Ids no longer defined drop out here, so a deleted symbol stops rendering even
  before the entries carrying it have been rewritten. The sort is stable, so
  two marks of the same symbol keep the order they were attached in. Each
  result carries `idx`, the mark's place in the entry: a numeric symbol can sit
  on a word several times, so its id names a group of marks rather than one.

---

- `symbolLabel(sym)` — What a symbol is called, from `content/constants.js`.
- The name its definition gives it, which a bare glyph often cannot match — 副
  says more than ×. An alphabetical symbol with no name falls back to its
  glyph.

---

- `symbolChipHtml(sym, held)` — One chip on a word row.
- The role glyph and the label, seamed into one piece. A numeric symbol adds
  the number it carries on this word, seamed onto the right. All of it is
  `<span>`s: a chip says what is on the word and does nothing when clicked.
  Both halves carry the symbol id, which is what `symbolColorRules` colors them
  by. The chip's tooltip is the symbol's description, the text the user wrote
  for it. The `title` is on `.symbol-chip-group`, the span around both halves,
  so hovering the number shows it as hovering the label does, and moving from
  one half to the other does not start the tooltip again. A symbol without a
  description has no `title` at all.

---

- `symbolMatchesFilter(word)` — Does a word pass the symbol filters?
- The ticked checkboxes in Symbols Settings combine either way: AND narrows to
  words carrying every one, OR widens to words carrying at least one. Nothing
  ticked passes everything.

---

- `findSymbol(id)` — A symbol definition by id.
- `undefined` once it has been deleted.

---

## `word-list.js`

- `LIST_PAGE_SIZE` / `listPage` — The list is drawn one page at a time.
- 50 top-level rows per page (a word's open conjugation rows come with it and
  do not count). `listPage` is 1-based and goes back to 1 whenever the search,
  a filter, a toggle, a symbol filter or the sort changes. Any other re-render —
  a delete, a change from another page — keeps it, clamped to the last page
  that still exists.
- `LIST_PAGER_MIN_SLOTS` — The fewest page slots the menu ever offers (7),
  whatever the width measures.

---

- `buildSentenceCounts()` / `askedSentenceCounts()` — The row of sentence-count
  buttons, and the numbers the user has picked out of it.
- Built from `SENTENCE_HISTORY` rather than written out, so the row covers
  exactly the counts a word can hold — none through the full list — and follows
  that constant if it ever changes. `askedSentenceCounts` returns the picked
  numbers, empty when the row is untouched, which is what tells the predicate to
  skip the test.
- **The row is drawn as one segmented control**, like the conjugator page's
  type control. `.filter-count-row` and `.filter-type-row` share one rule: the
  row carries the border, the rounded corners and `overflow: hidden`, and
  the buttons have no gap between them, only a 1px line on the left of every
  button but the first (`.count-btn + .count-btn`). A ticked button fills with
  the accent colour and keeps the same lines. `align-self: flex-start` keeps
  the row as wide as its buttons inside the group's flex column. The keyboard
  focus ring is drawn inside the button (`outline-offset: -2px`), since the
  row's `overflow: hidden` would clip one drawn outside it.

---

- `SET_ACCENTS` / `buildAccentMatrix()` / `accentLabelHtml(item)` /
  `accentCellHtml(kind, item)` — The eight accents the filter matrix offers,
  then the Undefined row, and the rows built from them. Inflective is split into two rows, keys `kh`
  and `kk`, with `heiban: true` and `heiban: false`. Their label is
  `Inflective (Heiban)` / `Inflective (Kifuku)`: `accentLabelHtml` wraps the
  brackets in `.filter-matrix-mode`, which draws them in the panel's plain
  `--text-muted`, and the mode inside them in a span carrying its own
  `.opt-*` class (`modeCls`: `opt-0` for Heiban, `opt-k` for Kifuku). Only the
  word in brackets takes the Heiban or Kifuku colour; the brackets are not
  tinted, and `Inflective` keeps the Inflective colour.
- The table states each accent once — the key its two `data-filter` names are
  built from, the value compared against an entry, the label, and the `.opt-*`
  class that tints it. The rows are **appended** to `#accent-matrix` at startup
  rather than spelled out in `manager.html`, so the seventeen boxes cannot drift
  apart from each other or from the accents they filter on — appended rather
  than written over because the two column headings are markup, and belong with
  the other headings in the panel. Each row is three flat children of the one
  grid, not a row element of its own; see `.filter-matrix`.

---

- `SET_FLAGS` / `askedSetFlags()` — The three yes-or-no questions asked about a
  Set, and the ones the user has actually asked.
- Each entry names the toggle and the predicate behind it; the *No* toggle's
  name is the same with `-none`, so neither half can be added without the other.
  `askedSetFlags` reads the boxes once per pass and returns only the questions
  that were asked, so an untouched question costs nothing per word.

---

- `listFilterOn(name)` — Is this toggle ticked?
- One lookup by `data-filter`, answering false for a box that is not there, so a
  toggle can be removed from the markup without a matching edit here.

---

- `buildConjugationTypes()` — Fills `#conj-type-row` with the None toggle
  (`conj-none`, no `data-when` of its own, so it shows wherever the group does)
  followed by one toggle per entry of `CONJUGATOR_VERB_TYPES`, in its order, as `.count-btn.type-btn` labels
  around a `conj-<type>` box. Each label's `data-when` is `all Set` plus the
  Inflective filter values the type has a category for
  (`conjugationTypeModes`), so くる and ある carry
  `all Set Inflective-kifuku` and are hidden under Inflective (Heiban).
  `.filter-type-row` is a grid that adds a column per visible toggle, so a
  hidden one leaves no empty space. It is drawn as one segmented control, the
  same way as the sentence-count row (see `buildSentenceCounts`), with None
  as its first segment.
- `conjugationTypeModes(type)` — The keys of `INFLECTIVE_FILTERS` whose mode
  the type has a category for.
- `askedConjugationTypes()` — The type ids whose toggle is ticked.
- `syncConjugationLocks()` — Disables None while any type toggle is ticked,
  and every type toggle while None is ticked, so the two answers cannot be
  combined. Run on every toggle change (`toolbar.js`) and at the end of
  `syncFilterToggleVisibility`, after it has unticked the hidden boxes, so a
  lock never outlives the box that set it. A disabled `.count-btn` is drawn at
  0.4 opacity with the default cursor.
- `conjugationTypeOf(word)` — The type a word's conjugations were generated
  as, or `null` when it has none. An Inflective verb carries it as
  `conjugates`. For a Set it is `conjugatorTypeOf` (`conjugator/engine.js`)
  over `conjugationsOf(word)`: a conjugated Set's conjugations carry the type
  of the verb they were made from as `conjugationType`, and the first one
  that does decides.
- `conjugatable(word, entry)` — Whether the Has conjugations toggles ask about
  this word at all. Never for a listed conjugation. Always for an Inflective
  word. For a Set, when it has conjugations or when `conjugatorSetVerb` accepts
  it (its last piece is a verb with conjugations, or one of them), asked of
  `view` since the last piece may be a conjugation.

---

- `syncFilterToggleVisibility()` — Hides the toggles that make no sense under
  the current accent filter, and unticks them.
- Reads `data-when` off every element in the panel that carries one — a label or
  a whole group — as the accent-filter values it applies under. Unticking is the
  point as much as hiding: a hidden box left ticked would go on narrowing the
  list with nothing on screen to say why.

---

- `makeTextPredicate()` — Builds the test for whether a row key's own text
  matches the search box, or returns `null` when the box is empty. It reads the
  text from the key itself (`termOfKey`), never building the row's view, so it
  can also be asked of a bare term.
- Built once per pass rather than read per word: the search pattern is compiled
  here, not inside a loop that runs over every entry on every keystroke. A
  pattern that will not compile falls back to a plain substring match, which is
  what a half-typed regex should do rather than matching nothing. Kept apart
  from `makeFilterPredicate` because `renderList` asks it of a different row:
  the listed word itself, or its conjugations while **Conjugations only** is
  ticked (`conjugationSearchOn`).

---

- `makeFilterPredicate()` — Builds the test for whether a word belongs in the
  list as it is currently filtered, the search box aside.
- Built once per pass rather than read per word. Returned as a
  closure so a single-row refresh can ask the same question of one word without
  duplicating any of it. Covers the accent filters (the string accents,
  Set and Unknown, compared as strings; the two Inflective options, which are
  looked up in `INFLECTIVE_FILTERS` for the mode they ask for and matched
  against the entry's `heiban` flag), the symbol filters,
  and the toggles.

  **The `conj-<type>` toggles** ask which type an Inflective word's or a Set's
  conjugations were generated as, read through `conjugationTypeOf` from the
  same index the rows are built from (`conjugationsOf`, which `renderList`
  fills before it makes this predicate). The types asked for come from
  `askedConjugationTypes`, and a word passes when its type is any of them. Any
  box narrows the list to the words `conjugatable` accepts that have
  conjugations, the way the Set toggles narrow it to Sets. A conjugation never passes this test itself: it
  has no conjugations of its own. The group carries
  `data-when="all Inflective-heiban Inflective-kifuku Set"`, so
  `syncFilterToggleVisibility` hides it and clears its boxes under any other
  accent.

  **The `conj-none` box** narrows the list to the words `conjugatable`
  accepts that have no conjugations: Inflective words, and Sets ending in a
  conjugated verb, the way **No** did for Inflective words before the type
  toggles. A conjugation
  never passes it either: it has no conjugations of its own, so it would
  otherwise pass and, since a verb is listed when one of its conjugations
  matches, drag in exactly the verbs None is meant to leave out.

  **The predicate takes a row key**, not a word (`rowNode`), so it can be
  asked of a conjugation record as well as of an entry. **`conj-off`**
  passes a record switched OFF (`off`) whose term has no custom entry in `db`,
  or a conjugated Set entry switched OFF (always switchable);
  **`conj-off-blocked`** a record switched OFF whose term does have one, the
  same test that disables its switch (`conjugationSwitchHtml`). **`conj-noun-atamadaka`**,
  **`conj-noun-heiban`** and **`conj-noun-odaka`** pass a record whose
  `override` has `atamadakaNoun`, `heibanNoun` or `odaka`
  (`CONJUGATION_NOUN_FILTERS`, read by `askedConjugationNouns`). No other entry
  passes any of these, so with one on a verb or a base Set is listed only
  through its conjugations, and `conjugationFocusOn` narrows an opened verb to
  the matching ones.
- They are two groups because they ask different things: whether a
  conjugation is switched OFF, and what kind of noun it was set as. Each is a
  row of buttons (`.filter-type-row`, `.count-btn.type-btn`), drawn like the
  **Has conjugations** row, carrying `.filter-single-row`: the Toggles `change`
  handler in `toolbar.js` unticks the row's other buttons when one is ticked,
  so at most one is on, since a record is either switchable or blocked, and
  only ever one kind of noun. Both groups carry
  `data-when="all Inflective-heiban Inflective-kifuku"`.
- The three noun buttons color their text with the accent's `.opt-*` class,
  on a `span` inside the button (`.opt-1` Atamadaka, `.opt-0` Heiban, `.opt-3`
  Odaka), the same classes the **Set rules** labels use, so they follow the
  palette. The class sits on the `span` so the button's own hover color does
  not replace it; while the button is picked, the `span` takes the button's
  white text instead (`.count-btn:has(:checked) [class^="opt-"]`). The sort select is now purely an ordering: the one entry
  there that narrowed rather than ordered has moved into the toggles, where the
  things that narrow live.

---

- `renderList()` — Rebuilds the whole list.
- Replaces `view` and `conjugationIndex` only when `listDataStale` says the
  data changed since the last render (a save, an import, a change from another
  page, new counts). Typing in the filter, changing a toggle, the sort or Load
  More reuses them, with whatever they have filled in so far.

  **Neither is built up front.** With 150 verbs and 221,000 records, building
  the whole view took 160 ms and the whole index 450 ms, though the list only
  shows the top-level rows and the conjugations of the verbs that are open. So
  `view` works a term out when it is first read, and the index builds one
  verb's tree, and sorts one row's children, only when a row asks. A closed
  verb's row needs only its count, which comes straight from
  `conjugationBaseIndex`.
- Filters, sorts, updates the result count and the page menus, then
  builds the current page's slice into a fragment and appends it in one go. Every sort
  tiebreaker falls back to the creation date, matching the order the list opens
  in. The search text and the other filters are asked separately. The search
  text is asked of the word's own text only, so すぎる does not list 大きい
  through 大きすぎる; with **Conjugations only** ticked it is asked of the
  descendants only (`anyConjugationTermMatches`), so 食べちゃった, a conjugation
  of 食べちゃう, finds 食べる. The other filters pass when the word or any of
  its descendants passes them (`anyConjugationMatches`), which is how the
  Conjugations toggles list a verb through its records.

  **Asking a verb's conjugations is cheap because almost all of them give the
  same answer.** A database can hold 900,000 records, about 2,100 per verb,
  and asking the filter of every one, through a full row view each, took 1.3
  to 5 seconds per click of a toggle. But the filter only reads a record's own
  `off`, `override` and `symbols`, the verb's shared note and symbols, and, by
  the record's term, a custom entry (`db`) and its sentences. So
  `representativeConjugations(word)` keeps, for each verb, the conjugated Sets
  under it, every record whose term has a custom entry or sentences, and
  **one record for each different `off` / `override` / symbols combination**
  among the rest (`recordSignature`; a plain record's is `''`). The filter is
  asked of those only, usually a handful per verb: 5–30 ms a click. The list
  is kept in `conjugationIndex.representatives` until the index is rebuilt
  (`listDataStale`), which every change to `db`, the conjugations, the counts
  or the sentences triggers; building it for every verb takes about 0.3 s. It
  is read from the verb's records directly (`conjugationRecordsOf`), not from
  the row tree, which only has to exist for a verb that is opened. Checked on
  a real database against asking every record: identical results across 57
  combinations of the accent filter and the toggles.
  The conjugation search reads terms only (`anyConjugationTermMatches`: the
  conjugated Sets under the word, then the verb's terms), 4–90 ms a keystroke
  instead of 0.3–1.8 s.

  **Conjugations are not top-level rows.** Only `db` is listed at the top
  level; records always hang under their verb, and a conjugated Set whose
  `conjugationOf` names an entry that exists is left out of the matches, the
  count and the paging.
  Its verb passes the filters when the verb matches or when any of its
  conjugations does, and a search for 食べなかった finds 食べる while
  **Conjugations only** is ticked. After each verb's
  row, its conjugations are appended when the verb is in
  `expandedConjugations`. A conjugation whose verb is gone is an ordinary row.

  **`seen-asc` reads a missing date as infinitely far in the future**, so a word
  never met sorts last in *both* directions rather than heading the list under
  "oldest first". It has no date at all, and a page of never-met words above the
  oldest real one answers a question nobody asked. Two never-seen words compare as
  `Infinity - Infinity`, which is `NaN` and therefore falsy, so the creation-date
  tiebreaker takes over exactly as it does for a genuine tie.

---

- `renderListPagers(count)` — Fills both page menus for `count` pages.
- The menu reads `‹ 1 … 4 5 [6] 7 8 … 23 ›`: previous and next, the first
  and last page, and a run of pages around the current one, a `…`
  (`.list-pager-gap`) standing for each skipped run. ‹ and › are disabled at
  the ends.
- **It fills the row when there are enough pages.** `listPagerSlots` works
  out how many items fit across the menu, and when there are at least that
  many pages the menu shows exactly that many and takes `is-full`, which
  stretches every item (`flex: 1 1 0`) so the buttons span the list's whole
  width. With fewer pages, all of them are shown at their own width, centred. The current page carries `aria-current="page"`, which
  the stylesheet draws with the `--primary-color` border used for focus. With
  one page or none, both menus are hidden (`is-hidden`).
- The buttons are the Manager's `.btn`, sized to their label
  (`.list-pager-btn`: `width: auto`, at least as wide as they are tall) in muted
  text that brightens on hover, like the filter menu button. They carry no
  `title`.

---

- `listPagerItems(page, count, slots)` — The page numbers the menu shows, in
  order, with `null` where a `…` goes.
- With `count` at most `slots`, every page. Otherwise always exactly `slots`
  items: near the start `1 … slots-2`, `…`, the last page; near the end the
  first page, `…`, the last `slots - 2`; in between the first page, `…`, a run
  of `slots - 4` pages with the current one in the middle, `…`, the last page.
  The current page is always in it.

---

- `listPagerSlots(count)` — How many page items fit in the menu, besides ‹ and
  ›.
- Measures rather than guesses, since the widest label depends on how many
  digits the last page has: it draws one button labelled with `count` into the
  top menu, reads its width and the menu's `column-gap`, and divides the menu's
  width by them. Never fewer than `LIST_PAGER_MIN_SLOTS`. The top menu is
  unhidden first, because a hidden one measures 0.

---

- `goToListPage(page)` — Shows another page.
- Sets `listPage` and re-renders. When the top menu has scrolled out of view
  above — always the case after using the bottom one on a long page — it is
  scrolled back into view, so the new page is read from its first row.

---

- `buildRow(word)` — One word's row, built and ready to insert.
- Four cells: the word and its count, the three dates, the marks, and Delete.
  Nothing in a row is an input. Nothing here binds a handler either — the list
  delegates the few clicks a row takes — so a row works the moment it is in the
  document. A Set grows a block of sub-rows underneath, one per piece, from
  `buildSubrow`.

  **The row's tint is its accent** (`getBgClass`), which is now the only place
  the accent is stated, there being no dropdown to read it from. That is why No
  Downstep has a wash of its own: untinted, it was indistinguishable from an
  Unknown word once the dropdown was gone.

  **The marks cell is a four-column grid**: the drop chip first when the word
  has one (`dropChipHtml`), then the `Note` chip when there is a note
  (`noteChipHtml`), then the symbol chips (`symbolListHtml`). The drop chip is
  first so that it is always in the first cell: the drops then stand in one
  column down the list and can be read without looking for them.

  **The dates cell holds two lines** — created and last modified — and is two
  button-widths wide. Each line is its label and its date, centered. `CREATED:`
  is a letter shorter than `MODIFIED:`, so its line carries a `&nbsp;` after
  the label: on a centered line, a space added to one side shifts the text by
  half its width, which is the half-letter the two dates were out of line by.
  They now start within half a pixel of each other. When a word was last met is not a line here: it is the
  date of its most recent example sentence, shown beside that sentence in the
  viewer the count opens, and it is still what the "Date last seen" sort orders
  by (`readSeen`).

  **With "Might contain a subset" ticked, the sub-words that answered it are
  marked `*`** (`subsetRunMarkHtml`, from the indices `subsetRunIndices`
  returns). The filter says a Set is a candidate; the marks say *where* — which
  run of pieces already spells a stored Set — so the split to make is visible
  without re-deriving it by eye.

  The mark shares the sub-row's **last cell** with the `SUBSET` tag, at the far
  right under the Delete button, so it reads as a mark on the whole sub-row
  rather than as part of the word. The two rarely meet: a run is made of pieces
  that are not yet a subset. They can, though — a piece that is already a
  subset is marked when it could hold another, or when it is part of a longer
  run — and then the cell reads `SUBSET *`. Nothing is emitted for a sub-row
  that is not marked; the cell is there either way, so the marks line up down
  the Set.

  They are drawn only while that toggle is on: they answer its question and
  mean nothing without it. `buildRow` reads the toggle as it builds.

  **The word in a `col-word` is a link into the Live Preview**
  (`wordPreviewLinkHtml`), on the main rows and the Set subrows alike, carrying
  the word in the query string for `preview.html` to drop into its textarea. It
  is a real `<a target="_blank">`: opening a page is what a link is for, so
  middle-click, the context menu and the status bar all work without being
  written.

  A plain left click does not follow the link, though. The list's click
  delegation hands it to `openWordPreview(e, link)`, which cancels the
  navigation and opens the Live Preview window on the word instead
  (`openPreviewWindow`, in `preview-window.js`), so the entry is looked at and
  edited without leaving the list. The word is read back out of the link's own
  `href`, which keeps the link and the window on one source for it. A click
  with Ctrl, Meta, Shift or Alt held is left to the browser, so the new-tab and
  new-window shortcuts still open the full Live Preview page as they would
  from any link. The delegation finds the link with `closest`, since an Inflective
  word is drawn as spans inside it.
  `encodeURIComponent` doubles as the escaping — it removes the quotes, `&` and
  `<>` that would otherwise need `escapeHtml` in the attribute. A subrow whose
  piece is empty — a Set stored with fewer delimiters than pieces — has nothing
  to preview and gets no link.

  **An Inflective word is coloured by its pitch** (`inflectiveWordHtml`), the way a
  subtitle draws it, so its drop can be read from the list. The split comes from
  `inflectiveLayout`, shared with the video overlay. The part up to the drop gets
  `inflective-tone-heiban`, `-atamadaka` or `-inflective`, and the rest
  `inflective-word-low`. The last character of a word saved as an Odaka noun
  gets `inflective-word-odaka`, the Odaka color, and that of a word saved as a
  Heiban noun gets `inflective-tone-heiban`, the Heiban color, and that of a
  word saved as an Atamadaka noun gets `inflective-tone-atamadaka`, the
  Atamadaka color. The runs come from
  `inflectiveSegments`, also shared with the overlay. A drop inside the kanji cannot be shown this way: the
  subtitle writes it after the word as a superscript mora number (蘇る³), and
  the list gives the same number in the drop chip (`entryDrop`). The colours
  come from `updateDynamicCSS`, so they follow the palette. The link takes this
  as its `innerHtml`; every other accent keeps the plain escaped word.

  A Set's subrow is coloured the same way when its piece is drawn from an Inflective
  entry (`drawnPiece`), or when the Set overrides it as Inflective: the override
  then holds the drop, mode and reading itself, and `inflectiveLayout` reads
  them from it exactly as it would from an entry.

---

- `entryDrop(word, entry)` — The mora drop a chip is drawn for, as
  `{ mora, tone }`, or `null`.
- Two kinds of entry have one. A **Nakadaka** entry stores no reading, so its
  word cannot be colored up to the drop; the stored `mora` is all there is, and
  the tone is `nakadaka`. An entry saved as Nakadaka without a drop answers
  `null`. An **Inflective** entry answers only when `inflectiveLayout` returns
  a `superscript`, which is when the drop falls inside the kanji and the
  coloring of the word cannot show it; the tone is the layout's own, `heiban`
  or `kifuku`. An Inflective word whose drop is visible in its kana answers
  `null`, and so does every other accent, a Set, and a missing entry.
- **The Atamadaka tone answers `null` even with a `superscript`.** 帰る /
  かえる with its drop on か has one, since the drop is inside the kanji, and
  the subtitle writes it as 帰る¹. But Atamadaka only ever means a drop on the
  first mora, so the red the word is drawn in is the whole of the information
  and a chip reading `1` would repeat it.
- `entry` can be a Set override as well as a database entry: an active
  override carries its accent and drop, and for Inflective its mode and
  reading, in the same fields.

---

- `dropChipHtml(word, entry)` — The drop chip, or nothing.
- A `<span class="drop-chip drop-tone-…">` holding the mora number in ordinary
  digits. The tone class is what `updateDynamicCSS` colors the border by. The
  number goes through `String` and `escapeHtml`: a `mora` read from an imported
  file is not checked to be a number. It has no `title` and does nothing when
  clicked; the drop is changed in the Live Preview window.
- In a row it is a cell of the marks grid and takes its size from the grid,
  which is the size of a symbol chip. In a Set sub-row it is given that size by
  `.set-subrow-drop`; see `buildSubrow`.

---

- `noteChipHtml(entry)` — The `Note` chip, or nothing.
- `buildRow` passes it, and `symbolListHtml`, the row's own entry. Notes and
  symbols are shared by a conjugation family but stored on the base form only
  (see *Shared notes and symbols* in `content/content.md`), so their chips
  appear on the base form's row and not repeated on every conjugation row
  under it. A conjugation row shows only its own compound downstep, the one
  mark each form keeps. The note and symbol filters still read the shared
  view (`sharedView`, and `sharedSymbols` in `symbolMatchesFilter`), so a
  conjugation answers them as it is drawn in captions.
- Emitted only for a word that has a note, after the drop chip and before the
  symbols in the marks cell. It is a `<span>` whose `title` is the note, so
  hovering it reads the
  note and clicking it does nothing: a note is written in the Live Preview
  window, where the word's popup has the note editor. A word without a note has
  no chip rather than a dimmed one, so the chips in a row are exactly the
  things the word carries.

---

- `buildSubrow(word, entry, piece, idx, runIndices)` — One sub-word's row inside
  a Set.
- Four cells: the sub-word and its count, two drop cells (`set-subrow-drop`),
  and a flags cell (`set-subrow-flags`) holding the `SUBSET` tag and the
  subset-run mark, whichever apply. It has no controls: where a Set is cut and
  what it overrides are changed in the Live Preview window.

  **The second drop cell holds the drop the Set draws the piece with**
  (`dropChipHtml(subStr, drawn)`, with `drawn` from `drawnPiece`): the
  override's when the piece is overridden, the entry's own when it is not. Its
  chip starts where a row's marks grid starts, so it stands directly under the
  drop chips of the rows above and below the Set.

  **The first drop cell holds the drop an override replaced**
  (`dropChipHtml(subStr, own)`), and is empty for a piece that is not
  overridden. It also carries `set-subrow-drop-own`, which makes it as wide as
  a color picker and puts its chip at the end: the cell starts where a row's
  dates cell starts, so the chip ends on the right edge of the Nakadaka color
  at the top of the page. That is in the left half of the sub-row, the half
  tinted in the entry's color. So each chip
  is on the half it belongs to: 心 stored as Nakadaka 3 and overridden to
  Nakadaka 2 reads `3` on the left and `2` on the right, where before it was
  two yellow halves with nothing to tell them apart. A redundant override shows
  the same number twice. A Nakadaka piece overridden to an accent with no drop
  has only the left chip, and a piece overridden to Nakadaka from an accent
  with no drop has only the right one.

  The rule is the same for every tone of drop chip, so an Inflective piece
  whose drop is inside its kanji is laid out the same way.

  Both cells are emitted whether or not they hold a chip, like the flags cell,
  so the chips line up down the Set. A sub-row shows no other marks: a piece's
  note and symbols are on its own row.

  **The tint says what the piece's own entry is, and what the Set makes of it.**
  The sub-row always carries `getBgClass` for the accent of the sub-word's own
  entry, `bg-x` when there is none. A piece the Set overrides also carries
  `is-overridden` and `getOverClass` for the override's accent, and `manager.css`
  paints it in two halves from the variables those classes set: the entry's
  color on the left, the override's on the right. So 人 stored as Heiban and
  overridden to Atamadaka is blue then red, and a subset overridden into one
  word is bare then the override's color. See `rowTintRules` in `colors.js`.

  **A redundant override is framed in red.** When `isRedundantOverride` holds,
  both halves are the same color and the sub-row would pass for one that is not
  overridden at all. It takes `override-redundant`, which draws a red frame
  around the right half. The frame is the whole of the message: it means the
  override repeats the entry and has no effect. This is the row the "Has
  redundant override" toggle was turned on to find.

  **The count** is the sub-word's own, and still opens the sentence viewer. An
  overridden piece shows none: the Set is drawing it as something else.

---

- `subsetTagHtml(subset)` — The `SUBSET` tag at the right end of a sub-row.
- Marks a sub-word that is a Set of its own. It sits in the flags cell, which
  is sized so its content is centred under the row's Delete button: the far
  right of the row, and out of the way of the word. Empty for any other
  sub-word; the cell itself holds the grid column open.
  Being a Set and being overridden here are two separate facts: an overridden
  subset is how a **compound word** is entered (`傷痍` + the Set `軍人` reading
  Atamadaka together). The subset's own entry is untouched and still nests
  everywhere else, and it has a row of its own in this same list.
- `undefinedTagHtml(own)` — The `UNDEFINED` tag, in the same flags cell: the
  sub-word has no entry in the database (`own` is the entry, missing). It
  shows whether or not the Set overrides the piece, since an override does not
  register the word. The pieces the Set rules' *Undefined* toggle counts are
  the ones that carry it with no override. Empty for a registered sub-word.
- Both tags use `.set-piece-tag`: small, spaced, muted capitals.

---

- **Row keys.** An entry's row is keyed by its term. A record's row is keyed
  by `recordKey(base, term)`, the verb and the term joined by a newline, since
  the same term can be a custom entry at the top level and a record under one
  or more verbs. `rowNode(key)` turns a key back into
  `{ key, term, entry, base, record }`, with `entry` the record drawn as it is
  in captions (`conjugationRecordView`). Rows carry the key as
  `data-row-key`, and `rowOf(key)` finds one.

- `view` is `lazyPitchView(db, conj)` (`database/conjugation-store.js`), the
  same lazy view the content scripts use. The Manager only ever reads
  `view[term]`, so nothing needs its keys listed.

---

- `buildConjugationIndex()` — A fresh, mostly empty index. Only `sets` is
  filled here, the conjugated Sets under their parent, since it takes one pass
  over `db`. `bases` (one verb's record tree, built by `recordChildren`),
  `sorted` (one row's ordered children), `totals` and `representatives` (see
  `renderList`) fill in as they are asked for.
- `unsortedConjugationsOf(key)` — A row's children in no particular order: its
  conjugated Sets and, for a verb, the records hanging directly under it.
  Enough wherever only membership or a count matters.
- `ownRecordCount(key)`, `hasConjugations(key)`, `conjugationDescendantCount(key)`
  — The cheap questions a closed row asks: whether it gets a toggle, and the
  number on it. For a verb these read the record count from the store
  (`storedConjugationCount`), which for a verb not generated yet is the stored
  `n`, so a page of rows generates nothing. Every record of a verb hangs
  somewhere under it, so the count is the same. Opening a verb's row, or a
  filter or search that has to look at its records, generates it.

---

- `isListedConjugation(word)`, `conjugationsOf(key)`
  — The verb → conjugations index and the two questions asked of it. A record
  hangs under the record of its `conjugationOf` when the verb has one (食べちゃった
  under 食べちゃう), else under the verb. A conjugated Set hangs under its
  parent Set, as before.
  A word's conjugations are sorted in three steps:
  - The entries carrying a `conjugationAux` (食べちゃう, 食べちまう, 食べとく,
    食べられちゃう, 食べないどく…)
    come first, so they stay on top whatever their counts.
  - Then by total occurrences, most first. `totalOf` is the word's own count
    (`readCount`, the number in its row) plus the totals of its conjugations,
    so 食べちゃう counts 食べちゃった and the rest (`conjugationTotal`). The
    totals are worked out once per index, and a loop of `conjugationOf`s counts
    its words once.
  - Then alphabetically, with `LIST_COLLATOR` (one shared `Intl.Collator`,
    the same order `localeCompare` gives, without building a collator per
    comparison).

  Each child's three keys are worked out once before the sort, and the
  auxiliary flag is read straight off the record rather than through a row
  view, so a sort does no allocation per comparison.

  The three auxiliaries are ordered by the same two steps among themselves,
  and an auxiliary's own conjugations the same way under it. The index is
  rebuilt by the next `renderList` after a change, so the order catches up with changed counts
  on the next full render, not when a single row is redrawn. The index holds every parent, so 食べちゃう → its own forms is in
  it too, and `isListedConjugation` is true for those forms, which are never
  top-level rows.
- `conjugationDescendants(word)` — The word's conjugations, each followed by
  its own (`seen` stops a loop of `conjugationOf`s), in no particular order.
  Used by `renderList`'s filter and by `conjugationRows`.

---

- `appendConjugationRows(target, key)` — The rows of an open word's
  conjugations, each followed, when it is open too, by the rows of its own.
  An open auxiliary therefore shows its forms right under it, before the
  next sibling.
- `listedChildren(key)` — The children it appends: all of them, or, while a
  Conjugations toggle is on (`conjugationFocusOn`) or **Conjugations only** is
  ticked with text in the search box (`conjugationSearchOn`), only those that
  pass every test asked for (`listMatches` for the toggles, `listTextMatches`
  for the search) or have a descendant that does. So searching すぎる with
  **Conjugations only** and opening 大きい lists 大きすぎる alone.

---

- `conjugationSwitchHtml(word, base, record)` — The switch of a record row.
  Disabled when the record is OFF and `db` has
  the term. The switch reuses the sentence viewer's switch style
  (`.conj-switch` beside `.ab-sentence-switch` in `manager.css`), and an OFF
  row's `is-off` dims its word, dates and chips.
- `conjugatedSetSwitchHtml(word, entry)` — The switch of a conjugated Set row
  (`isConjugatedSet`: a listed conjugation whose entry is a Set), in place of
  Delete. Checked unless the entry has `off`, and an OFF row takes `is-off`,
  which also dims its pieces (`.set-subrows`). The Set they were generated from
  keeps Delete, and deleting it still deletes them all, OFF ones too.
- `switchConjugatedSet(box)` — Writes or removes `off` on the Set's entry,
  saves it (`saveDBWords`), and redraws the row. Each Set is switched on its
  own.
- `switchConjugation(box)` — The switch's `change`, handing a conjugated Set's
  switch (`data-set-word`) to `switchConjugatedSet`. Otherwise it writes `off` on the record
  (refusing ON while `db` has the term), saves its verb (`saveConjBases`),
  and redraws every row of that term, so a conflicting record under another
  verb shows the change too.

---

- `toggleConjugations(word)` — The button before a verb, which reads the
  number of its conjugations and nothing else. The number counts every level
  (`conjugationDescendants`): 食べる's includes 食べちゃう, 食べちまう,
  食べとく and all of their own conjugations, and 食べちゃう's counts its
  own.
- Inserts or removes that verb's conjugation rows next to it and redraws the
  verb's own row, without rebuilding the list. Closing removes every
  descendant row (`conjugationRows`), second level included; an auxiliary left
  open stays in `expandedConjugations`, so it is open again when its verb is. The button has no arrow: open
  or shut is told by its `is-open` class, which draws the number in the bright
  text color instead of the muted one, and by the rows that appear under it. A conjugation row
  is a `buildRow` row with the `conj-child` class, built from its record. It
  carries no badge: it is told apart by where it is,
  under its verb, and by the colored line `conj-child` draws down its left
  edge. A conjugation whose parent is itself a conjugation (食べちゃった under
  食べちゃう) also gets `conj-grandchild`, whose left line is 2px wide instead
  of 1px, so the second level reads as nested. An auxiliary row gets its
  own toggle the same way a verb does: `buildRow` draws one for any row that
  has conjugations. So does a Set whose conjugated Sets were made with the
  popup's {8} button (バカにする → バカにした, …), nested the same way as a
  verb's (`content/content.MD`).

---

- `initListDelegation()` — One click listener for the whole list, attached
  once.
- Instead of a fresh closure per control per row on every render. It answers
  four things: Delete, the conjugation toggle, a count (the sentence viewer)
  and the word (the Live Preview window). One `change` listener answers the
  record switches.

---

## `word-editing.js`

What is left of the handlers behind a word row: one. Every other change to an
entry — its accent, drop position, Inflective options, note, symbols, and a
Set's split and overrides — is made in the Live Preview window
(`preview-window.js`), by the content scripts that page runs. The handlers that
used to do the same work from dropdowns on the row were a second implementation
of the popup's, and are gone.

- `handleDelete(btn)` — Deletes a word, and its conjugations at every level.
  It asks first and hands the word to `deleteEntries`.
- `deleteEntries(words)` — The deletion itself, shared with the selection
  toast's Delete (`row-selection.js`). Removes every word with its conjugated
  Sets and records, then saves once for all of them, so deleting many entries
  is one write per shard rather than one per word. The records go through
  `saveConjBases` with the verbs that had any, which removes their keys.
- `deletionOf(word)` — `{ sets, records }`: what deleting the word takes with
  it. Used for the confirmation and for the deletion.
- `deleteEntriesQuestion(count, conjugations, overrides)` — The confirmation
  for several entries: "Delete 5 entries and their 1335 conjugations?", with
  the same override warning as `deleteEntryQuestion`.
- Clears the count and the examples too, since they are keyed by the same word
  and would otherwise be picked back up if it were ever re-added. Rebuilds the
  list rather than the row: the row has to go, and the result count and Load
  More button move with it.
- Every record of the verb (`conjugationRecordsOf`) and every conjugated Set
  (`conjugatorDescendants`) goes with it. The confirmation is
  `deleteEntryQuestion`, which says how many and adds the override warning
  when some records carry one. A count or examples are cleared only for terms
  left with neither an entry nor a record.

---

## `row-selection.js`

Selecting several rows and deleting them together.

**Which rows.** Only the rows that carry a Delete button: a top-level word or
Set. Conjugation rows and conjugated Sets carry a switch instead, cannot be
deleted from the list, and so cannot be selected. A click on a Set's sub-rows
selects the Set.

**Where the click has to land.** On an empty part of the row: not on a link,
button, switch, label or chip (`a, button, input, label, span`), and not on
text. The text test (`pointOnText`) looks at the clicked element's own text
nodes and checks whether the pointer is inside one of their line boxes, which
is what keeps a click on the CREATED / MODIFIED lines from selecting while a
click beside them does. Clicks on the controls keep doing what they did: the
word still opens the preview (or a new tab, with a modifier), the count still
opens the sentences.

**Modifiers.**

- Ctrl or Cmd + click toggles one row and makes it the anchor.
- Shift + click adds every selectable row between the anchor and the clicked
  row, either direction, to the selection. Conjugation rows in between are
  skipped. With no anchor, it selects just the clicked row and makes it the
  anchor.
- Ctrl or Cmd + A selects every selectable row the list has drawn: what the
  filters let through, on the current page, with only the conjugations that are
  expanded. The anchor becomes the first of them. It is left to the browser
  while a field is focused (`input`, `textarea`, `select`, an editable
  element), so it still selects the text being typed, and while the Live
  Preview or the sentence viewer is open. On a list with
  nothing selectable it is left to the browser too. The key is matched by
  `e.key`, and by `e.code === 'KeyA'` when the layout does not produce a Latin
  letter (a kana input mode), so it still works with Japanese input on.
- A plain click does nothing, so clicking around the list never changes a
  selection by accident.
- The `mousedown` of a modified click on an empty spot is cancelled, so Shift
  does not drag a text selection across the rows in between.

**Selecting mode.** While at least one row is selected, `#list-container`
carries `is-selecting`, which hides every row's Delete button
(`visibility: hidden`, so the columns do not move), and `#selection-toast` is
shown at the bottom centre of the page. The toast has the cancel button (×) on
the left, the count in the middle and Delete on the right.

- `syncSelection()` — Brings the container class, the toast and its count in
  line with `selectedRows`.
- `clearSelection()` — The × button: empties the selection and the anchor.
- `pruneSelection()` — Run at the end of every `renderList`. Drops the
  selected rows that were not drawn, because a filter hides them, they are past
  on another page, or another page deleted them. Delete then only takes rows the
  user can see highlighted.
- `deleteSelected()` — Totals the conjugations and overrides of every selected
  word, asks `deleteEntriesQuestion`, and on OK clears the selection and
  calls `deleteEntries`.

A rebuilt row keeps its highlight because `buildRow` adds `is-selected` from
`selectedRows`.

---

## `preview-window.js`

The Live Preview on one entry, opened by clicking the word in its row: the word
drawn the way it is drawn over a video, with the same popup for tagging it, so
an entry can be edited from the list without leaving it.

**This is the only way an entry is edited from the Manager.** The rows are
read-only, so the accent, the drop position, the Inflective options, the note,
the symbols and a Set's split and overrides are all changed here, by the same
code that changes them over a video. A change to how editing works is made in
the content scripts and nowhere else.

**It is the Live Preview page itself, in a popup window of its own**: the
same `preview/preview.html?text=…` the link opens in a tab, text box and
settings included, not a separate mode of it.

**A window, not a modal.** It used to be an `<iframe>` modal inside the
Manager. The page runs every content script and loads the database, and doing
that inside the Manager's tab made the Manager lag. A separate window gives the
preview a process of its own, and the Manager's page carries nothing while it
is open.

**An edit made in the window reaches the list through storage**, the way an
edit made over a video does. The preview writes the database with its own
`PitchStorage`; `watchStorage` here sees the change, does not find it among
this page's own writes, and redraws. Nothing is passed between the two pages
except the word on the way in.

**The window is 890×520**, `PREVIEW_WINDOW_WIDTH` × `PREVIEW_WINDOW_HEIGHT`
here. That is the window's outer size: 890 leaves the page its 870px minimum
width after the borders, and 520 leaves room under the title bar for the text
box, the controls and the drawn word, with the tagging popup and the editors
(about 340px) inside the window.

**One window is reused.** A second click while the window is open points its
tab at the new word and brings it to the front, so it stays where it was
moved. Only when there is none is a new one created, centred on the Manager's
window. It is closed like any window.

- `openPreviewWindow(word)` — Shows the word in the preview window.
- With a window open (`previewWindowId`, checked with `chrome.windows.get`
  since it may have been closed), its tab gets the new URL and the window is
  focused. Otherwise `createPreviewWindow` makes one. Needs no permission.

---

- `createPreviewWindow(word)` — Opens a new `popup` window, centred on the
  current one, at `PREVIEW_WINDOW_WIDTH` × `PREVIEW_WINDOW_HEIGHT`.

---

- `previewWindowUrl(word)` — The extension URL of the Live Preview for a word.

---

- `chrome.windows.onRemoved` — Forgets the window when it is closed.

---

## `sentences.js`

The lines a word has been seen in, opened from the count in its row. Read only
— the sentences are collected while a video plays — except for the switch at the
top right, which decides whether collecting continues. The switch shares the
panel's first row with the title: `.ab-sentence-head` is a flex row with
`Sentences for …` at its left edge and `Update automatically` with its switch
at the right, so the setting costs the panel no row of its own and the
sentences run from under the title to the bottom of the panel. The label never wraps
(`white-space: nowrap`) and its side of the row never shrinks. When the two do
not fit — a long word in the title, or a narrow window — it is the title that
gives way, cut short with an ellipsis; the word is still in full on the row
the viewer was opened from.

**The switch has a `width` as well as its `flex-basis`.** The label and switch
sit in a flex box that is sized to its content, and Firefox measures that
content from each item's `width`, not from its `flex-basis`. A checkbox with
its native look removed has no width of its own, so Firefox sized the box as if
the switch were not there: the label wrapped onto two lines to fit, and once it
was stopped from wrapping, the switch was pushed out past the panel's right
edge. Chromium counts the `flex-basis` and showed neither. Stating
`width: 40px` on `.ab-sentence-switch` gives both engines the same number. Its panel uses the
`.ab-note-*` classes, named for the overlay's note editor whose look they
copy. **It has no Close button** (no `.ab-note-actions` row): it is closed by
clicking outside the panel or by pressing Escape.

**The sentences are shown as plain text**, with no pitch colors, brackets,
symbols or notes, each in a bordered box with the date it was met at the right
edge (`formatDate`, as in the date columns). A word with none shows
`No sentences.`

**It opens instantly because it is drawn here, from memory.** The Manager
already holds every word's sentences in `sentences` (loaded with the rest of
the database), so `renderSentenceViewer` builds the list straight into
`.ab-sentence-list` in the same click. It used to be an `<iframe>` on the Live
Preview page, which loaded every content script and the whole database again
on each open and kept the panel hidden until that finished; that was the
delay.

**The list scrolls inside the panel.** `.ab-sentence-list` is at most `45vh`
tall with `overflow-y: auto`, so a short list makes a short panel and a long
one keeps the title and switch on screen. The text is `--sentence-font-size`
(16px).

**It is for looking, not editing.** Selecting a word in a sentence does
nothing.

The count on that row and the list behind it are two views of one thing: a
word's counter rises exactly when this list gains a sentence, so the number is
how many distinct lines the word has been met in, not how many times it has
been on screen. Re-watching a scene moves neither. The list itself never holds
the same sentence twice, nor a sentence beside a longer cut of it. Each one is
at most 100 characters plus the word — the rules are in
`database/database.MD`, under `sentenceExcerpt` and `mergeSentence`.

A Set's pieces are the one thing that collects nothing. A caption matching the
Set gives both its example **and its count** to the Set alone — これ inside
{これ ほど} is on screen because the Set is, so the line is neither a sighting
of これ nor an example of it. A subrow's count still opens this viewer, and
both the number and the sentences still reflect whatever that word gathered on
its own, outside any Set; they simply stop growing from captions where it only
appears inside one. See `countLine` in `content.MD`.

Counts and examples recorded before that rule existed are left where they are;
nothing goes back and removes them.

- `sentenceCount(word)` — How many example sentences a word holds.
- Zero for a word with no record, and zero for a record holding only the
  automatic-update switch. What the sentence-count buttons filter on.

---

- `sentenceAutoOn(word)` — Is this word still collecting examples?
- Absent means yes: the switch defaults to on, and only a word the user has
  turned it off for carries the field.

---

- `openSentenceViewer(word)` — Opens the viewer on a word.
- Holds only the word, not the row or the entry: the list is rebuilt
  constantly and the row this was opened from may be gone by the time it
  closes. Draws the list, scrolls it to the top and focuses the switch.

---

- `renderSentenceViewer()` — Draws the open word's sentences and sets the
  switch.
- Does nothing while the viewer is shut. Also called from `watchStorage`
  when a sentence shard changes from outside, so a sentence collected in a
  video tab appears while the viewer is open.

---

- `sentenceItemNode(line, date)` — One sentence's box: the text and its date.

---

- `closeSentenceViewer()` — Closes the viewer.
- Empties the list and clears the target, which is also the guard saying it
  is open.

---

- Escape closes the viewer from anywhere on the page while it is open (a
  `keydown` listener on the document), since a click on the list text moves
  focus out of the panel.

---

- The **automatic-update switch** — Turns example collection on or off for this
  word.
- Writes as it is flipped rather than on close: it is the only control here, so
  there is nothing to confirm and nothing to cancel. The field is stored only
  while it is off, so a word switched back on is identical to one never
  touched, and a word switched off before it ever collected anything is dropped
  entirely rather than left as an empty record taking up room in its shard.

  **It stops the counter too.** A word's count now rises only when its example
  list gains a line, so switching collection off freezes both. For the words
  this switch is meant for — the particles and copulas in every line — that is
  usually wanted, since their counts are as uninformative as their examples.
  Switching it back on resumes both.

  Flipping it also rebuilds the word list, but only while the
  `"Update automatically" turned off` toggle is ticked — that filter reads this
  very field, so the row the viewer was opened from has just joined or left the
  list. With the toggle clear nothing about the row changed, and the list is
  left alone. The words currently switched off are otherwise hard to find
  again, which is what that filter is for.

---

## `toolbar.js`

- There is no add-entry row. The page used to carry one under the search box —
  a word input, an accent select and an Add button — and it has been removed
  along with `handleNewAccentChange` and the `#add-btn` handler, and the
  `.span-2`, `.span-3`, `.field-group` and `.form-control-height` rules nothing
  else used. A word can no longer be typed in by hand here: new words come from
  the popup over a video or from an import, and this page's own additions are
  the conjugations it generates for a verb.

---

- The **search box** — Filters the list as you type.
- Debounced by `FILTER_DEBOUNCE_MS`, because every keystroke otherwise filters,
  sorts and rebuilds the whole list. Resets the page limit, as every filter and
  sort control does.
- It matches each row's own text only. A verb has about two thousand generated
  conjugations, and when they were searched too nearly any short search or
  regex (た, い$, すぎる) matched one of them and listed every verb, with the
  matching conjugation folded out of sight.

---

- **Conjugations only** (`#filter-conj`, `conjSearchInput`) — The tick inside
  the right end of the search box (`.search-bar`, `.search-conj-toggle`).
- While ticked, the search is asked of conjugations instead of rows: a word is
  listed when one of its conjugation records or conjugated Sets matches, and
  its own text is ignored. An opened verb then lists only the conjugations
  that match (`listedChildren`). Verbs are not opened by themselves, since a
  short search would open thousands of rows. The placeholder says which of the
  two the box is searching. Not saved: the page opens with it unticked.

---

- The **accent filter**, **sort select**, **filter toggles** and **symbol match
  mode** — The rest of the controls that narrow or reorder the list.
- Each resets the page limit and rebuilds. The symbol filters live in Symbols
  Settings rather than the list header, since there is one per symbol and the
  list is as long as the user makes it.

  The sort select offers three dates, each both ways round: created and
  modified, which a row shows, and last seen, which is the date of the word's
  most recent example sentence. Last seen is the one that answers "what have
  I been meeting lately", which neither of the others can — a word can be
  modified years after it was last met, or met daily and never touched.

---

- The **filter menu** (`#btn-sort-toggles` / `#sort-toggles`) — A button in the
  header opening a panel of checkboxes, each narrowing the list, combinable.
- The panel holds `.list-filter-check` boxes read through `listFilterOn` and
  delegated from the container rather than bound one by one. `listToggles` is
  the cached element — named for what it holds rather than for the `#sort-note`
  it was when the note filter was all it was.

  **The boxes are grouped, in `.filter-group` blocks with a heading each**:
  Has note, Has symbol, Sentence updates, Number of sentences, Is conjugation of
  Heiban, the accent matrix, Has redundant override, Might contain a subset, Has subset. Twenty-three checkboxes in one column is a wall of
  near-identical sentences, and the heading is what lets each label drop the
  words the group already says: **the heading asks, the toggles answer.** Every
  group but the matrix is a question with a **Yes / No** pair under it — On / Off
  where the thing being asked about is a switch — and the matrix rows read
  "Heiban" rather than "Has Heiban (Set)". **Each Yes / No and On / Off pair is
  a row of two buttons** (`.filter-type-row.filter-single-row`, with
  `.count-btn.type-btn` labels, the look of the **Has conjugations** row), since
  it is read as one choice: the Toggles `change` handler in `toolbar.js` unticks
  the other button of the row when one is ticked, so a question has at most one
  answer picked. **Has conjugations** is the other exception: it answers with one
  row holding None and the type toggles (`buildConjugationTypes`) instead of a
  pair.

  Every Yes has a No, which is what turned lone toggles into pairs and added
  the `-none` filters (`set-subset-none`, `set-redundant-none`,
  `set-nestable-none`). A heading that asks a question and offers only one answer
  reads as an omission, and the missing halves were useful in their own right:
  Sets with no redundant override, Sets nothing could be nested in.

  | `data-filter` | Narrows to | Offered while |
  |---|---|---|
  | `note-has` | words carrying a note | always |
  | `note-none` | words carrying none | always |
  | `symbol-has` | entries carrying at least one symbol | always |
  | `symbol-none` | entries carrying none | always |
  | `auto` | words whose "Update automatically" switch is on | always |
  | `manual` | words whose "Update automatically" switch is off | always |
  | `sentences-0` … `sentences-5` | entries holding exactly that many example sentences | always |
  | `conj-ichidan` · `conj-godan` · `conj-suru` · `conj-adjective` | Inflective words and Sets with conjugations generated as that type | All · Inflective (Heiban) · Inflective (Kifuku) · Set |
  | `conj-kuru` · `conj-aru` | Inflective words and Sets with conjugations generated as that type | All · Inflective (Kifuku) · Set |
  | `conj-none` | Inflective words with no conjugations, and Sets ending in a conjugated verb with none | All · Inflective (Heiban) · Inflective (Kifuku) · Set |
  | `set-redundant` | Sets carrying an override that repeats the sub-word's own entry | All · Set |
  | `set-redundant-none` | Sets carrying no such override | All · Set |
  | `set-subset` | Sets holding a sub-word that is a Set of its own | All · Set |
  | `set-subset-none` | Sets holding no sub-word that is a Set | All · Set |
  | `set-nestable` | Sets with no subset yet whose neighbouring sub-words spell a Set already stored | All · Set |
  | `set-nestable-none` | Sets with no such run of sub-words | All · Set |
  | `accent-own-*` | Sets holding a piece drawn in that accent from its own entry; `accent-own-n` (Undefined), Sets holding a piece with no entry in the database and no override | All · Set |
  | `accent-over-*` | Sets holding a piece overridden to that accent | All · Set |

  **Which toggles apply where is written in the markup**, as `data-when` on the
  label or on the whole group: a space-separated list of the accent-filter
  values it makes sense under. `syncFilterToggleVisibility` walks
  `[data-when]` and hides what does not apply, unticking every box inside it —
  a filter the user cannot see can never quietly narrow the list. The attribute
  replaced a table in this file: with a whole group to hide as one block, the
  choice was between a second mechanism for sections or one that reads the
  answer off whatever element carries it, and only the second stays one
  mechanism.

  Nothing hidden this way would find anything anyway: only a Set has pieces to
  carry an override, hold a subset, or be drawn in an accent of their own.

  There used to be an "Is conjugation of Heiban" pair (`heiban`,
  `heiban-none`) for the Nakadaka 平 flag. It went with the flag: conjugations
  are now Inflective entries, listed under their verb.

  All of them are offered under All as well as under the accent that owns them,
  since All is where a search is not yet narrowed to a kind of entry and any of
  these flags is a reasonable thing to hunt for across the whole database. Each
  still narrows correctly there without a further accent filter — every one of
  the predicates answers false for anything that is not a Set, so ticking one
  under All leaves only the Sets that qualify.

  **The three Set questions — subset, redundant override, possible subset — are
  one table, `SET_FLAGS`.** Each names its predicate once and both its toggles
  are derived from it (`x` and `x-none`), so a fourth question is a line rather
  than six more `if`s. `askedSetFlags` drops the untouched ones before the pass
  begins, and the loop answers all three the same way: a non-Set fails outright,
  since "has a redundant override" is not a question a plain word answers either
  way; then Yes demands the flag and No demands its absence. The two sides
  exclude each other in the menu, so both are never on at once.

  The subset toggles exist because **nesting is not stored** — a subset is
  a piece of a Set that happens to spell a Set, so moving a delimiter one
  character can make one or quietly unmake one, with no field anywhere recording
  that it did. `set-subset` is the list of Sets that hold one right now, which is
  where to look after a boundary was moved, and `set-subset-none` its opposite;
  `set-nestable` is the Sets a subset
  could still be built in with the entries already stored — a run of neighbouring
  pieces, at any level, that spells a Set and would fit within the nesting limit.
  The two are not exclusive: a Set that holds one subset and has room for another
  answers to both.

  **The accent matrix** is the seventeen `accent-own-*` / `accent-over-*` toggles,
  laid out as one row per accent and two columns, *No override* and
  *Override*. Eight rows (Inflective counts twice, once per mode)
  of two ticks under two headings, plus the one-tick Undefined row, say what
  seventeen sentences beginning "Has … (Set)" would have said, and each row is tinted by its accent through the same
  `.opt-*` classes the accent filter's labels use, so a row is recognised before it is
  read. `SET_ACCENTS` states the eight accents once — key, value, label and class —
  and `buildAccentMatrix` writes the rows from it at startup, so adding an accent
  is one line rather than four blocks of markup.

  **Undefined is the last row and has a *No override* tick only**
  (`ownOnly`; its *Override* cell is an empty `.matrix-cell` that keeps the
  grid in line). It is not an accent: its `SET_ACCENTS` row carries
  `missing: true` instead of an `accent`, and `pieceHasAccent` answers it for
  a piece the database has no entry for. So it lists the Sets with a piece
  that is not registered, drawn in the caption as `no-pitch`; an override over
  such a piece gives it an accent, and that piece no longer counts. Its label
  takes `.opt-unknown`, the color the caption draws an unregistered word in.

  The whole matrix is **one grid**, headings and rows together, so the ticks
  stay in a straight line under the heading they answer to however either is
  reworded — a grid per row would measure its own 15px box and drift out of
  line with a heading as wide as "No override".

  **The group's title sits in that grid too**, in the first cell of the heading
  row: `Set rules`, then *No override*, then *Override*, on one line. That cell
  is the corner above the accent labels and would otherwise be empty, so the
  title costs the panel no line of its own, where every other group spends one
  on it. It is the same `.filter-group-title` element the other groups use, so
  it looks the same; it is only placed inside `#accent-matrix` instead of above
  it. The first column is `max-content`, so it is as wide as the longer of the
  title and the longest accent label.

  The two columns are different questions, not one question and a modifier.
  *No override* is a piece drawn from its own entry with nothing laid over it;
  *Override* is a piece the Set overrides **to** that accent, whatever the
  sub-word itself says. So a Set holding `ほど` (Odaka) overridden to Atamadaka
  answers Atamadaka under *Override* and **not** Odaka under *No override* — the
  Odaka is not what the caption shows, which is what the column name says
  outright. Keeping them apart is also what lets the two be combined across
  different accents, which a single "overridden only" switch could not express.

  `setHoldsAccent` searches the whole Set as drawn, subsets included: a piece
  that is a Set is not itself an accent, so the search descends into it rather
  than testing it, down to `SET_NEST_DEPTH`. A subset the Set **overrides** is
  where the descent stops — it is drawn as one word, so it answers under
  *Override* and its pieces answer nothing.

  `symbol-has` and `symbol-none` ask only **whether** an entry is marked, not
  with what, which is what separates them from the per-symbol tick boxes in the
  symbol rows. Those name particular symbols and combine through
  `symbolMatchesFilter` under the AND/OR mode; these two want any mark at all,
  or none, so one `marked` test over `entry.symbols` answers both. Both stay
  unconditional — every accent can carry a symbol. They are independent of the
  symbol rows and stack with them: ticking a symbol's own filter already implies
  a marked entry, so pairing it with `symbol-has` only narrows to that symbol,
  and pairing it with `symbol-none` is the same self-cancelling pair as the two
  note toggles together.

  This began as a single-choice `<select>` holding the two note options, with
  the rest living elsewhere — the 平 filter as an accent-filter entry, the
  sentences one and the redundant-override one as sort options. None was really
  what it was filed under: an accent filter names one accent, and a sort names
  an order. All of them were narrowing on something a word either is or is not,
  which is what all thirty-one now have in common, and what the sort select is
  now free of.

  **They combine with AND**, each narrowing what the ones before it left. That
  makes `note-has` and `note-none` together an empty list, since no word can
  satisfy both — logical, and self-explanatory the moment it is seen, which is
  why neither is disabled when the other is ticked.

  **The sentence-count row is the one exception, and combines with OR** inside
  itself. Its six values are mutually exclusive — a word holds one number of
  sentences — so AND across two of them could only ever return nothing, and
  "either of these" is the only reading that means anything. Drawn as a row of
  small buttons rather than a column of ticks for the same reason: it is one
  scale, not six independent questions. The row as a whole still ANDs with
  every other toggle.

  **The menu keeps the row to one button's width** whatever the panel holds,
  which is the whole reason for it: a panel this size could not share a line
  with the accent filter, the sort and the result count, and a row of its own
  cost the list a line of vertical space permanently. The panel caps at 70% of
  the window height and scrolls past that, since it is anchored to the header
  and cannot be moved out of the way.

  Two things follow from these being checkboxes rather than a choice:

  - **The panel is opened by a class, not built on demand.** The boxes hold
    state that has to outlive the panel being shut, so the markup is static and
    only `is-open` moves.
  - **Ticking a box does not close it**, since the point of the panel is to let
    several be combined.

  It also needs no measuring code: it opens from a fixed place in the header
  where there is always room below and nothing clipping it, so
  `position: absolute` inside a relative wrapper is enough.

  Three details make that wrapper land the panel where it belongs. It is given
  the row's full height rather than the button's, so `top: 100%` resolves to the
  bottom edge of the header instead of partway up it. The panel hangs from the
  wrapper's **left** edge, directly under the button: it is wider than the
  button, and what it grows into is the empty width the header's fixed columns
  leave to the right of the row — roughly 110px of slack, plus the result
  count's column, which the panel is free to cover because it floats below it.

  And its width is **stated** as `max-content` rather than left to shrink-to-fit,
  because an absolutely positioned box
  is sized against its containing block, which here is a button one column wide,
  and engines disagree about what a flex item contributes through a nested flex
  container. Left to work it out, one of them measures the labels short and
  spills the text out of the panel. `max-content` asks for the intrinsic size
  instead, so the panel is as wide as its longest label however the labels are
  later reworded.

  **The button reports how many filters are on** — `Filters (2)` — and takes the
  bright text color while any are. Hiding the toggles behind a menu otherwise
  hides the fact that the list is narrowed, which is exactly the state a user
  needs to see when a search comes back emptier than expected.
  `syncFilterMenuLabel` keeps it current, and `main.js` calls it at startup
  alongside `syncConditionalSortOptions`, since the browser may have restored
  ticked boxes from the last visit.

  Escape closes the panel and hands focus back to the button, and a press
  anywhere outside closes it, bound in the capture phase and on `mousedown`
  rather than `click`, so the panel is gone before whatever was pressed
  underneath acts on it.

---

- `CONDITIONAL_SORTS` / `syncConditionalSortOptions()` — Sort orders that only
  exist while the list is already narrowed to entries that can be sorted that
  way.
- Because they read a field the other entry types do not have: downstep order
  for Nakadaka, and word count and redundant overrides for Sets. When a sort in
  use disappears, the list falls back to the default order.

  Each group carries an `applies()` predicate rather than the list of
  accent-filter values it held before the 平 filter became a toggle. Both
  predicates read only the accent filter today, so the list would still serve —
  but a predicate is what lets a condition be written at all, and the one that
  matters is that the downstep sorts follow the accent filter reading Nakadaka
  and nothing else. Those sorts read `entry.mora`, which only a Nakadaka entry
  has, and a Set has no drop position to sort by.

---

- The **page menus** — `#list-pager-top` above `#list-container` and
  `#list-pager-bottom` under it, two copies of the same buttons.
- One delegated click handler on each (`onListPagerClick`) reads the
  button's `data-page` and calls `goToListPage`.

---

## `export-format.js`

Pure functions with no DOM and no page state, loaded before `import-export.js`.
Export and import only call into it, and it can be tested outside the page.

- `EXPORT_VERSION` — The file format this build writes.
- `8`. The file carries the counts and sentences beside the words in a columnar
  layout (below), the conjugations and conjugated Sets the Conjugator cannot
  regenerate, and every setting. It is the only format this build reads: any other version is
  refused.

---

- `EXPORT_SETTING_KEYS` — The storage keys of every setting the extension
  keeps: `pitchSymbols`, `setBrackets`, `colors`, `urlConfig`,
  `captionOpacity`, `overlaySize`, `verticalOffset`, `scanModifiers`,
  `hideVideoControls`, `conjugatorToggles`, `previewSettings`. A new setting
  has to be added here to travel with an export.

---

- `EXPORT_ENTRY_NAME` — `pitch_db.json`, the one file inside the zip.

---

### The v5 layout

The goal is the smallest file, so the JSON is laid out to give deflate as little
to encode as possible. The same information as v4 is kept, losslessly — every
field an entry has is written back exactly, unknown ones included.

On a synthetic database of 8,000 words, 6,400 of them with example sentences
(see "Measuring it" below):

| | Size |
|---|---|
| v4 JSON, uncompressed | 2,395,091 bytes |
| v5 JSON, uncompressed | 1,198,560 bytes |
| v4 `.json.gz` (the old export) | 756,954 bytes |
| v5 `.zip` (this export) | 427,337 bytes, 43.5% smaller |

The synthetic sentences are random characters, which barely compress. Real
subtitle lines repeat far more, so a real database should compress better than
this, though how the saving compares is not measured.

| Key | Holds |
|---|---|
| `v` | `EXPORT_VERSION` |
| `x` | export time |
| `g` | every setting, `{ storage key: value }`, as stored (v7, replaces v6's `s` symbols and `b` Set brackets) |
| `w` | every word, ordered by `date` ascending (entries with no numeric date first) |
| `a` | one character per word for its accent: `0`–`3`, `x` (No Downstep, `null`), `u` (Unknown), `s` (Set), `-` (none, or a value not in that list, which then goes into `e`) |
| `d` | `date` as the difference from the previous word's date |
| `m` | `modified` as the difference from the word's own `date` — usually `0` or small |
| `c` | the counts, in word order, trailing zeros dropped |
| `e` | every other field (`mora`, `heiban`, `delimiters`, `overrides`, `note`, `symbols`, anything unknown), only for words that have one, as `[index difference, fields]` |
| `t` | every distinct example sentence, once |
| `q` | the sentence records, only for words that have one, as `[index difference, [indexes into t], [each sentence's date − the word's date, or null], 0 if auto is off]`, the last two left off when not needed |
| `k` | the conjugations, per verb: `{ base: { d, m, r, x } }` (v8, see "Conjugations" below) |
| `kt` | the Set families whose conjugated Sets are regenerated on import, per base Set: `{ root: { d } }` (see "Conjugated Sets" below). Optional: a file without it lists every conjugated Set in `w` |
| `kc` | the counts of the conjugation terms that are not words, and of the conjugated Sets left out of `w`, `{ term: count }`, zeros left out (v6) |
| `ks` | the sentence records of the same terms, `{ term: record }`, as stored (v6) |

Why each choice saves space:
- **Columns, not objects.** v4 repeats `"accent":`, `"date":`, `"modified":`
  on every word. Deflate shrinks repeats but never to nothing. Columns write
  each name once, and a column of similar values compresses far better than
  the same values scattered between field names.
- **Timestamps as differences.** A millisecond timestamp is 13 digits of
  near-random text, the least compressible thing in the file, and there are two
  or three per word. Sorted by `date`, the gap to the previous word is a few
  digits, and `modified` and the sentence dates are stored relative to the word's own date.
- **Sentences written once.** A subtitle line is recorded for every tagged word
  in it, so the same line sits in many words' lists. The table holds it once
  and the lists hold small integers.
- **Defaults left out.** A word with no extra fields and no sentences takes no
  room in `e` or `q`, and the sparse rows are indexed by difference so the index
  numbers stay short too.

Lossless edge cases, so an odd database survives the trip:
- A `date` or `modified` that is missing or is not an integer is written in `e`
  as its own value, or listed under `e`'s `_` key when it was missing. The
  column then holds `0` and is ignored on the way back.
- An accent value outside the codes goes into `e` as `accent`.
- A sentence record that holds nothing (an empty list with `auto` on) is not
  written. Only the sentences and counts of the words and conjugation terms are
  written; any left over for a term that is neither are dropped.

---

- `packExport(data)` / `unpackExport(packed)` — Convert between the object
  `buildExport` makes and the layout above.
- `unpackExport` returns the same shape `buildExport` produces (`exported`,
  `settings`, `entries`, `conjugations`, `counts`, `sentences`).
- After the words, in this order: the conjugations are rebuilt
  (`unpackConjugations`), then the conjugated Sets left out of `w`
  (`unpackConjugatedSets`), then the counts and sentences of `kc` and `ks` are
  added for the terms that are a word or a conjugation after that, and last
  every conjugated Set whose verb form the rebuilt conjugations no longer hold
  is dropped with its counts and sentences (`orphanConjugatedSets`). See
  *Conjugations* and *Conjugated Sets* below.
- `isPackedExport(parsed)` — Checks that parsed JSON is a file of this
  version: its `v` is `EXPORT_VERSION`, and it has a `w` array and an `a`
  string.

---

### Conjugations

Most conjugation records are exactly what the Conjugator would generate again
from the verb's entry and the conjugator toggles, and the file carries both
(the entry in the word columns, the toggles in `g.conjugatorToggles`). So only
what cannot be regenerated is written. On a test database of 10 verbs and
14,587 records this took the conjugations from 108,768 bytes gzipped to 402.

For each verb with records, `k[base]` holds:

| Key | Holds |
|---|---|
| `d` | the date most of the verb's records share |
| `m` | the modified time most of them share |
| `r` | the **explicit** records, `{ term: record }`, written whole; left out when there are none |

A record is left out (regenerated on import) only when the plan has a form for
its term, every field but `date` and `modified` is the same as the record the
plan builds, and its dates are `d` and `m`. Anything else is explicit: a record
switched OFF by hand, one with a mora `override`, one carrying a compound
downstep mark, one with its own dates, every record of a verb edited after its
conjugations were made, and every record of a verb that is no longer an
Inflective entry with `conjugates`. A verb with no records is not written.

**Import generates every conjugation the Conjugator sets.** Each verb that is
an Inflective entry with `conjugates` gets every form the file's conjugator
toggles give it, whether or not it had a record of it when it was exported:
forms added to the tables or switched on since the verb was conjugated, and
all the forms of a verb that had none. Deleting a verb's conjugations also
removes its `conjugates`, so a verb whose conjugations were deleted still gets
none back. Explicit records are laid over the generated ones as they are, so a
record the plan produces differently (an OFF switch, a noun setting, a
compound downstep, its own dates) is kept, not replaced.

**Import drops every record the current Conjugator cannot produce.** An
explicit record is imported only when the importing build's plan for its verb
has a form with its term (`expectedConjugations`). Every record comes from a
plan in the first place: the popup's Generate and the Conjugator page's
**Apply** are the only places that create them. So a record no plan produces
is left over from a table row that has since been removed (the たそう rows),
or from a verb that is no longer an Inflective entry with `conjugates`, and is
not imported. Its count and example sentences in `kc` and `ks` are not
imported either. Word entries are never affected: an Inflective word the user
made, even one whose term was also a conjugation, comes from `w` and is
imported as it is.

Implicit records are rebuilt by the engine of the build that imports the file.
If the conjugation rules change between export and import, those records
follow the new rules.

- `expectedConjugations(base, entries, toggles)` — The records the Conjugator
  would generate for a verb, `{ term: record }`, or `null` when the word is not
  an Inflective entry with `conjugates` (and no `conjugationOf`) or its table
  cannot be picked.
- Built the way `conjugatorApplyChanges` builds its plan
  (`conjugatorPlan`, then `conjugatorRecord`), with `off` set where a custom
  entry holds the term, as `conjugatorGenerate` does.

---

- `sameRecordFields(a, b)` — Whether two records match on every field but
  `date` and `modified`. Same keys, `===` values: a nested value (`override`,
  `symbols`) only appears on explicit records anyway.

---

- `packConjugations(conj, entries, toggles)` /
  `unpackConjugations(packed, entries, toggles)` — Convert between the
  conjugation store and `k`.
- Unpacking regenerates the records of each listed verb and of every verb
  `conjugatorSupportedBases` finds in the imported entries, stamps them with
  `d` and `m` (the import time for a verb the file does not list), and then
  lays over them the explicit records whose term the plan produces, dropping
  the rest.
  It runs after the words are unpacked, so the `off` check sees the imported
  entries. The Manager already loads the conjugator engine and
  `content/inflective-editor.js`, so nothing extra is needed for it.

---

### Conjugated Sets

A conjugated Set is a word entry (see `database/database.md`), made once by
the popup's {8} button from a base Set and its verb's conjugations. Like the
verb's records, most of them are exactly what {8} would make again, so the
file leaves them out and import makes them again: only the base Set and a
date are written.

For each base Set with conjugated Sets left out, `kt[root]` holds `d`, the
earliest `date` among them. A conjugated Set is left out of `w` when {8},
pressed on its base Set with the family removed, makes an entry with its term
whose fields match it (`sameSetFields`). The fields compared are the ones the
user can change: `delimiters`, `overrides`, `off`, `note`, `symbols` and any
other. `date`, `modified`, `conjugationOf`, `conjugationType` and
`conjugationAux` are left out of the comparison (`GENERATED_SET_FIELDS`): {8}
always writes them, never the user, so a Set made by an older build with a
different family layout (no `conjugationType: 'auxiliary'` on the ちゃう
forms, the すぎる forms hung under the adjective) is still regenerated, in the
current layout.

Everything else stays in `w` as an ordinary word: a Set switched OFF, one
whose split or overrides were edited, one with its own compound downstep, and
every Set of a family whose base Set no longer ends in a conjugated verb (the
{8} call returns an error).

**Import makes every conjugated Set {8} would make now.** For each root in
`kt` that is in the file, `unpackConjugatedSets` calls
`conjugatorSetConjugations(root, entries, conj, d)` on the imported words and
the rebuilt conjugations, and adds every entry it makes whose term is not a
word yet. The Sets written in `w` are already there, so {8} sees them as
*Already generated*, keeps them as they are and builds their children under
them. As with the verb records, the result follows the importing build's
tables and switches: a form added since {8} was pressed gets its Set, and a
form removed has none. The made Sets are dated `d`, `d + 1`, … in {8}'s order,
so their own dates are not kept exactly.

The counts and example sentences of the Sets left out go into `kc` and `ks`,
the way a conjugation term's do.

On the 13:49 test backup (6,243 words, 4,528 conjugated Sets in 5 families)
the next export writes 1,717 words, and the JSON goes from 765,491 to 237,748
characters. A second export and import of the result changes nothing.

- `conjugatedSetRoots(entries)` — The base Set of every family that has a
  conjugated Set, found by following `conjugationOf` up (`conjugatorBaseOf`).

---

- `sameSetFields(a, b)` / `GENERATED_SET_FIELDS` — Whether two Set entries
  match on every field but the generated ones. Nested values (`overrides`,
  `delimiters`) are compared by their JSON.

---

- `packConjugatedSets(entries, conj)` — `{ packed, omitted }`: `kt`, and the
  Set of words `packExport` leaves out of `w` and writes into `kc` and `ks`
  instead.

---

- `unpackConjugatedSets(packed, entries, conj)` — Makes the left-out Sets
  again, into `entries`. A root that is not among the imported words, or whose
  {8} call returns an error, adds nothing.

---

- `orphanConjugatedSets(entries, conj)` — The conjugated Sets whose verb form
  the rebuilt conjugations no longer hold, which `unpackExport` drops.
- Why: the Sets that `kt` regenerates follow the current tables already, but
  a Set written in `w` (OFF, edited, or from a file without `kt`) is kept as
  it is. Without this, a row removed from the tables lives on in such a Set
  (帰ってきたそう, from the Set 帰ってくる, after the たそう row was removed).
  It runs after `unpackConjugations` has dropped the records the tables
  cannot produce, so a Set's form is gone even when the file still carried
  it as an explicit record.
- How a conjugated Set finds its verb form:
  - Its family's root, by following `conjugationOf` up (`conjugatorBaseOf`):
    帰ってきたそう → 帰ってくる.
  - The root's verb and where it starts (`conjugatorSetVerb`): くる, after the
    prefix 帰って.
  - The Set's text without that prefix is the verb form: きたそう.
- It is kept when that form is the verb itself, or a record of the verb in the
  rebuilt `conj` (`conj[form][verb]`, OFF or not). Otherwise it is dropped,
  together with every conjugated Set below it in the family
  (`conjugatorDescendantsOfAll`), so no `conjugationOf` is left pointing at a
  dropped entry.
- A Set it cannot place is kept: one whose root no longer ends in a conjugated
  verb, or whose text does not start with the root's prefix. Only a form the
  check can see is gone is dropped.
- The user's own Set the {8} button was pressed on is in its family too
  (バカにした under バカにする), so it is dropped the same way if its form
  is gone.

---

- `zipText(name, text, when)` / `unzipText(bytes)` — A one-file zip, written
  and read by hand.
- No library. The format needed for one file is small: a local header, the
  data, a central-directory record and the end record. The data is compressed
  with the browser's `CompressionStream('deflate-raw')`, which is exactly the
  compression zip method 8 uses, and is stored uncompressed (method 0) in the
  rare case deflate would not make it smaller. The name is flagged as UTF-8 and
  the time is the export time.
- `unzipText` reads the central directory, so it also opens an archive someone
  unpacked and zipped again by hand with another tool. It skips folders and
  macOS `__MACOSX/` entries, prefers the first `.json` file, and handles both
  stored and deflated data.
- `crc32(bytes)` / `CRC32_TABLE` — The checksum zip requires for each file.
- `transformBytes(bytes, transform)` — Runs bytes through a compression
  stream.
- `isZip(bytes)` — Checks for the `PK\x03\x04` signature.

### Measuring it

A Node script (Node 18+ has the same compression streams) can load this file
with `vm.runInThisContext`, build a database, and check that
`unpackExport(packExport(data))` gives back the same entries, counts and
sentences (as long as the tables have not changed since the conjugated Sets
were made: the regenerated Sets follow the tables, and `orphanConjugatedSets`
drops the ones whose form is gone), and compare the zip's size with gzip of the v4 JSON. The zip it
writes should also pass `unzip -t` or Python's `zipfile`.

---

## `import-export.js`

Export and import always cover everything: the whole database and every
setting. There is nothing to choose; an import replaces what is here with what
the file holds.

- `buildExport()` / `exportCounts()` — Everything the extension holds, in one
  object.
- Counts and sentences travel in maps of their own rather than folded into the
  entries, which is how they are stored. Counts are read through `readCount`.
  The settings are read from storage under `EXPORT_SETTING_KEYS`, with the
  symbols and Set brackets taken from the page instead, since a debounced edit
  there may not have reached storage yet.

---

- The **Export button** — Writes the file.
- `buildExport()` is converted by `packExport` into the v8 layout, written as
  JSON without indentation, and packed by `zipText` into
  `pitchan_YYYYMMDD_HHMM.zip` holding `pitch_db.json`. A zip rather than
  gzip because any operating system can open one without extra tools, and the
  file inside is still plain JSON.

---

- `downloadBlob(blob, filename)` — Hands a blob to the browser as a download.
- Through a link that exists only for as long as the click takes.

---

- `readImportData(file)` — Reads a chosen file, checks it is this build's
  export, and unpacks it.
- Decided from the file's first bytes rather than its name, so a renamed file
  still opens. Anything that is not a zip (`PK\x03\x04`) holding a v8 layout
  (`isPackedExport`) is refused with an error the file input handler shows.

---

- The **file input handler** — Reads the chosen file and asks once before
  replacing anything.
- The file is read first, so a file that cannot be read is refused before the
  user is asked anything. The confirmation names the file and its word count.
  The input is reset up front, so choosing the same file again still fires
  however this attempt ends.

---

- `applyImport(data)` — Replaces the database with the file's.
- The file's words, conjugations, counts and sentences are taken as they are
  and written in full (`saveCounts`, `saveSentencesAll`, `writeVerbs`,
  `saveDB`), which also clears the shards and verb keys the file no longer
  fills. The conjugations `unpackExport` built are packed into differences
  against the file's switches (`pitchAllVerbWrites`, a few seconds for a large
  database, the import's only slow step), and `conj` becomes a store over the
  written values (`readVerbPatch`), so the import does not keep every record
  in memory either. The same write removes the keys of the older layouts
  (`pitchVerb_`, `pitchConj_`), which is how a database moves over: export it
  with the old version, import it with this one. The file is this extension's own export, so nothing is rebuilt or
  re-trimmed on the way in, apart from what `unpackExport` already did (the
  rebuilt conjugations and conjugated Sets, and the conjugated Sets whose form
  is gone, dropped). The conjugations are already complete when they
  get here: `unpackConjugations` generated every form the file's conjugator
  toggles set.

---

- `applyImportedSettings(settings)` — Replaces every setting with the file's.
- Each key of `EXPORT_SETTING_KEYS` the file holds is written; each it does not
  hold is removed, so that setting falls back to its default everywhere. Keys
  outside that list are ignored. The symbols go through
  `normalizeSymbolConfig` and the Set brackets through `normalizeSetBrackets`
  before they are written, so storage and the page agree; a file without a site
  list gets `defaultUrlConfig()`. The page's own panels (colors, symbols, Set
  brackets, sites) are redrawn here; the popup, overlay, Conjugator and Live
  Preview pick their settings up from storage.

---

## `url-settings.js`

- `defaultUrlConfig()` — The site configuration a fresh install starts with:
  every built-in pattern after the first three disabled, no custom patterns.
  Used at startup when nothing is stored and by an import whose file has no
  site list.

---

- The **section toggle** — Expands and collapses the URL list.
- A class toggle on the container.

---

- `saveUrlConfig()` — Writes the site configuration and redraws the list.
- Written directly rather than through `writeStorage`: nothing on this page
  watches `urlConfig`, so there is no echo to recognise.

---

- `renderUrlList()` — Draws the built-in patterns and the user's own.
- A default gets an Enabled/Disabled select; a custom pattern gets that plus a
  Delete button. Rebinds its handlers afterwards.

---

- `attachUrlListeners()` — Binds the controls of the rows just drawn.
- Bound per render rather than delegated, unlike the word list: this list is a
  couple of dozen rows and is only rebuilt when one of them changes. Enabling a
  default removes it from `disabledDefaults`; disabling adds it.

---

- The **Add pattern button** — Adds a custom site pattern.
- Refuses an empty box, anything that will not compile as a regular
  expression, and a duplicate of either list.

---

## `bracket-settings.js`

The braces the overlay draws around a Set, one pair per nesting level.

The panel opens with the symbol list — the **Manage Symbols** button toggles
both — and sits above it, because the two are settings for what the overlay
draws beside a word rather than for anything in the database. It is rows and
nothing else: the levels are fixed by `SET_NEST_DEPTH`, so the list is exactly
`SET_BRACKET_LEVELS` long, there is nothing to add or delete, and the reset is
in the fields themselves.

- `normalizeSetBrackets(stored)` — The stored pairs, with every gap filled.
- Each level's opening and closing brace is taken from storage when it is a
  non-empty string and from `DEFAULT_SET_BRACKETS` when it is not, so the result
  always covers every level whatever was last written. Lives in
  `content/constants.js`, shared with the overlay.

---

- `renderBracketList()` / `bracketRowHtml(level, index)` — One row per level.
- The level's name from `SET_BRACKET_LEVELS`, the two fields, and a preview drawn
  on the overlay's near-black. The name is all the description there is: the
  preview beside it says what the level means better than a sentence would.

  **A pair is previewed where it is actually seen**, not on its own: the
  innermost as `(まま)`, the level above it as `[その(まま)]`, the one above that
  as `{[その(まま)]です}` — the levels counted from the inside out, the way
  `bracketsFor` counts them in the overlay. Two or three pairs on one line is the
  case the choice has to survive, so it is the case the row shows.
  `BRACKET_PREVIEWS` holds those as nested
  `[level, ...children]` arrays and `bracketNodeHtml` walks one, drawing the
  row's own braces in the page's text color and everything around them muted, so
  a preview showing six characters still says which two the row edits.

  `repaintBracketPreviews` redraws every row's preview on each keystroke without
  rebuilding the rows, so the field being typed into keeps its focus and its
  caret — the trick `repaintSymbolPreview` uses. Every row and not just the
  edited one, because each preview draws the levels above it too.

---

- `initBracketDelegation()` — The panel's input handling, delegated from the
  container.
- Typing updates the pair in memory, repaints the preview and queues a debounced
  write; leaving a field flushes it. **An empty field takes that level's default
  back** on the way out, rather than saving a Set with no brace on one side. That
  is the whole of the reset, and why the panel has no Defaults button: clearing a
  field is how a pair is put back, one brace or all six.

  The write goes through `writeStorage`, unlike `saveUrlConfig`: this page
  watches `setBrackets` so a second Manager tab keeps up, and the echo of its own
  write has to be recognisable. `watchStorage` skips the redraw while a field
  here has focus, for the reason it skips the symbol rows — replacing the row
  under the cursor would take the edit with it.

  The overlay picks the change up on its own: `content/settings.js` watches the
  same key and refreshes the captions, so no message passing is involved.

---

## `symbol-settings.js`

Defining, editing, reordering and deleting the symbols the whole extension
draws.

- `saveSymbols(shouldRender, shouldUpdateCSS)` — Persists the definitions.
- The word list is redrawn by default, because nearly every symbol edit changes
  what its chips read — a label, a color, an order. `shouldUpdateCSS` is
  separate because re-emitting the stylesheet restyles the whole page: worth it
  when a color moved, wasted when a name was typed. Anything the deferred path
  was still holding goes out with this write.

---

- `renderSymbolList()` — Builds the list of definitions.
- Modelled on `renderUrlList`, but the rows carry their own controls rather
  than a single select, so the handlers are delegated instead of re-bound per
  render.

---

- `symbolRowHtml(sym)` — One definition row.
- The grip and the filter tick lead, since both act on the symbol as a whole
  rather than on how it is drawn. Only the grip is draggable, never the row: a
  row is full of selects and inputs, and making those drag sources would break
  selecting text in them — and the tick sits outside the grip so ticking it is
  not mistaken for the start of a drag. Kind and number-script share one
  control, because the raised and lowered forms are not a second decision after
  choosing Numeric; they are what choosing Numeric means. The name and glyph
  share a slot so the columns stay put whichever kind is chosen, and the custom
  swatch only appears for Custom.

---

- `symbolNoteHtml(sym)` — The description, read-only until asked for.
- Both states are built up front and swapped with a class, so opening the
  editor costs no render. Edited behind a Save button rather than typed live
  because saving is not free: a write goes to storage and rebuilds every word
  row that could show this symbol, and doing that per keystroke would stall the
  page.

---

- `symbolPreviewHtml(sym)` — How the symbol will actually look.
- In the two places it appears: the button that attaches it in the video popup,
  and the mark drawn beside a word. Shown here because neither is visible from
  this page otherwise — the fields to the left describe the symbol, and this is
  the thing they describe.

---

- `symbolMarkText(sym)` — The glyph the mark draws.
- A numeric symbol has no number of its own, so the preview stands one in,
  raised or lowered as the definition asks.

---

- `symbolBgClass(sym)` — Tint class for the color select.
- Mirrors how `getBgClass` tints a word row. Custom has no shared class to
  take: its color is its own, so `updateDynamicCSS` writes a rule keyed on the
  symbol id instead.

---

- `initSymbolDelegation()` — One set of handlers for the whole container.
- So rows rebuilt by a reorder or a kind change need nothing re-bound. Role,
  kind and color changes rebuild the row, since each changes which fields
  belong in it. Typed fields update the definition as they are typed so the
  preview follows, but never re-render the row — that would take the caret away
  mid-word. `focusout` releases the work held back while the field had focus.

---

- `openSymbolNote(note)` / `closeSymbolNote(note, sym)` / `saveSymbolNote(note,
  sym)` — The description editor.
- Opening puts the caret at the end rather than selecting everything, since an
  existing description is usually being added to. Closing puts the textarea
  back to what is stored, so re-opening does not resume an abandoned edit.
  Saving patches the read-only line rather than rebuilding the row, so the rows
  around it keep their scroll position, and writes only if the text actually
  changed.

---

- `saveSymbolsDebounced(changedColor)` / `writeQueuedSymbols()` /
  `flushSymbolEdits()` — A save that waits for typing to stop, and that defers
  the expensive half further still.
- `saveSymbols` does three things — write the definitions, re-emit the CSS, and
  rebuild every word row that could show a chip — and only the write cannot
  wait: a page closed mid-edit must not lose the name that was typed. So the
  write goes out once typing pauses, the CSS only if a color moved, and the
  word rows not until the field is left. Rebuilding hundreds of rows between
  keystrokes is what made these fields stutter, and none of it is visible to
  someone looking at the field they are typing in.

---

- `repaintSymbolPreview(row, sym)` — Brings one row's preview back in step with
  its definition.
- Without rebuilding the row around the field being typed into. Only the label
  and the glyph: which side of the stand-in word the mark sits on follows the
  role, and changing the role rebuilds the row outright.

---

- `symbolFromEvent(e)` — The definition an event happened inside.
- Found through the row's id rather than an index, so a reorder cannot leave a
  stale handler pointing at the wrong symbol.

---

- `deleteSymbol(sym)` — Removes a definition, and with it every place it was
  used.
- Counts the entries that will lose it and says so before confirming. Leaving
  the entries alone would work — `attachedSymbols` ignores unknown ids — but it
  would leave the database quietly full of references to something that no
  longer exists, which the next export would carry along.

---

- The **Add symbol button** — Creates a new definition.
- Starts as a 後 alphabetical symbol in the Heiban color, the shortest path to
  something that renders: it needs only a glyph typed into the field the new row
  already shows, and focus goes straight there.

---

- `initSymbolDragAndDrop(container)` — Reordering by dragging the handle.
- Native HTML5 drag and drop rather than pointer maths: the rows are a plain
  vertical stack, and the browser's own drag image is exactly the feedback
  wanted. The dragged row is held in a variable rather than in the
  `dataTransfer`, since the drop target needs it during `dragover` where the
  payload cannot be read — but something is still set on the payload, because
  Firefox starts no drag at all otherwise. The drop lands above or below the row
  under the pointer depending on which half it is in, so a symbol can be dropped
  at either end of the list, and the target index is recomputed after the splice
  — removing the dragged row shifts everything below it up by one.

---

## `main.js`

Startup. Loaded last, so everything it calls is already defined.

- The **startup read** — Loads everything the page works on, then builds it.
- One storage call for the settings, with the word database, the
  conjugations and the sentences read through `database/`. All four run at
  once (`Promise.all`) and the page is built when the last arrives. The symbol list is rendered before the
  word list, which draws chips from it.
  A fresh install — no `urlConfig` at all — starts with only the first three
  default site patterns enabled and saves that immediately so it persists.
  Finishes by wiring the color pickers, both sets of delegated handlers, the
  conditional sort options, the three lists, and `watchStorage`, then starts
  `warmConjugations`.
- `warmConjugations()` (in `word-list.js`) — Generates every verb of the store
  in the background, one per `setTimeout` (about 5 ms each, about 2 s in all
  for 422 verbs), so the first filter or conjugation search does not have to
  wait for them. It stops if `conj` is replaced (an import).

---

# Part 3 — Reference

## Storage keys the Manager touches

| Key | Holds | Also written by |
|---|---|---|
| `pitchDB_00` … `pitchDB_3f` | The word database | the content script |
| `pitchSent_00` … `pitchSent_3f` | The example sentences | the content script |
| `pitchCounts` | Occurrence counts | the content script |
| `pitchSymbols` | The symbol definitions | the content script (descriptions only) |
| `colors` | The palette | nothing else |
| `urlConfig` | Which sites the extension runs on | nothing else |

The popup's five settings — `captionOpacity`, `overlaySize`, `hideVideoControls`,
`verticalOffset`, `scanModifiers` — are not touched here, and
neither is the preview page's `previewSettings`. `conjugatorToggles` is read,
when Generate is clicked, and never written.

## Shared with the content scripts

The constants and pure helpers both sides need live once, in
`content/constants.js`, which this page loads before its own files. Nothing is
mirrored by hand any more: change it there and both sides follow.

## Page width

**The page is `--page-min-width` (850px) wide**, set in `:root` in
`manager.css` and read by `body`. The name is the one the Live Preview and the
Conjugator use for their own pages, so the three can be found the same way.
Here it is the `body`'s `width`, not a `min-width`: the page is exactly that
wide, centred in a wider window and scrolling sideways in a narrower one. It
does not grow, because the list's columns are fixed tracks built from
`--btn-width` that add up to the 830px the body's padding leaves, and a wider
body would leave them short of the grid above them.

The 850 is seven `--btn-width` columns, six `--space-md` gaps and the 20px of
side padding: `body`'s padding is `--space-md` on every side. The two go
together. The padding was once 20px at the sides and the page 870px; when the
padding was halved the page lost the same 20px, so the content kept its 830px
and no track moved. Changing the variable alone does not re-fit those tracks,
and changing the padding alone changes the content's width by as much.

**A row has four tracks**, in `.list-row`:

| Track | Width | Holds |
|---|---|---|
| Word | `--btn-width` × 2 − 1px (219px) | the word, its count, the conjugation toggle |
| Dates | `--btn-width` × 2 + `--space-md` (230px) | created, modified |
| Marks | `--btn-width` × 2 + `--space-md` (230px) | the `Note` chip and the symbol chips |
| Action | `--btn-width` − `--space-md` (100px) | Delete |

With three gaps that is the 809px a row has inside its padding and border. The
marks track is a grid of four equal columns, 50px each, so a chip is the size
it was when the track was half as wide and held two.

**Every cell of a row is as tall as the row**, and by default a row's content
is `--row-height` (32px) tall. That is the height of the Delete button, and the
floor under the word and the dates; the dates' two lines of
`--date-line-height` (14px) come to 28px and sit inside it. `.list-row`
stretches its cells (`align-items: stretch`) and each cell centers its content
in the height it is given.

**A chip is as tall as the dates cell**, `--row-height` (32px), the same height
as the Delete button beside it. The marks grid uses that variable as its
`grid-auto-rows`, with `--space-md` between chips both ways and
`align-content: center`. So one line of chips, up to four with the drop chip
and the `Note` chip counted, fills the row's height exactly, and the row is as
tall as it would be
with no chips. A fifth chip starts a second line, which makes the row taller;
the word, the dates and the button are then centered against the chips.

While the dates cell held three lines the chips were half its height, so that
two lines fit. With the cell down to two lines and the row down to 32px, half
was too small to read, and a chip is the full height again.

**A chip is `--chip-width` wide**, 50px. In the marks grid nothing states it:
the cell is 2 × `--btn-width` + `--space-md` wide and holds four columns with
three gaps of `--space-md`, which leaves each column
(2 × `--btn-width` − 2 × `--space-md`) ÷ 4. The variable is that same sum, for
the one place that has to state it, the drop cells of a Set sub-row.

**A Set sub-row has four**, in `.set-subrow`: the sub-word, two drop cells,
and the flags cell. The first three tracks repeat the row's own column lines,
so what is in a sub-row stands under what is in a row:

| Track | Width | Starts under |
|---|---|---|
| Sub-word | 2 × `--btn-width` − `--space-md` − 2px (208px) | the row's word |
| First drop cell | 2 × `--btn-width` + `--space-md` (230px) | the row's dates cell, and the Nakadaka color at the top of the page |
| Second drop cell | `1fr` | the row's marks grid, and the Kifuku color |
| Flags | `--btn-width` − 3 × `--space-md` − 2px (78px) | — |

A row's word cell is 2 × `--btn-width` − 1px. A sub-row's content starts 11px
further in than the row's, its own 1px border and `--space-md` of padding, so
the sub-word's track is that much narrower and the first drop cell begins on
the same line as the dates cell. The first drop cell is as wide as the dates
cell, which puts the second on the line of the marks grid. The color pickers
at the top of the page are on the same grid of `--btn-width` columns, which is
why those two lines are also the left edges of the Nakadaka and Kifuku colors.
A sub-word too long for its track is not cut; it runs on over the first drop
cell.

`.set-subrow-drop` puts its chip at the start of the cell, centers it
vertically and gives it `--chip-width` by `--row-height`, so a sub-row chip is
50 × 32 like a chip in the marks grid. Without the height it would stretch to
the sub-row's 34px, which the flags cell sets.

**The first drop cell's chip is at the end of the Nakadaka color, not its
start.** `.set-subrow-drop-own` narrows that cell from its 230px track to
`--btn-width` (110px), the width of a color picker, and sets
`justify-content: flex-end`. The cell still starts on the track's line, so it
covers exactly the span of the Nakadaka color and its chip ends on that
color's right edge. The track itself is left at the width of the dates cell,
because that width is what puts the second drop cell on the line of the marks
grid.

Across an 809px sub-row the first drop cell's chip runs from 289px to 339px
and the second's from 469px to 519px. The middle is at 404.5px, so on an
overridden sub-row each chip is on the tint of the thing it belongs to.

The flags cell — the `SUBSET` tag and the subset-run mark, side by side when
both apply — takes `--btn-width` − 3 × `--space-md` − 2px (78px). That
width is what puts the flags under the Delete button. A sub-row sits inside the
row's content box and has a 1px border and `--space-md` of padding of its own,
so its last cell ends 11px short of the Delete button's right edge. The button
is 100px wide, centred 50px in from that edge; a cell ending 11px in has to be
78px wide for its own centre to land on the same line.

**An overridden sub-row is split at 50%**, by a `linear-gradient` in
`.set-subrow.is-overridden` with both stops at the middle, so the change of
color is a hard edge. The red frame on a redundant override is an `::after`
over the right half of the same box.

## If you change the Manager

- Keep the code comment-free and update this document instead.
- No tooltips, with two exceptions. Nothing on this page carries a `title`
  attribute except the `Note` chip, whose title is the word's note, and a
  symbol chip, whose title is the symbol's description when it has one. Those
  are the user's own text, and hovering is how it is read. A control that seems
  to need explaining gets a clearer label, or a line here, not a `title`.
- New shared state or a new cached element goes in `state.js`, or nothing
  loading after it can see it. A new file goes in load order in
  `manager.html`, after everything it reads and before `main.js`.
- Don't bind handlers when building a row. Both lists delegate from their
  container, so a row works the moment it is in the document and a row rebuilt
  later needs nothing re-bound.
- Don't add a control that edits an entry to a row. Entries are edited in the
  Live Preview window, by the content scripts; a second way of doing it here
  would have to be kept in step with them by hand. If something about an entry
  cannot be changed from the popup, the popup is where it should be added.
- A save should name the words it changed — `saveDBWords` — rather than
  writing the whole database. Reach for `saveDB` only when the change really
  could have touched anything.
- Anything that writes a key `watchStorage` follows must go through
  `writeStorage`, or the page will react to its own echo as though another page
  had made the change.
- A deleted word has to be named in the save. `pitchShardsFor` rebuilds a shard
  from `db`, so a deletion only reaches storage if its shard was among the ones
  asked for.
- Anything typed into — only the settings sections have such fields — should
  debounce its write, and anything deferred needs a `pagehide` flush, like the
  symbol writer's in `storage.js`.
