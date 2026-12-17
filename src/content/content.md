# The content scripts

Documentation for the scripts that run inside the video page itself: the part
of the extension that reads the subtitles, colors them, and lets you tag a word
without leaving the video.

The code files carry no comments. Everything explaining them lives here.

The scripts are plain `<script>` injections sharing one global scope, listed in
load order in `manifest.json`:

| File | What it owns |
|---|---|
| `constants.js` | Shared values, selectors, and the few pure helpers beside them |
| `inflective-editor.js` | The Inflective popup for verbs and i-adjectives, and the rules deciding how an Inflective word is drawn |
| `match-picker.js` | The point system that picks which dictionary matches a caption is split into |
| `settings.js` | The popup's settings, held in variables and kept current |
| `video-manager.js` | Hiding the player's own controls |
| `style-manager.js` | The stylesheet built from the user's palette |
| `note-editor.js` | The multi-line text editor for notes and descriptions |
| `pitch-storage.js` | The word database in memory, and every write back to it |
| `subtitle-scanner.js` | Finding captions, matching words, drawing the result |
| `pitch-ui.js` | The popup that opens over a selected word |
| `main.js` | Deciding whether this page is supported, and starting everything |

Load order is a real constraint rather than a preference: `main.js` goes last
because it builds the classes the four files before it declare.

`inflective-editor.js` is the one file here that a page outside the video also
loads: the Database Manager includes it for `inflectiveLayout`, so its list can
color an Inflective word by its pitch the way a subtitle does. The Manager does
not open the popup itself; an entry is edited there in the Live Preview window,
which runs this file as a content script. That is why it reads no constant from
`constants.js`: the Manager never loads that file. What it does use, the Conjugator's
`CONJUGATOR_TYPES` and engine functions, is loaded before it on every page that
loads it.

These files run in one more place than the manifest names: the **Live Preview**
page loads all of them but `video-manager.js` and `main.js`, and starts the same
objects against a textarea instead of a video. See `preview/preview.MD`.

The manifest also injects the **Conjugator** files from `conjugator/` (the
registry, the rule tables, the engine and the skipped-forms popup), between
`constants.js` and `inflective-editor.js`, plus `conjugator/panel.css` next to
`styles.css`. They are documented in `conjugator/conjugator.MD`. This folder
uses them in three places: the Inflective popup's conjugation buttons,
`PitchUI.generateConjugations`, and `PitchStorage`, which keeps the
conjugation store (`database/conjugation-store.js`) beside the word store.

---

# Part 1 — What the content scripts do

*No programming knowledge needed for this part.*

The extension runs on video sites that show Japanese subtitles. On such a page
it does four things:

1. **Reads the subtitle line** currently on screen.
2. **Looks every word up** in your word list.
3. **Recolors the line** so each word carries the color of its pitch accent —
   plus a small raised number where the pitch drops, and any marks you have
   attached to it. An Atamadaka or Nakadaka word written only in hiragana
   and/or katakana gets no number: it is colored up to the mora the pitch
   drops after and white from there on, as an Inflective word is (テ in red,
   レビ in white; あり in yellow, がとう in white for a Nakadaka 2).
4. **Lets you tag words** by selecting them: a small row of buttons appears
   over the subtitle, and one click stores a word's accent.

Verbs and i-adjectives have their own accent, **Inflective** (the 4 button). It
opens a popup instead of saving straight away:

- **Mode.** Pick *Kifuku* (the default) or *Heiban*.
- **Term.** The first field, filled in with the selection.
- **Reading.** The second field, which reads `Reading` while it is empty.
  Optional, except for the Conjugator, which builds every form from it.
- **Preview.** Shows the reading, or the term when there is no reading. You
  click the mora the pitch drops after.
  - In Kifuku mode the last mora cannot be picked, and the one before it is
    picked by default.
  - In Heiban mode the last mora can be picked, and is picked by default.
- **Set Odaka noun.** A button shown in Kifuku mode, while the last mora is
  white (whenever the pitch does not drop on it), for a generated conjugation
  or for a plain entry typed in by hand: one that is not a conjugation, has no
  conjugations of its own and is not a Set or a Set piece override. It draws
  the last character in the Odaka color, for a form that is also an Odaka noun
  (休み: 休 in the Kifuku color, み in the Odaka color). The button then reads
  **Remove Odaka noun**, and clicking it puts the white back.
- **Set Heiban noun.** The same button for a form that is also a Heiban noun:
  it draws the last white character in the Heiban color instead. It sits left
  of **Set Odaka noun**, in the same row, is shown under the same conditions, and reads
  **Remove Heiban noun** while on.
- **Set Atamadaka noun.** The same button for a form that is also an Atamadaka
  noun (かせぎ is かせ＼ぎ as a verb form but か＼せぎ as a noun; 頼み is た＼のみ
  as a noun): it draws the last white character in the Atamadaka color
  (かせ in the Kifuku color, ぎ in red). It sits left of **Set Heiban noun**,
  in the same row, and reads **Remove Atamadaka noun** while on. It is shown
  under the same conditions as the other two, except that it is hidden while
  the drop is on the first mora: such a word is already Atamadaka.
- The three noun buttons exclude each other — there is one last character to
  color — so turning one on turns the others off.
- **Switching mode does not lose what you picked.** Each mode remembers its own
  drop while the popup is open, so going from Kifuku to Heiban and back shows
  the Kifuku drop you had, whether it was the saved one or one you had just
  clicked. Nothing is written until **Save**; **Cancel** leaves the word as it
  was.
- **Compound downsteps.** Some verbs are Heiban on their own and take a
  downstep as the second half of a compound verb (続ける). For a verb already
  saved in Heiban mode, click **Kifuku**, pick the drop the verb has in
  compounds, pick its type, and click **Generate compound downsteps**, the
  button under **Generate conjugations**. The verb and every conjugation it
  has get a small lowered number in front of them, in the Kifuku color, saying
  which mora that form drops after in a compound. The verb itself stays
  Heiban: the popup closes without saving the Kifuku pattern.
  - Once a verb has them the button reads **Remove compound downsteps**, in
    either mode, and takes all of them off.
  - One can be taken off a single word by clicking it and pressing **Del**, as
    with a symbol's mark.
  - It is not one of your symbols. It is not listed in Symbols Settings and
    cannot be attached from the symbol menu.
  - Only conjugations that exist at that moment are marked. Generate
    conjugations afterwards, and the new ones have none until the button is
    used again.
- **Conjugations.** Ichidan, Godan, Suru (and, in Kifuku mode, Kuru for 来る and
  Aru for ある), Adjective for an i-adjective, then
  **Generate conjugations**, which saves the word and writes all its conjugated
  forms. See `conjugator/conjugator.MD`.

**Conjugated Sets** (the {8} button). A Set whose last piece is a verb or
i-adjective that already has conjugations, or one of those conjugations,
shows a **{8}** button in the Kifuku color: バカにする (バカ / に / する) once
する has been conjugated, and バカにした or バカにしちゃった just the same. It
makes one Set per conjugation of the **base form**: バカにした, バカにしない,
バカにしちゃう and the rest, with the same split, all under the base-form Set
バカにする.
- Started from a conjugation (バカにした), {8} also makes the base-form Set
  バカにする when it does not exist, with the same split and overrides. When
  it exists it is used as it is. The Set {8} was pressed on becomes one of the
  conjugations: it is listed under its parent and deleted with it, and keeps
  its own split and overrides.
- Every other piece keeps the Set's override: バカ stays Heiban in each one.
- The verb piece is drawn from the conjugation's own entry, unless the Set
  overrides the verb. Then every conjugated Set gets an override there too,
  conjugated in the override's mode: a Heiban verb overridden to Kifuku gets
  Kifuku overrides (still underlined as overrides), and the other way round.
  When the override is on a conjugation (た＼べた in ご飯を食べた), the base
  form's drop is the one whose conjugation gives that drop, trying the verb's
  own drop first.
  An override with the Heiban noun accent (0) counts as Heiban mode. A form
  the other mode's table does not have is skipped and listed.
- The conjugated Sets nest like the verb's conjugations: バカにしちゃった is
  listed under バカにしちゃう in the Manager. Deleting the Set deletes them.
- Pressing {8} again adds only what is missing, for example after the verb got
  more conjugations. Sets already there are listed as *Already generated*, and
  an entry that exists with that term but is not one of this Set's
  conjugations is left alone.
- The verb needs conjugations first; without any there is no {8}. A Set
  that is already a conjugation of another Set has no {8} either: press it on
  the base-form Set.

On screen the word is colored up to the drop and white after it. A word drawn
in the Kifuku purple is already set apart from nouns, so it sits on the same
faint white chip every word has. A word drawn in a noun's color sits on a purple
chip to mark it as a verb. That is a Heiban-mode word, which is blue, or a word
whose drop is on the first mora of its reading, which is Atamadaka red.

Everything you tag is written to the browser's own storage, which the Database
Manager page also reads. Change a word anywhere and every open video tab
repaints itself within a moment.

Three ideas run through all of the files:

- **The whole word list is held in memory.** Matching a subtitle against the
  database happens hundreds of times a minute, and it cannot wait on storage
  each time. Storage is read once at startup and written back one piece at a
  time.
- **Only what changed is redrawn.** Editing one word does not re-parse every
  line on the page — the caption lines that do not contain that word are
  already correct and are left alone.
- **A line break divides words.** A caption is still read as one string, so
  its lines are counted and kept as one example sentence, but no word is
  matched across a break: neither a newline inside one caption element nor the
  boundary between two lines of the same caption. Each line is parsed on its
  own.

---

# Part 2 — The files

## `constants.js`

Shared values with no state and no DOM behind them, and the handful of pure
helpers that belong beside the constants they read. Loaded by the content
scripts, the Live Preview and the Manager, so anything here exists once for all
three: the Manager does not keep copies of its own.

### Values

| Name | What it holds |
|---|---|
| `ACCENT_TYPES` | The four noun accent patterns, Inflective, "No Downstep" and "Unknown", each with its label and CSS class. Odaka draws as `pitch-o` and Inflective as `pitch-k` |
| `ACCENT_UNKNOWN` | The `'Unknown'` accent, a string so it can never be confused with a number or `null` |
| `ACCENT_INFLECTIVE` | The `'Inflective'` accent for verbs and i-adjectives, a string for the same reason. Named for what the entry is, a word that inflects, and not for its tone: an Inflective entry is in either Kifuku or Heiban mode |
| `SUPERSCRIPT_DIGITS` / `SUBSCRIPT_DIGITS` | The raised and lowered digit characters marks are drawn with |
| `SYMBOL_ROLES` | The two ends of a word a symbol can attach to: prefix (前) and suffix (後) |
| `COMPOUND_DOWNSTEP` / `withBuiltinSymbols(list)` | The definition of the compound downstep, and a symbol list with it put at the end. It has the shape of a symbol the user could have defined: a prefix, numeric, lowered, in the Kifuku color (`color: 'kifuku'`), with the reserved id `compound-downstep`. Marks are drawn in list order and a prefix is drawn before its word, so being last in the list is what puts the number directly against the word, after any prefix symbols of the user's. It is never stored in `pitchSymbols`, so it is in no settings list and no menu. A mark of it is an ordinary item of an entry's `symbols`, `{ id: 'compound-downstep', mora }`, which is why it is drawn, clicked, removed, preserved and exported by the code that already handles symbol marks |
| `RENDERED_ENTRY_FIELDS` | The entry fields that decide how a word is drawn. `reading` is one of them, because an Inflective word's reading decides where its color stops, and `odaka`, `heibanNoun` and `atamadakaNoun` are others, because they color the word's last character |
| `PRESERVED_ENTRY_FIELDS` | The entry fields that survive a word being re-tagged. `conjugationOf`, `conjugationType` and `conjugationAux` keep a conjugated Set in its family. `conjugates`, the type a verb was conjugated as, keeps a re-saved verb conjugated: the Conjugator's **Apply** finds the verbs by it, and the Manager's **Has conjugations** toggles read it |
| `DEFAULT_COLORS` | The palette used until the user changes it. `kifuku` is `#9775fa` |
| `DEFAULT_PATTERNS` | The video sites the extension runs on out of the box |
| `WORD_SPAN_SELECTOR`, `PITCH_TARGET_SELECTOR`, `RENDERED_SPAN_SELECTOR`, `SUBTITLE_SELECTOR` | The four selectors describing what the extension has drawn and where |
| `SET_GROUP_CLASS` | The container `emitSet` wraps a whole Set in. Named here because both the renderer and `RENDERED_SPAN_SELECTOR` need it |
| `MIN_SET_LENGTH` | Shortest text that can be split into a Set: two characters |
| `SET_WORD_BUTTON_LIMIT` | Highest word count the Set picker draws a button for. Past it the picker offers "+" instead, the way the mora picker does |
| `DEFAULT_SET_BRACKETS` | The bracket pair each nesting level is drawn with until the user changes it, innermost first: `()` for the deepest Set, `[]` for one wrapped around it, `{}` for one around that |
| `SET_BRACKETS` | The pairs actually in use. A `let`, not a `const`: `settings.js` replaces it from the `setBrackets` the Manager writes, and again whenever that changes. Indexed by `SubtitleScanner.bracketsFor`, which counts from the inside out |
| `normalizeSetBrackets(stored)` | The stored pairs with every missing or empty brace filled in from the defaults, so the result always covers every level |
| `SET_NEST_DEPTH` | How deep Sets may nest: two levels of subsets, so `SET_BRACKETS` has three pairs |
| `MARK_ROWS_MAX` | How many marks can stack under one piece of a flattened Set, which is how many layers `styles.css` spells out and how many rows `StyleManager.markRules` colors. `SET_NEST_DEPTH + 1`: one per level that can hand a piece a reading, plus the reading it has on its own |
| `markColorClass(row, key)` | The class carrying one row's color, built in one place because the scanner writes it and `StyleManager` defines it |
| `SET_PIECE_LIMIT` | The runaway guard on the piece loop, for delimiters that never advance |
| `COUNT_FLUSH_MS` | How long queued occurrence counts wait before being written |
| `SUBTITLE_POLL_MS` | How long the pre-startup watch waits before re-testing for subtitles |
| `TARGETED_REFRESH_LIMIT` | Above this many changed words, the page is redrawn wholesale |
| `SYMBOL_CUSTOM_DEFAULT` | The color a symbol set to `custom` is drawn in until one is picked, `#eeeeee` |

### Functions

- `setPieces(word, delimiters)` — The sub-words a split cuts a word into, each
  with the offsets it covers.
- **The one splitter.** The renderer walks it to draw a Set, and the depth check
  walks it to measure one; a second reading of the same delimiters is a way for
  the two to disagree about what a Set holds, which is exactly the question the
  nesting limit turns on. A boundary past the end of the word is clamped, and a
  boundary that does not advance ends the split rather than looping — a
  malformed delimiter list can draw a shorter Set, never an endless one.

---

- `isSubsetEntry(word, subText, subEntry, depth)` — Is this piece of a Set
  drawn as a subset of its own? The renderer's `subsetAt` hands straight to it,
  and the popup's Set label (`PitchUI.setPiecesNode`) asks it too, so the two
  never disagree about what a Set holds. See `subsetAt` under
  `subtitle-scanner.js` for why the rule is what it is.

---

- `accentClassOf(val)` — The text class an accent is drawn in: `pitch-0` for
  Heiban, `pitch-x` for No Downstep, `no-pitch` for a word with no entry, and
  so on from `ACCENT_TYPES`. The renderer's `getClassForAccent` hands to it,
  and the popup's Set label uses it, so a piece is the same color in both. The
  colors themselves are `StyleManager`'s, which apply to the class anywhere on
  the page.

---

- `spanSetDepth(span)` — Which nesting level the Set that owns this span sits
  at.
- Reads `data-set-depth` back off a rendered piece, answering 0 for anything
  that carries none. The popup has no other way to know how deep the thing it
  is pointing at is drawn.

---

- `setTooDeepMessage(word, levels)` — The refusal shown when a Set would nest
  too deep.
- Named rather than written at the call sites, so every refusal uses the same
  words.

---

- `parseAccentValue(raw)` — Turns what a button says into the accent it means.
- Reads an accent back out of a button's `data-val`. `'null'` and `'Unknown'`
  are returned as themselves; everything else is a digit and goes through
  `parseInt`.

---

- `hexToRgba(hex, alpha)` — Turns a palette color into a translucent one.
- Used for the chip behind an Inflective word drawn in a noun's color (Heiban or
  Atamadaka), which is the Kifuku color at 25%, and by the Manager's row tints.

---

- `formatDate(timestamp)` — Writes a timestamp as `YYYY-MM-DD HH:MM:SS`.
- Returns an empty string for a missing timestamp. Used for the Manager's date
  columns and the Live Preview's sentence dates.

---

- `toSuperscript(n)` — Writes a number in small raised digits, the way a word's
  drop position is shown.
- Maps each digit character of `String(n)` through `SUPERSCRIPT_DIGITS` and
  joins the result.

---

- `toSubscript(n)` — Writes a number in small lowered digits, so a symbol's
  number cannot be mistaken for the word's own drop position above it.
- The `SUBSCRIPT_DIGITS` counterpart of `toSuperscript`. Both can sit on the
  same side of a word, which is why height is what tells them apart.

---

- `symbolLabel(sym)` — Gives a symbol the name it is called by in the picker
  and the editor heading.
- Returns `sym.name` when set; falls back to the glyph for a non-numeric
  symbol, `'#'` for a numeric one, `'?'` for nothing.

---

- `attachedSymbols(entry, list)` — Lists the marks a word carries, in the order
  they should be drawn.
- Takes the symbol definitions as an argument because each side holds its own
  copy: the content scripts pass `PitchStorage.symbols`, the Manager its
  `symbols.list`. Reads them through `withBuiltinSymbols`, so a compound
  downstep is drawn too. Ids no longer defined drop out, so a deleted symbol
  stops rendering before the entries carrying it are rewritten. Sorted by
  definition order, stably, so two marks of one symbol keep the order they were
  attached in. Each result is `{ sym, held, idx, order }`, where `idx` is the
  mark's place in the entry's `symbols`, since a numeric symbol can sit on a
  word more than once.

---

### Shared notes and symbols

A conjugation (an entry with `conjugationOf`, verb or Set) has no note or
symbols of its own: it shows those of its base, the entry at the top of its
`conjugationOf` chain. 食べさせといた shows 食べる's, バカにしちゃった shows
バカにする's. Only the compound downstep (`COMPOUND_DOWNSTEP`) stays on each
form, since every form has its own number. Everything that reads or writes a
note or a symbol goes through these functions.

- `sharedOwner(db, word, entry)` — The term whose entry holds the note and
  symbols `word` shows: the `conjugationBase` of a conjugation's view entry,
  `conjugatorBaseOf` of a conjugated Set's parent, or `word` itself when it is
  not a conjugation (or its base is gone). `entry` defaults to `db[word]`.
- `isOwnSymbol(item)` — Is this mark the compound downstep, which each form
  keeps for itself?
- `sharedSymbols(db, word, entry)` — The marks `word` shows: its own list when
  it is its own owner; otherwise the owner's marks except the compound
  downstep, then its own compound downstep. The items are the stored objects,
  not copies, so `PitchStorage.removeSymbol` can find the one at an index.
- `sharedNote(db, word, entry)` — The note `word` shows, or `''`.
- `sharedView(db, word, entry)` — `entry` with `note` and `symbols` replaced
  by the shared ones; `entry` itself when the word is its own owner. What the
  scanner draws marks and notes from, and what the Manager lists.

---

- `symbolColor(sym, colors)` — The color a symbol is drawn in.
- `customColor` (or `SYMBOL_CUSTOM_DEFAULT`) for `custom`, otherwise the
  palette entry the symbol names, falling back to Heiban's. `colors` is the
  caller's palette: `StyleManager.colors` here, `currentColors` in the Manager.

---

- `entriesEqual(a, b)` — Asks whether two versions of a word would look
  identical on screen.
- Compares `RENDERED_ENTRY_FIELDS` one by one with `Object.is` (so `NaN`
  matches itself), then the symbol list by value, and a Set's delimiters and
  overrides only when either side is a Set. Field-by-field rather than
  `JSON.stringify`, because this runs over every word on every database change.
  Timestamps are excluded: they change nothing about how a word is drawn.

---

## `settings.js`

The handful of settings the popup and the Manager write, held in module-level
variables so the rest of the code can read them without an `await`.

| Variable | What it is |
|---|---|
| `SCAN_MODIFIERS` | The modifier keys Yomitan scans on. Yomitan's own setting cannot be read from another extension, so the user mirrors it in this extension's popup. |
| `SELECTION_SETTLE_MS` | How long the popup waits for a selection to settle. |
| `VERTICAL_OFFSET` | How far above or below the word the popup is placed. |
| `SET_BRACKETS` | The braces drawn around a Set at each nesting level, from the Manager's Set Brackets panel. Declared in `constants.js`, replaced here. |

The file's only two behaviours are a startup `chrome.storage.local.get` filling
those variables in, and a `chrome.storage.onChanged` listener that keeps them in
step with the popup and the Manager without needing a page reload.

The brackets are the one setting there that needs more than a variable: they are
already drawn into the captions on screen, so changing them calls
`scanner.refresh()` to redraw every line. The scanner is null until the page's
subtitles turn up, and one starting later reads the variable set here.

---

## `video-manager.js`

- `class VideoManager` — Hides and shows the video player's own play bar, so it
  stops covering the subtitles, and tells the popup which of the two is
  currently true.
- Built for every supported frame, whether or not that frame ever shows
  subtitles, because the popup can ask any frame for the control state.

---

- `shouldHide` — Whether the controls are meant to be hidden in this frame
  right now.
- Set only by `toggleControls`, and read by the observer in
  `watchForNewVideos` so a video added later gets the same treatment as the
  ones that already existed.

---

- `constructor()` — Starts the three jobs the class does.
- Calls `init()`, `setupMessageListener()` and `watchForNewVideos()`.

---

- `init()` — Applies your saved choice on load, and reacts when you change it.
- Registers a `storage.onChanged` listener first, so a change from the popup or
  another tab takes effect immediately, then reads `hideVideoControls` and
  hides the controls if it is set.
- The listener alone is **not** enough to make the popup button work in
  Chrome. Chrome fires `storage.onChanged` only when a stored value actually
  changes; Firefox fires it on every `set`, even one that writes the same
  value. The saved value and the page drift apart easily — the player creates
  its `<video>` after this script ran, or the page restores the controls — and
  then the popup writes a value storage already holds. Firefox still announces
  it; Chrome stays silent and nothing happens. That is why the popup also sends
  `SET_VIDEO_CONTROLS` directly (see below).

---

- `setupMessageListener()` — Takes orders from the popup, and answers it when
  it asks whether the controls are currently hidden, so the button can say
  "Show" or "Hide" correctly even after the popup was closed and reopened.
- `SET_VIDEO_CONTROLS` `{ hide }` — Calls `toggleControls(hide)` straight away,
  without relying on storage announcing the change. No reply is sent.
- `GET_VIDEO_STATE` — Tests for a `video[controls]` element and replies
  `{ isHidden }`. A frame with **no `<video>` at all stays silent** rather than
  replying. The content script runs in every supported frame, the message
  reaches all of them, and the popup takes whichever reply arrives first.
  Chrome often gets the first reply from a frame with no video, and "no
  `video[controls]`" there would wrongly read as "hidden", mislabel the button
  and make the next click do the opposite of what it says.

---

