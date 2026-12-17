# The build

Documentation for the two scripts that turn `src/` into a loadable unpacked
extension in `build/dist/`.

The code files carry no comments. Everything explaining them lives here.

| File | What it owns |
|---|---|
| `build.sh` | The build itself: dependencies, minification, and the checks on the result |
| `strip-template-css-comments.cjs` | Minifying one JavaScript file, and the CSS comments inside its template literals |

Run it from anywhere — `./build/build.sh`, or `npm run build`.

---

# Part 1 — What the build does

*No programming knowledge needed for this part.*

The extension is written as ordinary readable source under `src/`. What a
browser loads is a copy of that source with every file made as small as
possible: whitespace removed, variable names shortened, comments dropped. The
build is what makes that copy, in `build/dist/`, which is the folder you load
as an unpacked extension.

Four ideas run through both files:

- **Nothing is listed by name.** The build walks `src/` and decides what to do
  with each file from its extension alone. Adding a new script, stylesheet or
  icon needs no change here — it is picked up because it is there.
- **A failing step stops the build.** Every command is checked, and the first
  failure aborts rather than leaving a half-written `dist/` that looks finished
  and is not.
- **The result is checked, not assumed.** A minifier can succeed and write
  nothing, or succeed and quietly keep the comments it was told to remove. So
  the build inspects what actually landed in `dist/` rather than trusting that
  the tools did what they were asked.
- **The tool versions are pinned.** Every machine builds identically, and
  bumping a version is a deliberate edit rather than something that happens on
  its own.

There is one problem unusual enough to need a script of its own, which is what
the second file is for. Two of the extension's pages build a stylesheet while
they run, because the colors in it are the user's own and cannot be written
into a `.css` file ahead of time. That stylesheet lives inside the JavaScript as
a block of text — and a comment written in that text is invisible to every
minifier: to the JavaScript minifier it is just letters inside a string, and
the CSS minifier never sees it, because it is not in a stylesheet yet. So those
comments are cut out separately, before the file is minified.

---

# Part 2 — The files

## `build.sh`

The whole build, in four steps, from the project root. It lives in `build/`
with the tooling it calls, but every path in it is relative to the project root
— that is where `package.json` and `node_modules` are, and where npm expects
them — so the first thing it does is stand there.

- `set -euo pipefail` — Makes the shell stop at the first thing that goes
  wrong.
- `-e` stops on the first failing command, `-u` treats an unset variable as an
  error, and `-o pipefail` fails a pipeline when any stage of it fails.

---

- `SRC_DIR`, `DIST_DIR`, `BIN`, `STRIP_JS` — Where the build reads from, writes
  to, and finds its tools.
- `STRIP_JS` is the JavaScript minifier, and it is deliberately not terser
  directly; see the second half of this document.

---

- `TOOLS` — The build tools, as `npm-package:version:executable`.
- The package name and the command it installs differ for `csso-cli`, so both
  are recorded. Versions are pinned so every machine builds identically. This
  list is the single source for three things: generating `package.json`,
  checking what is declared in an existing one, and verifying the executables
  actually landed.

---

### Step 1 — Dependencies

- `generate_package_json()` — Writes a `package.json` when the project has none.
- Written through node so the result is valid JSON by construction, rather than
  assembled from shell string concatenation.

---

- The **undeclared-tools check** — Adds anything `TOOLS` names that the existing
  `package.json` does not declare.
- An existing `package.json` can predate a tool being added here, or be
  rewritten by an editor's automatic type acquisition. Declaring what is
  missing means the install below actually fetches it instead of failing
  further down.

---

- The **install** — Fetches the tools if anything is missing or mismatched.
- `npm ls --depth=0` exits non-zero when anything declared is missing, broken or
  version-mismatched. Asking npm beats testing for known binaries: a tool added
  to `package.json` later is covered without touching this check. `npm ci` is
  reproducible but refuses to run when the lock file has drifted from
  `package.json`, so it falls back to `npm install` — a stale lock must not
  block a build that would otherwise complete.

---

- The **executable check** — Confirms each tool's command is present and
  runnable before the build starts using it.
