# `preview/` — the Live Preview page

A page where text is typed instead of played. The top third is a text box; the
bottom two thirds are that text drawn the way the extension draws a subtitle,
with the same popup for tagging words. It is opened from **Live Preview** in the
extension popup, above **Conjugator** and **Database Manager**.

| File | What it holds |
|---|---|
| `preview.html` | The two panes, the Update entry sentences button, the two settings, and the script tags |
| `preview.css` | The page's own chrome: layout, text box, button, number field, segmented control |
| `preview.js` | Settings, turning the text into lines, and starting the content scripts |

---

# Part 1 — What the page is

**It runs the content scripts, it does not imitate them.** `preview.html` loads
`constants.js`, `inflective-editor.js`, `match-picker.js`, `settings.js`, `style-manager.js`,
`pitch-storage.js`, `subtitle-scanner.js`, `note-editor.js` and `pitch-ui.js`,
with the Conjugator's scripts before `inflective-editor.js` and
`conjugator/panel.css` beside `styles.css` — the same files, in
the same order the manifest gives them on a video page — and `preview.js` starts
the same four objects `content/main.js` starts:

```js
new StyleManager();
const storage = new PitchStorage(changedWords =>
  ui?.keepOpenThrough(() => scanner?.refresh(changedWords)));
const ui = new PitchUI(storage);
scanner = new SubtitleScanner(storage, ui);
```

A database change refreshes the captions through `PitchUI.keepOpenThrough`, as
on a video page, so a Generate that lands while the popup is open on another
word does not close it.

So the preview is not a rendering of what the extension would do. It **is** what
the extension does, on a page whose subtitles happen to come from a textarea.
Everything follows from that: the popup opens on a selection, Sets nest and are
bracketed, symbols and notes are drawn, the palette is the user's, and a word
tagged here is a word tagged everywhere, because there is one database and one
`PitchStorage` reading it.

**The page pretends to be a player, so nothing had to be taught about it.**
`SubtitleScanner` decides what to look at from the URL. An extension page is
none of the sites it knows, so it takes the "external" branch — the one for a
site running asbplayer's overlay — and looks for
`.asbplayer-subtitles > span`, grouped by `.asbplayer-subtitles-container-bottom`.
`preview.html` provides exactly that markup, so the scanner finds the preview
without a line of site-detection added for it. `StyleManager` paints that
container too, which is where the preview's dark box and its opacity come from:
both follow the popup's opacity slider, like the real thing.

**The one thing the page does have to be named in is `styles.css`.** A handful
of rules there are scoped to the container a caption is drawn in, because the
same classes appear in the Manager and the popup, where that spacing would be
wrong — and the preview is one such container, `#preview-output`, which has to
be listed beside `.current-caption` and `.pitch-clone` in every one of them.
A rule that forgets it does not turn its spacing off here so much as halve it:
these gaps are one half of a word boundary, the neighbour having given up the
other half. The symbol marks were drawing at half a boundary in the preview
until the scope was added, which is the failure to expect from the next rule
that leaves it out.

The three scopes are the three places a caption's words are drawn:

| Scope | Where |
|---|---|
| `.current-caption` | animebook |
| `.pitch-clone` | every asbplayer caption — asbplayer's own site and asbplayer's extension on any other site — drawn into a clone laid over asbplayer's elements |
| `#preview-output` | this page |

**The preview does not draw into a clone.** It takes the same external branch
as a site running asbplayer's extension, but `SubtitleScanner` turns clones off
on extension pages (`chrome-extension:` / `moz-extension:`), so the words go
straight into the `<span>`s `renderLines` builds. The preview therefore shows
the words, colors and marks the extension draws, but not the clone's exact
positioning over a real player.