- `watchForNewVideos()` — Keeps the controls hidden on videos that appear after
  the choice was applied.
- A `MutationObserver` on the whole document that, while `shouldHide` is true,
  strips `controls` from any `<video>` added to the page, whether added itself
  or inside a larger element. It does nothing while the controls are meant to be
  shown, and watches only added nodes, not attribute changes, so restoring the
  controls through the video's right-click menu still works.

---

- `toggleControls(shouldHide)` — Does the hiding itself.
- Records `shouldHide`, then adds or removes the `controls` attribute on every
  `<video>` in the document.

---

## `style-manager.js`

- `class StyleManager` — Builds the stylesheet that gives each accent its
  color, so changing a color in the Database Manager recolors the subtitles
  immediately rather than on the next page load.
- Owns a single `<style id="ab-dynamic-styles">` element, regenerated whenever
  the palette, the caption opacity, or the symbol definitions change.

---

- `constructor()` — Starts from the default palette until the user's own
  arrives.
- Seeds `colors` from `DEFAULT_COLORS`, opacity at `0.8`, an empty symbol list,
  then calls `init()` and keeps the promise it returns as `ready`. `ready`
  settles once the user's palette has been read and the stylesheet written.
  A video page does not wait on it; the Live Preview does, so that the first
  thing it draws is already in the user's colors. The symbol definitions are held here as well as in
  `PitchStorage` because the two need them for different reasons — this one to
  paint, that one to draw — and neither should wait on the other to load.

---

- `init()` — Creates the stylesheet, fills it from your settings, and keeps
  watching for changes.
- Appends the `<style>` element to `<head>`, reads `colors`, `captionOpacity`,
  `overlaySize` and `pitchSymbols` in one storage call, calls `updateStyles()`,
  then listens on `storage.onChanged` and re-emits the sheet when any of the four
  moves.

---

- `updateStyles()` — Writes out the whole stylesheet from the current palette.
- Generates: one text-color rule per accent class, Inflective's `pitch-k` included; the same rules again scoped
  to the transcript sidebars, because those style their own text and can
  outrank a single-class rule on specificity; the colors of the marks under an
  overridden Set piece from `markRules()`, handed over as custom properties for
  `styles.css` to spend, since each is one layer of a background list and a
  shorthand has no color property to set from
  outside; the popup's own button fills, the Inflective button's among them; the drop-indicator and 平
  toggle colors, plus the Kifuku and Atamadaka colors an Inflective word's drop
  number can take; `--ab-inflective-bg`, the Kifuku color at 25% that `styles.css`
  spends on the chip behind an Inflective word drawn in a noun's color; the Inflective popup's colors from
  `inflectiveEditorRules`; the per-symbol rules from `symbolRules()`; the caption
  background at the current opacity; and the popup's own scale.

  **The caption background is painted once, by the `.pitch-clone`.** The clone
  is sized to what is actually drawn, symbols, braces and drop numbers
  included, plus the `padding: 0 10px` in `styles.css`, so its box fits the
  text. asbplayer's own boxes (`.asbplayer-subtitles-container-bottom` / `-top`
  from its extension, `video + div:has(.subtitle-line)` on its site) are sized
  to asbplayer's plain text and know nothing of those additions, so they take
  the background only while they hold no clone (`:not(:has(.pitch-clone))`).
  That keeps a box behind a caption the scanner has not drawn yet, and never
  stacks two boxes of different sizes. Each line of a caption has its own
  clone, so a two-line caption gets one box per line.

  **The overlay's size is a `transform` on `#ab-pitch-ui`**, the stored
  percentage over `DEFAULT_OVERLAY_SIZE` — 30, the size the popup was drawn at
  before the setting existed, so 30% still means "as it always was". One scale
  rather than a font size, so the buttons, gaps, borders and glyphs all grow
  together instead of text swelling inside boxes that do not.
  `transform-origin: top left` leaves the corner `PitchUI` positions by where it
  put it, and `PitchUI` reads its own height from `getBoundingClientRect`, which
  counts the transform, rather than from `offsetHeight`, which does not.

---

- `markRules()` — Writes the palette for the marks stacked under an overridden
  Set piece: one rule per row and accent, `MARK_ROWS_MAX` rows deep.
- The same seven colors as the text, handed over as `--ab-mark-c{row}` rather than
  as a color, since a row is one layer of a background list. The row is in the
  class name — `markColorClass` in `constants.js` builds it for both sides — so
  that the sheet never has to know how deep any particular stack goes and the
  scanner never has to write a color into a span. Colors staying class-borne is
  also what lets a palette change restyle the page without a redraw, which is
  the rule every other rule here follows.

---

- `symbolRules()` — Writes the color rules for the symbols you have defined,
  and for the built-in compound downstep (`withBuiltinSymbols`), whose mark
  takes the Kifuku color and follows that picker. Each color comes from
  `symbolColor(sym, this.colors)` in `constants.js`.
- Emits one rule per symbol id — for the mark on the page and for the button in
  the popup — keyed by id rather than by class, because the vocabulary is the
  user's and there is no fixed set of classes to write ahead of time. Numeric
  symbols also get rules for the shared number picker, so the buttons take that
  symbol's color instead of the Nakadaka fill.

---

## `note-editor.js`

- `class NoteEditor` — A small text box for writing a note about a word, or a
  description of what a symbol means. The browser's own `prompt()` cannot
  serve: it takes one line, and these are meant to hold several.
- Built once and reused, so opening it costs no DOM work and the textarea keeps
  its size between edits.

---

- `constructor()` — Sets up an editor that has not been built yet.
- Initialises `overlay` and `resolve` to `null`; the DOM comes on first use.

---

- `build()` — Creates the editor's panel the first time one is opened.
- Builds the overlay, textarea and two buttons, then binds a click handler
  (Save, Cancel, and a backdrop click that cancels) and a capture-phase
  `keydown` handler that stops propagation on every key — without it, typing
  "n" or "3" into a note would be read by the popup's own shortcuts and tear
  the editor down mid-sentence. Escape cancels, Ctrl/Cmd+Enter saves, since
  plain Enter has to insert a newline here.

---

- `edit(subject, text, heading)` — Opens the editor on a word or a symbol and
  hands back what you typed.
- Returns a promise resolving with the new text, or `null` if the user backed
  out — which callers must treat as "change nothing", distinct from an empty
  string meaning "clear it". A second open while one is pending settles the
  outgoing promise as a cancel first. `heading` names which of the two kinds
  this is, since a symbol's description belongs to every word carrying it while
  a word's note belongs to that word alone.
- The text is not selected when the editor opens. Focus goes to the textarea
  with the caret at the end of what is already there, so typing adds to a note
  instead of replacing it; it used to open with everything selected, and the
  first key pressed wiped the note.

---

- `close(value)` — Shuts the editor and delivers the result.
- Removes the open class and resolves the pending promise with `value`,
  clearing `this.resolve` first so a close can never fire twice.

---

- `isOpen` (getter) — Says whether someone is currently typing.
- True while a promise is pending. Read by the page's keyboard handlers, which
  step aside so every key belongs to the textarea.

---

- `noteEditor` — The one editor the page shares.
- A module-level instance, since only one note can be open at a time anyway.

---

## `inflective-editor.js`

Everything about an **Inflective** entry that is not storage or drawing: how its
reading is cut into morae, where its color stops, and the popup that edits it.
The video overlay and the Database Manager both load this file, so the two
cannot disagree about any of it.

An Inflective entry is stored under its term, like any other word:

| Field | What it holds |
|---|---|
| `accent` | `'Inflective'` |
| `mora` | The mora the pitch drops after, counted from 1. It counts the morae of the reading when there is one, and of the term otherwise |
| `heiban` | `true` when the word was saved in Heiban mode. Absent otherwise |
| `reading` | The reading, when one was typed. Absent otherwise |
| `odaka` | `true` when the word was saved with **Set Odaka noun**. Absent otherwise. It is only ever saved in Kifuku mode with the drop before the last mora |
| `heibanNoun` | `true` when the word was saved with **Set Heiban noun**. Absent otherwise. Saved under the same conditions as `odaka`, and never together with it |
| `atamadakaNoun` | `true` when the word was saved with **Set Atamadaka noun**. Absent otherwise. Saved under the same conditions as `odaka`, only with the drop after the first mora, and never together with either of the other two |

Both modes are the same accent. A Heiban-mode verb is still a verb: it gets the
same chip and shows under the same Manager filter. Only its color differs.

---

- `inflectiveUnits(text)` — Cuts a text into the morae the popup lets you click.
- One unit per character, except that a small ゃゅょぁぃぅぇぉゎゕゖ (or its
  katakana form) joins the character before it, so しゃ is one mora. っ and ー
  count as morae of their own. This is what makes the drop number a true mora
  count: が in よみがえる is 3, and べ in しゃべる is 2, not 3.

---

- `inflectiveDefaultDrop(count, heiban)` — The mora picked before you click
  anything.
- The last mora in Heiban mode. The one before the last in Kifuku mode, because
  the last can never be picked there: a drop after the final mora is not a
  drop the word shows. A one-mora text has no Kifuku choice at all, so this
  answers `null` and the popup will not save.

---

- `inflectiveReading(term, reading)` — The reading an Inflective word is read by: the
  stored or typed reading, or the term itself when there is none and the term
  is kana only (`KANA_ONLY`). Otherwise `''`.
- `KANA_ONLY` matches a term made of hiragana and katakana only, the long-vowel
  mark and the iteration marks included, so ウザい counts as well as うざい.
  It lives in this file rather than `constants.js` because the Conjugator page
  loads this file without that one; the scanner's `kanaDownstepEnd` uses it
  too, for an Atamadaka or Nakadaka word drawn colored up to its drop.
- A kana term is its own reading, so treating it as one costs nothing and
  gives it everything a reading gives. `inflectiveLayout`, the popup's preview and
  the Conjugator (`conjugator/engine.js`, the panel's conjugation buttons) all
  go through it.

---

- `inflectiveTone(entry)` — Which color the high part of the word is drawn in.
- Heiban mode draws it in the Heiban color. In Kifuku mode a drop on the first
  mora of the **reading** is Atamadaka and draws in that color. Any other drop
  is Kifuku. A kana-only term counts as its own reading
  (`inflectiveReading`), so かえる with its drop on か is Atamadaka with no reading
  typed. A drop on the first character of a term with kanji and no
  reading is still Kifuku: without a reading there is no way to know the first
  character is one mora, so it is not called Atamadaka.

---

- `inflectiveLayout(term, entry)` — Where the color stops in the **term**, which is
  the text the subtitles actually show.
- Returns `{ highEnd, tone, superscript, tailStart, tailKind }`: the characters
  `[0, highEnd)` are drawn in the tone's color and the rest white (the No
  Downstep color). `superscript` is a drop number to draw after the word, or
  `null`. `tailStart` is where the noun-colored last character starts and
  `tailKind` which color it takes (`'odaka'`, `'heibanNoun'` or
  `'atamadakaNoun'`), both `null`
  when the word has none (`inflectiveTailKind`, `inflectiveTailStart`).
- **No reading.** The drop was picked on the term itself, so `highEnd` is just
  the end of that mora.
- **With a reading.** The two are lined up by the kana they end in, the
  okurigana. The longest common ending of term and reading is taken; what is
  left of the reading is the part the kanji stand for.
  - **The drop falls in the okurigana, or at the very end of the kanji part.**
    It maps straight onto the term. 食べる / たべる, drop on べ: `食べ` high, `る`
    white. 蘇る / よみがえる, drop on え: `蘇` high, `る` white.
  - **The drop falls inside the kanji part.** It has no character of its own in
    the term to stop at. The whole kanji part is drawn high, the okurigana
    white, and the mora number goes after the word the way a Nakadaka word's
    does. 蘇る / よみがえる, drop on が: `蘇` high, `る` white, then `³`.
    帰る / かえる, drop on か: `帰` in Atamadaka red, `る` white, then `¹`.
- A stored `mora` past the end of the text is clamped to the last mora, so a
  reading shortened in the Manager never draws past the word.

---

- `inflectiveTailKind(count, entry)` — Which noun color the last mora of a text
  of `count` morae is drawn in: `'odaka'`, `'heibanNoun'`, `'atamadakaNoun'`
  or `null`.
- The entry has to carry `odaka`, `heibanNoun` or `atamadakaNoun`, not be in
  Heiban mode, and
  drop (`inflectiveDropOf`) before the last mora. The last two are what "the
  last character is white" means, and they are asked again here although the
  popup only saves a flag when they hold: a reading shortened later, or an
  entry from an imported file, must not color a mora that is high.
  `atamadakaNoun` also needs the drop after the first mora, so a drop moved
  onto the first mora later stops coloring the last one. `odaka` wins over
  `heibanNoun`, and both win over `atamadakaNoun`, if a file carries several. The reading's morae, the term and the caption
  all ask this one function.
- `INFLECTIVE_TAIL_TONES` maps each kind onto the popup's tone class:
  `tone-odaka` for Odaka, `tone-heiban`, the Heiban color, for a Heiban
  noun, and `tone-atamadaka`, the Atamadaka color, for an Atamadaka noun.

---

- `inflectiveTailStart(term, highEnd)` — Where the noun-colored last character
  starts in the **term**, or `null`. Only asked when `inflectiveTailKind` gives
  a kind.
- The start of the term's last mora (`inflectiveUnits(term)`), so a small kana
  stays with the kana it belongs to. `null` when that mora starts before
  `highEnd`: a term with no okurigana
  (話 / はなし, drop on な) is drawn high as a whole, so it has no white
  character to color. Its last mora is still colored where the reading is
  shown.

---

- `inflectiveSegments(length, layout)` — The runs a term of `length` characters
  is drawn in, as `[from, to, kind]` with `kind` one of `high`, `low`, `odaka`,
  `heibanNoun` and `atamadakaNoun`.
- Up to `highEnd` is `high`, from there to `tailStart` is `low`, and from
  `tailStart` on is the layout's `tailKind`. A run with nothing in it is left
  out, so 休み with its drop on す is two runs, `high` and `odaka`. The bounds
  are clamped to the term. `inflectiveTermNode`, `emitInflective` in
  `subtitle-scanner.js` and the Manager's `inflectiveWordHtml` each map the
  kinds onto their own classes, so the three places cannot cut a word
  differently.

---

- `inflectiveDropOf(count, entry)` — The mora the word drops after, for a text of
  `count` morae: the stored `mora`, or the mode's default when there is none,
  clamped to the text. Shared by `inflectiveLayout` and `inflectiveMorae`, so the
  caption and the popup's button never disagree about where the color stops.

---

- `inflectiveMorae(reading, entry)` — The reading as a span of one span per mora,
  each `ab-inflective-mora` with `tone-<tone>` up to the drop and `tone-low` after
  it. The last mora takes its `INFLECTIVE_TAIL_TONES` class instead when
  `inflectiveTailKind` gives a kind. The
  colors come from `inflectiveEditorRules`. The popup's Inflective button
  uses it as its label (see `labelInflectiveButton`).

---

- `inflectiveTermNode(term, entry)` — The term colored the way the caption colors
  it: `inflectiveSegments`' runs, the high part in the tone's color, the rest
  white, a noun-colored last character when the layout has one, and the
  drop number after it when the layout has one (帰る / かえる: 帰 red, る white,
  ¹). The same `ab-inflective-mora` classes as `inflectiveMorae`. The base form
  button beside a conjugation's Inflective button uses it as its label
  (`conjugationBaseButton`).

---

- `conjugationsLabel(count)` — "1 conjugation" or "*n* conjugations". The one
  wording for a count of conjugations, shared by the Inflective popup's
  **Delete *n* conjugations** button, the two questions below and `PitchUI`'s
  notifications.

---

- `deleteEntryQuestion(word, count, overrides)` — "Delete "食べる" and its 1335
  conjugations?", or "Delete "見る"?" for a word with none. Asked by the
  popup's **Delete entry**, by the overlay's Del
  (`PitchUI.confirmWordDelete`) and by the Manager's Delete.

---

- `deleteConjugationsQuestion(word, count)` — "Delete the 1335
  conjugations of "食べる"?", asked by **Delete *n* conjugations**.

---

- `inflectivePitchChanged(entry, result)` — Does `result` differ from the
  Inflective `entry` in its drop, Heiban-mode flag or reading? The noun flags
  are not compared. `true` when `entry` is missing or not Inflective.
- `inflectiveFields(result)` — The fields a saved popup writes onto an entry.
- `mora` always, and `heiban`, `reading`, `odaka`, `heibanNoun` and
  `atamadakaNoun` only when
  they are set, so
  an entry never carries an empty reading or a flag that is off. Shared by `PitchStorage.saveInflective` and the
  Manager, which is what keeps the two writing the same shape.

---

- `inflectiveEditorRules(colors)` — The popup's palette rules.
- The preview's tone colors, `tone-odaka` among them in the Odaka color, the
  same tone colors for `inflectiveMorae`'s morae,
  the labelled Inflective button's outline, and the active mode button's outline,
  built from a palette object. `StyleManager` and the Manager's `updateDynamicCSS` both
  include the result, so a color changed in the Manager repaints the popup on
  either page.

---

- `class InflectiveEditor` — The popup itself. Built like `NoteEditor`: created on
  first use, reused afterwards, and opened with a promise that settles when it
  closes.
- It is a modal over the whole page. It reuses the note editor's panel,
  heading and action-row classes, so the two read as the same kind of thing.
  From top to bottom it holds the Heiban / Kifuku mode buttons, the Term field,
  the Reading field, the preview, the conjugation section, and Cancel / Save.
- The two fields have no caption beside them, so each input is as wide as the
  panel. The term field always holds the term it was opened on and needs no
  name. The reading field is the one that can be empty, and its placeholder,
  `Reading`, says what goes in it. Each input sits in an `.ab-inflective-field`
  wrapper, a `<div>` that only stretches it to the panel's width.
- The conjugation section is one button per type from `conjugatorTypesFor`,
  then the **Generate conjugations** button. Its buttons use
  `data-conj-type` and `data-inflective-action="generate"`, so the click router
  never mistakes them for a mora. They are buttons, not inputs, so they do not
  trip the `input` listener that resets the drop. Its styles are in
  `conjugator/panel.css`.
- The **Set Atamadaka noun**, **Set Heiban noun** and **Set Odaka noun**
  buttons (`.ab-inflective-noun`, `data-inflective-action="atamadaka-noun"`,
  `"heiban-noun"` and `"odaka"`, in that order) are in the conjugation section
  too, first, above the type buttons. They share one row
  (`.ab-inflective-nouns`), splitting its width between the buttons shown, and
  are shown and hidden together by toggling `is-hidden` on that row. The
  Atamadaka button is also hidden on its own, with `is-hidden` on the button,
  while the drop is on the first mora (`atamadakaNounAvailable`). They are
  not part of the Conjugator: they are styled in `styles.css`. For a
  conjugation the type buttons and Generate are hidden, so they are the only
  things in that section; for a plain entry they sit above the type buttons
  and Generate. See `nounTailAvailable`.

---

- `edit(term, entry, options)` — Opens the popup and hands back what was
  chosen.
- `entry` is an existing Inflective entry to start from, or `null` to start fresh.
  A fresh start is Kifuku mode, no reading, and the default drop.
  `options.lockTerm` greys the term out. Only a Set opened as a base form
  sets it (`options.setEntry`, below). **The term of a Set piece is not
  locked**: it opens on the piece, but another spelling can be typed so that a
  word not in the Set (食べる for the piece 食べた) can be made Inflective and
  conjugated from there. `options.focusReading` puts the caret in the Reading
  field instead, which is what a piece is usually opened for.
  `options.noConjugate` hides the Generate section. It is set when the result
  will be saved as a Set override: an override is a reading that holds inside
  one Set, and conjugations are database words of their own. It holds only
  while the term is still the one the popup was opened on (`openedTerm`); with
  another spelling typed, the result is not an override and Generate is
  offered.
  `isConjugation` is read the same way, through `conjugationTerm()`: a word
  opened as a conjugation stops counting as one once its term is changed, so
  typing the base form over 食べた offers Generate and the base form's drop
  rules.
  `options.countConjugations(source, type)` returns how many conjugations
  Generate would create (`PitchUI.plannedConjugations`). Once Generate is
  ready (a type picked, a reading, and a table for the drop on screen), the
  button reads **Generate *n* conjugations** with that number, worked out
  again on every render from `conjugationSource()`, the `{ term, reading,
  mora, heiban }` that `save` would pass on. Until then, or without the
  option, it reads **Generate conjugations**.
  `options.conjugatedTerms` lists the spellings of 来る and ある that already
  have conjugations. While the Term field holds one of them, its くる or ある
  button is hidden. Each spelling counts on its own, so a conjugated ある does
  not hide the button for 有る. The list is empty for the last piece of a Set
  when that piece is exactly 来る or ある, so the button is still offered
  there.
  `options.conjugation` says the word is a conjugation even though `entry` does
  not say so. An override carries no `conjugationOf`, so when the piece's own
  entry is a conjugation the overlay passes this, and the drop may then sit on
  the last mora as it may for any conjugation.
- Resolves with `{ term, reading, mora, heiban, odaka, heibanNoun, atamadakaNoun, nounTail }`, or with
  `null` when the user backs out. `odaka`, `heibanNoun` and `atamadakaNoun` are
  `true` only when their button was used and is still on offer
  (`nounTailAvailable`, and for `atamadakaNoun` a drop after the first mora).
  `nounTail` says whether they were on offer at all, so a caller can tell
  "no noun chosen" from "no choice to make". As with the note editor, `null` means "change nothing".
  Generate resolves with the same object plus `conjugate`, the chosen type, and
  with `odaka`, `heibanNoun` and `atamadakaNoun` always `false`: a word that gets conjugations
  is no longer a plain entry, so it does not keep a noun tail. The caller saves
  the word as usual, then generates.
- The compound button resolves with something that is not a save:
  `{ compound: 'add', term, reading, mora, type }` or
  `{ compound: 'remove', term }`. The caller writes the marks and leaves the
  entry's mode and drop alone.
- **Delete *n* conjugations** resolves with `{ deleteConjugations: true, term }`,
  which is not a save either: the caller deletes the term's conjugations and
  leaves the entry as stored.
- **Both delete buttons ask before the popup closes.** The `confirm` is asked
  by the popup itself, with `options.conjugationCount` as the number, so
  Cancel closes only the question and leaves the popup open as it was. Only an
  OK resolves the promise, and the caller deletes without asking again.