- A clear message now beats a confusing "No such file or directory" halfway
  through the build.

---

### Step 2 — Prepare

- The **clean** — Removes the old `dist/` and creates it fresh.
- So nothing from a previous build can survive into this one — a source file
  deleted since would otherwise still be sitting in `dist/`.

---

### Step 3 — Minify and copy

- `minify_json()` — Shrinks a JSON file by reparsing and re-serialising it.
- Doubles as a syntax check: malformed JSON fails the build instead of
  shipping.

---

- The **file loop** — Walks every file under `src/` and handles it by
  extension.
- Uses `-print0` and `read -d ''` so paths containing spaces survive intact.
  Each extension is handled once, which is why adding a source file needs no
  change here:
  - **`.js`** — through `strip-template-css-comments.cjs`, which runs terser
    itself so the CSS comments inside the runtime stylesheets can be cut from
    the parse tree first. Comments of every other kind go the way terser's
    `--comments false` would take them.
  - **`.css`** — `csso --comments none`. csso keeps `/*! … */` comments unless
    told otherwise, the same trap terser sets.
  - **`.html`** — `html-minifier-terser` with whitespace collapsing. These
    pages lay out with grid and flex, where whitespace between elements is not
    rendered, so collapsing it is safe.
  - **`.json`** — `minify_json`.
  - **`.md` / `.MD`** — skipped. The documentation sits beside the code it
    explains rather than in a folder of its own, which is worth it for keeping
    the two together — but it is for whoever reads the source, not for whoever
    installs the extension, so it is the one thing under `src/` that does not
    ship.
  - **anything else** — copied as-is. Icons, and whatever is added later.

---

### Step 4 — Verify

- The **non-empty check** — Confirms every source file produced a counterpart
  with something in it.
- A tool can exit 0 having written nothing. Documentation is skipped here for
  the same reason it is skipped above.

---

- The **comment check** — Confirms no comment survived into `dist/`.
- The minifiers are all told to strip comments, but each one defaults to
  keeping a class of "important" comment, so this checks the result rather than
  trusting the flags. The scripts are **parsed rather than grepped**: each is
  printed twice, once keeping every comment and once keeping none, and
  identical output means there were none to keep. They are also checked for a
  bare `/*`, which nothing should leave behind now that the comments inside the
  runtime stylesheets are cut too. For CSS and HTML, quoted strings are removed
  first, so a file that merely *mentions* those characters is not mistaken for
  one carrying a comment.

---

- The **manifest check** — Confirms every file `manifest.json` points at exists.
- Content scripts, their stylesheets, the popup page and the icons. A missing
  one means the extension fails to load, which is worth catching here rather
  than in the browser.

---

- The **page check** — Confirms every file a built page loads exists.
- The manifest lists the scripts of the video pages only. The Manager, the
  Live Preview, the Conjugator and the popup each list their own in `<script>`
  and `<link>` tags, which the manifest check never sees. A misspelled or
  deleted file there builds cleanly and breaks one page in the browser, with
  nothing but a console error to say so. The Conjugator's rule files are the
  usual case: each has to be listed in the manifest and in three pages.
- Every `.html` file in `dist/` is read, found by walking the folder like the
  rest of the build, so a new page is checked without being named here. From
  each, the `src` of every `<script>` and the `href` of every `<link>` is
  taken, quoted or not, and resolved against the page's own folder, or
  against `dist/` when it starts with `/`. A query string or fragment is cut
  off first. An address with a scheme (`https:`, `data:`) or starting with
  `//` is not a file of the extension and is skipped.
- It checks that the file is there, not that the page lists everything it
  needs: a script left out of a page altogether is still only caught in the
  browser.

---

### Finish

- `total_bytes()` — Sums the real byte count of a directory.
- `du` reports disk blocks, which rounds every small file up to 4K and badly
  understates the saving.

---

## `strip-template-css-comments.cjs`

Minifies one source file, first removing the CSS comments written inside its
template literals.

