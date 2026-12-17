const JAPANESE_CHAR = /[ぁ-ゖゝゞァ-ヺー-ヾ々-〇㐀-䶿一-鿿豈-﫿ｦ-ﾟ]/;

function matchUnits(text) {
  return inflectiveUnits(text).length;
}

function matchUnparsedStep(text, start) {
  let end = start + 1;
  while (end < text.length && INFLECTIVE_SMALL_KANA.includes(text[end])) end++;
  const japanese = JAPANESE_CHAR.test(text.slice(start, end));
  return { end, points: japanese ? -1 : 0, pieces: japanese ? 1 : 0 };
}

function matchSplitBetter(split, current) {
  if (!current) return true;
  if (split.points !== current.points) return split.points > current.points;
  if (split.count !== current.count) return split.count < current.count;
  for (let k = 0; k < split.words.length && k < current.words.length; k++) {
    const a = split.words[k];
    const b = current.words[k];
    if (a === b) continue;
    const lengthA = a.end - a.start;
    const lengthB = b.end - b.start;
    if (lengthA !== lengthB) return lengthA > lengthB;
    if (a.start !== b.start) return a.start < b.start;
  }
  return false;
}

function pickMatches(text, matches) {
  if (!text.length) return [];
  const byStart = Array.from({ length: text.length }, () => []);
  for (const match of matches) byStart[match.start].push(match);

  const best = new Array(text.length + 1);
  best[0] = { points: 0, count: 0, words: [] };
  const offer = (at, split) => {
    if (matchSplitBetter(split, best[at])) best[at] = split;
  };

  for (let i = 0; i < text.length; i++) {
    const here = best[i];
    if (!here) continue;
    for (const match of byStart[i]) {
      offer(match.end, {
        points: here.points + matchUnits(match.text),
        count: here.count + 1,
        words: here.words.concat(match)
      });
    }
    const step = matchUnparsedStep(text, i);
    offer(step.end, {
      points: here.points + step.points,
      count: here.count + step.pieces,
      words: here.words
    });
  }
  return best[text.length].words;
}
