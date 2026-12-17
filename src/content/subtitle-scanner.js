// ===========================================================================
// subtitle-scanner.js
// ===========================================================================
//
// Finding the captions, matching the database against them, and drawing the
// result back into the page.

class SubtitleScanner {
  constructor(storage, ui) {
    this.storage = storage;
    this.ui = ui;
    this.debouncedScan = this.debounce(this.scan.bind(this), 0);
    this.observer = null;

    this.countingEnabled = true;
    this.sentenceBreak = SENTENCE_JOIN;
    this.sentenceTally = null;

    this.pieceSeq = 0;

    this.isAnimebook = window.location.href.includes('animebook.github.io');
    if (!this.isAnimebook) {
      this.isAsbplayer = window.location.href.includes('killergerbah.github.io') || window.location.href.includes('app.asbplayer.dev');
      if (!this.isAsbplayer) {
        this.isExternal = true;
      }
    }

    if (this.isAnimebook) {
      this.relevantSelector = '.current-caption, .caption-text, .sidebar-captions';
    } else if (this.isAsbplayer) {
      this.relevantSelector = '.subtitle-line, .asbplayer-subtitles, .asb-subtitles';
    } else {
      this.relevantSelector = '.asbplayer-subtitles';
    }

    this.usesClones = !this.isAnimebook && !location.protocol.endsWith('-extension:');

    this.initObserver();
  }

  initObserver() {
    this.observer = new MutationObserver((mutations) => {
      let shouldScan = false;

      for (const m of mutations) {
        if (this.usesClones && m.removedNodes.length) {
          for (const node of m.removedNodes) {
            if (node._pitchClone) node._pitchClone.remove();
          }
        }
        if (shouldScan) {
          if (!this.usesClones) break;
          continue;
        }
        if (this.isRelevantMutation(m)) shouldScan = true;
      }

      if (shouldScan) {
        if (this.ui) this.ui.close();
        this.debouncedScan();
      }
    });

    this.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  isRelevantMutation(m) {
    let target = m.target;
    if (target.nodeType === 3 && target.parentNode) target = target.parentNode;
    if (target.nodeType !== 1) return false;

    if (target.closest(this.relevantSelector)) {
      if (target.closest('.pitch-clone')) return false;
      if (this.usesClones && target.closest('.asbplayer-offscreen')) return false;
      return true;
    }

    for (const node of m.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(this.relevantSelector)) return true;
      if (node.querySelector(this.relevantSelector)) return true;
    }
    return false;
  }

  debounce(func, wait) {
    let timeout;
    return function (...args) {
      clearTimeout(timeout);
      timeout = setTimeout(() => func.apply(this, args), wait);
    };
  }

  captionSelector() {
    if (this.isAnimebook) return '.current-caption p, .sidebar-captions .caption-text p';
    if (this.isAsbplayer) return '.subtitle-line:not(.pitch-clone), span.asbplayer-subtitles:not(.pitch-clone), td.asb-subtitles span[data-track]';
    if (this.isExternal) return '.asbplayer-subtitles:not(.pitch-clone) > span:not(.pitch-clone)';
    return '';
  }

  scan() {
    const selector = this.captionSelector();
    if (!selector) return;

    let nodes = Array.from(document.querySelectorAll(selector));
    if (!nodes.length) return;

    if (this.usesClones) {
      nodes = nodes.filter(p => !p.closest('.asbplayer-offscreen'));
    }

    for (const group of this.groupCaptions(nodes)) {
      this.renderGroup(group);
    }
  }

  captionRootSelector() {
    if (this.isAnimebook) return '.current-caption, .caption-text';
    if (this.isAsbplayer) {
      return '.asbplayer-subtitles-container-bottom, .asbplayer-subtitles-container-top,'
        + ' td.asb-subtitles, video + div';
    }
    if (this.isExternal) {
      return '.asbplayer-subtitles-container-bottom, .asbplayer-subtitles-container-top';
    }
    return '';
  }

  groupCaptions(nodes) {
    const groups = [];
    const byRoot = new Map();
    const rootSelector = this.captionRootSelector();

    for (const p of nodes) {
      const root = (rootSelector && p.closest(rootSelector)) || p.parentNode || p;
      let byTrack = byRoot.get(root);
      if (!byTrack) {
        byTrack = new Map();
        byRoot.set(root, byTrack);
      }

      const track = (p.dataset && p.dataset.track !== undefined) ? p.dataset.track : '';
      let group = byTrack.get(track);
      if (!group) {
        group = [];
        byTrack.set(track, group);
        groups.push(group);
      }
      group.push(p);
    }
    return groups;
  }