**Why it exists.** Two pages build stylesheets at runtime — the palette is the
user's, so the rules that paint with it cannot be written into a `.css` file.
Those stylesheets are CSS held in template literals, and the comments in them
are as much a part of the source as any other, but no minifier touches them: to
terser they are ordinary string data, and csso never sees them because they are
not in a stylesheet yet. So the file is parsed, the comments are cut out of the
template segments, and the result is minified from the AST that came back.

Working on the parse tree rather than on the text is what keeps this honest:
terser tells a template segment from a regular string and from a regex, so a
`/*` written in either of those is left alone, and a CSS comment is only ever
removed from the one place it can actually be one.

**Note on its current state.** There are no CSS comments left anywhere in
`src/`, so the stripping pass now finds nothing on every file. The script is
still the build's only JavaScript minifier, and its stripping half is worth
keeping as a guard: the runtime stylesheet templates are still there in
`content/style-manager.js` and `manager/colors.js`, and a `/*` written into one
of them later would otherwise fail the comment check in step 4 with no hint
that the fix is to delete a CSS comment out of a string.

Usage: `node build/strip-template-css-comments.cjs <src> <out>`.

- `OWN_LINE_COMMENT` — Matches a comment that has a line to itself.
- Taken together with its indentation and its line break, so cutting it leaves
  no blank line behind. Tried first, so that the inline form below only ever
  has to deal with a comment that really does share its line with something.

---

- `INLINE_COMMENT` — Matches a comment sharing its line with a rule.
- Only the comment goes; every space around it is left exactly as it was.

---

- `looksLikeStylesheet(text)` — Does this template literal hold a stylesheet?
- Only the ones that do are touched, so a `/*` in a template that is prose — a
  message, a title, a tooltip — stays exactly as written. Cheap and
  deliberately strict: a stylesheet has braces and at least one declaration
  ending in a semicolon.

---

- `hasSplitComment(text)` — Is a comment cut in half by an interpolation?
- A `${…}` written inside a comment splits it in two: `/*` ends up in one
  segment and `*/` in the next, and neither half is a comment any parser would
  recognise. Cutting either half alone would leave the other stranded in the
  stylesheet, so this is refused rather than guessed at. Nothing in this source
  does it; refusing is how we find out if something ever starts.

---

- `strip(text)` — Removes both forms of comment from one piece of text.
- Own-line first, then inline.

---

- `walk(node, visit, seen)` — Visits every node in the parse tree.
- Without needing terser's own walker: the AST is a plain object graph, and a
  visited set keeps the parent links from looping.

---

- `main()` — Parse, strip, minify, write.
- Parses with `compress: false, mangle: false` to get an AST back untouched,
  walks it for template literals, and judges each **over the whole literal
  rather than segment by segment** — an interpolation splits one stylesheet
  into several segments, and the one holding a comment may carry no brace of
  its own. A split comment anywhere aborts the build with the offending text
  and an explanation. Otherwise the stripped AST is minified for real, with
  `compress`, `mangle`, and comments off.

---

# Part 3 — Reference

## What lands in `dist/`

| Source | Handled by | Result |
|---|---|---|
| `src/**/*.js` | `strip-template-css-comments.cjs` | compressed, mangled, comment-free |
| `src/**/*.css` | `csso --comments none` | minified |
| `src/**/*.html` | `html-minifier-terser` | whitespace collapsed, comments removed |
| `src/**/*.json` | node reparse | minified, and syntax-checked |
| `src/**/*.md`, `*.MD` | — | not shipped |
| anything else | `cp` | copied as-is |

## If you change the build

- Keep the code comment-free and update this document instead.
- A new source file type needs a branch in the case statement in step 3.
  Without one it falls through to `cp` and ships unprocessed.
- A new build tool goes in `TOOLS` as `package:version:executable` and nowhere
  else — the three checks around it read that list.
- Whatever minifies a new file type must be told to strip comments explicitly,
  and the check in step 4 has to learn about the extension, or comments will
  reach `dist/` unnoticed.
- Don't replace `STRIP_JS` with a plain terser call. It is the JavaScript
  minifier, not an optional pre-pass, and its stripping half is what keeps a
  CSS comment in a runtime stylesheet from failing the build.