**The text is centred until it stops fitting, then it is a document.** The
container is a column flexbox with `justify-content: safe center` and
`min-height: 100%` rather than a fixed height. A short caption has free space
around it and is centred in it, which is where a caption actually sits over a
video; a long one grows the container past the pane, leaving no free space to
centre into, so it starts at the top and `.preview-pane` scrolls it like any
other text. `safe` covers the crossover: it drops the centring instead of
letting the first line be pushed above the scrollable area, out of reach of the
scrollbar.

**One line per `<span>`.** `renderLines` splits the textarea on newlines and
gives each line a span of its own, which is how a player emits a multi-line
caption. They are all inside one container, so the scanner treats them as one
caption group: a word may be matched across a line break. For the example
sentences the button records, though, a line break ends a sentence — see *The
Update entry sentences button*.
A blank line becomes an empty span — the scanner skips it, and `preview.css`
keeps its height so the blank line still reads as one.

**A word can arrive from the Database Manager.** Every `col-word` there links
here with the word in a `?text=` query string, and `seedFromQuery` puts it in the
textarea before the first render, so the entry is drawn the moment the page
opens. It only fills the box — the text stays editable, so the word is a starting
point for a sentence to try it in rather than the whole of what the page shows.
Nothing about it is stored: the textarea has never been persisted, and opening
the page without the parameter still opens it empty.

**The Database Manager opens this same page in a window.** A plain click on a
word in the Manager opens `preview.html?text=…` in a popup window of its own
(`manager/preview-window.js`): the full page, text box, settings and all, with
the word already in the box. There is no separate mode for it, so there is one
page to maintain. A word tagged here is saved by this page's own
`PitchStorage`, and the Manager picks the change up from storage.

**This page is the only way an entry is edited from the Database Manager.**
The Manager's rows are read-only, so anything that can be changed about an
entry there — accent, drop position, Inflective options, note, symbols, a Set's
split and overrides — is changed through the popup on this page. Something the
popup cannot do cannot be done from the Manager either.

**The page's own controls have no tooltips.** The button, the font-size field
and the alignment switch carry no `title`. The only hover text on the page is
what the content scripts draw into the preview, exactly as over a video: a
word's note, and a symbol's description.

---

# Part 2 — The settings

Both are stored under one key, `previewSettings`, and are read back when the
page opens. `normalizePreviewSettings` fills in anything missing, so an older or
hand-edited value cannot leave a control in a state the page does not have.

### The Update entry sentences button

Not a setting: a button above the settings, and nothing about it is stored.

**A word tagged from here is entered into the database, but not met.** Counting a
word, keeping the line as its example sentence and dating that sentence are
one thing in the code — `SubtitleScanner.countLine`, which calls
`recordSentences` and `incrementCounts` — switched by `scanner.countingEnabled`.
The page keeps that switch off, because the preview is where words are *added*:
text pasted to check a reading is not a line the user met while watching, and
the counts and sentences are what tell those two apart. The entry is still
written, with its created and modified dates, because `applyWord` never touched
counts or the sentences in the first place.

**Pressing the button counts the text on screen once.** `updateSentences` turns
the switch on, redraws the text (`renderLines`, which builds fresh spans and
scans them right away), and turns it off again — inside `try`/`finally`, so a
failed scan cannot leave counting on. A redraw already waiting on the typing
debounce is cancelled first, so it is the text as it stands that is counted.
Every database word in the text is given the sentence it stands in as an
example, dated now, and has its count raised by one for each sentence that was
new to it.

**The examples follow the same rules as a caption's**, because they go through
the same code: `sentenceExcerpt`, `sentenceIsBare` and `mergeSentence` in
`database/sentence-store.js`, which is where the rules are written out. In
short: a sentence ends at `。` `！` `？`; one longer than 100 characters plus the
word is cut to a window around the word; a sentence the word already holds is
skipped; and a text that is nothing but the word records nothing — so pressing
the button on a word just opened from the Manager does nothing to it. A word
that appears in several sentences of a long paste is given each of them.