  readCaption(p) {
    const isAsbTranscript = p.closest('td.asb-subtitles') !== null;
    const isAnimebookSidebar = p.closest('.sidebar-captions') !== null;
    let text;
    let textNode = null;

    for (let n of p.childNodes) {
      if (n.nodeType === 3 && n.nodeValue.trim() !== '') {
        textNode = n;
        break;
      }
    }

    if (this.usesClones && !isAsbTranscript) {
      if (textNode) {
        text = textNode.nodeValue;
      } else {
        text = Array.from(p.childNodes)
          .filter(n => !(n.nodeType === 1 && n.classList.contains('pitch-clone')))
          .map(n => n.textContent)
          .join('');
      }
    } else {
      if (textNode) {
        text = textNode.nodeValue;
      } else {
        text = Array.from(p.childNodes)
          /* The Set container is in this list for the same reason its pieces
             are, and it matters more than they do: it is the top-level child
             here, so leaving it out would read a whole Set's rendered text back
             as if the player had written it. */
          .filter(n => !(n.nodeType === 1 && (n.classList.contains('no-pitch') || n.className.includes('pitch-') || n.classList.contains('mora-drop') || n.classList.contains('symbol-mark') || n.classList.contains(SET_GROUP_CLASS))))
          .map(n => (n.nodeType === 3 ? n.nodeValue : n.textContent))
          .join('');
      }
    }

    text = text.trim();

    if (!text && p.querySelector(RENDERED_SPAN_SELECTOR)) {
      text = this.renderedText(p) || '';
    }

    return { p, textNode, text, isAsbTranscript, isAnimebookSidebar };
  }

  renderGroup(group) {
    const lines = group.map(p => this.readCaption(p)).filter(line => line.text);
    if (!lines.length) return;

    const ctx = this.buildContext(lines);

    const unchanged = lines.every(line =>
      this.renderedText(line.p) === line.text
      && this.renderedGroupText(line.p) === ctx.matchText);
    if (unchanged) return;

    const text = ctx.matchText;

    const allMatches = [];
    for (let i = 0; i < text.length; i++) {
      const reach = this.storage.matchReachFrom(text[i]);
      if (reach === 0) continue;
      const limit = Math.min(ctx.lineEnd[i], i + reach);
      for (let j = limit; j > i; j--) {
        const sub = text.slice(i, j);
        const entry = this.storage.getEntry(sub);
        if (entry) {
          allMatches.push({ start: i, end: j, text: sub, entry: entry });
        }
      }
    }

    const validMatches = pickMatches(text, allMatches);

    let cursor = 0;
    for (const match of validMatches) {
      if (cursor < match.start) this.emitPlain(ctx, cursor, match.start);

      if (match.entry.accent === 'Set') {
        ctx.flushBreak(this.emitSet(
          ctx, match.text, match.entry, match.start, match.end, 0, null));
      } else {
        const leadLine = ctx.lineOf(match.start);
        const tailLine = ctx.lineOf(match.end - 1);
        const drawn = { word: match.text, entry: match.entry };
        const shown = this.shared(match.text, match.entry);

        for (const mark of this.buildSymbolMarks(shown, 'prefix', drawn)) {
          ctx.append(leadLine, mark);
        }

        const noteOn = (span, isFirst) => this.applyNote(span, shown, isFirst);
        const kanaEnd = this.kanaDownstepEnd(match.text, match.entry.accent, match.entry.mora);
        let emitted;
        if (match.entry.accent === ACCENT_INFLECTIVE) {
          emitted = this.emitInflective(ctx, match.start, match.end, match.text, match.entry, noteOn, shown);
        } else if (kanaEnd != null) {
          emitted = this.emitKanaDownstep(ctx, match.start, match.end, match.text,
            this.getClassForAccent(match.entry.accent), kanaEnd, noteOn, shown);
        } else {
          emitted = this.emitSpan(ctx, match.start, match.end,
            this.getClassForAccent(match.entry.accent), noteOn);
        }

        if (match.entry.accent === 2 && match.entry.mora != null && kanaEnd == null) {
          const sup = document.createElement('span');
          sup.className = 'mora-drop';
          sup.dataset.mora = toSuperscript(match.entry.mora);
          ctx.append(tailLine, sup);
        }

        const inflectiveDrop = this.buildInflectiveDrop(emitted.layout);
        if (inflectiveDrop) ctx.append(tailLine, inflectiveDrop);

        for (const mark of this.buildSymbolMarks(shown, 'suffix', drawn)) {
          ctx.append(tailLine, mark);
        }

        ctx.flushBreak(emitted.pendingBreak);
      }

      cursor = match.end;
    }

    if (cursor < text.length) this.emitPlain(ctx, cursor, text.length);

    const isSidebar = lines.some(line => line.isAsbTranscript || line.isAnimebookSidebar);
    if (validMatches.length > 0 && !isSidebar) {
      this.countLine(ctx, validMatches);
    }

    for (const line of lines) {
      this.injectLine(line, ctx.matchText);
    }
  }

