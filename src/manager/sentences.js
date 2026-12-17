// ===========================================================================
// sentences.js
// ===========================================================================
//
// The example sentences a word has been seen in, opened from its count.

const sentenceViewerEl = document.getElementById('ab-sentence-viewer');
const sentenceViewerWord = sentenceViewerEl.querySelector('.ab-note-word');
const sentenceViewerList = sentenceViewerEl.querySelector('.ab-sentence-list');
const sentenceAutoToggle = document.getElementById('sentence-auto-toggle');

const SENTENCE_EMPTY_TEXT = 'No sentences.';

let sentenceViewerTarget = null;

function sentenceAutoOn(word) {
  const record = sentences[word];
  return !record || record.auto !== false;
}

function sentenceCount(word) {
  const record = sentences[word];
  return (record && record.list) ? record.list.length : 0;
}

function sentenceItemNode(line, date) {
  const item = document.createElement('div');
  item.className = 'ab-sentence-item';

  const text = document.createElement('div');
  text.className = 'ab-sentence-text';
  text.textContent = line;
  item.appendChild(text);

  const stamp = document.createElement('span');
  stamp.className = 'ab-sentence-date';
  stamp.textContent = formatDate(date);
  item.appendChild(stamp);

  return item;
}

function renderSentenceViewer() {
  const word = sentenceViewerTarget;
  if (!word) return;

  const record = sentences[word];
  const list = (record && record.list) || [];
  const dates = sentenceDates(record);

  sentenceAutoToggle.checked = sentenceAutoOn(word);
  sentenceViewerList.textContent = '';

  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'ab-sentence-empty';
    empty.textContent = SENTENCE_EMPTY_TEXT;
    sentenceViewerList.appendChild(empty);
  }

  list.forEach((line, i) => sentenceViewerList.appendChild(sentenceItemNode(line, dates[i])));
}

function openSentenceViewer(word) {
  if (!db[word] && !conj[word]) return;

  sentenceViewerTarget = word;
  sentenceViewerWord.textContent = word;
  renderSentenceViewer();
  sentenceViewerList.scrollTop = 0;
  sentenceViewerEl.classList.add('is-open');
  sentenceAutoToggle.focus();
}

function closeSentenceViewer() {
  if (!sentenceViewerTarget) return;

  sentenceViewerTarget = null;
  sentenceViewerList.textContent = '';
  sentenceViewerEl.classList.remove('is-open');
}

sentenceAutoToggle.addEventListener('change', () => {
  const word = sentenceViewerTarget;
  if (!word) return;

  const on = sentenceAutoToggle.checked;
  const record = sentences[word] || (sentences[word] = {});

  if (on) delete record.auto;
  else record.auto = false;

  if (on && !record.list) delete sentences[word];

  saveSentences([word]);
  listDataStale = true;
  if (listFilterOn('manual')) renderList();
});

sentenceViewerEl.addEventListener('click', (e) => {
  if (e.target === sentenceViewerEl) closeSentenceViewer();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !sentenceViewerTarget) return;
  e.preventDefault();
  closeSentenceViewer();
});