**The one difference from a caption is the line break, which ends a sentence
here.** On a video the lines of a caption are one sentence wrapped to fit, so
the scanner joins them with a space. Text pasted here is the other way round —
a line is a paragraph or a line of dialogue — so `preview.js` sets
`scanner.sentenceBreak` to `SENTENCE_BREAK` once, when it makes the scanner.
A word typed across a line break is still matched, and is kept whole.

**Pressing it again on the same text would change nothing.** `recordSentences`
skips a sentence a word already holds, and only words whose list actually
gained one are counted. The button is disabled after a press anyway (below), so
the press that would do nothing cannot be made.

**After a press it stays disabled until the text changes**: `sentencesRecordedFor`
holds the text that was recorded, and the button is enabled again only when the
text box holds something else. Typing the same text back does not re-enable it,
since a second press on it would record nothing anyway.

It is also disabled while the text box is empty.

**For `PREVIEW_SENTENCES_DONE_MS` (1.5 s) after a press it says what the press
did**: *3 entries updated*, *1 entry updated*, or *Nothing new*
(`sentencesDoneLabel`). The number is how many entries' sentence lists are
different afterwards. `updateSentences` puts a `Set` on `scanner.sentenceTally`
for the length of the redraw, and `countLine` adds every such word to it. It
used to read *Sentences updated* whatever happened, including when every
sentence was already held and nothing was written. *Nothing new* is shown
without the `is-done` highlight, which is kept for a press that changed
something.

This used to be a stored on/off toggle; an `updateSentences` value left in
`previewSettings` from then is ignored.

### Text alignment — default center

Sets `align-left`, `align-center` or `align-right` on the output container, which
is nothing more than `text-align`. Centre by default because that is where a
subtitle sits over a video, and the point of the page is to see the line the way
it will be seen.

### Font size — default 64px

The size the preview is drawn at, for the same reason: a reading is judged at the
size it will be read, and a line is a different thing at 14px and at 64px. 64 is
about what a caption comes out at over a full-width video.

The number reaches the text as a **custom property**, `--preview-font-size`, set
on the root element; the rule that spends it (`#preview-output`) lives in
`preview.css` with the same value as its fallback. So the stylesheet still owns
the styling and the script only hands it a number — and one property carries it
to whatever else may need to be sized against the text later.

`clampFontSize` holds it between `PREVIEW_FONT_MIN` and `PREVIEW_FONT_MAX` and
rejects anything that is not a number at all, which is what a `type="number"`
field hands over while it is half-typed or empty. Rejected means *ignored*, not
corrected: correcting the field mid-keystroke would fight the person typing.
The correction happens on blur, where the field is put back to the value that
was actually kept.

---

# Part 3 — Reference

## `preview.js`

- `renderLines()` — The textarea's text as caption spans, then `scanner.scan()`.
- Does nothing until `previewReady` is set, which is the whole of how the page
  avoids drawing a word before it can decorate it; see *Starting up* below.
- Rebuilds every span rather than editing the ones it has: the scanner keys its
  "already drawn this" check off `data-parsed-text` on the span, and a fresh span
  carries none, so a rebuild is also how the preview is invalidated.

---

- `queueRender()` — `renderLines` on a `PREVIEW_DEBOUNCE_MS` timer.
- Typing is not a subtitle change: every keystroke would otherwise rebuild the
  spans under the user's own selection, and re-parse a line that is still being
  written. The scanner's own debounce waits 0 ms, so the wait belongs here
  instead.

---

- `seedFromQuery()` — The word the Database Manager linked here with, dropped
  into the textarea.
- The Manager hands the word over in a `?text=` query string, and this is read
  once, before the first `renderLines`, so the entry is already drawn when the
  page opens. It only fills the box: the text stays editable, so the word is a
  starting point for a sentence to try it in rather than the whole of what the
  page can show. Nothing is saved from it — the textarea has never been
  persisted, so opening the page without the parameter still opens it empty.

---