  subsetAt(word, subText, subEntry, depth) {
    return isSubsetEntry(word, subText, subEntry, depth);
  }

  /* How many levels of Set this one is, counting itself: 1 for a Set with no
     subset in it, 3 for one holding a subset that holds another. An overridden
     subset counts — it is drawn flat, but still in the braces of its level. */
  setHeight(word, entry, depth) {
    let height = 1;

    for (const piece of setPieces(word, entry.delimiters || [])) {
      const subEntry = this.storage.getEntry(piece.text);
      if (!this.subsetAt(word, piece.text, subEntry, depth)) continue;
      height = Math.max(height, 1 + this.setHeight(piece.text, subEntry, depth + 1));
    }

    return height;
  }

  /* Which pair a level is drawn in. Counted from the inside out: the innermost
     Set always takes the first pair and each one around it the next, so the
     brackets a caption uses depend on how deep the nesting actually goes rather
     than on where the whole thing starts. `(まま)` on its own, `[その(まま)]`
     once there is a subset, `{[その(まま)]です}` at full depth — the same word
     keeps the same braces at the bottom however much is built on top of it. */
  bracketsFor(depth, height) {
    const index = Math.min(SET_BRACKETS.length - 1, Math.max(0, height - 1 - depth));
    return SET_BRACKETS[index];
  }

  emitSet(ctx, word, entry, start, end, depth, tagParent, owner, height) {
    const delimiters = entry.delimiters || [];
    const overrides = entry.overrides || [];

    /* Measured once, at the top of the tree, and threaded down: every level of
       one Set has to be numbered against the same total, or a branch that
       happens to be shallower would restart the brackets halfway in. */
    if (height === undefined) height = this.setHeight(word, entry, depth);

    const [open, close] = this.bracketsFor(depth, height);

    const setUid = `s${++this.pieceSeq}`;
    const tagSet = (el) => {
      if (tagParent) tagParent(el);
      const held = el.dataset.setUid;
      el.dataset.setUid = held ? `${held} ${setUid}` : setUid;
      return el;
    };

    const leadLine = ctx.lineOf(start);
    const tailLine = ctx.lineOf(end - 1);

    /* Everything this Set draws — its own marks, both braces and every piece —
       goes inside one container, so the group is one element to the layout and
       one thing to hover, while each piece stays its own child and keeps being
       colored, marked and clicked on its own. A subset opens another
       container inside this one, which is what makes the nesting structural
       rather than just a matter of which braces got drawn. */
    ctx.openGroup(SET_GROUP_CLASS);

    const shown = this.shared(word, entry);

    for (const mark of this.buildSymbolMarks(shown, 'prefix')) {
      mark.dataset.setWord = word;
      ctx.append(leadLine, tagSet(mark));
    }

    ctx.append(leadLine, tagSet(this.buildBracket(open, shown, setUid, false)));

    let setBreak = null;

    for (const piece of setPieces(word, delimiters)) {
      const subEntry = this.storage.getEntry(piece.text);
      const subStart = start + piece.start;
      const subEnd = start + piece.end;

      const override = overrides[piece.idx] || { active: false };
      const subset = this.subsetAt(word, piece.text, subEntry, depth);

      const pendingBreak = (subset && !override.active)
        ? this.emitSet(ctx, piece.text, subEntry, subStart, subEnd, depth + 1, tagSet,
          { word, idx: piece.idx, outer: owner }, height)
        : this.emitSetPiece(ctx, {
          word, subEntry, depth, tagSet, override, owner,
          subText: piece.text,
          wordIdx: piece.idx,
          brackets: subset ? this.bracketsFor(depth + 1, height) : null,
          start: subStart, end: subEnd
        });

      if (piece.end < word.length) ctx.flushBreak(pendingBreak);
      else setBreak = pendingBreak;
    }

    ctx.append(tailLine, tagSet(this.buildBracket(close, shown, setUid, true)));

    for (const mark of this.buildSymbolMarks(shown, 'suffix')) {
      mark.dataset.setWord = word;
      ctx.append(tailLine, tagSet(mark));
    }

    ctx.closeGroup();

    return setBreak;
  }

