# The popup

Documentation for the scripts behind the small panel that appears when you
click the extension's icon in the browser toolbar.

The code files carry no comments. Everything explaining them lives here.

The scripts are plain `<script>` injections sharing one global scope, listed in
load order at the bottom of `popup.html`:

| File | What it owns |
|---|---|
| `overlay-size.js` | How large the tagging popup is drawn, and its `-` / `+` buttons |
| `opacity.js` | The subtitle background opacity and its `-` / `+` buttons |
| `video-controls.js` | Hiding the player's own controls, and reading their real state |
| `settings.js` | The Y offset field and its debounced writer |
| `scan-key.js` | The Yomitan modifier checkboxes |
| `main.js` | The two page buttons, and the one startup read |

Load order is a real constraint rather than a preference: `main.js` goes last
because it reads `DEFAULT_OPACITY`, `updateOpacityUI`, `DEFAULT_OVERLAY_SIZE`,
`updateOverlaySizeUI` and `inpOffset`, all of which the five files
before it declare. The other five are independent of one another.

---

# Part 1 — What the popup does

*No programming knowledge needed for this part.*

Click the extension's icon in your toolbar and a small panel drops down. That
panel is the extension's **remote control**. It colors no subtitles itself and
it stores no words. It only lets you change a handful of settings, and
something else does the actual work.

The panel has six controls, and each has its own small file named after it:

| Control | What it does |
|---|---|
| **Overlay size**, a `-` / `+` stepper | How large the tagging popup over the subtitles is drawn |
| **Background opacity**, a `-` / `+` stepper | How dark the box behind the subtitles is |
| **Vertical offset (px)** | Moves the pop-up word panel up or down |
| **Yomitan scan key** | Which key you hold down for Yomitan lookups |
| **Hide/Show Native Video Controls** | Hides the video player's own play bar, so it stops covering the subtitles |
| **Live Preview** | Opens the page where typed text is drawn as a subtitle; see `preview/preview.MD` |
| **Conjugator** | Opens the page choosing which conjugated forms are generated; see `conjugator/conjugator.MD` |
| **Database Manager** | Opens the full word-list page in a new tab |

The panel is laid out as one list: the three settings are `.setting` rows — name
on the left, control on the right, every control the same `--control-width` and
`--control-height` so they line up in a single column — with the video toggle
under them, full width, since it is a setting whose button already says which
way it is set. The scan key is the one row taller than the others, since four
chips cannot be a single box; it stays in the same column all the same.

Below the rule at the foot are the three controls that are not settings,
because they leave the popup for a page of its own: **Live Preview**,
**Conjugator** and **Database Manager**, in that order. Each is one line of
`main.js` — a `chrome.tabs.create` with the page's path.

Three ideas run through all of the files:

- **The popup has no memory.** The moment you click away and the panel closes,
  the script is thrown away completely — every variable it was holding is gone.
  Open it again and it starts from nothing, with no idea what happened last
  time. That single fact explains almost everything else about how these files
  are written: every setting has to be re-read each time the panel opens, and
  every change has to be saved immediately. There is no "OK" or "Apply" button
  anywhere in the panel, because there is no safe moment to press one.
- **Everything reaches the video through a shared notice board.** The popup
  never touches the video page — it cannot, it is a separate little window with
  no reach into the page you are watching. Instead it writes to a small storage
  area the browser gives the extension. The browser announces the change, the
  script running on the video page notices and acts on it. The popup never sees
  the result and does not wait to find out whether anything happened; if no
  video page is open, the note simply sits there until next time. This is why
  changes appear instantly without an Apply button, and why they survive
  closing the browser. The video-controls button is the one exception: it also
  tells the open video page directly, because Chrome does not announce a
  storage write that leaves the value unchanged.
- **Saved values are not always the truth.** Five of the six controls are
  simple: read a saved value, show it, write it back when you change it. The
  **Hide/Show Native Video Controls** button is the odd one out, because its
  label has to be right — a button saying "Hide" when the controls are already
  hidden does the opposite of what you expect. You might have brought the
  controls back yourself through the video's right-click menu, or reloaded the
  page, and the saved note would still claim they are hidden. So that one
  control asks the video page directly what is true right now, and labels
  itself from the answer.

