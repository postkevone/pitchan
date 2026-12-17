// ===========================================================================
// sets.js
// ===========================================================================
//
// Sets: words split into several sub-words, each able to override the pitch
// stored for it.

function setWordCount(entry) {
  return entry.delimiters ? entry.delimiters.length + 1 : MIN_SET_LENGTH;
}

function setSubWords(word, entry) {
  return setPieces(word, entry.delimiters).map(piece => piece.text);
}

function setNestingBelow(word, delimiters) {
  let deepest = 0;

  for (const piece of setPieces(word, delimiters)) {
    if (piece.text === word) continue;
    const entry = view[piece.text];
    if (!entry || entry.accent !== 'Set') continue;

    const below = 1 + setNestingBelow(piece.text, entry.delimiters);
    if (below > deepest) deepest = below;
  }
  return deepest;
}

function isSubsetPiece(word, sub) {
  if (sub === word) return false;
  const entry = view[sub];
  return !!entry && entry.accent === 'Set';
}

function drawnPiece(word, entry, idx, sub) {
  const override = (entry.overrides || [])[idx];
  return (override && override.active) ? override : view[sub];
}

function hasSubset(word, entry) {
  if (!entry || entry.accent !== 'Set') return false;
  return setSubWords(word, entry).some(sub => isSubsetPiece(word, sub));
}

function subsetRunIndices(word, entry, level = 0) {
  const flagged = new Set();
  if (!entry || entry.accent !== 'Set') return flagged;
  if (level >= SET_NEST_DEPTH) return flagged;

  const pieces = setSubWords(word, entry);

  for (let i = 0; i < pieces.length; i++) {
    let run = pieces[i];
    for (let j = i + 1; j < pieces.length; j++) {
      run += pieces[j];
      if (run === word || !isSubsetPiece(word, run)) continue;
      if (level + 1 + setNestingBelow(run, view[run].delimiters) > SET_NEST_DEPTH) continue;
      for (let k = i; k <= j; k++) flagged.add(k);
    }
  }

  pieces.forEach((sub, idx) => {
    if (isSubsetPiece(word, sub) && couldHoldSubset(sub, view[sub], level + 1)) flagged.add(idx);
  });

  return flagged;
}

function couldHoldSubset(word, entry, level = 0) {
  return subsetRunIndices(word, entry, level).size > 0;
}

function pieceHasAccent(piece, item) {
  if (item.missing) return !piece;
  if (!piece || piece.accent !== item.accent) return false;
  return item.heiban === undefined || !!piece.heiban === item.heiban;
}

function setHoldsAccent(word, entry, item, overridden, level = 0) {
  if (!entry || entry.accent !== 'Set') return false;

  const overrides = entry.overrides || [];

  return setSubWords(word, entry).some((sub, idx) => {
    const override = overrides[idx];
    const active = !!(override && override.active);

    if (!active && isSubsetPiece(word, sub)) {
      return level < SET_NEST_DEPTH
        && setHoldsAccent(sub, view[sub], item, overridden, level + 1);
    }

    if (overridden) return active && pieceHasAccent(override, item);
    return !active && pieceHasAccent(view[sub], item);
  });
}

function isRedundantOverride(override, entry) {
  if (!override || !override.active || !entry) return false;
  if (override.accent !== entry.accent) return false;
  if (override.accent === 2 || override.accent === ACCENT_INFLECTIVE) {
    if ((override.mora ?? null) !== (entry.mora ?? null)) return false;
  }
  if (override.accent === ACCENT_INFLECTIVE) {
    if (!!override.heiban !== !!entry.heiban) return false;
    if (!!override.odaka !== !!entry.odaka) return false;
    if (!!override.heibanNoun !== !!entry.heibanNoun) return false;
    if (!!override.atamadakaNoun !== !!entry.atamadakaNoun) return false;
    if ((override.reading || '') !== (entry.reading || '')) return false;
  }
  return true;
}

function hasRedundantOverride(word, entry) {
  if (!entry || entry.accent !== 'Set') return false;
  const overrides = entry.overrides || [];
  return setSubWords(word, entry).some((sub, i) => isRedundantOverride(overrides[i], view[sub]));
}