  buildBracket(glyph, entry, setUid, dot) {
    const bracket = document.createElement('span');
    bracket.className = 'set-bracket';
    bracket.dataset.bracket = glyph;
    bracket.dataset.setGroup = setUid;
    this.applyNote(bracket, entry, dot);
    return bracket;
  }

  markParts(word, entry, depth, offset = 0, inherited = []) {
    const overrides = entry.overrides || [];
    const parts = [];
    const node = `m${++this.pieceSeq}`;

    for (const piece of setPieces(word, entry.delimiters)) {
      const subEntry = this.storage.getEntry(piece.text);
      const override = overrides[piece.idx] || { active: false };
      const start = offset + piece.start;

      if (this.subsetAt(word, piece.text, subEntry, depth)) {
        /* A subset says nothing about its own pieces unless this Set replaced
           it: with no rule here there is no reading of the group to show, so
           the chain passes through untouched and the subset's own readings stay
           the top row for the leaves under it. With a rule, that rule is a row
           of its own and the readings it replaced go below. */
        const rows = override.active
          ? [...inherited, { accent: override.accent, node }]
          : inherited;

        parts.push(...this.markParts(piece.text, subEntry, depth + 1, start, rows));
        continue;
      }

      /* What the piece reads with here, and — where a Set rule overwrote a
         reading the database already had — what it reads with on its own, a row
         further down. The second row is the piece's alone, never a neighbour's,
         so it takes an id of its own and never joins the mark beside it. */
      const rows = [...inherited, {
        accent: override.active ? override.accent : (subEntry ? subEntry.accent : undefined),
        node
      }];

      if (override.active && subEntry && subEntry.accent !== 'Set') {
        rows.push({ accent: subEntry.accent, node: `m${++this.pieceSeq}` });
      }

      parts.push({ start, end: offset + piece.end, rows });
    }
    return parts;
  }

  emitFlatGroup(ctx, group) {
    const { subText, subEntry, shown, start, depth, className, tagSub } = group;
    const spans = [];
    let pending = null;

    const parts = this.markParts(subText, subEntry, depth + 1, 0);

    /* The whole group carries the deepest part's row count, not each span its
       own: the rows are counted from the top, so a part with fewer marks has to
       reserve the same space under it or its marks would sit a row too low and
       the stack would come out ragged. The nesting limit is what keeps this
       inside MARK_ROWS_MAX; the clamp is there so that raising the limit
       without adding layers to the sheet drops the deepest row rather than
       silently unstacking the ones above it. */
    const deepest = parts.reduce((most, part) => Math.max(most, part.rows.length), 1);
    const rows = Math.min(MARK_ROWS_MAX, deepest);

    parts.forEach((part, i) => {
      if (pending) ctx.flushBreak(pending);
      const marks = this.markClasses(part, parts[i - 1], parts[i + 1], rows);

      const emitted = this.emitSpan(ctx, start + part.start, start + part.end, className,
        (span, isFirst, isLast) => {
          span.classList.add('set-flat-part', ...marks.always);
          /* A part broken over a line has a span each side of the break, and
             the seam it is cut at is the one it shares with its neighbour — so
             the cut goes on the fragment that actually touches it. The break
             itself ends the row: nothing stands beside it to run into. */
          if (isFirst) span.classList.add(...marks.left);
          if (isLast) span.classList.add(...marks.right);
          tagSub(span);
          this.applyNote(span, shown, isFirst && i === 0);
        });

      spans.push(...emitted.spans);
      pending = emitted.pendingBreak;
    });

    if (spans.length > 1) {
      const uid = `w${++this.pieceSeq}`;
      for (const span of spans) {
        span.dataset.word = subText;
        span.dataset.pieceUid = uid;
      }
    }

    return { spans, pendingBreak: pending };
  }

  /* The classes one part of a flattened group wears: the geometry class, the
     group's row count, a color per row it has, and the cuts. A row is cut only
     where it meets another mark on the same row that another Set handed out:
     the gap is there to say two marks are not one line, so it takes two marks
     to need one. Against the end of the group, or against a neighbour whose
     row is empty, the row is left flush — there is nothing there to be told
     apart from, and a gap would only shorten the mark against blank space. */
  markClasses(part, before, after, rows) {
    const always = ['pitch-mark', `mark-rows-${rows}`];
    const left = [];
    const right = [];

    part.rows.forEach((row, k) => {
      if (k >= rows) return;
      always.push(markColorClass(k, this.markKey(row.accent)));

      const cuts = (other) => !!other && !!other.rows[k] && other.rows[k].node !== row.node;
      if (cuts(before)) left.push(`mark${k}-cut-l`);
      if (cuts(after)) right.push(`mark${k}-cut-r`);
    });

    return { always, left, right };
  }