- `options.conjugationCount` is how many words were generated from a base
  form, or 0. While it is above 0 and the Term field still holds the term the
  popup was opened on (`deletingConjugations`), the Generate button becomes
  **Delete *n* conjugations** ("Delete 1335 conjugations", "Delete 1
  conjugation"). The popup has no access to the database, so the overlay
  works this out.
- `options.baseForm` says the popup was opened from a base form button: the
  word is one the selected conjugation was generated from, and it is a custom
  entry. A 〜ちゃう head (食べさせとく, the head 食べさせといた comes from) is a
  conjugation record, not a custom entry, so its button opens it as a
  conjugation: no `baseForm`, and only its noun setting can be saved. A base form
  gets:
  - **Delete *n* conjugations** is offered for it, where an ordinary
    conjugation gets no Generate button at all.
  - **Set Heiban noun** and **Set Odaka noun** are hidden (`nounTailShown`).
  - **Delete entry** is shown under Delete *n* conjugations
    (`entryDeletable`). Once confirmed it resolves with
    `{ deleteEntry: true, term }`, and the caller deletes the word and its
    conjugations.
- `options.frozen` says the word belongs to a conjugation family: a generated
  conjugation, or a word conjugations were generated from
  (`PitchStorage.conjugationLocked`). Its accent and reading are what the
  family was built from, so they cannot change while the family exists:
  - the Term and Reading fields are disabled, and so are the Heiban and Kifuku
    buttons (`setMode` refuses as well);
  - the drop can still be picked and saved, since a generated drop can need
    correcting where a form departs from the table's rule, and the noun
    buttons of a conjugation stay;
  - the panel itself takes focus, as in `is-set-entry`, so Esc still reaches
    it with both fields disabled.

  To change the mode or the reading, delete the conjugations first (**Delete
  *n* conjugations**, or Del on the conjugation's base). With the mode frozen,
  compound downsteps for a Heiban verb, which are generated in Kifuku mode, can
  only be generated before its conjugations exist.
- `options.setEntry` says the word is a Set: the Set a locked conjugated Set
  was generated from, opened from the popup's Inflective button
  (`PitchUI.lockedSetRoot`). It always comes with `options.baseForm` and
  `options.lockTerm`. The panel then shows only the Set, **Delete *n*
  conjugations** (its conjugated Sets), **Delete entry** (the Set with all of
  them): the panel takes `is-set-entry`, which hides the mode buttons, the
  Term input, the Reading field, the preview and the whole Cancel and Save row
  (`.ab-note-actions`) in `styles.css`, and the type and compound buttons stay
  hidden. There is nothing to save, so the panel is left the way every popup
  here can be left: a click outside it or Esc, both of which close it with
  `null`.
- In `is-set-entry` the panel itself takes focus (`tabindex="-1"`, no
  outline) instead of the Reading field, which is hidden there and could not
  hold it. Esc only reaches the panel's key handler from inside the panel, and
  a focused delete button would be one Space away from deleting.
- `options.setLabel` is the Set drawn as the popup's button draws it
  (`PitchUI.setPiecesNode`: each piece in its caption color, `・` between).
  An input cannot hold colored text, so in `is-set-entry` the Term input is
  hidden and `.ab-inflective-set-label`, a box styled like the field, shows
  this instead. The input still holds the term, which `deletingConjugations`
  and `entryDeletable` compare against. The box is emptied on every `edit`. `save` refuses:
  a Set has no reading or drop to save.
- `options.compound` is `null`, or `{ exists, mora }` when the word is a verb
  the compound downsteps can be generated for. `exists` says its family
  already has some, and `mora` is the number on the verb itself, or `null`.
  The popup has no access to the database, so the overlay works both out.
  - `edit` files `mora` as the Kifuku mode's remembered drop (`modeDrops`), so
    clicking Kifuku on a verb that has compound downsteps shows the pattern
    they were generated from.
- An `entry` with `conjugationOf` is a generated conjugation. For it the type
  buttons and Generate are hidden, and **no mora can be picked**
  (`conjugationTerm()` disables every mora button): its drop is the generated
  one and is never changed. Only the noun buttons are left to use; to give the
  form another drop the user switches it OFF and makes a custom entry. Its drop
  may sit on the last mora even in Kifuku mode (`validDrop` accepts it), since
  flat forms and forms dropping on their last mora are generated that way. The
  chosen type is cleared on every `edit`.

---

- `render()` — Redraws the preview and the state of the buttons.
- The preview shows the reading, or the term when the reading is empty. Each
  mora is a button. The ones up to the drop take the tone's color and the rest
  the No Downstep white, and the drop itself is underlined. In Kifuku mode the
  last mora is disabled, and on a conjugation every mora is. Save is disabled while the term is empty or there is
  no valid drop.
- **The preview is as tall empty as with one row of morae.** Its `min-height`
  in `styles.css` is one mora button exactly: the 36px font at
  `line-height: 1.3` plus the 3px underline, `calc(36px * 1.3 + 3px)`. It is
  `box-sizing: content-box` on purpose: a host page that sets `border-box` on
  everything would otherwise take the padding out of the minimum, and the
  panel would grow by a few pixels as soon as a character was typed.
- The last mora is drawn `tone-odaka` when **Set Odaka noun** is on and
  available, and `tone-heiban` when **Set Heiban noun** is. Both buttons are
  hidden when they are not available, and read **Remove …** while on.
- `renderConjugator()` runs at the end of it.
  - The type buttons and Generate are shown (`offered`) only when the term and
    the reading both fit at least one type: they end in a u-row kana or い
    (see below). They
    take `is-hidden` otherwise: with no reading, with a reading such as ねこ,
    and always for a conjugation or a Set override while the term is the one
    the popup was opened on (`conjugationTerm`, `noConjugate`). **Generate compound downsteps** is hidden with them,
    unless it is offering to remove downsteps the verb already has. The
    section itself is hidden when the Odaka and compound buttons are hidden as
    well: an empty section would still be a child of the panel and leave a
    double gap above Cancel and Save.
  - The reading it works from is `inflectiveReading`: the Reading field, or the
    term when that is empty and the term is kana only.
  - The buttons are `conjugatorShownTypes`: a type with a submenu in this mode
    (`conjugatorTypesFor`) whose `conjugatorTypeShown` test passes, given the
    reading and the term. Kuru and Aru are the exact verbs only: Kuru for 来る
    or くる read くる, Aru for ある 有る or 在る read ある (`exact`). For one
    of those, its button is the only one shown (none in Heiban mode, where
    neither has a submenu), and a verb that only ends in くる or ある
    (持ってくる, してある) gets no Kuru or Aru button. When the term is in
    `conjugatedTerms`, its exact type is left out, and since the exact verb
    shows no other type, a conjugated 来る or ある shows none.
  - For the other types, the term has to end in the last kana of one of the
    type's endings (る for 来る under Kuru, い for 高い). So Ichidan
    shows only for a reading ending in an い-row or え-row kana + る (食べる,
    足りる, いる; not 取る or 分かる), and Godan only for one ending in a
    u-row kana (う く ぐ す つ ぬ ぶ む る).
    Suru shows only when the reading ends in する, which is not an Ichidan
    ending, so a する verb gets Godan and Suru. Adjective shows in both
    modes, when the reading ends in い. A chosen type whose button disappears is unchosen.
  - Generate is enabled only when Save is, a type is chosen, and
    `conjugatorPickTable` finds a table (`ready`).
  - **A base form that already has conjugations** (`deletingConjugations`):
    the same button reads **Delete *n* conjugations**, takes `is-danger`, and
    is never disabled, since deleting needs no type and no valid drop. It is
    shown whenever it offers to delete, even for a conjugation opened as a base
    form, where Generate would be hidden. The type buttons are hidden while it
    does, unless **Generate compound downsteps** is on offer
    (`compoundOffered`), which still needs a type for a verb whose
    conjugations exist.
  - **Delete entry** (`.ab-inflective-delete-entry`) is shown only while
    `entryDeletable` holds.
  - The section is hidden only when none of its buttons is showing.

---

- `compoundOffered()` / `applyCompound()` — The compound-downstep button
  (`.ab-inflective-compound`, `data-inflective-action="compound"`), the last
  thing in the conjugation section, under Generate.
- It is offered when `options.compound` was passed and the Term field still
  holds the term the popup was opened on. A changed term is another word, and
  the marks would go to the wrong family.
- `renderConjugator` then decides what it is:
  - **The family has compound downsteps** (`compound.exists`): it reads
    **Remove compound downsteps**, in both modes, and is never disabled.
    Removing needs no pattern.
  - **It has none**: it is hidden in Heiban mode and reads **Generate compound
    downsteps** in Kifuku mode. It is disabled until Generate would be ready
    (`ready`), so until a type is picked and `conjugatorPickTable` finds a
    Kifuku table for the reading and the drop on screen. It reads `ready`
    rather than the Generate button, which is never disabled while it reads
    **Delete *n* conjugations**.

---

- `deletingConjugations()` — Is Generate offering to delete instead?
- `options.conjugationCount` is above 0, the word is not a conjugation or a Set
  override, and the Term field still holds the term the popup was opened on
  (`compoundTerm`). A changed term is another word, whose conjugations were
  never counted.
- A conjugation qualifies only when it was opened as a base form
  (`options.baseForm`). Selected itself, a conjugation keeps the noun buttons
  and gets no delete button, as before.
- `generate()` asks it first: when it holds, it asks
  `deleteConjugationsQuestion` and, on OK, closes with the delete result
  described under `edit` rather than saving. On Cancel nothing happens.

---

- `entryDeletable()` / `deleteEntry()` — The **Delete entry** button, under
  Delete *n* conjugations.
- Offered when the popup was opened from a base form button
  (`options.baseForm`) and the Term field still holds the term it was opened
  on. Elsewhere the overlay's own Del button deletes the selected word, but a
  base form has no row of its own to press Del on.
- `deleteEntry` asks `deleteEntryQuestion` first, always, since the word is
  not the one on screen and the button sits among others where a wrong click
  is easy. On OK it closes the popup with `{ deleteEntry: true, term }`, and
  nothing is saved. On Cancel the popup stays open as it was.
- `applyCompound` closes the popup with the result described under `edit`. It
  does not go through `save`, so nothing about the entry is written.

---

- `nounTailAvailable()` — Are **Set Heiban noun** and **Set Odaka noun** on
  offer?
- Three things have to hold: the word is a conjugation (`conjugationTerm`) or a
  plain entry (`manualTerm`), the mode is Kifuku, and the drop is before the
  last mora. The last is the popup's own form of "the last mora is white": a
  conjugation's drop may sit on its last mora, and then the button is hidden.
  A plain entry's drop never can in Kifuku mode, so for it the mode is enough.
- `manualTerm()` is a word typed in by hand that conjugations have nothing to
  do with: not a conjugation (`isConjugation`), not a Set piece override
  (`noConjugate`), not a Set (`setEntry`), not locked by a conjugation
  (`frozen`), and, while the term is the one the popup opened with, without
  conjugations of its own (`conjugationCount`). A verb with generated
  conjugations is drawn by its forms, and its dictionary form is not a noun.
- `nounTailShown()` is what shows the buttons: available, and the popup not
  opened as a base form. A form some other conjugation was generated from
  (食べさせとく) is edited there as a base, so its noun buttons give way to the
  delete buttons. Only the buttons are hidden: the preview and `save` still
  read `nounTailAvailable`, so a flag the form already carries is drawn and
  kept.
- The choices themselves are `this.odaka` and `this.heibanNoun`, set from the
  entry by `edit` and flipped by their buttons; turning one on turns the other
  off. They are kept while the buttons are hidden, so switching to Heiban mode
  and back, or moving the drop to the last mora and back, does not lose them.
  `save` writes a flag only when its choice is on and available, so an entry
  saved in Heiban mode, or with its drop on the last mora, never carries one.
- A Set piece opened as an override gets the buttons when the piece is a
  conjugation (`options.conjugation`). The flag is not saved on the override:
  it is a property of the word, so it goes to the piece's own entry
  (`PitchStorage.saveNounTail`) and holds wherever the word is drawn. The
  popup therefore opens with the noun choice of the piece's own entry, not
  of the override (`openInflectiveEditor`).

---

- `setMode(heiban)`, `defaultDrop()`, `validDrop(mora)` — The mode switch and
  the two questions it asks. `setMode` does nothing while the popup is
  `frozen`.
- **Each mode keeps its own drop while the popup is open** (`modeDrops`,
  keyed by `modeKey()`, `heiban` or `kifuku`). `setMode` files the current drop
  under the mode being left, then takes the drop filed under the mode being
  entered, or that mode's default when there is none or it is not valid there.
  So Kifuku → Heiban → Kifuku shows the Kifuku drop again, the saved one or one
  just clicked, and the same holds the other way round. It used to put the
  drop back on the default at every switch, which threw the word's own accent
  away the moment the other mode was looked at.
- A click on the mode that is already active does nothing.
- `modeDrops` is only the popup's memory. Nothing is written to the database
  until Save, which stores the mode and drop on screen; Cancel stores nothing.
  `edit` empties it, so one word's drops never reach the next.
- Typing in either field still puts the drop back on the mode's default, and
  empties `modeDrops` as well. A drop picked against one text means nothing
  against another.
- Reopening a saved word keeps its own drop only if it is still valid for its
  text and mode.

---

- Keys — Escape cancels, and a click on the dimmed page around the panel
  cancels. **Enter does nothing**: it neither saves nor presses a focused
  button, since its default is always prevented. Saving and generating take a
  click, so an Enter pressed to confirm Japanese input can never save a
  half-typed reading or set off Generate. **Generate answers the mouse
  only**: its click is ignored when `detail` is 0, which is how a click made
  by the keyboard arrives (Space on the focused button, in any browser). As in
  `NoteEditor`, a capture-phase `keydown` handler stops
  every key from reaching the page, so typing a reading can never set off the
  overlay's number shortcuts or the player's own.

---

- `inflectiveEditor` — The one popup a page shares.

---

## `pitch-storage.js`

- `class PitchStorage` — The word database as this page sees it. It loads the
  whole list once, answers the scanner's lookups instantly, and writes every
  change back so the Manager and every other tab see it.
- Wraps `chrome.storage.local` so the scanner can read synchronously. The
  database is stored in shards (see `database/word-store.js`) and merged into
  one flat object here; writes go back a shard at a time.
- It holds three objects:
  - `words` — the word store: every entry the user made, base verbs and Sets
    included. Writes to it go out through `sync`.
  - `conj` — the conjugation store, `{ term: { base: record } }`
    (`createConjugationStore`, `database/conjugation-store.js`), which
    generates a verb the first time one of its possible forms is looked up. It
    is stored one key per verb, so every write to it names the verbs it touched
    (`syncConj(term, base)`, or the `bases` of `write`), packed against
    `words` and `conjugatorToggles`. Code that only needs one verb asks
    `conjugationTermsOf(conj, base)`, never `conjugationBaseIndex`, which would
    generate every verb.
  - `db` — the merged view (`lazyPitchView`, built on demand, see
    `database/database.md`): `words`, plus for every other term the newest
    conjugation record that is ON. Only `db[term]` works; nothing iterates it. Everything that reads
    (the scanner, the popup, `getEntry`, `hasWord`, `maxLenByFirstChar`) reads
    this, so a conjugation is drawn like any other word. A view entry of a
    conjugation carries `conjugationBase`, the verb it belongs to. Its cache,
    `viewCache`, drops the named terms on every write and the changed terms on
    every outside change (`forgetViewEntries`), and is cleared on a full
    rewrite.
- **A term with a custom entry has all its records OFF.** `write` keeps this:
  every word it writes to `words` goes through `claimTerms`, which switches off
  that term's records (`claimConjugationTerm`) and adds their verbs to the
  same write.

---

- `constructor(onUpdateCallback)` — Sets up the in-memory copies and the queues
  behind them, then starts loading.
- `onUpdate` is normally `scanner.refresh()`, called with the set of words
  whose entries changed — or `null` for "everything, rebuild the page".
  The set goes through `withDescendants` first, which adds every conjugated Set
  of those words (`wordDescendants`), every record of a verb among them (the
  verb index, `conjugationBaseIndex`), and, for a word that is itself a
  conjugation, the forms built on it within its verb's family: a note written
  on 食べる changes how 食べさせといた is drawn, and a targeted refresh looks
  for the changed words in the caption text. It reads only the families
  involved, never the whole database: it runs on every change in every frame,
  and a full scan there cost tens of milliseconds per change once the
  conjugations were in.
  Occurrence counts and example sentences are kept in their own fields, and
  their own storage keys, because they change on nearly every subtitle line
  while the pitch data does not: keeping them apart means counting never
  triggers a broadcast or a redraw.

---

- `init()` — Loads the database and starts listening for changes made anywhere
  else.
- The constructor keeps the promise this returns as `ready`. It settles when
  the database, counts, symbols and sentences are in memory. That is tens of
  milliseconds: the conjugations are read as their stored differences
  (`loadPitchVerbs`) and `conj` is a store that generates a verb only when a
  term it could produce is first looked up (`createConjugationStore`,
  `database/database.md`). The Live Preview
  waits on it before its first draw; nothing else does.
- Reads the counts, symbols, the Conjugator's switches (`conjugatorToggles`,
  which the store generates with and every verb write is packed against), the
  database and sentences in one `Promise.all` — three
  sequential awaits would be three round trips for data none of which depends
  on the rest, and a scan landing between them would record into an object about
  to be replaced. Then runs `pruneUnknownSymbols`,
  registers `pagehide`/`visibilitychange` flushes so a closed tab does not drop
  queued counts, and installs the `storage.onChanged` listener that decides,
  per change, whether anything has to be redrawn.

---

- `recalcMaxWordLen()` — Records how long the longest word starting with each
  character is, which is what stops the scanner searching further than it could
  possibly need to.
- Rebuilds `maxLenByFirstChar` from scratch, only at load and on a full
  rewrite (a prune), from the keys of `words` and, for the conjugations, from
  each verb's stored prefix and longest length (`conjugationReach`), so
  nothing is generated. A term whose records are all OFF is counted too; a
  bound too high is harmless (see below). `noteReach(reach)` raises the bounds
  from such a `Map`; a verb key arriving from another page goes through it. Every other write, and every outside change, calls
  `noteWordLengths(words)`, which only raises the bounds for the words named. A
  deletion leaves its bound as it was, which is harmless: a bound too high only
  makes the scanner try a few lookups that cannot match, while scanning the
  whole view on every change cost about 10 ms each time. Split by first
  character rather than one bound over the whole database: a single long Set
  entry used to raise the bound for every character on screen.
- `wordChildren()` — A `Map` from each word to the words of `words` that name
  it as `conjugationOf` (the conjugated Sets hanging under it), built on first
  use and dropped (`childrenByParent = null`) whenever `words` is written or
  changes from outside. `wordDescendants(bases)` walks it.
  `setSplitLocked`, `conjugationFamily`, `releaseOffSet` and `withDescendants`
  read it, so opening the popup or the Inflective panel does not scan the
  database.

---

- `matchReachFrom(char)` — How far a match starting at this character could
  possibly reach.
- Returns the stored bound, or `0` when no word in the database begins with
  that character — in which case the scanner skips the position outright.

---

- `saveWord(word, accentType, mora)` — Stores a word's accent.
- Applies the change in memory via `applyWord`, then commits with `sync(word)`.
  `mora` is the drop position, only stored for Nakadaka. A conjugation of a
  Heiban verb, which a Nakadaka word with a 平 flag used to stand for, is now a
  Inflective entry in Heiban mode (see `inflective-editor.js`).

---

- `applyWord(word, accentType, mora)` — The memory half of `saveWord`,
  without the write.
- Rebuilds the entry around the new accent, so `mora` falls away when the
  accent leaves Nakadaka, and an Inflective word's `heiban` and `reading` go too. `date` is read off the entry being replaced
  rather than restamped — re-tagging a word does not add it again — while
  `modified` moves. Split out so `saveWordInSet`, which edits two things, can
  commit both at once. Returns whether anything was written.
- Writes nothing over a locked Set (`setSplitLocked`): re-tagging it would
  replace the Set the conjugated Sets were generated from. The popup already
  hides the accent buttons there, and this is the backstop. `applyInflective`
  refuses it the same way.
- Writes nothing over a word in a conjugation family (`conjugationLocked`)
  either: re-tagging it would take it out of the family its conjugations were
  generated in. `saveInflective` still accepts it, because the Inflective
  popup saves there with the mode, reading and drop frozen: on a conjugation
  it saves only the noun setting.

---

- `saveInflective(word, result)` — Stores a verb or i-adjective from the Inflective
  popup.
- Builds a fresh entry from `inflectiveFields(result)`, so a word re-tagged from
  another accent loses `mora` and `heiban` it no longer means. Notes and symbols
  are kept, through `carryPreserved`, and the original `date` is kept the way
  `applyWord` keeps it.
- `word` is the popup's Term field, not the selection. Editing the term in the
  popup therefore saves a new entry under the new term, and leaves anything
  stored under the selection alone.
- The body is `applyInflective(word, result)`, which changes `db` and leaves
  the `sync` to the caller, the way `applyWord` does, so `saveInflectiveInSet`
  can commit two things at once.
- This is the path for a word outside a Set. Inside one, the Inflective button
  follows the same rule as every other accent: see `saveSetInflectiveOverride`
  and `saveInflectiveInSet`.
  Inside a Set, the piece's own entry is the one written.
- **On a conjugation** (`shownRecord(word)` finds the record the view shows)
  nothing goes into `words`. `applyNoun` writes only the noun setting on the
  record, as `override: { odaka }`, `{ heibanNoun }` or `{ atamadakaNoun }`,
  or removes `override` when no noun is set, and `syncConj(word, base)`
  commits it. **A conjugation's drop is never changed**: the popup does not
  let its mora be picked, and the record's `mora` always stays the generated
  one. To give a form another drop, switch it OFF and make a custom entry with
  the same text.

---

- `shownRecord(word)` — `{ base, record }` for the conjugation record the view
  shows under `word`, or `null` when the word is a custom entry, has no view
  entry, or is not a conjugation.

---

- `pruneUnknownSymbols()` — Drops references to symbols that no longer exist.
- Filters each entry's `symbols` against the defined ids and the built-in one
  (`withBuiltinSymbols`), deleting the array when nothing survives. Without the
  built-in id a compound downstep would be taken for a deleted symbol's mark
  and removed at the next load. Only catches what an import or another tab left
  behind, since deleting from the Manager already clears them. Returns whether
  anything was removed, so this cannot become a write loop.

---

- `getSymbol(id)` — Looks up one symbol definition.
- Returns the entry from `this.symbols`, or `undefined` once it has been
  deleted. The reserved id returns `COMPOUND_DOWNSTEP`. `this.symbols` itself
  stays the user's list, which is what the popup's symbol menu is built from,
  so the compound downstep is never offered there.

---

- `symbolsOf(word)` / `noteOf(word)` / `noteOwner(word)` — `sharedSymbols`,
  `sharedNote` and `sharedOwner` over this page's database.

---

- `hasSymbol(word, id)` — Does this word already carry that symbol?
- A plain `some` over `symbolsOf(word)`, so a conjugation answers for its
  base's marks and its own compound downstep.

---

- `canAddSymbol(word, id)` — May another of this symbol be attached?
- Always true for a numeric symbol — the number is what it says, so another one
  says something new. For any other kind, false once the word already carries
  it, since a second would repeat the first.

---

- `carryPreserved(from, to)` — Carries the parts of a word that are not about
  its accent across a re-tag.
- Copies `PRESERVED_ENTRY_FIELDS` (symbols, note and the conjugation fields)
  from the old entry to the new one.

---

- `addSymbol(word, id, mora)` — Attaches a mark to a word.
- Deliberately not routed through `saveWord`, which rebuilds the entry around
  an accent: this writes beside the accent and never touches it. A word the
  database does not know is registered inline first, so the page repaints once
  instead of twice. `mora` is the number, meaningful only for a numeric symbol.
- Written on `noteOwner(word)`: a mark added on 食べさせといた goes on 食べる.
  The compound downstep alone is written on `word`: on the shown conjugation
  record (`record.symbols`) when `word` is a conjugation, else on its entry.

---

- `compoundDownstepOf(word)` / `hasCompoundDownsteps(base)` — The number of the
  compound downstep on one word, or `null`; and whether any word of a verb's
  family carries one.
- The second looks at the whole family, not at the verb alone: the verb's
  entry and every record of the verb (`conjugationRecordsOf`), OFF ones
  included. The mark can be taken off the verb by hand while its conjugations
  keep theirs, and the popup must still offer to remove those.

---

- `setCompoundDownsteps(base, marks)` — Writes a compound downstep on every
  word of `marks`, which is `{ word: mora }`. Returns how many words were
  written.
- `base` goes on the verb's entry, every other term on the verb's record of
  that term. A term with no such record is skipped. A mark the word already
  holds is taken off first (`stripCompoundDownstep`), so a word never carries
  two. The other symbols on the word are left as they are. One `write` for all
  of them.

---

- `removeCompoundDownsteps(base)` — Takes the compound downstep off the verb
  and every record of the verb that has one. Returns how many.
- Only marks with the reserved id go. Nothing but the popup's button writes
  that id, so this removes what the button added and nothing else.

---

- `removeSymbol(word, id, idx)` — Takes one mark off a word.
- Named by position, since a word may carry the same numeric symbol several
  times and taking one off must not take its neighbours with it. The id is
  checked against that position, so a stale index removes nothing rather than
  the wrong mark. An emptied array is deleted rather than left behind, so the
  entry is byte-identical to one that never had symbols — what `entriesEqual`
  and the export both expect.
- The position is in `symbolsOf(word)`, the list the caption numbered its marks
  by (`data-symbol-idx`). The mark found there is removed by identity from the
  entry that holds it: the owner's, or the word's own for a compound downstep.

---

- `setWordNote(word, note)` — Writes the note shown when you hover a word.
- Like `addSymbol`, avoids `saveWord`: noting a word says nothing about its
  pitch. A word the database does not know yet is registered as `Unknown`,
  which claims nothing about the accent either. An empty note is deleted rather
  than stored empty, and an empty note on an unknown word registers nothing.
- Written on `noteOwner(word)`. The popup's note editor opens on the owner's
  term and note (`PitchUI.editWordNote`), so it says which word the note is
  saved on: noting 食べさせといた opens *Note for 食べる*.

---

- `setSymbolDescription(id, description)` — Rewrites what a symbol means.
- The description belongs to the definition, not to any one word, so this
  reaches every word carrying the symbol. Written straight to `pitchSymbols`
  rather than through `sync()`, which commits the word database and would
  repaint for a change that is not in it. Reads the list back before writing,
  since the Manager may have edited it since this page loaded.

---

- `getCount(word)` — How many distinct sentences a word has been met in.
- Reads `pitchCounts`.

  **A word nothing is stored for counts zero**, not one. It is the starting
  value of the running total `flushCounts` adds to, so a word seeded at one
  reaches two on the first sentence it is ever recorded in — which is exactly
  what a word tagged from a caption does, since the line it was tagged from is
  drawn again and counted straight away. Zero is also the honest answer for a
  word added by hand in the Manager and never yet met.

---

- `incrementCounts(wordsArray)` — Records that these words were met in a
  sentence new to them.
- Called only with what `recordSentences` just returned, so what it counts is
  distinct sentences met rather than times drawn. Nothing is written here:
  increments pile up in `pendingCounts` and go out in one write per
  `COUNT_FLUSH_MS`. Counting used to write the whole database on every subtitle
  line, which broadcast a full copy of it to every frame of every tab.

---

- `recordSentences(spans, text)` — Keeps an example for each word met in a
  caption, and reports which words gained one.
- `spans` is what `SubtitleScanner.sentenceSource` built: one
  `{ word, start, end }` per top-level match, placed in `text`. **Each
  occurrence gets its own example**, cut around it by `sentenceExcerpt`
  (`database/sentence-store.js`, where the rules are written out) — so two
  words of one caption no longer share one string, and a word met in two
  sentences of a long text is given both. The pieces of a Set are not among the
  spans — a subset is a piece like any other, so the example lands on the Set
  the caption matched and on nothing inside it.

  An example that is nothing but the word (`sentenceIsBare`) is dropped before
  it is offered: it is neither kept nor counted.

  **Returns `{ added, changed }`.** `added` names a word once for every
  sentence its list gained, which is what `countLine` counts — so a word is
  counted once per distinct sentence and never for a replay. `changed` is the
  set of words whose list is different afterwards. That is the larger of the
  two: it also holds a word whose sentence was only replaced by a longer
  version of itself. It is what gets written, and what the Live Preview's
  button reports.

  The same example is offered to a word once per call (`tried`). Without that,
  a text repeating one sentence after more than `SENTENCE_HISTORY` others would
  find it rotated out of the list and count it a second time.

  **There is no cap on the caption's length.** One was needed while the whole
  caption was stored, so that a page rendering a transcript into one node could
  not put a novel into the store. Every example is now bounded by
  `SENTENCE_CONTEXT` whatever it was cut from, so a long caption is cut down
  instead of being ignored — and its words are counted, where they used not to
  be. Queued on the same timer as the counts.

---

- `rememberSentence(word, line)` — Offers one example to a word's list, and
  says what became of it.
- Returns `null` for a word whose automatic updates are off, and otherwise
  whatever `mergeSentence` decided (`database/sentence-store.js`): `null` when
  the word already holds the sentence, whole or inside a longer one;
  `added: false` when the line took the place of a shorter version of itself;
  `added: true` when it is new and went to the front.

  A sentence already held is a **complete no-op**: it is not stored twice, and
  it is not moved back to the front either. `added` is what tells the caller
  whether to count the word, so any reordering here would read as "seen again"
  and defeat the whole rule — the word is counted only when the sentence is
  genuinely new. One consequence worth knowing: the list is ordered by when
  each sentence was **first** met, newest first, not by when it was last seen.

  **Each sentence is dated when it is added.** `mergeSentence` is given the
  record's dates (`sentenceDates`) and `Date.now()`, and hands back the list and
  its dates together; both are stored, as `list` and `dates`. So the things a
  word records about being met — the sentence, its date and the counter —
  always move together or not at all. A replacement is the one change that
  moves none of the others: the list is rewritten, but it is the same sentence
  in a longer cut, so it keeps the date it had and is not a new sighting. A
  date is deliberately not "when the word was last on screen": a replayed line
  leaves the list alone, and its dates with it.

  The latest of a word's sentence dates is its **last seen** date
  (`sentenceLastSeen`), which the Manager sorts by; the Manager's sentence
  viewer shows each sentence's own date beside it.

  The dates live on the sentence record rather than on the word's entry, where
  the `modified` date lives, for the reason the counts and sentences were split
  out of the word store in the first place: a stamp on the entry would rewrite
  a word shard on every subtitle line and broadcast the pitch data with it. On
  the sentence record they ride along in a write that was happening anyway.

  A word whose automatic updating the user switched off is left alone — the
  point of that switch, for the particles and copulas that turn up in every
  line and are explained by none. Because the count now follows this return
  value, switching it off freezes that word's counter and its last seen date as
  well.

---

- `armFlush()` — Starts the shared write timer.
- No-ops if it is already running, so counts and sentences share one flush.

---

- `flushCounts()` — Writes the queued counts and example sentences.
- Applies increments on top of the counts read back from storage rather than a
  snapshot, so two tabs counting at once add up instead of overwriting each
  other. Only the sentence shards holding words seen since the last flush go
  out. Deliberately not through `sync()`: neither counts nor sentences are
  pitch data, and writing them must never reach the redraw path.

---

- `deleteWord(word)` — Removes a custom entry completely, with its
  conjugations.
- `removeWords` with the word, its conjugated Sets and every record of the
  word (`conjugationFamily`). A conjugation is not a custom entry: it is never
  deleted on its own, only switched OFF (`setConjugationOff`).

---

- `deleteConjugations(base)` — Removes every record of `base` and its
  conjugated Sets, and keeps `base`, without its `conjugates` field. Resolves
  with how many were removed, 0 for a word not in `words` or one with none.

---

- `removeWords(words, terms, base, kept)` — The deletion both of the above
  share.
- Deletes `words` from `words` and the records of `base` under `terms` from
  `conj`. Then, for every term that has neither an entry nor a record left, it
  clears its count, its queued increments and its example sentences — all
  keyed by the term, so any left behind would be picked back up if it were
  ever re-added. A term that still has a custom entry, or another verb's
  record, keeps them. `kept` names words that changed without being deleted
  (the base losing `conjugates`), so they go in the same write.
  `pitchCounts` and the sentence shards are written only when one of those
  terms actually had a count or sentences: `pitchCounts` is one key holding
  every count, and rewriting it reaches every frame of every tab.

---

- `conjugationFamily(base)` — `{ sets, records }`: the conjugated Sets of
  `base` (`wordDescendants`) and its records (`conjugationRecordsOf`, read
  from the verb index). `conjugationCount(base)` is the sum of the two, which
  the popup's delete questions use.

---

- `saveConjugationRecords(base, type, records)` — Stores the records
  `conjugatorGenerate` built, a map of term to record, under `base`, and sets
  `conjugates: type` on the base entry, in one `write`. The records go to the
  verb's own key, so a Generate is one small write however many verbs the
  database holds.
- Nothing is merged: the generator only returns terms the verb has no record
  for.
- Once the write resolves it redraws the page itself, as `saveConjugations`
  does below.

---

- `setConjugationOff(term, base, off)` — Switches one record ON or OFF.
  Resolves with whether anything changed.
- `setConjugatedSetOff(word, off)` — The same for a conjugated Set: writes or
  removes `off` on its entry and syncs it. Each Set is switched on its own; its
  children keep their state. `switchableSet(word)` says the view holds an ON
  conjugated Set there, and `offConjugatedSet(word)` an OFF one.
- `releaseOffSet(word)` — Removes an OFF conjugated Set so a word of the
  user's own can take its term. Its direct children are moved up to the Set it
  hung under (`conjugationOf`), so the family stays whole, and the Set is
  deleted. Without it the save after would be refused (`setSplitLocked`) or
  would carry `conjugationOf` over (`carryPreserved`).
- Turning ON is refused while `term` has a custom entry. Turning a record OFF
  shows the next record of the term that is ON, newest first, or nothing.

---

- `saveConjugations(entries)` — Stores the conjugated Sets
  `conjugatorSetConjugations` built, a map of term to entry, in one `sync`.
- Nothing is merged: the generator only returns terms that were not in the
  database.
- Once the write resolves it redraws the page itself, with an `onUpdate()`
  naming no words, so every caption on screen is re-parsed
  the way Alt + R does. The echo normally redraws first, but with asbplayer on
  YouTube the line on screen was left as it was until something else redrew
  it, so the conjugations are not left to the echo alone.

---

- `saveSet(word, delimiters, parentSet, parentIdx)` — Turns a stretch of text
  into a Set: one entry split into several words you drew the boundaries of.
- Also runs over a Set that already exists, since re-splitting is how
  boundaries are moved. Existing overrides are dropped, because they are
  written per piece and the pieces are the very thing a new split changes — an
  override carried across would describe a word no longer there. They are kept
  only when the split came back identical, so re-confirming a Set does not
  quietly strip it.

  `parentSet` and `parentIdx` are given when the text being split is itself a
  piece of a Set — the word is becoming a **subset**. The slot it occupied in
  the Set around it is put back to "no override", because a subset is drawn from
  its own entry and an override there would never be read again. Both words go
  into one `sync` when that happens, so no caption is left drawing one of them
  from a stale copy.

  Does nothing for a Set whose split is locked (`setSplitLocked`). The popup
  already hides the Set button there, and this is the backstop.

---

- `conjugationLocked(word)` — Is this Inflective word part of a conjugation
  family: a generated conjugation (`conjugationOf` set), or a verb that has
  been conjugated (`conjugates` set)? Such a word keeps its mode and reading
  until its conjugations are deleted. The popup hides its accent buttons
  (`PitchUI.accentLocked`), the Inflective popup freezes its fields
  (`options.frozen`), and `applyWord` refuses to re-tag it.

---

- `setSplitLocked(word)` — Can this Set no longer be re-split?
- True for a Set that conjugated Sets were generated from ({8}: some word
  names it as `conjugationOf`, found through `wordChildren`, or a record of
  the same text has forms built on it in its verb's family), and for a Set that is itself one of those
  (`conjugationOf` set). Every Set in such a family is drawn with the split of
  the Set it came from (`conjugatorSetConjugations` copies `delimiters`), so
  moving the boundaries on any one of them would leave it split differently
  from the rest, and its overrides, dropped by the new split, would no longer
  match theirs either.
- A locked Set's override rules are fixed as well. `writeSetOverride`,
  `deleteSetOverride` and `dropOverride` leave its slots alone, and
  `saveWordInSet` writes the word without touching the slot. The popup never
  asks for any of these on a locked Set, since a piece there is edited as the
  word itself (`PitchUI.enterSetContext`); they are the backstop.
- The Set's own entry cannot be re-tagged either (`applyWord`,
  `applyInflective`).
- A subset can still be made from a piece of such a Set: that writes the
  piece's own entry and leaves the Set's split alone.
- Deleting the Set (Del, which takes its conjugated Sets with it) unlocks the
  text: once nothing names it as `conjugationOf`, it can be split again.

---

- `nestingBelow(word, delimiters)` — How many levels of subsets a split would
  open up underneath a word.
- Walks the pieces the split would make, and for each one that is a Set, walks
  that Set's pieces too. Zero when no piece is a Set. Bounded without a guard:
  a piece is always shorter than the word it came from, so a chain must end, and
  a word cannot be its own ancestor. Read against `SET_NEST_DEPTH` before a Set
  is saved.

---

- `dropOverride(setWord, idx)` — Puts one Set slot back to "no override", and
  says whether it had to.
- Split out of `saveSet` rather than inlined, because the answer decides whether
  the write names one word or two.

---

- `saveSetOverride(setWord, idx, val, mora)` — Gives one piece of a Set
  an accent that applies only inside that Set.
- Builds the fields — the accent, and `mora` for Nakadaka — and hands them to
  `writeSetOverride`.

---

- `saveSetInflectiveOverride(setWord, idx, result)` — Makes one piece of a Set
  Inflective inside that Set only.
- The override takes `accent: 'Inflective'` and `inflectiveFields(result)`: the
  drop, the Heiban-mode flag and the reading, the same fields an Inflective
  entry holds. `odaka` and `heibanNoun` are left out: an override never
  carries a noun flag, which belongs to the piece's own entry
  (`saveNounTail`). The piece's own entry is not touched, so 食べる stored as Heiban
  stays Heiban everywhere else. Before this existed the Inflective button
  overwrote the piece's own entry even inside a Set, which is the one thing a
  Set override is there to avoid.

---

- `saveNounTail(word, result)` — Writes the **Set Heiban noun** / **Set Odaka
  noun** choice of `result` onto `word`'s own entry, used when the popup was
  opened on a piece of a Set.
- The entry keeps its own drop, Heiban-mode flag and reading; only `odaka` and
  `heibanNoun` come from `result`. It is saved through `saveInflective`, so a
  generated conjugation gets it on its record (`applyNoun`) and a
  custom entry is rewritten in place. A word with no Inflective entry is left
  alone.

---

- `writeSetOverride(setWord, idx, fields)` — Stores an override.
- Replaces `overrides[idx]` with `{ active: true, ...fields }` rather than
  editing the object in place, so nothing an earlier override held survives
  into one of another kind: a reading left behind by an Inflective override
  cannot ride along under Atamadaka. The Set is what gets its `modified`
  stamp — the sub-word it draws over is untouched.

---

- `saveWordInSet(setWord, idx, word, val, mora)` — Saves a piece of a
  Set as an ordinary database word instead of a Set-only override.
- An override only makes sense on top of an entry that already exists, so a
  piece with no entry of its own becomes a real word and the slot is left on
  "No override" to read from it. Both changes commit in one `sync`, naming both
  words — an echo mentioning only one would leave every caption drawing the
  other untouched.

---

- `saveInflectiveInSet(setWord, idx, word, result)` — The same, for the
  Inflective button: a piece with no entry of its own becomes an Inflective
  database word.
- `dropOverride` switches off whatever override the slot had, `applyInflective`
  writes the word, and one `sync` names both. When the piece is a conjugation,
  `applyNoun` writes the record's noun setting instead, and one `write` carries the Set
  and the record.

---

- `deleteSetOverride(setWord, idx)` — Removes a Set-only accent from one piece.
- Sets that slot's `active` back to `false` rather than deleting it, and stamps
  the Set as modified.

---

- `sync(...changedWords)` / `syncConj(term, base)` — Commit `words`, or one
  record of `conj`, through `write(words, terms, bases)`.
- `write` writes only the word shards holding the named words, and the keys of
  the named verbs (`pitchVerbWrites`), in one `storage.local.set`, so the echo
  is one event. A verb left with no records has its key removed, which is a
  second call (`storage.local.remove`); the set is then queued with an empty
  set of names and the remove carries them, so the page still redraws once.
  `words` of `null` means a prune: every word shard is rewritten, the view
  rebuilt, and the page rebuilds. Before writing it runs `claimTerms` on the
  words (adding the verbs of any record it switches OFF), refreshes the view
  for everything named, and raises the scanner's bounds for it
  (`noteWordLengths`).
  `storage.onChanged` fires for our own write too, and answering it the way an
  outside edit is answered would mean deep-comparing the whole database to
  learn what this call already knew — so the names are queued in
  `pendingSelfWrites` and the echo picks them up. A queued entry still standing
  after the write resolves is cleaned up, so it cannot make the next echo
  dequeue the wrong thing, and the names it carried are redrawn there and then.
  Chrome sends no echo for a write that changed nothing, and a write can end
  on one: deleting an Inflective entry that never had conjugations removes a
  verb key that does not exist, and the remove is the call that carries the
  names. Without the redraw, the deleted word kept its coloring until something
  else refreshed the caption. `commit(run, words)` is that queue-and-write step.
  An echo whose queued set is empty (and with no symbol change) returns at
  once.
- An outside change to a verb's key is applied with `mergeVerbChange`, which
  unpacks only that verb and names only the terms whose packed record differs.

---

- `getEntry(word)` — Looks a word up.
- Direct index into `this.db`; the scanner's hot path. A conjugated Set
  switched OFF (`off`) is answered as absent, so it is not drawn and the popup
  treats its text as a new word. It stays in `this.db` for everything that
  follows families (`conjugatorBaseOf`, `setSplitLocked`, {8}).
  `noteOwner`, `noteOf` and `symbolsOf` pass `getEntry`'s answer to the shared
  helpers, so the text of an OFF Set does not reach its base Set's note.

---

- `hasWord(word)` — Is this word in the database? False for an OFF conjugated
  Set, as `getEntry`.
- Used by the popup to decide whether to show the Delete button, and whether a
  Set piece can take an override.

---

## `match-picker.js`

Decides how a caption is split into words. `renderGroup` finds every stored
word that appears anywhere in the caption, overlapping or not; this file picks
the set of them that is drawn. Pure functions, no DOM and no state. It reads
`inflectiveUnits`, `INFLECTIVE_SMALL_KANA` and nothing else from
`inflective-editor.js`, which loads before it.

### Why it exists

The scanner used to take the longest match first and drop everything it
overlapped. A long conjugated form then ate the start of the word after it,
and the rest of that word was left unmatched or matched as junk:

| Caption | Longest-first | Point system |
|---|---|---|
| 落ち着かないでしょ | 落ち着かないで / し / ょ | 落ち着かない / でしょ |
| 海に行ったらしい | 海 / に / 行ったら / し / い | 海 / に / 行った / らしい |
| 食べちゃいけない | 食べちゃい / け / ない | 食べちゃ / いけない |
| さっき食べたくせに | さっき / 食べたく / せ / に | さっき / 食べた / くせ / に |
| したくらいかな | したく / ら / い / か / な | した / くらい / か / な |
| それをいじったらばれる | それ / を / いじったらば / れ / る | それ / を / いじったら / ばれる |
| 竜が村を襲わなくなって | 竜 / が / 村 / を / 襲 / わ / なくなって | 竜 / が / 村 / を / 襲わなく / なって |
| 人間の寿命は短いって | 人間 / の / 寿命 / は / 短 / いって | 人間 / の / 寿命 / は / 短い / って |

(In the examples a lone character like ょ, 襲 or 短 is unregistered text.)

The point system looks at whole splits of the caption instead of one word at
a time, so a shorter conjugated form wins when it lets the next word be read
whole.

### The rules

A **split** is the caption cut into stored words and unregistered text. Every
split of the caption is scored, and the best one is drawn.

**Units.** Lengths are counted in units: one per character, with a small kana
(ぁ ぃ ぅ ぇ ぉ ゃ ゅ ょ ゎ ゕ ゖ and their katakana) joined to the character
before it, which is `inflectiveUnits`. So しょ is 1 unit, 戦友 is 2 and
落ち着かないで is 7. っ, ッ and ー are units of their own. A kanji is one unit
whatever its reading, so no reading is needed (海 is 1, 人手 is 2).

**Points.**
- A stored word scores its unit count (`matchUnits`). 1-unit words, kana or
  kanji, score 1 like any other.
- Each unit of **Japanese** text no stored word covers scores −1. Japanese is
  hiragana, katakana (half-width too), kanji, 々 〆 〇 and ー (`JAPANESE_CHAR`).
  Spaces, punctuation (English or Japanese), Latin letters and digits score 0.

Every split covers the same text, so the word lengths always add up to the same
total. What actually separates two splits is the unregistered text: each
unregistered Japanese unit is 2 points behind a split that covers it.

**Ties**, in order:
1. **Fewest pieces.** A stored word is one piece, and so is each unit of
   unregistered Japanese text. Non-Japanese text is not a piece.
2. **Longer word from the left.** Compare the two splits' stored words from the
   left; at the first word where they differ, the longer one wins (if both are
   the same length, the one that starts earlier).

**What is a candidate.** Exactly what `getEntry` returns: a conjugation row
switched off in the Conjugator, or an OFF conjugated Set, is never a
candidate, so it never competes and never needs cutting back.

### Worked examples

落ち着かないでしょ (しょ is not stored):

| Split | Points | Pieces |
|---|---|---|
| 落ち着かないで / し / [ょ] | 7 + 1 − 1 = 7 | 3 |
| 落ち着かない / でしょ | 6 + 2 = 8 | 2 |

海に行ったらしい (し and い are stored): both splits score 8, and the second
has fewer pieces.

| Split | Points | Pieces |
|---|---|---|
| 海 / に / 行ったら / し / い | 1 + 1 + 4 + 1 + 1 = 8 | 5 |
| 海 / に / 行った / らしい | 1 + 1 + 3 + 3 = 8 | 4 |

人手が足りなくなって: every split covers the whole caption and scores the
same, and several have 4 pieces (人手 / が / 足り / なくなって,
人手 / が / 足りなく / なって). The longer word from the left decides:
足りなく (4) beats 足り (2), so 人手 / が / 足りなく / なって is drawn.

### What it cannot tell apart, and how to fix it

When two splits tie on points and pieces, "longer word from the left" is a
guess, and sometimes the wrong one:
- 好きなのでしょう → 好き / なので / しょう, not 好き / なの / でしょう.
  Both are 2 + 3 and 2 pieces, and なので is longer than なの.
- いいならいい → いいな / ら / いい, not いい / なら / いい.
- 今日本に (いま にほんに) → 今日 / 本 / に, not 今 / 日本 / に.

These are fixed with a Set covering the tied stretch ({なの・でしょう},
{いい・なら}, {今・日本・に}). A Set is one stored word, so it is one piece and
wins the tie outright.

A stored word nobody meant as a word also takes part: if いな is stored,
聞いたらしいな splits as 聞いたら / し / いな, because that ties with
聞いた / らしい / な and 聞いたら is longer. Only words with a meaning of their
own should be stored, short kana ones above all.

The scores count only what is in the database. If the word after a conjugated
form is not stored yet (寝ないでしょっちゅう without しょっちゅう), the split
that covers more of the caption can be the wrong one (寝ない / でしょ /
っちゅう). Storing the word fixes it.

### One pass

Scoring every split one by one is not possible: the number of splits grows
with every ambiguity in the caption, multiplying. `pickMatches` gets the same
answer in one pass from left to right instead:

- `best[i]` holds the best split of the caption up to position `i`: its points,
  its piece count, and its stored words in order.
- From each position that has a record, two moves are offered:
  - every stored word starting there, to the position where it ends: points +
    its units, pieces + 1;
  - one unit of unregistered text (`matchUnparsedStep`: the character and any
    small kana after it), to the next unit: −1 point and +1 piece if it is
    Japanese, 0 and 0 otherwise.
- A record is replaced only by a better split under the rules above
  (`matchSplitBetter`). `best[text.length]` is the answer.

It is exact: points and pieces only add up, and adding the same words after two
splits never changes which of them is longer from the left, so a split that is
behind at some position can never come back. The work is one visit per
position and one per match, the same order as the search in `renderGroup` that
produces the matches. A match never runs past a line break (`ctx.lineEnd`), so
the pass runs over the whole caption at once.

### Functions

- `JAPANESE_CHAR` — The characters unregistered text is penalized for.
- `matchUnits(text)` — The unit count, `inflectiveUnits(text).length`. A
  stored word's points.
- `matchUnparsedStep(text, start)` — One unit of unregistered text from
  `start`: where it ends, its points and its pieces.
- `matchSplitBetter(split, current)` — The rules above, as a comparison. True
  when there is no `current` yet.
- `pickMatches(text, matches)` — The pass. Takes `renderGroup`'s
  `allMatches` (`{ start, end, text, entry }`, in any order) and returns the
  chosen ones in text order.

---

## `subtitle-scanner.js`

- `class SubtitleScanner` — The core loop: it notices subtitle text appearing on
  screen, works out which words in it you have tagged, and replaces the line
  with colored pieces.
- Owns a `MutationObserver` over the document, a debounced scan, and the whole
  render path. Which selectors it uses depends on the player, resolved once in
  the constructor.

---

- `constructor(storage, ui)` — Works out which player this is and starts
  watching the page.
- Detects animebook, asbplayer, or "external" (asbplayer's injected containers
  on any other site), and from that resolves `relevantSelector` once, rather
  than re-branching on every mutation. `pieceSeq` names one drawing of a split
  word or a Set, and only ever counts up, so a name can never be reused.
- `usesClones` — Whether captions are drawn into a `.pitch-clone` laid over the
  player's own elements rather than written into them. True for **every
  asbplayer caption**: asbplayer's own site and asbplayer's extension on any
  other site ("external") alike. Drawing into an element the extension owns
  means `styles.css` alone decides how the words are laid out — line spacing,
  the note dot, margins — instead of that depending on asbplayer's markup and
  its `display: inline-block` / `white-space: pre-wrap` styles. Everything
  gated on it: reading the caption text past the clone (`readCaption`),
  drawing (`injectLine`), cleaning clones up when asbplayer removes a line
  (`initObserver`), and skipping asbplayer's `.asbplayer-offscreen` measuring
  copies (`scan`, `isRelevantMutation`).
- False on animebook, which is written into directly, and on the Live Preview.
  The preview is an extension page (`chrome-extension:` / `moz-extension:`)
  that takes the external branch; it builds its own lines and styles them
  through `#preview-output`, so it is left drawing in place.
- The branch decides which scope in `styles.css` styles the words:
  `.current-caption` for animebook, `.pitch-clone` for every asbplayer caption,
  `#preview-output` for the preview (see `preview/preview.MD`). A rule that
  styles caption words must list all three, or the words in the missing one
  lose that styling, such as the `rgba(255, 255, 255, .2)` background that sets
  each entry apart.

---

- `initObserver()` — Watches the page and reacts when the subtitles change.
- A player emits thousands of mutations a second, so the callback settles
  "should I scan" as cheaply as possible and stops looking once it is decided —
  continuing only where removed nodes may have clones to clean up. A scan
  closes the popup first, since the line it is anchored to is about to be
  replaced.

---

- `isRelevantMutation(m)` — Decides whether one page change touches the
  subtitles.
- One walk up the tree with `closest(this.relevantSelector)` answers nearly
  every mutation with "no". The exclusions — our own clones, asbplayer's
  off-screen measuring copies — are tested after, since they only matter for
  mutations already inside the subtitles. Added nodes are then searched
  downwards, because a container that was just added sits below the mutation
  target rather than above it.

---

- `debounce(func, wait)` — Waits for the page to settle before acting, so a
  caption rendered in pieces is parsed once rather than three times.
- The usual trailing-edge debounce over a `setTimeout`. `debouncedScan` uses a
  wait of 0: the scan runs in the next task, once every change made in the
  current one has landed.

---

- `captionSelector()` — Names every caption node this player exposes.
- Shared by the scan and the refresh, so the two can never drift apart on what
  counts as a caption.

---

- `scan()` — One pass: read every caption on screen, redraw the ones that
  changed.
- Collects the caption nodes, filters out asbplayer's off-screen copies, groups
  them into captions, and renders each. Finally asks the popup to restore its
  selection, which the replaced spans may have carried away.

---

- `captionRootSelector()` — Names the element holding all the lines of one
  caption.
- Deliberately not a line's own parent: a player is free to wrap each line in a
  box of its own for alignment, and two separately wrapped lines are still one
  subtitle. An unrecognised layout falls back to the parent.

---

- `groupCaptions(nodes)` — Gathers the lines that belong to one subtitle.
- A player breaks a long subtitle over several nodes, and the database knows
  nothing of that break: a word tagged across it — 食べ / ていた — is stored as
  one key, so matching a line at a time could never find it. Grouped by holding
  element, and in the asbplayer transcript by `data-track` as well, since two
  tracks in one cell are two captions sharing a box.

---

- `readCaption(p)` — Pulls the text out of one caption line.
- Prefers a real text node; falls back to reassembling the children while
  filtering out the spans this scanner injected. A line already rewritten
  carries its text only in those spans, so the extraction comes back empty —
  there the last-rendered text is used, because what it was drawn from is what
  it is still showing, and a caption must stay whole even when only the line
  beside it changed. Returns `text: ''` for an empty line, which the caller
  drops.

---

- `renderGroup(group)` — Draws one whole caption.
- The heart of the file:
  - Reads each line and builds the caption as one match string (`buildContext`).
  - Exits early when every line's own text *and* the group text are unchanged —
    both halves are needed, because a line can be drawn wrongly through a
    change in the line beside it.
  - Finds every dictionary match, bounded per character by `matchReachFrom` so
    the search is not quadratic in the caption length, and by `ctx.lineEnd` so
    no match runs past a line break.
  - Picks which of those matches the caption is split into with `pickMatches`
    (see `match-picker.js`): the split with the most points wins. The list it
    returns is in text order and never overlaps, the same shape the emitting
    below has always read.
  - Emits spans left to right: unregistered text one character at a time,
    matched words as one span each, an Inflective word through `emitInflective`, a
    kana-only Atamadaka or Nakadaka word through `emitKanaDownstep`, and a
    Set through `emitSet`.
  - Counts the line and keeps it as an example, for the top-level matches only
    and unless it is a transcript sidebar, which lists the whole episode at
    once. Then injects each line back into the page.

---

- `emitSet(ctx, word, entry, start, end, depth, tagParent, owner, height)` —
  Draws one Set: brackets around its pieces, each piece in the pitch it is owed.
- Calls itself for a piece that is a Set of its own, which is the whole of how
  **subsets** work — see the section below. `depth` is 0 for a Set the caption
  matched and 1 for one standing inside another, and is what stops the
  recursion. `height` is how many levels the whole Set turned out to be; the two
  together pick the bracket pair through `bracketsFor`.
- `owner` is the slot this Set fills in the Set around it, `{ word, idx, outer }`,
  and is absent for a Set the caption matched directly. `outer` is the owner of
  that enclosing Set in turn, so the objects form a chain up to the top level.
  `emitSetPiece` turns the chain into `data-owner-chain` (through `ownerChain`)
  on everything it draws; see `ownerSlotFor` in the `pitch-ui.js` section for
  why the whole chain is needed.

  **Everything it draws goes inside one container**, a `span.set-group` opened
  before the first mark and closed after the last: the Set's own symbol marks,
  both braces and every piece. So a Set is one element to the layout and one
  thing to hover, while each piece stays a child of its own and goes on being
  colored, marked, selected and clicked one by one — which is what the
  container is for. Being real nesting rather than a flat run also means a
  subset is a container inside a container, so the structure the braces have
  always drawn is now in the DOM as well, and CSS can reach "a piece of this
  Set" with a child combinator instead of guessing from sibling order.

  The container is why `SET_GROUP_CLASS` is in `RENDERED_SPAN_SELECTOR`: the
  redraw sweep has to take the container out too, or every redraw would empty
  the containers and leave them behind.

---

- `setHeight(word, entry, depth)` / `bracketsFor(depth, height)` — How deep this
  Set goes, and which pair a level inside it is drawn in.
- **Brackets are counted from the inside out**: the innermost Set always takes
  the first pair of `SET_BRACKETS` and each Set wrapped around it takes the
  next. So a Set alone is `(まま)`, one holding a subset is `[その(まま)]`, and
  the deepest there is reads `{[その(まま)]です}` — the same group keeps the same
  braces at the bottom however much is built on top of it, which is what makes
  the innermost pair worth recognising.

  `setHeight` is what that costs: the levels below a Set have to be counted
  before the first bracket can be drawn. It is measured once, at the top of the
  tree, and threaded down through the recursion — every level of one Set numbered
  against the same total, or a shallower branch would restart the brackets
  halfway in. An overridden subset counts towards the height: it is drawn flat,
  but still inside the braces of its level.

  Every element the Set produces goes through `tagSet`, which stamps a
  `data-set-uid` naming the group it belongs to. `tagParent` is the enclosing
  Set's `tagSet` or nothing, so an element inside a subset ends up carrying
  **both** uids, outer first — `data-set-uid="s1 s2"`. The two questions the
  popup asks are then one attribute lookup each: `[data-set-uid~="s1"]` is
  everything in the outer Set, subset included, and `~="s2"` is the subset
  alone. Each bracket also carries its own group on `data-set-group`, because
  the chain on a bracket says which groups it is *inside*, not which one it
  opens.

  Returns the line break held back from its last piece rather than flushing it,
  so the break lands after the closing bracket instead of between the last
  character and the brace. A nested Set hands its held break up to the Set
  around it, which flushes it after *its* closing bracket if the subset was the
  last piece — that is the one place the recursion had to be threaded rather
  than simply repeated.

---

- `subsetAt(word, subText, subEntry, depth)` — Is this piece a subset at this
  depth? Hands to `isSubsetEntry` in `constants.js`.
- Three guards, each closing a way the drawing could run away or lie:
  - `depth < SET_NEST_DEPTH` — two levels of subsets and no more. A Set that
    would land at a third level is drawn as an ordinary piece.
  - `subText !== word` — a Set whose delimiters leave a single piece has that
    piece equal to the whole word, and recursing on it would never end.
  - the entry exists and is a Set.

  A subset can be drawn two ways, and the Set's own override for that slot is
  what picks: nested when there is none, **flattened** when there is. See
  Subsets below.

---

- `buildBracket(glyph, entry, setUid, dot)` — Builds one bracket span.
- The glyph is a `data-bracket` attribute drawn by CSS, so it is invisible to
  Yomitan's parser and cannot be selected; the span is still a click target,
  which is how a whole Set is selected. `dot` is false on the opening bracket:
  a Set's note is shown from both brackets but the dot marking it is drawn once.

---

- `markParts(word, entry, depth, offset, inherited)` — The stretches an
  overridden subset was made of, and **every** reading each one has been given,
  newest first.
- The pitch a Set replaces is not one pitch, it is one per piece — and a piece
  can have been overwritten more than once on the way down. So rather than
  reducing them to a color or a pair, this returns the whole chain: a run of
  `{ start, end, rows }` covering the group, in order, where `rows` is a list of
  `{ accent, node }` from the outermost reading to the piece's own. Each piece is
  read the way the renderer would read it, an active override first and the
  piece's own entry otherwise, and a subset is recursed into rather than
  reported, so the parts are always the **leaves**: an overridden `我先に`
  holding `先に` comes back as three parts, not two. `offset` carries the
  position through that recursion, since a nested Set's pieces are numbered from
  its own start, and `inherited` carries the chain collected so far.

  **What adds a row.** A piece that is not a subset always adds one: what it
  reads as here. Where that came from an override taking the place of an entry
  the database already had, it adds a second — the accent that entry gives the
  piece **on its own**. A subset adds a row only if this Set overrode it, that
  row being the reading the whole group was given; with no rule there the chain
  passes through untouched, because a Set that said nothing about a group has no
  reading of it to show, and the group's own readings stay the top row for the
  leaves under it. That is why an overridden `我(先に)` is one row deep and
  `[不(特定)]` under a rule of its own is three.

  A subset's own "accent" is `Set`, which is not a pitch and has no color, so it
  is never a row — the rows below an overridden subset come from recursing into
  it, not from its entry.

  **`node` is who said it**, an id shared by every row one Set handed out on one
  pass. It is what the drawing reads to decide whether two marks side by side
  are one statement or two: same id, one unbroken line; different ids, or a
  neighbour with no row at that depth at all, a break. A piece's own reading
  takes an id of its own, so those marks never join — a pitch a word has
  standing alone is exactly the thing that is not shared with its neighbour.

---

- `emitFlatGroup(ctx, group)` — Draws an overridden subset: one accent, a stack
  of marks under each piece of it.
- A span per part, all painted in the override's accent, each carrying the row
  classes `markClasses` works out from the chain `markParts` returned.

  **As many readings as the piece has been given, oldest at the bottom.** The
  color is what the outer Set makes of the whole group. Row 0, directly under
  the text, is what the group's own Set made of the part; each row below it is
  what the level below said, down to the pitch the part has **standing on its
  own**, against the floor of the stack.

  Take `不` (Heiban), `特` and `定` (Atamadaka). A Set `(特定)` overriding both to
  Heiban, inside `[不(特定)]` which overrides the group to Atamadaka, inside
  `{[不(特定)]多数}` which overrides *that* group to Heiban, draws the whole of
  `不特定` in Heiban over three rows: Heiban under `不` and Atamadaka under
  `特定` on row 0 — one unbroken line, since `[不(特定)]` said both — Heiban
  under `特定` alone on row 1, and Atamadaka under `特` and under `定`
  separately on row 2, the pitch each has by itself.

  The older, two-deep case still reads the same way. `軍` (Atamadaka) and `人`
  (Heiban) in a Set `軍人` that overrides `軍` to Heiban reads Heiban + Heiban;
  put that group inside `⦋傷痍軍人⦌` and the flattened group is drawn in the outer
  accent, both parts marked Heiban on row 0 — what `軍人` made of them — and
  `軍` alone takes an Atamadaka mark on row 1, the pitch it has by itself. `人`
  is Heiban either way, so nothing was overwritten there and its row 1 is empty.

  **The rows are counted from the top, and the whole group is drawn to the
  deepest part's count** — `mark-rows-N` goes on every span of the group, not
  each span's own depth. Row *k* sits `(rows - 1 - k)` thicknesses off the
  bottom, so a part with fewer marks reserves the same room and its rows line up
  with its neighbours' instead of floating up to the text. `MARK_ROWS_MAX`
  (`constants.js`) is as deep as the nesting limit can make this, and the count
  is clamped to it: the sheet spells out that many layers, and dropping the
  deepest row beats unstacking the ones above it if the limit is ever raised
  without the sheet following.

  **Which marks join and which break** is `markClasses`, and it is the whole
  point of `node`: a row is cut on the flank where it meets *another mark on the
  same row* that another Set handed out, and left flush everywhere else — at the
  two ends of the group, and against a neighbour whose row at that depth is
  empty, where a gap would shorten the mark against blank space rather than
  separate it from anything. It takes two marks to need a gap between
  them. So one Set's readings read as a single line
  across however many pieces it covers, and the readings under it read as
  several. A part broken over a line takes its cuts on the fragments that
  actually touch the neighbour, the first and the last: the break itself already
  ends the row.

  None of it is a text-decoration: the rows are background layers along the
  bottom of the span, one per row, each spending an `--ab-mark-c*` a `mk{row}-*`
  class carries and the cuts a `mark{row}-cut-l` / `-cut-r` sets. They were
  inset `box-shadow`s until the rows had to be told apart — a shadow cannot be
  shortened sideways, since spread shrinks it on every side at once and would
  paint the accent up the flanks of the text, while a background layer takes a
  size and a position of its own.

  `background-image` is a single list, so the classes cannot each add a layer to
  it — one declaration would replace the other. Each writes its color into a
  variable instead and one shared rule in `styles.css` spends all
  `MARK_ROWS_MAX` of them, defaulting to transparent, so a span showing one row
  pays for one row: the layers below it are colorless, and land off the bottom
  of the box besides.

  A background paints inside the padding box, so the strips need space below the
  text that the text is not using: `padding-bottom` adds one thickness per row.
  Vertical padding on an inline span grows the padding box without touching the
  line box, so nothing on the page moves — the same bargain the `border-bottom`
  this started as was making.

  **Every row is drawn `--ab-mark-thickness` thick, which follows the font
  size**, and the gap cut at a seam is one thickness, so a break stays legible
  at any caption size.
  A fixed 2px reads as a line under a subtitle at the size a player usually
  draws one, and as a hairline under a 100px caption, so the thickness steps: a
  tenth of the font size, halved, both steps floored to whole pixels, never
  below 1px — under 40px that is 1, 40 gives 2, 60 gives 3, 80 gives 4, 100
  gives 5. It is CSS rather than a
  measurement taken in the scanner, `max()` over two `round(down, …)` calls, so
  it answers whatever font size the player is drawing at without anything
  needing to notice the size changed.
  A fixed 2px reads as a line under a subtitle at the size a player usually
  draws one, and as a hairline under a 100px caption, so the thickness steps: a
  tenth of the font size, halved, both steps floored to whole pixels, never
  below 1px — under 40px that is 1, 40 gives 2, 60 gives 3, 80 gives 4, 100
  gives 5. It is CSS rather than a
  measurement taken in the scanner, `max()` over two `round(down, …)` calls, so
  it answers whatever font size the player is drawing at without anything
  needing to notice the size changed.

  Whole pixels rather than a plain fraction of an em because these are 1-to-5px
  lines, where a fractional height is the difference between a crisp rule and a
  blurred one. And the property is declared on the span that spends it rather
  than on `:root`: its value is written in `em`, and a custom property's units
  resolve against whoever uses it. One declaration serves every row of the
  stack, so no two rows can come out at different thicknesses.

  A part the database has nothing for takes the neutral `u` color, so the mark
  saying "something was replaced here" never disappears; it takes no row below
  that, since there is no earlier reading to have replaced.

  Several spans, one word: they are given a shared `data-piece-uid` and the
  group's text on `data-word` — the mechanism a word broken over a line break
  already uses — so the popup selects, highlights and saves the group as a
  single thing however many segments it is drawn in. `.set-flat-part` drops the
  margin the spans would otherwise put between themselves, which would read as a
  word boundary inside the group.

  Line breaks are threaded the way `emitSet` threads them: each part's held-back
  break is flushed when the next part starts, and the last one's is returned to
  be flushed after the closing bracket.

---

- `markClasses(part, before, after, rows)` — The classes one part of a flattened
  group wears, split into the ones every span of it takes and the ones only the
  fragment on that flank does.
- `always` is the geometry class, the group's row count and a color per row the
  part has; `left` and `right` are the cuts, worked out against the parts either
  side of it. A row is cut where the neighbour has a row at that depth and
  another `node` handed it out, and left alone otherwise — a missing neighbour,
  at the ends of the group, and an empty row beside it being nothing to
  distinguish itself from.

  The split exists because a part can be drawn in more than one span: a line
  break inside it means the left neighbour touches only the first fragment and
  the right neighbour only the last, which is exactly what `emitSpan` tells its
  `decorate` callback.

---

- `emitSetPiece(ctx, piece)` — Draws one piece of a Set, including a subset the
  Set overrides.
- Takes its pitch from the Set's override when one is active and from the
  piece's own entry otherwise, and where an override replaces a real entry the
  replaced pitch stays visible as a mark under the piece — a single row, since a
  piece drawn in its own brackets has nothing above it that was replaced. Every
  element it makes is stamped with `data-parent-set` and `data-set-idx` — which
  Set and which slot —
  so a click anywhere on the piece, its drop indicator or its symbols knows what
  it is editing. Every piece also gets `data-set-depth`, the level of the Set it
  belongs to: it is the only place the popup can learn how deep the thing under
  the pointer is drawn, and so whether making *this* into a Set would go a level
  too far.

  Given `brackets` it draws a **flattened subset**: the same single span, wrapped
  in the bracket pair the nested form would have used and preceded by the
  subset's own Set-level marks, so an overridden group still reads as a group.

  A flattened group is a group like any other, so it needs a uid of its own —
  `tagGroup` appends one to everything it draws, after the enclosing chain, the
  way `emitSet`'s `tagSet` does for a nested group. Naming the uid on the
  brackets without stamping it on the group is the one way to build a bracket
  that looks clickable and does nothing: `selectWholeSet` looks the group up by
  that uid and finds an empty set.

  The brackets take the uid but deliberately **not** the slot. `selectWholeSet`
  filters the group down to the pieces by `data-parent-set`, and a bracket in
  that list has no text node to anchor a range to — which fails the same way,
  silently.

---

- `emitInflective(ctx, start, end, word, entry, decorate, noted)` — Draws a verb
  or i-adjective: colored up to its drop, white after it.
- `entry` is where the drop, mode and reading are read from: the word's own
  entry, or a Set's Inflective override of it. `noted` is the entry whose note
  the word carries, which defaults to `entry` and is the piece's own entry when
  `entry` is an override, since a note belongs to the word and not to the
  Set's reading of it.
- Asks `inflectiveLayout` where the color stops. It then emits the runs
  `inflectiveSegments` returns through `emitSegments`: the high part, in `pitch-k`,
  `pitch-1` or `pitch-0` for the Kifuku, Atamadaka and Heiban tones, the low
  part in `pitch-x`, the last character of an Odaka noun in `pitch-o`, the
  class an Odaka word is drawn in, and that of a Heiban noun in `pitch-0`, the
  Heiban class. A run with nothing in it is skipped, so a
  Heiban-mode word whose drop is its last mora is one span, 休み marked as an
  Odaka noun is two (休, み), and 食べさせる marked the same way is three. The
  line break held back from one run is flushed before the next starts, as
  `emitFlatGroup` does between its parts.
- Every span carries `inflective-word`, which marks it as part of an Inflective word for
  the margin rules in `styles.css` and for the overlay's click on the drop
  number. A word whose tone is Heiban or Atamadaka also carries `inflective-chip`,
  which is what `styles.css` hangs the purple chip on (`inflectiveClasses`). Those
  two tones draw the word in a color nouns use too, so the chip is what tells
  it apart. A word in the Kifuku tone keeps the white chip every word has,
  because its purple already tells it from a noun. The symbol marks on a word
  with the purple chip take the same background (see `buildSymbolMarks`). When the word comes out as more than one span, they share a
  `data-piece-uid` and the whole term on `data-word`. That is the same
  mechanism a word broken over a line uses, so a click on either part selects
  the whole word, and the popup saves it as one.
- Inside the word the spans take `inflective-join-l` / `inflective-join-r` on the
  flanks where they touch each other. Those flanks lose their margin, so the
  two colors read as one word rather than two. The outer flanks keep the
  margin every word has.
- `decorate` is called once per span with whether that span carries the note's
  dot, which `applyNote` uses to draw it once. `emitSetPiece` also uses it to
  stamp the Set's slot on every part.
- The dot sits over the middle of the whole word, white part included, not over
  the colored run alone. `inflectiveNoteAt` finds the span that holds the middle,
  counting characters as equal widths, and how far along it the middle falls.
  That span gets the dot, and the distance is set on it as `--note-x`, which
  `.has-note::before` uses in place of its 50%. A one-span word needs neither.
- Returns `emitSpan`'s shape plus the `layout`, so the caller can add the drop
  number after the word.
- `renderGroup` calls it for a matched Inflective word. `emitSetPiece` calls it for
  a piece whose own entry is Inflective and that the Set does not override.

---

- `emitSegments(ctx, word, segments, marks, decorate, noted)` — Draws one word
  as several colored runs. `segments` is a list of `[from, to, className]` in
  caption positions. Every span gets the classes in `marks`.
- This is the part `emitInflective` and `emitKanaDownstep` share: each run goes
  through `emitSpan`, the line break held back from one run is flushed before
  the next, and then the spans get the shared `data-piece-uid` and
  `data-word`, the `inflective-join-l` / `inflective-join-r` classes, the
  note's position (`inflectiveNoteAt`) and `decorate`. All of that is
  described under `emitInflective`.
- Returns `emitSpan`'s shape.

---

- `kanaDownstepEnd(word, accent, mora)` — Where the color of a kana-only
  Atamadaka or Nakadaka word stops: the character index just past the mora the
  pitch drops after, or null when the word is drawn the usual way.
- The drop is mora 1 for Atamadaka (`accent` 1) and `mora` for Nakadaka
  (`accent` 2). Morae are counted with `inflectiveUnits`, so a small kana joins
  the mora before it: しゅっちょう Nakadaka 2 is colored up to しゅっ.
- It is null when the word is not all kana (`KANA_ONLY`), when the accent is
  anything else, when a Nakadaka word has no `mora`, and when the drop is on
  the last mora or beyond, where there is no white part to draw (き
  Atamadaka). Such a word is one span, and a Nakadaka one keeps its number.

---

- `emitKanaDownstep(ctx, start, end, word, highClass, highEnd, decorate, noted)`
  — Draws a word `kanaDownstepEnd` gave an end for: up to `highEnd` in
  `highClass` (`pitch-1` or `pitch-n`), the rest in `pitch-x`, through
  `emitSegments`.
- No Nakadaka number is drawn after it: `renderGroup` and `emitSetPiece` add the
  `mora-drop` only when `kanaDownstepEnd` is null. It takes no
  `inflective-word` or `inflective-chip`. It is a noun drawn in its own colors,
  so it keeps the chip every word has.
- `renderGroup` calls it for a matched word. `emitSetPiece` calls it for a
  piece that is not drawn in its own brackets, with the pitch the piece is
  drawn in: the Set's override when one is active, the piece's own entry
  otherwise. The note is always the piece's own (its base's, for a conjugation).