One more thing worth knowing, because it looks like a bug and is not: typing in
a number box does not save on every keystroke. Type `-25` and you have typed
`-`, then `-2`, then `-25` — saving `-2` would briefly move the popup by 2
pixels, which you did not mean, and each save makes every open video page do
a little work reacting to a half-typed number.
So the popup waits a third of a second after you stop typing and saves once.

---

# Part 2 — The files

Each file looks its own elements up once at the top with
`document.getElementById`; the document is short-lived and the markup is
static, so caching the references is safe and no file needs to re-query. Every
file is written as top-level statements that run once on load — there is no
init function anywhere, load *is* init.

## `overlay-size.js`

Built on `opacity.js` — the same stepper, the same "read storage on every press"
shape, and the same one-line UI update. Only what it means differs.

- `DEFAULT_OVERLAY_SIZE`, `OVERLAY_SIZE_MIN`, `OVERLAY_SIZE_MAX`,
  `OVERLAY_SIZE_STEP` — 30, 10, 100 and 5 percent.
- **30% is the size the popup has always been drawn at**, not 100%: the setting
  was added over an existing overlay, and the number had to keep meaning what it
  meant, so the scale is written around the size that already existed rather than
  the sizes above it. `content/constants.js` carries the same
  `DEFAULT_OVERLAY_SIZE`, because the content scripts need the fallback without
  loading this file. The two must be kept in step by hand, as `DEFAULT_OPACITY`
  and `StyleManager`'s `0.8` are.

---

- The **`-` and `+` buttons** — Draw the tagging popup larger or smaller.
- Through `changeOverlaySize` with a signed delta, and clamped between the two
  bounds on the way. A percentage is an integer here, so there is none of the
  floating-point care `changeOpacity` needs below.

  **The whole overlay scales, not its text.** `StyleManager` turns the
  percentage into `transform: scale()` on `#ab-pitch-ui` — the number written
  here divided by 30 — so the buttons, their gaps, their borders and their
  glyphs all grow by the same factor and the popup stays the thing it was. A
  font size would have grown the labels inside boxes that stayed put.
  `transform-origin: top left` keeps the corner `PitchUI` positions by exactly
  where it was put, and `PitchUI` measures itself with `getBoundingClientRect`
  rather than `offsetHeight` so the height it places itself by is the scaled one.

---

## `opacity.js`

- `DEFAULT_OPACITY` — The darkness of the subtitle background before you ever
  change it.
- `0.8`, used whenever `captionOpacity` has never been written.
  `content/style-manager.js` needs the same fallback independently and carries
  it as a bare literal (`this.opacity = 0.8`) rather than a named constant, so
  the duplication is easy to miss. The two must be kept in step by hand.

---

- The **`-` and `+` buttons** — Make the box behind the subtitles darker or
  lighter.
- Both route through `changeOpacity` with a signed delta, so there is one path
  rather than two near-identical handlers.

---

- `changeOpacity(delta)` — Moves the opacity one step and saves it.
- Re-reads the current value from storage on every click rather than holding it
  in a variable: that costs one asynchronous read per press, and in exchange
  the popup cannot fight with a value changed elsewhere. The arithmetic line
  does three load-bearing things:
  - `.toFixed(1)` — binary floating point cannot represent `0.1`, so
    `0.8 - 0.1` evaluates to `0.7000000000000001`. Left alone that accumulates
    until the displayed percentage is wrong. Rounding to one decimal at every
    step keeps the value on clean tenths.
  - `parseFloat` — turns that string back into a number, since the value is
    stored and compared numerically.
  - `Math.min` / `Math.max` — clamps to `0`–`1`, so repeated clicking cannot
    push the value past either end and the display past `100%`.

---

- `updateOpacityUI(val)` — Shows the opacity as a percentage.
- The only place the stored fraction is turned into the displayed number. Also
  called from `main.js` on startup, which is one of the reasons that file loads
  last.

---

## `video-controls.js`

- `isControlsHidden` — The popup's own idea of whether the player's controls
  are currently hidden.
- A local mirror of the real video state, seeded by the message exchange below
  and updated optimistically on click. It is the only in-memory state the popup
  keeps that is not simply a cached element reference.

---

- The **startup state query** — Asks the video page what is actually true, so
  the button can label itself correctly.