  emitSetPiece(ctx, piece) {
    const { word, subText, subEntry, wordIdx, depth, override,
      start, end, tagSet, owner, brackets } = piece;

    let subAccent = undefined;
    let subMora = null;
    let markClass = null;

    if (override.active) {
      subAccent = override.accent;
      subMora = override.mora;
      /* One row, and only one: a piece drawn in its own brackets has nothing
         above it that was replaced, so the single mark is the reading this
         override took the place of. */
      if (subEntry && !brackets && subEntry.accent !== undefined) {
        markClass = markColorClass(0, this.markKey(subEntry.accent));
      }
    } else if (subEntry) {
      subAccent = subEntry.accent;
      subMora = subEntry.mora;
    }

    const groupUid = brackets ? `s${++this.pieceSeq}` : null;

    const tagGroup = (el) => {
      if (!groupUid) return el;
      const held = el.dataset.setUid;
      el.dataset.setUid = held ? `${held} ${groupUid}` : groupUid;
      return el;
    };

    const ownerChain = owner ? this.ownerChain(owner) : null;

    const tagSub = (el) => {
      el.dataset.parentSet = word;
      el.dataset.setIdx = wordIdx;
      el.dataset.setDepth = depth;
      if (ownerChain) el.dataset.ownerChain = ownerChain;
      return tagGroup(tagSet(el));
    };

    const subLead = ctx.lineOf(start);
    const subTail = ctx.lineOf(end - 1);
    const drawn = brackets
      ? null
      : { word: subText, entry: override.active ? override : subEntry };
    const shown = this.shared(subText, subEntry);

    for (const mark of this.buildSymbolMarks(shown, 'prefix', drawn)) {
      if (brackets) mark.dataset.setWord = subText;
      ctx.append(subLead, tagSub(mark));
    }

    if (brackets) {
      ctx.append(subLead,
        tagGroup(tagSet(this.buildBracket(brackets[0], shown, groupUid, false))));
    }

    const className = this.getClassForAccent(subAccent);

    const decoratePiece = (span, isFirst) => {
      if (markClass) span.classList.add('pitch-mark', 'mark-rows-1', markClass);
      tagSub(span);
      this.applyNote(span, shown, isFirst);
    };

    const kanaEnd = brackets ? null : this.kanaDownstepEnd(subText, subAccent, subMora);

    let emitted;
    if (brackets) {
      emitted = this.emitFlatGroup(ctx, { subText, subEntry, shown, start, depth, className, tagSub });
    } else if (subAccent === ACCENT_INFLECTIVE) {
      emitted = this.emitInflective(ctx, start, end, subText,
        override.active ? override : subEntry, decoratePiece, shown);
    } else if (kanaEnd != null) {
      emitted = this.emitKanaDownstep(ctx, start, end, subText, className, kanaEnd,
        decoratePiece, shown);
    } else {
      emitted = this.emitSpan(ctx, start, end, className, decoratePiece);
    }

    if (subAccent === 2 && subMora != null && kanaEnd == null) {
      const sup = document.createElement('span');
      sup.className = 'mora-drop';
      sup.dataset.mora = toSuperscript(subMora);
      ctx.append(subTail, tagSub(sup));
    }

    const inflectiveDrop = this.buildInflectiveDrop(emitted.layout);
    if (inflectiveDrop) ctx.append(subTail, tagSub(inflectiveDrop));

    if (brackets) {
      ctx.append(subTail,
        tagGroup(tagSet(this.buildBracket(brackets[1], shown, groupUid, true))));
    }

    for (const mark of this.buildSymbolMarks(shown, 'suffix', drawn)) {
      if (brackets) mark.dataset.setWord = subText;
      ctx.append(subTail, tagSub(mark));
    }

    return emitted.pendingBreak;
  }

  ownerChain(owner) {
    const chain = [];
    for (let slot = owner; slot; slot = slot.outer) chain.push([slot.word, slot.idx]);
    return JSON.stringify(chain);
  }