---

- `buildInflectiveDrop(layout)` — The drop number after an Inflective word, when it
  needs one.
- Only a drop that fell inside the kanji part of the reading gets one (see
  `inflectiveLayout`). The span is an ordinary `mora-drop`, so it is drawn and
  spaced like a Nakadaka word's. It also carries the word's own `inflectiveClasses`, so it
  sits on the same chip, and `mora-kifuku`, `mora-atamadaka` or `mora-heiban`, so it is
  painted in the same color as the high part of the word.
- Clicking it reopens the Inflective popup for the word (see `pitch-ui.js`).

---

## Subsets

A Set piece that is itself a Set entry is drawn as a Set inside the Set:
`我先に` (a Set of three) standing in `我先に逃げる` (a Set of two) renders as
`[(我 先 に)逃げる]`.

That nests twice. With `先に` also stored as a Set, the same caption draws
`{[我 (先 に)]逃げる}` — three entries, each an ordinary Set, each drawn in the
brackets its level is owed. Note what the second level does when a third appears
above it: the brackets are counted from the inside out (`bracketsFor`), so the
innermost group keeps `()` and it is the outer ones that move up a pair.

**Nothing about this is stored.** There is no nesting in the database, no new
field and no version change — `我先に` is an ordinary Set entry that happens to
be a piece of another one, and the nesting exists only for as long as the two
words line up. Move the outer Set's delimiter and the piece is no longer `我先に`,
so the caption goes back to drawing two plain pieces and no entry had to be
rewritten. The Manager has two filters for finding Sets on either side of that
line; see `manager.MD`.