- **Starting up** — the last lines of the script, in the order they run.
- The `StyleManager`, the `PitchStorage`, the `PitchUI` and the `SubtitleScanner`
  are created straight away, and `seedFromQuery` fills the textarea. Three
  things are then still on their way from storage: this page's own settings
  (`loadPreviewSettings`), the palette (`StyleManager.ready`) and the database
  (`PitchStorage.ready`). They are asked for together, not one after another,
  and the first `renderLines` waits for all three.
- **Why it waits.** The page used to draw the text as soon as its settings
  arrived, which is before the database does. The scanner found nothing to
  match in an empty database, so the word appeared as plain text and was
  redrawn in its colors, with its marks and symbols, a moment later when the
  database landed and called `scanner.refresh`. Now the preview pane stays
  empty for that moment and the word's first appearance is its decorated one.
  The wait itself is the time storage takes to hand over the database; it is
  not added, only no longer filled with a wrong picture.
- `Promise.allSettled`, not `all`: if one of the three fails the page still
  draws what it can, undecorated, where `all` would leave it blank for good.
- `updateSentences` holds off on the same flag, so the button cannot count a
  text that has not been drawn.

---

- `syncSentenceButton()` — Disables the button while the text box is empty, or
  still holds the text the last press recorded.
  Runs on every keystroke and once at startup, after the query-string seed.

---

- `updateSentences()` — The button's press; see *The Update entry sentences
  button* above.

---

- `sentencesDoneLabel(count)` — What the button reads after a press that
  changed `count` entries: *Nothing new* for none (`PREVIEW_SENTENCES_NONE`),
  otherwise the number, in the singular for one.

---

- `applyAlignment()` / `applyFontSize()` / `syncControls()` —
  The ways a setting reaches something.
- Split so that startup and a later change take the same path: the load handler
  calls all of them, and each control's own event calls the one it owns. Nothing
  reads a control except `syncControls`, and nothing writes one except it and the
  font field's blur.

---

## Page width

**The page is at least `--page-min-width` (870px) wide**. That was the width
of the Database Manager, which is now 850px; this page kept its own. Below that it keeps its layout and scrolls sideways instead
of squeezing. The window the Manager opens is 890px wide, so the page fits it
without scrolling. The body is the scroll container (`html` and `body` at 100%
height, `overflow: auto` on `body`), and the page fills the body's height
rather than `100vh`. So the sideways scrollbar takes its height from the page,
and does not push the page past the window and add a vertical scrollbar too.

The popup over a selected word is `position: fixed` and placed from viewport
coordinates, so it is unaffected by which element does the scrolling.

## What the page does not do

- **It does not scan on its own.** There is no `MutationObserver` in
  `preview.js`; the scanner brings its own, and every change to the preview comes
  from `renderLines`.
- **It does not write to the database.** `PitchUI` and `PitchStorage` do, exactly
  as they do over a video.
- **It does not guard its own fields from the pitch shortcuts.** `PitchUI` does:
  its keydown handler steps aside for any field being typed into, which is what
  keeps a `2` meant for the textarea or the font-size box from being read as
  Nakadaka. This page is the reason that guard exists — it is the one place
  where the popup and a text field are on the same page — but it lives with the
  shortcuts, not here.
- **It does not appear in the manifest.** It is an extension page opened by
  `chrome.tabs.create` from the popup, not a content script and not a
  web-accessible resource.

## Storage keys the page touches

| Key | Type | What it holds |
|---|---|---|
| `previewSettings` | `{ align: 'left' \| 'center' \| 'right', fontSize: number }` | The two settings above |

Everything else it reads — `pitchDB_*`, `pitchSent_*`, `pitchCounts`,
`pitchSymbols`, `colors`, `captionOpacity`, `setBrackets`, `verticalOffset`,
`scanModifiers` — it reads through the content scripts, which own those keys and
keep themselves in step with them. The page adds no listener of its own for any
of them.