  injectLine(line, groupText) {
    const { p, textNode, fragment } = line;

    if (this.usesClones && !line.isAsbTranscript) {
      let clone = p._pitchClone;
      if (!clone) {
        clone = document.createElement('span');
        clone.classList.add('pitch-clone');
        p._pitchClone = clone;
        clone._original = p;

        const compStyle = window.getComputedStyle(p);
        const origColor = p.style.color || compStyle.color;
        const origShadow = p.style.textShadow || compStyle.textShadow;

        p.style.setProperty('color', 'transparent', 'important');
        p.style.setProperty('text-shadow', 'none', 'important');
        p.style.setProperty('user-select', 'none', 'important');

        if (compStyle.position === 'static') {
          p.style.setProperty('position', 'relative', 'important');
        }

        if (compStyle.display === 'inline') {
          p.style.setProperty('display', 'inline-block', 'important');
        }

        clone.style.position = 'absolute';
        clone.style.top = '0';
        clone.style.left = '50%';
        clone.style.transform = 'translateX(-50%)';
        clone.style.width = 'max-content';
        clone.style.maxWidth = '100vw';
        clone.style.height = '100%';
        clone.style.textAlign = 'inherit';
        clone.style.whiteSpace = compStyle.whiteSpace;
        clone.style.setProperty('user-select', 'text', 'important');

        if (origColor) clone.style.setProperty('color', origColor, 'important');
        if (origShadow && origShadow !== 'none') clone.style.setProperty('text-shadow', origShadow, 'important');

        p.appendChild(clone);
      }

      clone._processedText = line.text;
      clone._processedGroup = groupText;
      clone.textContent = '';
      clone.appendChild(fragment);

    } else {
      if (textNode) {
        textNode.nodeValue = '';
      } else {
        p.textContent = '';
      }

      p.querySelectorAll(RENDERED_SPAN_SELECTOR).forEach(el => el.remove());

      p.appendChild(fragment);
      p.dataset.parsedText = line.text;
      p.dataset.parsedGroup = groupText;
    }
  }

  buildContext(lines) {
    const map = [];
    const breaks = new Map();
    let matchText = '';

    lines.forEach((line, idx) => {
      line.fragment = document.createDocumentFragment();
      for (let i = 0; i < line.text.length; i++) {
        const ch = line.text[i];
        if (ch === '\n' || ch === '\r') {
          if (!matchText.length) continue;
          const at = matchText.length - 1;
          breaks.set(at, (breaks.get(at) || '') + ch);
          continue;
        }
        map.push(idx);
        matchText += ch;
      }
    });

    const lineEnd = new Array(matchText.length);
    for (let k = matchText.length - 1; k >= 0; k--) {
      const cut = k === matchText.length - 1 || breaks.has(k) || map[k] !== map[k + 1];
      lineEnd[k] = cut ? k + 1 : lineEnd[k + 1];
    }

    /* Open groups, outermost first. A group is one container per line it
       reaches, not one container: a Set that straddles a line break cannot be
       a single element without pulling the second half up onto the first line,
       so it becomes one container on each side of the break. The map is filled
       lazily, so a line the group never reaches never gets an empty one. */
    const openGroups = [];

    const targetFor = (lineIdx) => {
      let parent = lines[lineIdx].fragment;

      for (const group of openGroups) {
        let held = group.byLine.get(lineIdx);
        if (!held) {
          held = document.createElement('span');
          held.className = group.className;
          parent.appendChild(held);
          group.byLine.set(lineIdx, held);
        }
        parent = held;
      }
      return parent;
    };

    const append = (lineIdx, node) => targetFor(lineIdx).appendChild(node);

    return {
      lines,
      matchText,
      breaks,
      lineEnd,
      append,
      lineOf: (k) => map[k],

      openGroup: (className) => openGroups.push({ className, byLine: new Map() }),
      closeGroup: () => openGroups.pop(),

      flushBreak: (pending) => {
        if (pending) append(pending.line, document.createTextNode(pending.chars));
      },

      piecesOf: (start, end) => {
        const out = [];
        for (let k = start; k < end; k++) {
          const last = out[out.length - 1];
          if (last && last.line === map[k] && !last.breakChars) {
            last.text += matchText[k];
          } else {
            out.push({ line: map[k], text: matchText[k], breakChars: null });
          }
          if (k < end - 1) {
            const chars = breaks.get(k);
            if (chars) out[out.length - 1].breakChars = chars;
          }
        }
        return out;
      },

      breakAfter: (k, line) => {
        const chars = breaks.get(k);
        return chars ? { line, chars } : null;
      }
    };
  }

  emitSpan(ctx, start, end, className, decorate) {
    const pieces = ctx.piecesOf(start, end);
    if (!pieces.length) return { spans: [], pendingBreak: null };

    const uid = pieces.length > 1 ? `w${++this.pieceSeq}` : null;
    const full = ctx.matchText.slice(start, end);
    const spans = [];

    pieces.forEach((piece, i) => {
      const span = document.createElement('span');
      span.textContent = piece.text;
      span.className = className;
      if (uid) {
        span.dataset.word = full;
        span.dataset.pieceUid = uid;
      }
      if (decorate) decorate(span, i === 0, i === pieces.length - 1);
      ctx.append(piece.line, span);
      spans.push(span);
      if (piece.breakChars) {
        ctx.append(piece.line, document.createTextNode(piece.breakChars));
      }
    });

    return { spans, pendingBreak: ctx.breakAfter(end - 1, pieces[pieces.length - 1].line) };
  }