**A Set can replace a subset, but never edit its parts.** The Set around it
owns one slot, and the override in that slot means *this group reads as one word
here*: the subset stops nesting and is drawn as a single span in the override's
accent, still inside its own brackets, carrying the marks that record any
replaced piece — one under each piece in the pitch it brought with it, and
beneath that a row for every reading a Set had already overwritten, down to the
pitch that piece has standing alone. Marks one Set handed out run as a single
line across the pieces it covers; the readings under them break apart, which is
what says they are no longer one word's worth.
So an overridden `軍人` reads Atamadaka, marked Heiban under `軍` and under
`人`. Its pieces are not drawn, so nothing outside can
reach in and rewrite them — which is the rule this started from, kept. What is
gained is the case that rule could not express: a **compound word**, where two
words joined take an accent neither of them has. `傷痍` (Heiban) beside the Set
`軍人` (Heiban + Heiban) reads Atamadaka as `傷痍軍人`, and now says so, while
`軍人` on its own is untouched and still nests everywhere else.

To change the subset itself rather than how one Set draws it, click into it: the
piece you click is a piece *of it*, because `emitSetPiece` stamped it with the
subset as its parent. **Selecting the whole subset targets the Set around it**,
which is the same rule as everywhere else — selecting a piece of a Set gives you
an override on that Set, and a subset is a piece. Its pieces carry
`data-owner-chain` naming the slot, since the group itself is not one element to
read it from; `PitchUI.ownerSlotFor` is what reads it. Del on the slot clears
the override and the group nests again.