- `sendToActiveTab` sends `GET_VIDEO_STATE`; `VideoManager.setupMessageListener`
  in `content/video-manager.js` answers from the DOM — the presence of a
  `video[controls]` element — rather than from storage. Only frames that
  contain a `<video>` answer, because the first reply is the one the popup
  gets. That is the whole point
  of the round trip: `hideVideoControls` records what the user last asked for,
  while the element records what is true, and the two diverge whenever the page
  is reloaded or the controls are restored through the native context menu.

  Two guards, both required rather than defensive dressing:
  - `tabs[0] && tabs[0].id` covers a window with no active tab, such as a
    devtools window.
  - `chrome.runtime.lastError` **must** be read. Sending a message to a tab
    with no listener — `about:blank`, the Web Store, a PDF viewer, a tab opened
    before the extension was installed — invokes the callback with no response
    and sets that property. Reading it marks it handled; not reading it makes
    the browser log *"Unchecked runtime.lastError: Could not establish
    connection"* on every popup open on such a tab. The early `return` reads it
    and discards it.

  Because this is asynchronous, the button briefly shows its HTML default
  before the answer arrives, and keeps that label permanently on a tab with no
  content script.

---

- `sendToActiveTab(message, callback)` — Sends a message to every frame of
  the active tab, and passes the reply on if there is one.
- Holds both guards described below, so the startup query and the toggle
  button share them rather than each carrying a copy. `callback` is optional.

---

- The **toggle button** — Hides or shows the player's controls.
- Writes the flipped value to `hideVideoControls`, **and** sends
  `SET_VIDEO_CONTROLS` `{ hide }` to the active tab, then updates the local
  mirror and the label immediately rather than waiting for a storage round
  trip, so the button responds instantly. `VideoManager` adds or removes the
  `controls` attribute on every `<video>` on the page.

  **Both writes are needed.** Storage keeps the choice for later page loads and
  reaches other tabs through `chrome.storage.onChanged`. But Chrome fires that
  event only when the stored value really changes, and the saved value often
  already matches the new one — the video was created after the content script
  applied the choice, so it still shows its controls while storage says
  "hidden". Firefox announces the repeated write anyway; Chrome does not, and
  the button did nothing there. The direct message acts regardless of what
  storage held. Note the asymmetry: the popup
  *asks* for the truth once at startup, then *assumes* its own writes
  succeed — safe, because a write it just made is the most recent word on the
  subject.

---

- `updateToggleUI(isHidden)` — Puts the right word on the button.
- Swaps the label between "Show Native Video Controls" and "Hide Native Video
  Controls".

---

## `settings.js`

- `SETTING_DEBOUNCE_MS` / `settingTimers` — How long the popup waits before
  saving what you typed, and the timer each field waits on.
- `300` ms, with a `Map` keyed by setting name. Keyed rather than a single
  shared timer so a number field added later cannot cancel a pending write
  from another.

---

- `saveSettingSoon(key, value)` — Saves a value once you have stopped typing.
- Clears that key's pending timer and sets a new one.
  `clearTimeout(undefined)` is a no-op, so the first call needs no special
  case. Typing `-25` fires `oninput` three times; undebounced that is two
  storage writes (`-` alone does not parse), each broadcast to every frame of
  every open tab, and the first carries a half-typed number.

  **Known gap:** the wait can outlive the popup. Type a value and close the
  panel within 300 ms and the pending `setTimeout` dies with the document, so
  that edit is lost. The manager page solves the equivalent problem with a
  `pagehide` flush; the popup has no comparable hook that fires reliably.

---

- The **Y Offset field** — How far above or below the word the tagging popup
  sits.
- Parses the field on every `oninput` and queues a save of `verticalOffset`,
  accepting negatives — a negative
  offset legitimately moves the panel up. It rejects `NaN`, which is
  what an empty or partial field parses to, so clearing a box writes nothing
  and leaves the last good value stored.

---

## `scan-key.js`

- `DEFAULT_SCAN_MODIFIERS` — Which key the extension assumes Yomitan scans on
  until you say otherwise.
- `['Alt']`. Yomitan's own setting cannot be read from another extension — there
  is no cross-extension settings API and its extension ID varies by browser and
  install — so it is mirrored here and the user keeps the two matched.

---

- The **startup read** — Ticks the boxes matching what you saved.
- Reads `scanModifiers` and sets each checkbox from `includes(box.value)`,
  falling back to the default array. Kept separate from the startup read in
  `main.js`; folding it in would make three keys into four, but it has not been
  done.

---