  emitInflective(ctx, start, end, word, entry, decorate, noted = entry) {
    const layout = inflectiveLayout(word, entry);
    const highClass = {
      kifuku: ACCENT_TYPES.Inflective.class,
      atamadaka: ACCENT_TYPES[1].class,
      heiban: ACCENT_TYPES[0].class
    }[layout.tone];

    const classes = {
      high: highClass,
      low: ACCENT_TYPES.null.class,
      odaka: ACCENT_TYPES[3].class,
      heibanNoun: ACCENT_TYPES[0].class,
      atamadakaNoun: ACCENT_TYPES[1].class
    };
    const segments = inflectiveSegments(end - start, layout)
      .map(([from, to, kind]) => [start + from, start + to, classes[kind]]);

    const emitted = this.emitSegments(ctx, word, segments,
      this.inflectiveClasses(layout), decorate, noted);
    return { ...emitted, layout };
  }

  kanaDownstepEnd(word, accent, mora) {
    if (!KANA_ONLY.test(word)) return null;
    const drop = accent === 1 ? 1 : (accent === 2 ? mora : null);
    const units = inflectiveUnits(word);
    if (!Number.isInteger(drop) || drop < 1 || drop >= units.length) return null;
    return units[drop - 1].end;
  }

  emitKanaDownstep(ctx, start, end, word, highClass, highEnd, decorate, noted) {
    const segments = [
      [start, start + highEnd, highClass],
      [start + highEnd, end, ACCENT_TYPES.null.class]
    ];
    return this.emitSegments(ctx, word, segments, [], decorate, noted);
  }

  emitSegments(ctx, word, segments, marks, decorate, noted) {
    const spans = [];
    let pending = null;
    for (const [from, to, className] of segments) {
      if (pending) ctx.flushBreak(pending);
      const emitted = this.emitSpan(ctx, from, to, className,
        marks.length ? (span) => span.classList.add(...marks) : null);
      spans.push(...emitted.spans);
      pending = emitted.pendingBreak;
    }

    const noteAt = this.inflectiveNoteAt(spans);
    if (noteAt.x != null && noted && noted.note) {
      spans[noteAt.index].style.setProperty('--note-x', noteAt.x);
    }

    const uid = spans.length > 1 ? `w${++this.pieceSeq}` : null;
    spans.forEach((span, i) => {
      if (uid) {
        span.dataset.word = word;
        span.dataset.pieceUid = uid;
      }
      if (i > 0) span.classList.add('inflective-join-l');
      if (i < spans.length - 1) span.classList.add('inflective-join-r');
      if (decorate) decorate(span, i === noteAt.index);
    });

    return { spans, pendingBreak: pending };
  }

  inflectiveNoteAt(spans) {
    if (spans.length < 2) return { index: 0, x: null };
    const half = spans.reduce((n, span) => n + span.textContent.length, 0) / 2;
    let before = 0;
    for (let i = 0; i < spans.length; i++) {
      const length = spans[i].textContent.length;
      if (before + length >= half) {
        return { index: i, x: `${((half - before) / length * 100).toFixed(2)}%` };
      }
      before += length;
    }
    return { index: 0, x: null };
  }

  inflectiveClasses(layout) {
    return layout.tone === 'kifuku' ? ['inflective-word'] : ['inflective-word', 'inflective-chip'];
  }

  hasInflectiveChip(word, entry) {
    return !!entry && entry.accent === ACCENT_INFLECTIVE
      && this.inflectiveClasses(inflectiveLayout(word, entry)).includes('inflective-chip');
  }

  buildInflectiveDrop(layout) {
    if (!layout || layout.superscript == null) return null;
    const sup = document.createElement('span');
    sup.className = `mora-drop mora-${layout.tone}`;
    sup.classList.add(...this.inflectiveClasses(layout));
    sup.dataset.mora = toSuperscript(layout.superscript);
    return sup;
  }

  emitPlain(ctx, start, end) {
    for (let k = start; k < end; k++) {
      const line = ctx.lineOf(k);
      const span = document.createElement('span');
      span.textContent = ctx.matchText[k];
      span.className = 'no-pitch';
      ctx.append(line, span);
      ctx.flushBreak(ctx.breakAfter(k, line));
    }
  }

  getClassForAccent(val) {
    return accentClassOf(val);
  }