**This holds at every level, not just the innermost.** In `{[(指 名)手配]者}`,
selecting `[(指 名)手配]` targets slot 0 of `指名手配者`, and selecting `(指 名)`
targets slot 0 of `指名手配`. The group's first piece, `指`, belongs to `指名`
and not to `指名手配`, so a single owner slot on that piece names only the
innermost group. That was once the whole record, and selecting the middle group
found no slot. The popup then fell back to the word `指名手配` itself, and
saving an accent overwrote that Set entry with a plain word instead of adding an
override in `{}`. Its pieces' underlines disappeared, because it was no longer a
Set. `data-owner-chain` therefore lists every enclosing slot, nearest first:
`[["指名手配",0],["指名手配者",0]]` on `指`.

The override in that slot is cleared when the subset is made through the popup,
where the Set being edited is known (`PitchStorage.saveSet`) — a slot that was
overridden as a plain word should not silently keep that accent once the word
becomes a group. One made in the Manager, where nothing names the Set around it,
may leave an old override behind, which now flattens the new subset rather than
being ignored.

**The inner brackets are ordinary `.set-bracket` spans**, differing from the
outer pair only in the glyph `SET_BRACKETS` hands them. That is the whole of the
styling: every rule in `styles.css` that spaces a Set — the brace drawn from
`data-bracket` so no text node reaches Yomitan, the flush margins on the word
and the symbol marks either side of a bracket, the color shared with untagged
text — is written against the class and picks the inner pair up unchanged. So a
subset's brackets sit flush against their neighbours exactly as the outer pair
do, and a subset's own symbol marks fall outside its brackets exactly as a Set's
do, describing the group rather than any one piece. Nothing in the sheet had to
learn about nesting.

**A Set's marks are drawn as tight as its brackets**, which took rules of their
own. A mark spaces itself from whatever stands beyond it, and the word beside it
spaces itself in turn — right for a mark belonging to one word, wrong here,
where the mark belongs to the group and sits at the seam that is meant to read
as tight. Both halves had to give: `symbol-mark[data-set-word]` takes no gap of
its own, and the word, drop indicator or mark on either side of it gives up its
adjacent margin, the way each already does beside a brace. `data-set-word` is
what makes this addressable in CSS at all — the scanner puts it only on marks it
hangs off a Set, so the rules cannot reach a mark that belongs to a single
word.

**The pieces keep their spacing.** Nothing in the sheet reaches inside the
container to change how they sit: a piece is spaced from the piece beside it by
the same 2px every colored word carries, from the rules at the top of the sheet.
The container groups them structurally, and the gaps go on saying that each one
is still its own entry with its own accent, note and click target.

The two seams that *did* need writing are at the container's edges rather than
inside it. The word before the opening brace and the one after the closing brace
stopped being the brace's siblings when the container went in — they are the
container's now — so the rules that keep a Set flush against the text around it
are repeated against `.set-group`. Everything else about the braces still
matches from inside, where the pieces and the braces are siblings as before.

**Depth stops at two.** `SET_NEST_DEPTH` is the rule, and three separate things
enforce it, each answering a different question:

- **What is drawn** — `subsetAt` refuses a third level. A Set that would land
  there is drawn as an ordinary piece, in the `pitch-x` color
  `getClassForAccent` gives an accent it has no color for. So a database holding
  a deeper chain is never an error; it just stops nesting.
- **What can be reached** — the Set button is hidden on a piece already at the
  deepest level, read from its `data-set-depth`. There is nothing to explain
  here: the operation is not offered because it could not be a Set at that
  level.
- **What is created** — `nestingRefused`, which is the case the button cannot
  cover. Splitting a piece is offered wherever the level allows it, but the Set
  it *makes* may hold Sets of its own, and those may hold more. So the depth is
  measured downwards through the split about to be saved and added to the level
  it would sit at; over the limit, the Set is not created and the user is told
  why. This is the one refusal worth a message, because what is wrong is not
  where the user clicked but what the words they picked already contain.

The same check guards every way the Manager writes a split — creating a Set,
turning an entry into one, and moving a boundary on one that already exists,
which can pull a chain of Sets into a word just as surely; see `applySplit` in
`manager.MD`. So the limit holds at every point either page can be asked to
change a split.

What still is not stored is the nesting itself. A database can carry a chain
deeper than anything these checks would let you make — imported, or left behind
by a word edited elsewhere — and that is not an error state to be repaired:
`subsetAt` simply stops drawing at the limit.

---

- `injectLine(line, groupText)` — Writes one line's rebuilt spans
  back into the page.
- Every asbplayer caption (whenever `usesClones` is set) is rendered into an
  absolutely positioned clone: the original text is made transparent and
  unselectable, and the clone carries the color and selection instead.
  asbplayer's transcript table is the exception and is written into directly,
  as are animebook and the preview, with the parsed text and group text cached
  on the dataset so the next pass can skip it.

  **An inline original is turned into `inline-block`.** asbplayer's extension
  puts each track's text in a plain inline `<span>` inside
  `.asbplayer-subtitles`, and the lines of a multi-line caption are newlines
  inside that span. The containing block of an absolutely positioned child of a
  multi-line inline box is built from its first and last line fragments, so
  `top: 0` / `height: 100%` / `left: 50%` would not cover the text. As an
  `inline-block` the span is one rectangle that holds all its lines, and the
  clone lines up with it. asbplayer's own site already uses an `inline-block`
  `span.asbplayer-subtitles`, so there nothing changes.

  **The clone takes its `white-space` from the element it covers**, rather than
  choosing one. It is a copy of a line still sitting underneath it, so anything
  it decides for itself is a way for the two to disagree. It used to force
  `nowrap`, which threw away the line breaks `buildContext` goes to some
  trouble to preserve: a caption carrying a newline was drawn as one long line
  running out of its container while the transparent original behind it
  occupied two.

  **Its width is `max-content`, centred**, and that is the one place the clone
  deliberately does not match the original. The two do not hold the same thing:
  every colored span carries `margin: 0 2px`, and a word may be flanked by
  symbol marks and a drop indicator, none of which the original's own layout
  ever had to make room for. Given exactly the original's width the clone runs
  out of room early and soft-wraps mid-phrase, breaking a two-line caption into
  four.

  `max-content` is the width the content needs when only the **forced** breaks
  are taken, so the newlines still land exactly where the player put them while
  no soft wrap is ever reached. It is measured from what is actually rendered,
  marks and margins included, which is why nothing here has to know how wide a
  decoration is. Centring is `left: 50%` with `translateX(-50%)`, so the box
  grows symmetrically about the point the original is centred on and the text
  stays over the line it replaces.

  Two consequences of not being bound by the original's width. A caption whose
  own line is genuinely wider than its container will overflow rather than
  wrap — `max-width: 100vw` is there so that it stops at the edge of the window
  instead of running on — and in that case the clone may also use fewer lines
  than the original, leaving its text sitting high in the taller background.
  Both need a subtitle line too long for the player's own box, which is rare;
  the alternative is the spurious wrapping above, which is not.

---

- `buildContext(lines)` — Turns a caption's lines into the single string the
  database is matched against, plus everything needed to draw the answer back
  over those same lines.
- A line break is not a character the database knows, so breaks are dropped
  from the match string and remembered as the exact text removed, to be put
  back where it was. Put back as the original characters rather than as a `<br>`, so a
  caption that renders its own newlines looks exactly as it did — which relies
  on whatever is drawing them keeping the `white-space` that made them visible;
  see `injectLine`. Returns `matchText` plus:
  - `append(lineIdx, node)` — add a node to one line's fragment, or to the
    innermost group open over that line.
  - `lineOf(k)` — which line a match-string position came from.
  - `lineEnd[k]` — where the line holding position `k` ends in the match
    string: at the next break inside a line, or where the next line of the
    group starts. `renderGroup` never lets a match reach past it, so no word is
    matched across a line break.
  - `flushBreak(pending)` — put a held-back break back into the text.
  - `piecesOf(start, end)` — the runs a range falls into, one per line it
    covers, cut again at any break inside it. Each run becomes its own span,
    which is what lets a word survive being split.
  - `breakAfter(k, line)` — whether a break falls right after a position.
  - `openGroup(className)` / `closeGroup()` — start and end a container that
    everything appended in between goes inside. Used by `emitSet`.

  **Groups are a stack, and each level is one container per line.** The stack is
  what makes a subset nest inside the Set around it without either one having to
  know it is happening: `append` walks the open groups outermost first and puts
  each level's container inside the one above it, creating them the first time
  that line is written to. And a level is per line because a Set can straddle a
  break — one element cannot hold text on both sides of one, so a straddling Set
  becomes one container on each side. Lines a group never reaches get no
  container at all.

---

- `emitSpan(ctx, start, end, className, decorate)` — Draws one stretch of the
  caption, as several spans if the player broke the line inside it.
- A split word is still one database entry, so every piece carries the whole
  word on `data-word` and the pieces share a `data-piece-uid` — that is what
  the popup selects, saves and deletes by, in place of span text it can no
  longer trust. A word fitting on one line carries neither. `decorate` runs per
  piece and is told whether it is the first, which is where the parts that must
  not repeat — the note dot chiefly — hang off.

---

- `emitPlain(ctx, start, end)` — Draws text you have not tagged.
- One span per character, so a click resolves to exactly the character under
  it.

---

- `getClassForAccent(val)` — Picks the CSS class that colors a word.
- `null` is the explicit "No Downstep" accent; `undefined` means the word is
  not in the database at all and renders as `no-pitch`.

---

- `buildSymbolMarks(src, role, drawn)` — Builds the marks for every symbol a
  word carries on one side of it.
- Filters `attachedSymbols(src, storage.symbols)` by role and maps through `buildSymbolMark`.
  Returns an empty array when the flank holds none, so callers can spread it
  unconditionally.
- `drawn` is `{ word, entry }`, the word and the entry it is drawn from, or
  `null`. When that entry is an Inflective one drawn with the purple chip
  (`hasInflectiveChip`), every mark also takes `inflective-mark`, and
  `styles.css` gives its glyph the same `--ab-inflective-bg` background. A mark
  otherwise gets the white chip every word has, which next to a purple word
  made the mark look as if it belonged to the word beside it.
  - `src` and `drawn.entry` are the same entry for a word on its own. For a
    piece of a Set they can differ: the symbols are always the piece's own
    entry's, while `drawn.entry` is the override when one is active, since the
    override is what decides the color the piece is drawn in.
  - A Set's own marks and a subset's pass no `drawn`. They carry
    `data-set-word`, describe the group and have no chip at all.
  - The layout is only worked out when the flank has a mark, so a word with no
    symbols costs nothing extra.

---

- `hasInflectiveChip(word, entry)` — Is this word drawn with the purple chip?
- True for an Inflective entry whose tone is Heiban or Atamadaka, the two
  `inflectiveClasses` gives `inflective-chip` to. A Kifuku-tone word has the
  white chip, so its marks need nothing.

---

- `buildSymbolMark(sym, held, idx)` — Builds one mark.
- Carries no text node, so Yomitan's text walker cannot see it: the glyph is
  drawn by CSS from `data-bracket`, and a numeric symbol's number from
  `data-mora`, raised or lowered as its definition asks. Returns `null` for a
  numeric symbol with no number yet. The description is assigned as the `title`
  property, so nothing the user typed needs escaping. This and the note
  `applyNote` sets are the only hover texts drawn into a caption, and the only
  kind the extension keeps anywhere: the user's own words about a word or a
  symbol. Controls carry none. `idx` names this mark
  among the word's own, since a numeric symbol can be carried more than once.

  **A mark never makes its line taller.** `styles.css` gives `.symbol-mark`
  `line-height: 0`, which its `::before` / `::after` glyphs inherit. A
  symbol's glyph is whatever the user typed, often a character the caption font
  lacks, such as `𝅊` / `𝅋` (musical symbols). The browser draws it from a
  fallback font whose ascent and descent can be far larger than the caption
  font's: at 36px such a glyph stretched a 42px line to 64px.
  - **On animebook** the lines holding a mark were spaced further apart than
    the lines without one.
  - **In an asbplayer `.pitch-clone`** the clone is sized to the transparent
    original, which holds only the player's text and no marks. The taller line
    did not fit, and every word in the caption was pushed down about half the
    font size. It looked tied to noted entries only because a noted entry
    carried a mark.

  With a zero line height the glyph still draws at its normal size and
  position, and its width and click target are unchanged. It just no longer
  adds height to the line.

---

- `shared(word, entry)` — `sharedView` over this page's database. Every
  `buildSymbolMarks`, `applyNote` and `buildBracket` call, and every `noted`
  argument, is given this view rather than the entry, so a conjugation is
  drawn with its base's note and marks. The entry itself still decides the
  pitch.

---

- `applyNote(span, entry, dot)` — Marks a span as carrying its word's note: a
  dot above it, and the note as the hover text.
- The text is assigned as a property rather than built into markup, and the dot
  is a pseudo-element, so nothing here adds a text node for Yomitan to walk
  into. `dot` is false for the span that carries only the tooltip — a Set's
  opening brace, which shares the note with the closing one but must not repeat
  its mark.

---

- `markKey(val)` — Which color a mark under an overridden piece is drawn in, as
  the single letter the row classes are named by (`markColorClass` in
  `constants.js` builds the name from it).
- Read off `getClassForAccent`, not from a table of its own, so a mark can never
  disagree with the accent it stands for. Both readings that have no pitch —
  a word the database has nothing for, and one saved as `Unknown`, which share
  the `no-pitch` class — come back as `u` and are drawn in the unregistered
  color, so a mark saying "something was replaced here" is never simply absent.

---

- `countLine(ctx, matches)` — Records that this caption was watched: the
  sentence each word stands in as an example of it, and one appearance for
  each sentence that was new to the word.
- `matches` is **the top-level matches only** — the words the caption actually
  resolved to. A Set is one of them and contributes its own text; the pieces it
  is drawn from contribute nothing, and are neither counted nor given the line.
  What happens inside a Set belongs to the Set: これ inside {これ ほど} is on
  screen because the Set is, so the line is neither a sighting of these nor an
  example of it. A piece that also appears outside a Set in the same caption is
  a top-level match in its own right and is recorded normally.

  This falls out of what is handed over — `validMatches`, the surviving matches
  of step C — rather than needing a test of its own. A Set's pieces are
  produced later, in the branch that draws the Set, and are never among them.

  The matches come with their positions, not just their text, because each
  word's example is cut around the place it stands (`sentenceSource` below, and
  `recordSentences` in `pitch-storage.js`).

  **`countingEnabled` is the switch on all of it.** True on a page the extension
  scanned into, and turned off by the Live Preview page, where text is typed
  rather than met: an entry made there is still written, but nothing is counted,
  stamped as seen or kept as an example unless the user presses *Update entry
  sentences*, which turns it on for a single redraw. The flag
  sits here, on the one method the three go through, rather than at each of them.

  **The count follows the examples.** `recordSentences` hands back, as `added`,
  the words whose example list actually gained a sentence, and those — only
  those — are the words counted. So a word is counted exactly once per distinct
  sentence it is met in: replaying the same line, or a player re-creating its
  subtitle nodes as it constantly does, adds nothing to anybody's list and
  therefore counts for nobody. A caption holding a word in two sentences names
  it twice in `added`, and it is counted twice.

  **`sentenceTally` is for a caller that wants to know what a scan changed.**
  `null` on a page. When it holds a `Set`, every word in `changed` — the words
  whose list is different afterwards, counted or not — is added to it. The Live
  Preview puts one there for the length of a single redraw, to say on its
  button how many entries were updated.

  The word's own example list is what remembers, which is why there is no
  separate set of already-counted lines to keep. That memory is also durable
  and per word, rather than a bounded per-session list: a line counted
  yesterday is still not counted today. Its one limit is `SENTENCE_HISTORY` —
  a word remembers five sentences, so a line that rotated out and is met again
  is new to it once more, and counts again.

  This also settles the case that used to need explaining: a word tagged from a
  caption already on screen is new to the database, and the redraw after the
  save gives it both the sentence it was tagged from and its first count.

---

- `sentenceSource(ctx, matches)` — The caption as the text examples are cut
  from, and where each match sits in it.
- `ctx.matchText` cannot be used as it is. It has the line breaks taken out so
  that a word can be matched across one, which glues the end of each line to
  the start of the next: 行くよ over うん reads 行くようん. This puts
  `this.sentenceBreak` back at every break — the ones inside a line
  (`ctx.breaks`) and the ones between two lines of the group (`ctx.lineOf`
  changing) — and returns `{ text, spans }`, with one
  `{ word, start, end }` per match, moved to its place in the new text.

  **`sentenceBreak` is `SENTENCE_JOIN`, one space, on a page.** A caption wraps
  mid-sentence, so its lines are one sentence and only need keeping apart:
  行くよ うん. No space is written where the text already has whitespace on
  either side of the break. The Live Preview sets it to `SENTENCE_BREAK`
  instead, which `sentenceExcerpt` reads as the end of a sentence: there a line
  is pasted text, a paragraph or a line of dialogue of its own.

  **A break inside a match is left out**, in both modes. A word matched across
  a line break stays whole in its own example, and the span handed on always
  holds exactly the word.

  Built only when counting is on, since nothing else reads it.

---