- The **checkbox handler** — Saves which modifiers are ticked.
- Rebuilds the whole array from the DOM and writes it whole, rather than
  patching the changed entry. The spread in `[...scanModBoxes]` is needed
  because `querySelectorAll` returns a `NodeList`, which has `forEach` but not
  `filter`.

  The boxes carry `KeyboardEvent.key` values — `Alt`, `Control`, `Shift`,
  `Meta` — which are exactly what `e.key` reports when one of those keys is
  pressed, so the content script can test membership directly with no
  translation table. The `Meta` box is labelled `Super`, which is what that key
  is usually called on Linux. The content script uses the list to clear its own
  text selection when one of these keys is held over a subtitle, so Yomitan's
  lookup can take the selection instead of fighting the word popup for it.

---

## `main.js`

Page wiring and startup: the two jobs that belong to no single control. Loaded
last, so everything it reads is already defined.

- The **Conjugator button** — Opens the Conjugator page
  (`conjugator/conjugator.html`) in a new tab, the same way. It sits between
  Live Preview and Database Manager. See `conjugator/conjugator.MD`.

---

- The **Database Manager button** — Opens the full word-list page in a new tab.
- `chrome.tabs.create` with a leading `/` on the URL, which makes it
  extension-root-relative so it resolves against the extension's own origin
  rather than the current page.

---

- The **startup read** — Fills the controls in with your saved settings, which
  the popup cannot remember on its own.
- One `chrome.storage.local.get` for three keys rather than three calls, since
  all three are needed at load. It reaches across two other files —
  `DEFAULT_OPACITY` and `updateOpacityUI` from `opacity.js`, and `inpOffset`
  from `settings.js` — which is exactly why this file must load
  after both. Kept here rather than split between those two, because splitting
  it would mean two storage reads to save one cross-file reference. Each field
  is assigned only when its key exists, so the values written in `popup.html`
  (`10` for the offset) stand as the defaults.

---

# Part 3 — Reference

## Storage keys the popup touches

| Key | Type | Lands in the content script as | Change handled by |
|---|---|---|---|
| `captionOpacity` | number `0`–`1` | `StyleManager.opacity` | `StyleManager` |
| `overlaySize` | integer `10`–`100` | `StyleManager.overlaySize`, as a `scale()` on `#ab-pitch-ui` | `StyleManager` |
| `hideVideoControls` | boolean | the `controls` attribute on each `<video>` | `VideoManager` |
| `verticalOffset` | integer | module-level `VERTICAL_OFFSET` | `PitchUI` |
| `scanModifiers` | array of strings | module-level `SCAN_MODIFIERS` | module-level listener |

The popup writes all five and reads them back only to populate its own
controls. It never touches `pitchDB_*`, `pitchSent_*`, `pitchCounts`,
`pitchSymbols`, `colors`, `urlConfig`, `setBrackets`, `previewSettings` or
`conjugatorToggles` — those belong to the manager page, the preview page, the
Conjugator page and the content script.

## Communication

Two channels out, used for different reasons:

| Channel | Direction | Used for |
|---|---|---|
| `chrome.storage.local` | write, observed by others | every setting |
| `chrome.tabs.sendMessage` | request/response | reading live video state |
| `chrome.tabs.sendMessage` | one-way | applying the video-controls toggle to the active tab |

Storage is the right default because it is durable, it reaches every frame of
every tab at once, and it needs no receiver to exist at the time of writing.
Messaging is used for the two things storage cannot do: say what is true in the
DOM right now, and act on a write that does not change the stored value —
Chrome's `storage.onChanged` stays silent then, where Firefox's does not.

## If you change the popup

- Keep the code comment-free and update this document instead.
- No tooltips. Nothing on this page carries a `title` attribute: the labels
  say what a control is, and this document says the rest. The extension keeps
  hover text for two things only, a word's note and a symbol's description,
  and neither is drawn here.
- Put a new control in the file named after it, or start a new file for it and
  add the `<script>` tag to `popup.html`. If it needs anything an existing file
  declares, it goes after that file — and if `main.js` needs it, before
  `main.js`.
- Anything added must save immediately or debounce; there is no Apply button
  and no reliable teardown hook.
- A new setting needs a matching `chrome.storage.onChanged` branch in the
  content script, or nothing will happen when it changes.
- `DEFAULT_OPACITY` is duplicated in `content/style-manager.js`. Change one,
  change both.
