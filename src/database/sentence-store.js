// =============================================================================
// sentence-store.js — the lines each word has been seen in
// =============================================================================
//
// { "食べる": { list: ["ご飯を食べる", …], dates: [1760000000000, …], auto: false } }
//
// Sharded exactly like the word store and by the same hash, but kept apart
// from it.

const PITCH_SENT_PREFIX = 'pitchSent_';

const PITCH_SENT_KEYS = pitchShardKeyList(PITCH_SENT_PREFIX);

const SENTENCE_HISTORY = 5;

const SENTENCE_CONTEXT = 100;

const SENTENCE_ENDERS = '。｡！？!?';

const SENTENCE_CLOSERS = '」』）)】］]〕》〉”’';

const SENTENCE_BREAK = '\n';

const SENTENCE_JOIN = ' ';

const SENTENCE_FILLER = /[\s\p{P}\p{S}]/gu;

function sentenceReachBefore(text, at) {
  const floor = Math.max(0, at - SENTENCE_CONTEXT);

  for (let i = at - 1; i >= floor; i--) {
    const ch = text[i];
    if (ch !== SENTENCE_BREAK && !SENTENCE_ENDERS.includes(ch)) continue;

    let from = i + 1;
    while (from < at && SENTENCE_CLOSERS.includes(text[from])) from++;
    return at - from;
  }
  return at - floor;
}

function sentenceReachAfter(text, at) {
  const ceiling = Math.min(text.length, at + SENTENCE_CONTEXT);

  for (let i = at; i < ceiling; i++) {
    const ch = text[i];
    if (ch === SENTENCE_BREAK) return i - at;
    if (!SENTENCE_ENDERS.includes(ch)) continue;

    let to = i + 1;
    while (to < text.length
      && (SENTENCE_ENDERS.includes(text[to]) || SENTENCE_CLOSERS.includes(text[to]))) to++;
    return to - at;
  }
  return ceiling - at;
}

function sentenceSplitsPair(text, at) {
  if (at <= 0 || at >= text.length) return false;
  const lead = text.charCodeAt(at - 1);
  const trail = text.charCodeAt(at);
  return lead >= 0xD800 && lead <= 0xDBFF && trail >= 0xDC00 && trail <= 0xDFFF;
}

function sentenceExcerpt(text, start, end) {
  const before = sentenceReachBefore(text, start);
  const after = sentenceReachAfter(text, end);

  let left = Math.min(before, SENTENCE_CONTEXT / 2);
  let right = Math.min(after, SENTENCE_CONTEXT / 2);
  left += Math.min(before - left, SENTENCE_CONTEXT - left - right);
  right += Math.min(after - right, SENTENCE_CONTEXT - left - right);

  let from = start - left;
  let to = end + right;
  if (from < start && sentenceSplitsPair(text, from)) from++;
  if (to > end && sentenceSplitsPair(text, to)) to--;

  return text.slice(from, to).trim();
}

function sentenceIsBare(line, word) {
  return line.replace(SENTENCE_FILLER, '').length
    <= word.replace(SENTENCE_FILLER, '').length;
}

function mergeSentence(list, line, dates = [], stamp = null) {
  if (list.some(held => held.includes(line))) return null;

  const held = list.map((text, i) => ({ text, date: dates[i] ?? null }));

  const merged = [];
  let placed = false;
  for (const item of held) {
    if (!line.includes(item.text)) merged.push(item);
    else if (!placed) {
      merged.push({ text: line, date: item.date });
      placed = true;
    }
  }

  const kept = placed
    ? merged
    : [{ text: line, date: stamp }, ...held].slice(0, SENTENCE_HISTORY);

  return {
    list: kept.map(item => item.text),
    dates: kept.map(item => item.date),
    added: !placed
  };
}

function sentenceDates(record) {
  const list = (record && Array.isArray(record.list)) ? record.list : [];
  const dates = (record && Array.isArray(record.dates)) ? record.dates : [];

  return list.map((line, i) => (typeof dates[i] === 'number' ? dates[i] : null));
}

function sentenceLastSeen(record) {
  return sentenceDates(record).reduce((latest, date) => Math.max(latest, date || 0), 0);
}

function pitchSentKey(word) {
  return PITCH_SENT_KEYS[pitchShardIndex(word)];
}

function isPitchSentKey(key) {
  return key.startsWith(PITCH_SENT_PREFIX);
}

async function loadPitchSentences() {
  const stored = await chrome.storage.local.get(PITCH_SENT_KEYS);
  const sentences = {};
  for (const key of PITCH_SENT_KEYS) Object.assign(sentences, stored[key]);
  return sentences;
}

function pitchSentShardsFor(sentences, words) {
  return shardsFor(sentences, words, pitchSentKey);
}

function pitchAllSentShards(sentences) {
  return allShardsFor(sentences, PITCH_SENT_KEYS, pitchSentKey);
}