- `renderedText(p)` — The text this caption was last drawn from.
- Read from the clone for every asbplayer caption drawn into one, from
  `dataset.parsedText` everywhere else.

---

- `renderedGroupText(p)` — The whole caption this line was last drawn as part
  of.
- What the caption was matched from, so it is also what decides whether that
  line is still drawn correctly.

---

- `resetCaption(p)` — Puts a caption back to plain text so the next scan
  re-parses it.
- Removes the inline styles the clone path set (`color`, `text-shadow`,
  `position`, `display`), then either drops the clone or restores the cached
  text and clears the dataset.

---

- `refresh(changedWords)` — Redraws the captions a database change could have
  altered, and leaves the rest alone.
- A caption holding none of the changed words is already correct — editing one
  word used to re-parse every line on the page, transcript sidebars included.
  Past `TARGETED_REFRESH_LIMIT` changed words the containment test costs more
  than it saves, and a change that large touches most lines anyway, so it
  widens to a full redraw. Tested and reset a caption at a time rather than a
  line at a time, since a caption's lines are drawn together.
- Ends by discarding the observer's pending records (`takeRecords`). They are
  this redraw's own mutations, and the observer would otherwise treat them as
  the subtitles changing and close the popup. A refresh arrives whenever
  storage changes, for example when Generate finishes after the user has
  already opened the popup on another word. The clones it removes are removed
  by `resetCaption` itself, so the observer's clone cleanup loses nothing.

---

- `textHoldsAny(text, words)` — Does this caption contain any of the changed
  words?
- Plain substring tests; the set is normally a single word.

---

## `pitch-ui.js`

- `class PitchUI` — The row of buttons that appears when you select a word in a
  subtitle. Everything you can do to an entry without leaving the video: set
  its accent, split it into a Set, attach a symbol, write a note, delete it.
- A single popup element reused for every word, driven through stages: the main
  buttons, the mora picker, the Set pickers, and the three symbol stages. A
  stage is a set of `*Active` flags plus a rebuild of the button row.

---

- `constructor(storage)` — Sets up every piece of state the stages read, then
  builds the popup and binds the page.
- The state falls into groups: what the popup points at (`currentSelection`,
  `currentParentSet`, `currentSetIdx`, `currentSetNested`), which stage is
  open, and where the pointer is.

---

- `MAIN_BUTTONS_HTML` — The main stage's button row, written once.
- `buildUI` and `restoreMainButtons` both draw from it, so the two can never
  drift apart. Each numbered button's label is its key, and the key stays the
  same whatever the button shows:

  | Key | Button |
  |---|---|
  | 0 | Heiban |
  | 1 | Atamadaka |
  | 2 | Nakadaka (opens the mora picker) |
  | 3 | Odaka |
  | 4 | Inflective (opens the Inflective popup) |
  | 5 | No Downstep |
  | 6 | Unknown |
  | 7 | Set (labelled `{7}`) |
  | 8 | Conjugated Sets (labelled `{8}`, shown only for a Set ending in a conjugated verb) |
  | S | Symbols (labelled `Sym`) |
  | N | Note (labelled `Note`) |
  | Delete | Delete (labelled `Del`) |
  | J, K, L | The colored buttons, in order (`letterAction`) |
  | Esc | Close |

  9 is not used. Backspace no longer deletes: it sits where a stray press is
  easy, and D was not taken either, being next to S. The letter keys are
  ignored with Ctrl, Alt or Meta held, so Ctrl+S and Ctrl+L stay the
  browser's, and are taken over only when they have a button to press:
  J, K or L with no button for it is left to the page, where a player may use
  it (YouTube seeks with J and L).

  Inflective comes after the four noun accents, so each of those keeps the key that
  matches its `data-val` (Odaka is 3). The Inflective button has no `data-val`,
  because it opens a popup rather than saving, so `restoreMainButtons` never
  hides it as "the accent already in use": on an Inflective word it is how the word
  is edited. On an Inflective word it is labelled with the word itself rather than
  4, and on a conjugation it is followed by a button for each form it was
  generated from (`labelInflectiveButton`). Those colored buttons take J, K and
  L in the order they are drawn, so for 食べさせといた J edits 食べさせといた, K
  食べさせとく and L 食べる. 4 always edits the selected word, as J does.

---

- `letterAction(letter)` / `labelledButtons()` — The main row's letter keys.
  S opens the symbols when the Sym button is showing, N the note. J, K and L
  press the first, second and third button with colored text
  (`btn-inflective-label`: the labelled Inflective button, then each base form
  button, or a locked Set's button), in the order they are drawn
  (`LABELLED_BUTTON_KEYS`). `null` when the key has nothing to do, and the key
  handler then leaves the key alone.

---

- `buildUI()` — Draws the button row into the page.
- Removes any stale popup left by a previous injection, then builds the main
  stage's buttons and caches references to the ones whose visibility changes.

---

- `attachListeners()` — Wires up every way the popup can be opened, driven and
  closed.
- The largest method in the file. It binds:
  - **mousedown** — an outside click closes the popup from the main row, and
    from any other stage goes back one menu instead, exactly as the stage's
    Esc button does (`stepBack`). That press is cancelled, so the page keeps the selection
    and focus it had, and `pointerSteppedBack` makes its mouseup skip the
    selection check, which would otherwise rebuild the main row over the
    stage just stepped back to. It also drops the
    selection inside a subtitle so that pressing on an existing selection
    starts a fresh drag rather than a text drag-and-drop. Does nothing while
    the note editor, the Inflective popup or the skipped-forms popup is open
    (`editorOpen`): a click there, or on their backdrop to close them, is
    meant for them, and the popup stays open underneath.
  - **dragstart** — cancels a text drag inside a subtitle as a backstop for the
    same problem.
  - **click on a word span** — selects the whole word; clicking the word that
    is already selected resets instead. A surviving (non-collapsed) selection
    means the user dragged out a partial selection, which is left alone.
  - **click on a Set bracket** — selects the whole Set.
  - **click on a mark or drop indicator** — reopens that mark's own picker,
    identified by symbol id *and* index, so a word carrying the same numeric
    symbol twice edits the one that was clicked. The drop number after an Inflective
    word opens the Inflective popup instead of the mora picker. The Set the
    span sits in goes through `enterSetContext`, as a selection's does.
  - **mousemove** — tracks the pointer, so a Yomitan scan key can be told apart
    from an ordinary shortcut.
  - **keydown on the scan modifier** — drops the selection so Yomitan's own
    selection takes over, but only while the pointer is over a subtitle, since
    Ctrl and Shift double as ordinary shortcuts.
  - **mouseup / selectionchange** — queue the one selection check.
  - **clicks inside the popup** — dispatched to the open stage.
  - **keydown on window, capture phase** — the number-key shortcuts, per stage,
    registered before Yomitan or the player page can stop propagation. Esc is
    handled first, before any stage: it closes the popup outright, from a
    sub-menu as from the main row. Every
    handler steps aside while the note editor or the Inflective popup is open, and
    while the key is being typed into a field (`typingTarget`). The popup's
    own fields are covered twice over: it is a modal, and its inputs are fields.

  **The shortcuts are digits, so anywhere text can be typed they have to give
  way.** The popup can be open while the caret is somewhere else entirely — the
  Live Preview's own textarea and font-size box are the case that made this
  necessary, since both sit on the same page as the captions they draw — and a
  `2` there was being swallowed by the capture-phase handler and saved as
  Nakadaka instead of being typed. `typingTarget` answers for any `input`,
  `textarea`, `select` or `contenteditable` rather than for those two fields by
  id: the popup has no field of its own for the shortcuts to be needed in, so
  there is nothing that wants the old behaviour, and a site's own search box
  over a video is the same mistake waiting to happen.

---

- `setupSettingsListener()` — Picks up a new Y Offset from the popup.
- Updates `VERTICAL_OFFSET` on a `verticalOffset` change.

---

- `triggerSave(val, mora)` — Saves the accent you clicked and closes.
- Calls `saveCurrent` then `close()`.

---

- `saveCurrent(val, mora)` — Writes the current target without touching
  the popup.
- Outside a Set, a plain `saveWord`. Inside one, an override only makes sense
  on top of an entry that already exists, so a piece the database knows gets
  `saveSetOverride` and one it does not gets `saveWordInSet`, which makes it a
  real word and leaves the slot on "No override". `editInflective` makes the
  same choice for the Inflective button.

---

- `triggerSymbolSave(id, mora)` — Attaches a symbol to the current word and
  closes.
- The symbol belongs to the word itself, so it is written to the word's own
  entry even inside a Set — no override is created.

---

- `triggerSymbolRemove(id, idx)` — Takes one mark off the current word and
  closes.
- `idx` names which, since the word may carry several of the same numeric
  symbol.

---

- `firstSymbolIdx(id)` — Finds where the word's first mark of a symbol sits.
- The way into the edit stage from the picker, which names a symbol rather than
  a mark — and only reaches it for a symbol the word carries exactly once.

---

- `symbolsForRole(role)` — The symbols that attach to one end of a word.
- What the symbol stage draws buttons for, and what its number keys index into.

---

- `chooseSymbol(id)` — One route in for a symbol picked by button or by key, so
  the two cannot disagree.
- A symbol already on the word that cannot be carried twice goes to the edit
  stage instead of being attached again. A numeric symbol goes to the number
  picker; anything else saves immediately.

---

- `editWordNote()` — Opens the editor for this word's own note.
- Unlike a symbol's description, this belongs to this word alone. Inside a Set
  it lands on the sub-word's own entry rather than the override — the same rule
  symbols follow, since the override describes how this Set draws the word, not
  what the word is. The popup stays open under the editor, on the same word,
  and is still there when the editor closes, however it closes.

---

- `editInflective()` — Opens the Inflective popup for the selection, with its
  place in a Set (`openInflectiveEditor`).
- On a whole locked Set it opens the Set the family was generated from instead
  (`lockedSetRoot`), as a base form (`asBase`) with `options.setEntry`, so the
  panel offers only deleting that Set's conjugated Sets or the Set with all of
  them. The Inflective button and key 4 both come here.

---

- `editConjugationBase(base)` — Opens the Inflective popup for `base`, one of
  the forms the selected conjugation was generated from (a base form button,
  `data-conj-base`).
- `base` has to be on the selection's `conjugationChain`, so a button left over
  from a word that changed under the popup does nothing.
- The base form is a word of its own, so it is edited outside any Set even when
  the conjugation was selected as a piece of one: it is saved with
  `saveInflective`, and Generate and the compound downsteps are offered as when
  the base form itself is selected.
- It is opened as a base form (`asBase`), so the popup offers **Delete *n*
  conjugations** and **Delete entry** instead of the noun buttons, even when the
  form is itself a conjugation:

  | Button on the popup for 食べさせといた | Inflective popup shows |
  |---|---|
  | たべさせといた (`editInflective`) | Set Heiban noun, Set Odaka noun |
  | 食べさせとく | Delete 83 conjugations, Delete entry |
  | 食べる | Delete 1335 conjugations, Delete entry |

---

- `conjugationChain(entry)` — The forms a conjugation was generated from,
  nearest first: its `conjugationOf`, then that word's `conjugationOf`, and so
  on up to the dictionary form. For 食べさせといた that is 食べさせとく, then
  食べる, since a 〜とく form is generated from its head (食べさせとく), and the
  head from the verb. Stops at a word with no `conjugationOf`, a word not in the
  database (which is still listed), or a word already seen. When it stopped
  short of the entry's `conjugationBase` (the head is switched OFF, so the view
  has no entry for it), the base is added last.

---

- `openInflectiveEditor(word, setWord, setIdx, asBase)` — Opens the Inflective
  popup for `word`, a piece of `setWord` at `setIdx` or, with both `null`,
  outside a Set. A piece of a locked Set always arrives with both `null`
  (`enterSetContext`), so it is edited and saved as the word itself: term
  unlocked, `saveInflective`, and Generate and the noun buttons as for any
  word.
- `asBase` is set by `editConjugationBase`. The popup then gets
  `options.baseForm` when the word is stored, and `options.conjugationCount`
  even when the word is itself a conjugation. A result carrying `deleteEntry`
  is handed to `deleteEntry`.
- Hands the popup what the word is drawn from (`currentEntry`) when that is
  Inflective, so it opens on that mode, reading and drop. For any other word, or
  a new one, it opens fresh. Like `editWordNote`, the overlay stays open under
  the popup. Its buttons are rebuilt by the refresh a save sets off
  (`keepOpenThrough`), so they show the saved state when the popup closes.
- Where the result is saved follows the rule `saveCurrent` applies to the other
  accents:
  - **Outside a Set**, `PitchStorage.saveInflective`, under whatever the Term
    field says when the popup closes.
  - **A piece of a Set that has an entry of its own**, saved with the piece's
    own spelling, `saveSetInflectiveOverride`: a rule on the Set, and the
    piece's own entry is left as it was. The popup opens without the Generate
    section. **Set Heiban noun** and **Set Odaka noun** are the exception:
    they never make a rule. When the buttons were on offer (`result.nounTail`)
    and the noun choice differs from the piece's own entry, it is written
    there (`saveNounTail`); with the buttons hidden the own entry's flag is
    left as it was, and the Set rule is written
    only if the drop, mode or reading was also changed from what the piece
    was drawn with (`inflectivePitchChanged`), without the noun flag. Toggling
    only a noun button on a piece with no rule leaves the Set without one.
  - **A piece of a Set with no entry**, saved with the piece's own spelling,
    `saveInflectiveInSet`: it becomes a database word, and the slot is left on
    "No override".
  - **A piece of a Set saved under another spelling**: the term field is not
    locked, and a term that is not the piece is saved as an ordinary word,
    `saveInflective`, the same as outside a Set. The Set is left as it was.
    This is how a word that is not in the Set is made Inflective and
    conjugated from one of its pieces: 食べる from the piece 食べた of
    食べた・時, whose generated 食べた then draws the piece.
- When the popup closed through Generate, `generateConjugations(result)` runs
  after the save. Generate is not offered for an override, only once another
  spelling is typed.
- `options.conjugatedTerms` is `conjugatedExactTerms()`: the spellings in the
  `exact` lists that already have conjugations
  (`PitchStorage.conjugationCount`). Each spelling is its own entry, so
  conjugating ある leaves 有る and 在る free. It is `[]` for the last piece of a
  Set that is exactly one of them
  (`isLastSetPiece`, `conjugatorExactTypes`), so a Set such as 持って・くる can
  still have its piece made Inflective and conjugated while 来る already is.
  Once the piece has an entry of its own it is edited as an override, which
  shows no type buttons.
- `options.conjugationCount` is the number of words generated from a base
  form: the word has an entry of its own, the result is not going to be a Set
  override, and either the popup is opened from a base form button (`asBase`)
  or the entry is Inflective and not a conjugation. A form opened from a base
  form button is counted whatever its accent, since **Delete entry** takes its
  conjugations along either way and the question has to say so. The count is
  `PitchStorage.conjugationCount`, the same records and Sets
  `deleteConjugations` and `deleteWord` remove, so the button, the question and
  the notification give one number.
  Any other word gets 0. A result carrying
  `deleteConjugations` is handed to `deleteConjugations` and the word is not
  saved.
- `options.compound` is passed for a verb the compound downsteps apply to: the
  word has an entry of its own that is Inflective, in Heiban mode, and not a
  conjugation, and the result is not going to be a Set override. Any other
  word gets `null` and no button.
- A result carrying `compound` is handed to `applyCompoundDownsteps` and
  nothing else is done with it. In particular the word is not saved, so a verb
  looked at in Kifuku mode to generate its downsteps is still Heiban.
- The click on an Inflective word's drop number comes here directly, without
  the popup's main menu. That path sets the Set and the piece index from the
  span before calling, so a drop number inside a Set edits that Set's override
  and not the word.

---