  /* Which color a mark is drawn in, as the one letter the row classes are named
     by. Read off the text color's own class so a mark can never disagree with
     the accent it stands for, with `u` for the two readings that have no pitch
     — a word the database has nothing for, and one saved as Unknown — so that a
     mark saying "something was replaced here" is still drawn. */
  markKey(val) {
    const cls = this.getClassForAccent(val);
    return cls === 'no-pitch' ? 'u' : cls.replace('pitch-', '');
  }

  shared(word, entry) {
    return sharedView(this.storage.db, word, entry);
  }

  buildSymbolMarks(src, role, drawn = null) {
    if (!src) return [];

    const marks = attachedSymbols(src, this.storage.symbols)
      .filter(({ sym }) => sym.role === role)
      .map(({ sym, held, idx }) => this.buildSymbolMark(sym, held, idx))
      .filter(mark => mark !== null);

    if (marks.length && drawn && this.hasInflectiveChip(drawn.word, drawn.entry)) {
      marks.forEach(mark => mark.classList.add('inflective-mark'));
    }
    return marks;
  }

  buildSymbolMark(sym, held, idx) {
    const spec = SYMBOL_ROLES[sym.role];
    if (!spec) return null;

    const span = document.createElement('span');
    span.className = `symbol-mark affix-${spec.side}`;
    span.dataset.symbolId = sym.id;
    span.dataset.symbolIdx = idx;

    if (sym.kind === 'numeric') {
      if (held.mora == null) return null;
      span.dataset.mora = sym.script === 'super'
        ? toSuperscript(held.mora)
        : toSubscript(held.mora);
    } else {
      if (!sym.symbol) return null;
      span.dataset.bracket = sym.symbol;
    }

    span.title = sym.description || '';

    span.dataset.role = sym.role;
    return span;
  }

  applyNote(span, entry, dot = true) {
    const note = entry && entry.note;
    if (!note) return;
    span.title = note;
    if (dot) span.classList.add('has-note');
  }

  countLine(ctx, matches) {
    if (!this.countingEnabled) return;

    const source = this.sentenceSource(ctx, matches);
    const { added, changed } = this.storage.recordSentences(source.spans, source.text);
    this.storage.incrementCounts(added);

    if (!this.sentenceTally) return;
    for (const word of changed) this.sentenceTally.add(word);
  }

  sentenceSource(ctx, matches) {
    const source = ctx.matchText;
    const last = source.length - 1;

    const insideWord = new Set();
    for (const match of matches) {
      for (let k = match.start; k < match.end - 1; k++) insideWord.add(k);
    }

    const at = [];
    let text = '';
    for (let k = 0; k <= last; k++) {
      at.push(text.length);
      text += source[k];

      if (k === last || insideWord.has(k)) continue;
      if (!ctx.breaks.has(k) && ctx.lineOf(k) === ctx.lineOf(k + 1)) continue;
      if (this.sentenceBreak === SENTENCE_JOIN
        && (/\s/.test(source[k]) || /\s/.test(source[k + 1]))) continue;

      text += this.sentenceBreak;
    }

    const spans = matches.map(match => ({
      word: match.text,
      start: at[match.start],
      end: at[match.end - 1] + 1
    }));
    return { text, spans };
  }

  renderedText(p) {
    return p._pitchClone ? p._pitchClone._processedText : p.dataset.parsedText;
  }

  renderedGroupText(p) {
    return p._pitchClone ? p._pitchClone._processedGroup : p.dataset.parsedGroup;
  }

  resetCaption(p) {
    p.style.removeProperty('color');
    p.style.removeProperty('text-shadow');
    p.style.removeProperty('position');
    p.style.removeProperty('display');

    if (p._pitchClone) {
      p._pitchClone.remove();
      delete p._pitchClone;
      return;
    }
    if (p.dataset.parsedText) {
      p.textContent = p.dataset.parsedText;
      delete p.dataset.parsedText;
      delete p.dataset.parsedGroup;
    }
  }

  refresh(changedWords = null) {
    const selector = this.captionSelector();
    if (!selector) return;

    const targeted = changedWords && changedWords.size <= TARGETED_REFRESH_LIMIT;

    for (const group of this.groupCaptions(Array.from(document.querySelectorAll(selector)))) {
      const rendered = group.map(p => this.renderedGroupText(p)).find(t => t);
      if (!rendered) continue;
      if (targeted && !this.textHoldsAny(rendered, changedWords)) continue;
      group.forEach(p => this.resetCaption(p));
    }

    this.scan();
    this.observer.takeRecords();
  }

  textHoldsAny(text, words) {
    for (const word of words) {
      if (text.includes(word)) return true;
    }
    return false;
  }
}