- `generateSetConjugations()` — The {8} button and key 8. Closes the popup,
  asks `conjugatorSetConjugations` (`conjugator/engine.js`) for the conjugated
  Sets of the selected Set, and asks to confirm with how many will be
  generated (`generateSetConjugationsQuestion`: "Generate 312 conjugated Sets
  for "バカにする"?"). Cancel stores nothing. When there are none to generate,
  it does not ask. It stores them with `saveConjugations`. Then
  `conjugationToast` says how many, naming the base-form Set (`root`) even
  when {8} was pressed on a conjugation ("312 conjugated Sets generated for
  バカにする"), and `conjugationReport` lists what was skipped.
- {8} is drawn in the Kifuku color by `.btn-set-conj` (`style-manager.js`),
  the same rule that colors the Inflective button.

---

- `applyCompoundDownsteps(result)` — Writes or removes a verb's compound
  downsteps, as the Inflective popup asked.
- `remove` calls `PitchStorage.removeCompoundDownsteps`. `add` asks
  `conjugatorCompoundDownsteps` (`conjugator/engine.js`) for the number of
  every form and stores them with `setCompoundDownsteps`. Either way
  `conjugationToast` says how many words were touched.
- A conjugation the Kifuku table has no form for is left without a mark. When
  there are any, `conjugationReport` lists them with the reason
  `No Kifuku form`.

---

- `deleteConjugations(base)` — **Delete *n* conjugations** in the Inflective popup,
  after the popup has asked and been answered OK. Removes every form generated
  from `base` with `PitchStorage.deleteConjugations`. No message follows.
- The question is a `confirm`, as the Manager's Delete is, asked by the popup
  before it closes (`InflectiveEditor.generate`) so that Cancel can leave it
  open. The forms can be generated again, but what was attached to them (notes,
  symbols, counts, sentences) goes with them, and a single click would take
  hundreds of words. A base form whose conjugations are already gone (deleted
  from another tab while the popup was open) is left alone.

---

- `confirmWordDelete(word, count)` — Asks before Del removes a word that has
  `count` conjugations (`deleteEntryQuestion`), since `deleteWord` takes every
  one of them along. `true` without asking when `count` is 0.

---

- `deleteEntry(word)` — **Delete entry** in the Inflective popup, after the
  popup has asked (`InflectiveEditor.deleteEntry`) and been answered OK.
  Deletes the word with its conjugations (`PitchStorage.deleteWord`). No
  message follows.

---

- `generateConjugations(result)` — Waits for the switches to have loaded
  (`togglesLoaded`), generates with `plannedConjugations`, and stores the
  records with `saveConjugationRecords`, which also marks the verb with
  `conjugates`. Then it opens `conjugationReport` when something was skipped
  or added OFF. It shows no message: the save is a single write to the verb's
  own key, and the Generate button already said how many it would make.
- The overlay's key handler ignores keys while that popup is open, as it does
  for the note and Inflective popups.

---

- `plannedConjugations(source, type)` — What Generate would do for `source`
  (`{ term, reading, mora, heiban }`) as `type`: `conjugatorGenerate` with the
  cached switches and the in-memory `words` and `conj`, plus `count`, the
  number of records it would create. The Inflective popup's
  `countConjugations` option is this, so the number on the **Generate *n*
  conjugations** button and what Generate then stores come from the same
  call.
- `conjugatorToggles` / `togglesLoaded` — The Conjugator page's switches,
  read once when the popup is built and kept current by
  `setupSettingsListener` from `storage.onChanged`. Cached rather than read on
  each render, because the button's count is worked out on every keystroke
  in the popup.

---

- `editSymbolDescription(id)` — Opens the editor for what a symbol means.
- The description belongs to the definition, so this reaches every word
  carrying the symbol — which is the point of editing it from here rather than
  opening the Manager. The popup stays open, on the symbol's edit stage.

---

- `moraIsForSymbol()` — Is the number picker choosing a symbol's number rather
  than a word's drop position?
- Reads `moraPickerMode`.

---

- `lowestNumber()` — The smallest number the picker offers.
- `2` for a drop position and `0` for a symbol's number; see `showMoraPicker`.

---

- `showMoraPicker(symbolId)` — Replaces the buttons with a number picker.
- One method for two jobs, since the buttons, the "+" entry and Esc are shared.
  A drop position starts at 2: the first mora a pitch can drop after is the
  second, 0 and 1 being Heiban and Atamadaka. The 0 key is still swallowed
  there, so it never reaches the player, but does nothing. A symbol's number
  means whatever its definition means by it — the user's to decide — so it
  starts at 0.
  The button for the drop already stored is left out, the way the main stage
  leaves out the current accent.

---

- `leaveMoraPicker()` — Where Esc goes from the number picker.
- Attaching a symbol backs out one step to the list it was picked from, so a
  symbol chosen by mistake can be swapped without starting over. A drop
  position returns to the main buttons.

---

- `showSymbolRolePicker()` — First symbol stage: which end of the word the mark
  attaches to.
- Draws a button per `SYMBOL_ROLES` entry — `Before` for the prefix, `After`
  for the suffix — and clears every other stage's flags. The labels are the
  picker's own; the 前 / 後 glyphs in `SYMBOL_ROLES` are not used here.
- **No button in the popup has a tooltip**, on this stage or any other: the
  main menu, the mora and number pickers, the Set stages and every `Esc`. The
  one exception is a symbol's button, below.

---

- `showSymbolPicker(role)` — Second symbol stage: which symbol of that role.
- Nothing is hidden here for being "already chosen", unlike the accent stage: a
  symbol sits beside the accent rather than replacing it, and a word may carry
  as many as are defined. Ones already on the word are marked instead, and
  clicking one leads to the edit stage.
- A symbol's button takes the symbol's description as its `title`, and only
  that. A symbol with no description has no `title`, where it used to fall back
  to its name or to "Already on this word". The description is the user's own
  text and this is the one place to read it before the symbol is on a word.

---

- `showSymbolEditPicker(id, idx)` — Third symbol stage: what to do with a mark
  already on the word.
- Two buttons — describe the symbol, or remove this mark — behind a disabled
  label naming which symbol it is. The compound downstep gets only the second:
  it has no description to edit, since its definition is not stored, and
  `editSymbolDescription` ignores it for the same reason. The label carries the description as its
  `title` when there is one, like the picker's button; the two buttons carry
  none. Reached from the picker or by clicking the
  mark on the page. Keeps `symbolRole` in step so the Esc button returns to
  the right list.
- Keys: E describes, Delete removes the mark (not Backspace, as on the main
  row). The Esc button goes back to the list; the Esc key closes the popup.

---

- `existingSetWordCount()` — How many words the selection is already split into,
  or 0 when it is not a Set.
- A word holds at most one split, so this is the one count that is already
  spent: `delimiters.length + 1`.

---

- `maxSetWords()` — The most words the selection could split into: one per
  character, since every piece needs at least one character.

---

- `setWordChoices()` — The counts the picker offers: `MIN_SET_LENGTH` up to
  `maxSetWords()`, capped at `SET_WORD_BUTTON_LIMIT`, and including the count
  the Set is already in — unless that count has only one arrangement.
- A count above the character count could never be drawn, which is the cap. The
  count already stored is a different question: picking it again is how a Set is
  **rearranged** without changing how many parts it is in, so it belongs in the
  list wherever there is another arrangement to reach. Splitting n characters
  into k parts is choosing k-1 of the n-1 gaps between them, so there always is
  one unless every part is a single character — `[最高(司令官)]` is two parts and
  could be `[最(高司令官)]` instead, while `(特定)` is the only way two characters
  go together. So the test is `spent >= maxSetWords()`, and a Set of one
  character per part is the only one that loses its own count.

---

- `noSetOptions()` — Nothing left to offer: no count is on the list and the "+"
  button is not showing either.
- Read by `restoreMainButtons` to hide the Set button outright. Since a Set now
  keeps its own count wherever that count can be arranged another way, this is
  down to one case: a two-character Set, whose single count is also its only
  arrangement. The second half still matters — past `SET_WORD_BUTTON_LIMIT`
  characters the "+" is always there, so a long selection always has somewhere
  to go even if every button were spent.

---

- `showSetWordPicker()` — Asks how many words the selection should be split
  into.
- One button per `setWordChoices()` entry, then "+" for a selection longer than
  `SET_WORD_BUTTON_LIMIT` characters, then Esc. Unlike the mora picker's "+",
  which is always drawn because a reading's mora count is not bounded by what is
  on screen, this one appears only when the character count actually runs past
  the buttons.

  The number keys go through the same list, so a key for a count the picker is
  not offering does nothing rather than opening a stage that cannot be finished.

  The button for the count the Set is already in is offered like any other. It
  is the one button that does not change the shape of the Set, only where its
  boundaries fall.

---

- `showSetDelimiterPicker()` — Asks where each split falls.
- A button per character except the last; clicking one records the boundary and
  disables everything up to it, so boundaries can only be chosen forward. The
  Set is saved once the required number of boundaries is in, and the piece it
  came from — if it came from one — is handed to `saveSet` along with it, which
  is how a **subset** is made and how the override it replaces is cleared.
  Nothing is saved if `nestingRefused` turns it down; the popup goes back to its
  main buttons, so the word is still selected and another split can be tried.

  The Esc button here goes back one menu, to `showSetWordPicker`, not out to
  the main buttons: picking boundaries is the step where the count usually
  turns out wrong, and leaving the popup entirely would mean starting the Set
  over. An outside click does the same. The Esc key leaves the popup
  altogether.

---

- `setLevel()` — The nesting level the Set being made would sit at.
- One deeper than the piece it is being split out of, or 0 for a selection that
  is not inside a Set.

---

- `nestingRefused(delimiters)` — Would this Set nest too deep, and if so, say so.
- The level it would sit at plus the levels it would open up beneath it
  (`PitchStorage.nestingBelow`), against `SET_NEST_DEPTH`. Both halves are
  needed: splitting a piece one level down is refused by the button when the
  level itself is too deep, but a Set made anywhere can still hold a chain of
  Sets that reaches too far, and only counting downwards finds that.

---

- `clearModes()` — Leaves every stage: clears the six `*Active` flags, puts
  `moraPickerMode` back to `'accent'` and drops the pending symbol. Every stage
  that replaces the row calls it first and then raises its own flag, so two
  stages can never be open at once. The Set pickers only switch between their
  two flags, since they are only ever reached from each other or the main row.

---

- `emptyInner()` / `appendEscButton(inner)` — The start and the end of every
  rebuilt button row: the emptied `.ab-ui-inner`, and the `Esc` button
  (`#btn-close`) that closes the stage.

---

- `positionNear(rect)` — Shows the popup and places it beside a word.
- Above the word, or below it when the word sits in the top half of the window,
  `VERTICAL_OFFSET` away, left-aligned with it. The
  popup is shown before it is measured, since a hidden element has no height.

---

- `restoreMainButtons()` — Puts the main button row back and updates what it
  offers for this word.
- Rebuilds the row, then: hides Set for a selection too short to split, one
  already inside a subset, one with no count left to pick (`noSetOptions`), or
  a Set whose split is locked because it was used to generate conjugated Sets
  or is one of them (`PitchStorage.setSplitLocked`), so key 7 does nothing
  there either;
  shows {8} only for a whole Set (not a piece of one) that
  `conjugatorSetVerb` accepts, whether its last piece is the base form or a
  conjugation, and that has no conjugated Sets yet (`setSplitLocked`), so key 8
  does nothing anywhere else. Once {8} has run, the Set's conjugated Sets are
  managed from its Inflective button instead (`lockedSetRoot`), and deleting
  them there brings {8} back;
  hides the accent buttons 0–6 on a whole locked Set (`wholeSetLocked`), so it
  cannot be turned into another kind of entry, and labels the Inflective
  button there with the Set the family was generated from (`lockedSetRoot`,
  drawn by `labelSetButton`): いなくなって and いなくなる both show いなく・なる,
  colored as the caption colors it, next to Note, Sym, Del and Esc. When that Set is not found, the Inflective button is hidden too;
  hides the accent buttons 0–6 the same way on a word in a conjugation family
  (`accentLocked`), keeping its Inflective and base form buttons;
  hides 接 when no symbols are defined at all; shows Del only for a word the
  database knows, and labels it **OFF** on a conjugation
  (`conjugationSwitchable`); labels the Inflective button (`labelInflectiveButton`); and hides the
  button for the accent already in use, since
  re-picking it would save exactly what is stored. **Nakadaka (2) is the
  exception**: it stays on a Nakadaka word, and its key still works there,
  because it opens the mora picker, and moving where the drop falls is a change
  within the same accent. The picker then leaves out the drop already stored. A word that is already a Set
  keeps the button as long as the picker has a count to show — its own included,
  since picking that again is how boundaries are moved without changing how many
  there are — and loses it only when there is nothing to show, which is a
  two-character Set: one count, one arrangement, and the way out is another
  count or Del.

  A piece of a Set keeps the Set button, so splitting a piece into a subset is
  the same three clicks as splitting anything else. It loses the button only at
  the deepest level: `currentSetDepth`, read off the `data-set-depth` the
  renderer puts on every piece, is what tells the popup how far down the piece
  under it already sits.

---

- `accentLocked()` — Is the popup on a word in a conjugation family, edited
  as itself? The word is `PitchStorage.conjugationLocked` and not a slot of a
  Set, where the accent buttons write that Set's override and leave the word
  alone. Read by `restoreMainButtons` and by the key handler, which ignores 0
  to 3, 5 and 6 while it holds. 4 still opens the Inflective popup, frozen.

---

- `wholeSetLocked()` — Is the popup on a whole locked Set's own entry? The
  selection is a Set whose split is locked (`PitchStorage.setSplitLocked`),
  and it is not a slot of an outer Set. A locked Set selected as a slot of an
  outer Set is edited through the outer Set's override, which is that Set's
  rule to change. Read by `restoreMainButtons`, and by the main row's key
  handler, which ignores 0 to 6 while it holds, except 4 when there is a base
  verb to open.

---

- `lockedSetRoot()` — The Set a whole locked Set's Inflective button opens, or
  `null`.
- The top of the selection's `conjugationOf` chain (`conjugatorBaseOf`): the
  Set {8} was pressed on. いなくなって and いなくなった give いなくなる, and so does
  いなくなる itself. Only a Set is returned, and only while `wholeSetLocked`
  holds.

---

- `labelSetButton(btn, word)` — Labels the Inflective button with the Set,
  outlined like the other labelled buttons (`btn-inflective-label`), its pieces
  drawn by `setPiecesNode`.

---

- `setPiecesNode(word, depth)` — The Set's pieces colored the way the caption
  colors them, for the Inflective button and for the Set panel's field
  (`options.setLabel`), with no brackets and the panel's grey `・` between them:
  いなく in the Heiban color, then な red and る white for Atamadaka なる.
- Each piece is drawn from what the caption draws it from: the Set's active
  override for that slot, otherwise the piece's own entry. An Inflective
  reading goes through `inflectiveTermNode`, any other accent is one span in
  its `accentClassOf` color, and a piece with no entry takes `no-pitch`.
- A subset (`isSubsetEntry`) is opened up and its pieces drawn in line with the
  rest, unless the slot is overridden, which the caption draws flat as well.

---

- `enterSetContext(set, idx, depth)` — Sets `currentParentSet`,
  `currentSetIdx` and `currentSetDepth`, the Set the selection is a piece of.
- When that Set is locked (`PitchStorage.setSplitLocked`), all three are
  cleared instead. A Set used to generate conjugated Sets, or generated by
  one, keeps its split and its override rules, so a piece of it is edited as
  the word itself, as if it were not in a Set:
  - the Inflective popup opens with the term unlocked and saves the word
    (`openInflectiveEditor`);
  - the accent buttons save the word (`saveCurrent`), never an override;
  - the popup reads the word's own entry (`currentEntry`), so its labels and
    base form buttons describe the word;
  - Del deletes the word, not the slot's override.
- A slot with an override keeps it. The caption goes on drawing that slot from
  the override, while the edit shows everywhere else the word appears.
- A piece of a subset inside a locked Set keeps its context: its Set is the
  subset, whose entry is not locked.
- Every place that works out the Set a selection or a clicked mark sits in
  goes through here: `handleSelection`'s three cases and both branches of the
  mark click.

---

- `labelInflectiveButton(btn)` — Replaces the Inflective button's 4 with the selected
  word's reading, when the word is stored as Inflective, and puts a base form
  button after it for every form on its `conjugationChain` when the word is a
  conjugation.
- The buttons depend on the entry:

  | Entry | Inflective button | Base form buttons |
  |---|---|---|
  | Base form with a reading, term not kana only (帰る) | The reading, colored: かえる | — |
  | Base form written in kana only (かえる, ウザい) | The term, colored: かえる | — |
  | Conjugation, term not kana only (食べて) | The reading, colored: たべて | 食べる |
  | Conjugation written in kana only (かえらない) | The term, colored: かえらない | 帰る |
  | Conjugation of a conjugation (食べさせといた) | The reading, colored: たべさせといた | 食べさせとく, 食べる |

- The reading is colored the way the caption colors the word (`inflectiveMorae`):
  the tone's color up to the drop, white after it. Every Inflective word gets
  one, falling back to the term when it is kana only (`inflectiveReading`), so
  the button never reads 4 on an Inflective word, and always has a J key.
- The Inflective button edits the conjugation (`editInflective`) and each base
  form button its own form (`editConjugationBase`).

---

- `conjugationBaseButton(base)` — A base form button, carrying its form in
  `data-conj-base`. A conjugation of a conjugation has more than one, so the
  form is on the button rather than in an id. Its label is drawn by
  `labelBaseButton(btn, base)`.
- `base` is a form from `conjugationChain`, colored from its own entry
  as the caption would color it (`inflectiveTermNode`), drop number included. A
  base form no longer stored as Inflective is drawn in the panel's grey
  (`btn-inflective-base`).
- It takes the same `btn-inflective btn-inflective-label` classes as the labelled
  Inflective button, so the two look alike.
- A labelled button takes `btn-inflective-label`, which swaps the filled Kifuku
  background for the panel's button background and a Kifuku-colored outline,
  so the colored morae stay readable, and sizes the button to its label.
- The entry is the one the piece is drawn from (`currentEntry`): a Set's
  Inflective override where there is one, the word's own entry otherwise.

---

- `currentEntry()` / `currentEntryState()` — What is actually stored for
  whatever the popup points at: the object itself, and the summary of it the
  main menu reads.
- The Set override when the selection sits inside a Set and that slot has an
  active one; the global entry otherwise, since a slot with no override renders
  from the sub-word's own entry. Symbols are deliberately not reported here:
  they always belong to the word's own entry, so the symbol stages read them
  straight from storage.

---

- `promptMoraInput()` — The "+" button: type a number past the ones with
  buttons.
- A drop position is a mora count, so it is bounded 2–99. A symbol's number is
  not a count of anything this extension knows, so the only numbers refused
  there are the ones that could not be drawn: the mark is written in sub- or
  superscript digits, which nothing but a whole number has.

---

- `promptSetWordInput()` — The Set picker's "+" button: type a word count past
  the ones with buttons.
- Bounded 2 to `maxSetWords()`, because a piece cannot be shorter than one
  character — unlike `promptMoraInput`, which has no on-screen ceiling to check
  against. The count already stored is accepted here as well, on the same test
  `setWordChoices` applies: refused only when it is also the character count, so
  that re-entering it could not produce a different Set.

---

- `triggerDelete()` — Deletes what the popup is showing.
- The override when this slot has one, otherwise the word's own database entry.
  Only acts while the Del button is visible.
- **A conjugation is switched OFF instead** (`conjugationSwitchable`: the view
  shows a conjugation record under the word and the slot has no override).
  The button reads **OFF** there (`restoreMainButtons`), and the click calls
  `PitchStorage.setConjugationOff` without a question: nothing is lost, the
  Manager can switch it back ON. The next conjugation of the same spelling,
  if any, is drawn instead.
- **A conjugated Set is switched OFF the same way** (`setSwitchable`: the whole
  Set is selected, outside any parent Set, and `switchableSet` holds), with
  `PitchStorage.setConjugatedSetOff`. The Set it was generated from keeps
  Delete.
- `claimTerm(word)` — Runs before every save that would give the selected
  text an entry: an accent (`saveCurrent`, also for a new Set piece), a Set
  split (`saveSet`), a symbol, a note (on `noteOwner`), and the Inflective
  popup's save. When the text is an OFF conjugated Set it asks first
  (`replaceOffSetQuestion`); OK calls `releaseOffSet` and the save goes on,
  Cancel stops it. For any other text it says yes without asking.
- The Del button and the Delete key come here. Deleting a word
  that has conjugations asks first (`confirmWordDelete`). Cancelling leaves the
  popup open on the word. `PitchStorage.deleteWord` then deletes it with its
  conjugations. An override is a rule on one Set and has no
  conjugations, so it is removed without a question.

---

- `pointerOverSubtitle()` — Is the pointer over subtitle text?
- The only place a Yomitan scan can produce a match worth following.

---

- `spanPieces(span)` — Every span one word is drawn as.
- A word broken over two caption lines is one span per line, tied together by
  `data-piece-uid`. Anything else is its own only piece, the ordinary case,
  which costs no lookup.

---

- `canonicalPiece(span)` — The piece a split word is tracked by.
- Always the first, so clicking either half reaches the same target and the
  repeat-click toggle works across the break.

---

- `wordTextOf(span)` — The word a span stands for.
- Read off `data-word` where present, since a split word's pieces each hold
  only their own half of the text.

---

- `selectWordSpan(wordSpan)` — Selects a word's text, which is what makes the
  popup appear over it.
- The resulting `selectionchange` runs `handleSelection`, which shows and
  positions the popup. Clears any marker highlight first, since that chip is
  not part of the text selection and would otherwise stay lit beside the newly
  selected word.

---

- `rangeOverSpans(spans)` — Builds a selection across a run of spans.
- Deliberately from the text *inside* the first to the text inside the last:
  `handleSelection` reads its target off the element each end sits in, and a
  boundary placed between spans would land on the caption line instead of on
  the word.

---

- `highlightWordSpan(span)` — Lights every piece of the word a picker is open
  on.
- Adds `mora-highlight` to each piece and records the canonical one.

---

- `clearWordHighlight()` — Drops that highlight.
- Runs before any new target is adopted, so only one word is ever lit.

---

- `isPlainClickOn(el)` — Was this a plain click on the word that is already
  selected?
- A plain click leaves the browser's selection collapsed to a caret; a drag
  leaves a range behind. That is what separates "reset the selection" from
  "finish a partial selection".

---

- `selectWholeSet(bracket)` — Selects every piece of a Set, so the popup acts
  on the Set as a whole.
- The group is gathered by `data-set-uid` rather than by walking siblings,
  which a Set broken over two lines has none of across the break; the uid
  belongs to the drawing, so the same Set twice in one caption stays two
  groups. Markers are filtered out, since neither is a piece. The opening brace
  is always the tracked anchor, so `{` and `}` count as the same target.
  Brackets are `user-select: none`, so the repeat-click test compares the
  anchor directly instead of checking for a collapsed selection.

  The group is read off the bracket's `data-set-group` and matched with `~=`,
  not `=`, because an element inside a subset carries both uids: `~=` on the
  outer one takes the subset's pieces along with the rest of the Set, and on the
  inner one takes the subset alone. So `[` selects `我先に逃げる` and `(` selects
  `我先に`, from the same attribute. Selecting a whole subset that way is also
  what makes it editable as an entry in its own right — the selection covers the
  subset exactly, so `setPieceFor` finds no single piece and the popup targets
  the subset entry rather than a slot inside it.

---

- `setPieceFor(commonEl, startEl, endEl)` — The Set piece a selection lies
  inside, or nothing for a selection that reaches past one.
- While the piece is a single span, being the deepest common element says
  exactly that. A piece broken over a line break has no common element but the
  caption, so there the two ends are compared instead: both inside pieces of
  the same word means the selection is inside that word.

---

- `ownerSlotFor(text, startEl)` — The Set slot a whole subset occupies, when the
  selection is exactly that subset.
- The case `setPieceFor` cannot answer: the selection covers a group rather than
  a piece, so there is no one span that *is* the thing selected. The answer
  comes off the `data-owner-chain` the renderer put on the group's pieces: a
  JSON list of `[set, idx]` slots, nearest first, one per Set enclosing the
  piece's own.
- It walks the chain from the span it starts in. The group at step *k* is the
  word of the Set one level further out: the span's `data-parent-set` at step
  0, then the Set named at the previous step. When the selected text equals that
  group — only true when the selection is the whole of it — the slot at step *k*
  is the answer.
  - Its depth is the span's depth minus 1 minus *k*, so it is derived rather
    than stamped.
  - The walk is what lets a group in the middle of the nesting be overridden. In
    `{[(指 名)手配]者}` the selection `指名手配` starts in `指`, whose own parent
    is `指名`: step 0 fails and step 1 finds slot 0 of `指名手配者` at depth 0.
    Testing only the nearest parent sent that selection to the entry
    `指名手配`, and a save replaced the Set with a plain word.

  This is what makes a subset overridable from a caption: selecting the group
  targets the Set around it, exactly as selecting an ordinary piece does. A
  selection reaching past the group fails the text test and falls through to
  targeting the outer Set's own entry, as before.

---

- `wordBesideMarker(marker)` — The word a mark describes.
- `anchorBesideMarker` narrowed to an actual word span.

---

- `anchorBesideMarker(marker)` — The element a mark hangs off, whatever it
  turns out to be.
- Walks forward for a 前 mark and backward for a 後 one, stepping over any other
  marker it meets — the drop number sits between a trailing mark and its word.
  For a Set it lands on the brace, since a Set's own marks sit outside the
  braces with no word span beside them.

---

- `wordFromMarker(el)` — Steps from a mark to the word it belongs to.
- A marker carries no text node, so a drag boundary can come to rest on it, and
  the Set-piece test would then read the caption and treat the piece as a plain
  word. Anything that is not a marker passes straight through.

---

- `editorOpen()` — Is the note editor, the Inflective popup or the
  skipped-forms popup open? Read by the mousedown handler, the overlay's key
  handler and `handleSelection`, which leave the popup alone while one is.

---

- `isYomitanPopupFocused()` — Is Yomitan's own popup in focus?
- Yomitan renders into an iframe, and once it takes focus the page's selection
  can report as empty even though the user is still on the same word — so the
  popup must not tear itself down on that signal alone.

---

- `queueSelectionCheck()` — Schedules the one selection check.
- A mouse-up ends by changing the selection, so both events fire for a single
  drag; sharing the timer means the popup is positioned once instead of twice.

---

- `handleSelection()` — Works out what is selected and puts the popup over it.
- Does nothing while an editor is open (`editorOpen`), or for a selection that
  starts inside the popup or one of the editors (`OWN_UI_SELECTOR`). Focusing
  an editor's field moves the page selection into it, and closing an editor can
  leave the selection on one of the popup's own buttons; either would
  otherwise read as the selection leaving the subtitles and hide the popup.
- Reads the range's start, end and common ancestor — never `sel.anchorNode`,
  which is wherever the drag *started* and so flips with the drag direction.
  A collapsed selection during a click on a word span is left to the click
  handler, which needs that state to tell "already selected" from a fresh
  click. A selection that crosses a line break is not opened, and closes the
  popup if it is open: the scanner never matches a word across a break, so an
  entry saved from it could never be drawn. Then it decides whether the selection is one piece of a
  Set (`enterSetContext`, which treats a piece of a locked Set as a word of its
  own), rebuilds the main buttons, and positions the popup —
  below the selection in the lower half of the viewport, above it in the upper
  half.

---

- `close()` — Closes the popup and forgets everything it was pointing at.
- `clearModes()`, then forgets the symbol being edited, the tracked span and
  the highlight, hides the element, and drops the page selection. The
  scanner calls it too when the captions change under the popup.

---

- `keepOpenThrough(refresh)` — Runs a caption refresh without closing the
  popup.
- A refresh replaces the spans the selection sits on, so the selection
  collapses and `handleSelection` would read it as the user selecting nothing
  and close the popup. When the selected text is no longer what it was, the
  selection is dropped instead: with no range, `handleSelection` returns before
  deciding anything, and the popup stays on the word it was opened for, since
  every action reads `currentSelection` and not the page. The tracked span is
  forgotten with it, as it is no longer on the page.
- On the main row, the buttons are rebuilt (`restoreMainButtons`), so they
  show what the database now holds, for example the base form button of a word
  that just became a conjugation. A stage that is open is left as it is.
- `startTracker` routes every database change through it.

---

- `stepBack()` — One menu back from whatever is open, the single place that
  says where back is: the Set's split goes to its word count, the word count
  and the symbol roles to the main row, the symbol list to the roles, a mark's
  edit stage to its symbol list, and the mora picker through `leaveMoraPicker`
  (to the main row, or to the symbol list when the number is a symbol's). On
  the main row it closes the popup. Every stage's Esc button and an outside
  click call it, so they cannot disagree. The Esc key does not: it closes the
  popup from any stage in one press.

---

- `inStage()` — Is a stage other than the main row open? Any of the six
  `*Active` flags `clearModes` clears.

---

## `main.js`

The scanner binding, its keyboard shortcut, and the startup that decides
whether the extension runs on this page at all. Loaded last.

- The **Alt + R shortcut** — Forces a re-scan of the page by hand.
- Bound on `window` in the capture phase, for the same reason the popup's
  shortcuts are: Yomitan and the player page both install their own `keydown`
  handlers. Ignored while a note is being written or the skipped-conjugations
  popup is open, since a refresh would repaint the page under it for no
  reason.

---

- The **startup URL check** — Decides whether this is a page the extension
  should run on.
- Reads `urlConfig`, builds the active pattern list from `DEFAULT_PATTERNS`
  minus the disabled ones plus the user's enabled custom ones (an invalid
  custom regex is warned about rather than fatal), and tests the current URL.
  With no `urlConfig` yet (the Manager has never been opened), every default
  after the first three (animebook and the two asbplayer ones) counts as
  disabled, the same list the Manager saves on a fresh install. On
  a supported page it guards against a second injection with
  `window.__abPitchTrackerLoaded`, starts the `VideoManager` right away — it
  answers the popup whether or not this frame ever shows subtitles — and defers
  the rest to `whenSubtitlesExist`.

---

- `startTracker()` — Builds everything that reads or draws pitch data.
- Creates the `StyleManager`, the `PitchStorage` (wired so a database change
  refreshes the scanner through `PitchUI.keepOpenThrough`, which keeps an open
  popup open), the `PitchUI`, and finally the `SubtitleScanner`. `ui` is
  declared before the storage so the callback can reach it. It is `null` only
  before the scanner exists, when there is nothing to refresh.
  Deferred until the frame actually shows subtitles: the content script is
  injected into every frame of every page, and each copy would otherwise hold
  its own database, storage listener and page-wide observer for a frame that
  will never use them.

---

- `whenSubtitlesExist(callback)` — Waits for the player to put subtitles on the
  page before starting the heavy machinery.
- Fires immediately if they are already there. Otherwise observes the document
  and coalesces the burst of mutations a player emits while loading into a
  single selector test every `SUBTITLE_POLL_MS`, disconnecting for good on the
  first hit.
