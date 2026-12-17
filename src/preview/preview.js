let scanner = null;
let previewUi = null;

const PREVIEW_DEBOUNCE_MS = 200;

const PREVIEW_SENTENCES_LABEL = 'Update entry sentences';
const PREVIEW_SENTENCES_NONE = 'Nothing new';
const PREVIEW_SENTENCES_DONE_MS = 1500;

const PREVIEW_DEFAULTS = {
  align: 'center',
  fontSize: 64
};

const PREVIEW_ALIGNMENTS = ['left', 'center', 'right'];

const PREVIEW_FONT_MIN = 8;
const PREVIEW_FONT_MAX = 120;

const previewQuery = new URLSearchParams(location.search);

let previewSettings = { ...PREVIEW_DEFAULTS };
let previewReady = false;
let previewRenderTimer = null;
let sentencesDoneTimer = null;
let sentencesRecordedFor = null;

const previewInput = document.getElementById('preview-input');
const previewOutput = document.getElementById('preview-output');
const sentenceButton = document.getElementById('opt-sentences');
const fontSizeInput = document.getElementById('opt-font-size');
const alignChecks = document.querySelectorAll('.segment-check');

function clampFontSize(value) {
  const size = Math.round(Number(value));
  if (!Number.isFinite(size) || size <= 0) return null;
  return Math.min(PREVIEW_FONT_MAX, Math.max(PREVIEW_FONT_MIN, size));
}

function normalizePreviewSettings(stored) {
  const held = stored || {};
  return {
    align: PREVIEW_ALIGNMENTS.includes(held.align) ? held.align : PREVIEW_DEFAULTS.align,
    fontSize: clampFontSize(held.fontSize) || PREVIEW_DEFAULTS.fontSize
  };
}

function savePreviewSettings() {
  chrome.storage.local.set({ previewSettings: previewSettings });
}

function syncControls() {
  fontSizeInput.value = previewSettings.fontSize;
  for (const check of alignChecks) {
    check.checked = check.value === previewSettings.align;
  }
}

function applyAlignment() {
  previewOutput.className = `asbplayer-subtitles align-${previewSettings.align}`;
}

function applyFontSize() {
  document.documentElement.style.setProperty(
    '--preview-font-size', `${previewSettings.fontSize}px`);
}

function syncSentenceButton() {
  sentenceButton.disabled = !previewInput.value.trim()
    || previewInput.value === sentencesRecordedFor;
}

function sentencesDoneLabel(count) {
  if (count === 0) return PREVIEW_SENTENCES_NONE;
  return count === 1 ? '1 entry updated' : `${count} entries updated`;
}

function updateSentences() {
  if (!previewReady || sentenceButton.disabled) return;
  if (previewRenderTimer) {
    clearTimeout(previewRenderTimer);
    previewRenderTimer = null;
  }

  const updated = new Set();
  scanner.sentenceTally = updated;
  scanner.countingEnabled = true;
  try {
    renderLines();
  } finally {
    scanner.countingEnabled = false;
    scanner.sentenceTally = null;
  }
  sentencesRecordedFor = previewInput.value;
  syncSentenceButton();

  sentenceButton.textContent = sentencesDoneLabel(updated.size);
  sentenceButton.classList.toggle('is-done', updated.size > 0);
  clearTimeout(sentencesDoneTimer);
  sentencesDoneTimer = setTimeout(() => {
    sentenceButton.textContent = PREVIEW_SENTENCES_LABEL;
    sentenceButton.classList.remove('is-done');
  }, PREVIEW_SENTENCES_DONE_MS);
}

function renderLines() {
  if (!previewReady) return;

  previewOutput.textContent = '';

  for (const line of previewInput.value.split(/\r?\n/)) {
    const span = document.createElement('span');
    span.textContent = line;
    previewOutput.appendChild(span);
  }

  scanner.scan();
}

function seedFromQuery() {
  const seed = previewQuery.get('text');
  if (seed) previewInput.value = seed;
}

function queueRender() {
  if (previewRenderTimer) clearTimeout(previewRenderTimer);
  previewRenderTimer = setTimeout(() => {
    previewRenderTimer = null;
    renderLines();
  }, PREVIEW_DEBOUNCE_MS);
}

previewInput.addEventListener('input', () => {
  syncSentenceButton();
  queueRender();
});

sentenceButton.addEventListener('click', updateSentences);

fontSizeInput.addEventListener('input', () => {
  const size = clampFontSize(fontSizeInput.value);
  if (size === null) return;
  previewSettings.fontSize = size;
  applyFontSize();
  savePreviewSettings();
});

fontSizeInput.addEventListener('blur', () => {
  fontSizeInput.value = previewSettings.fontSize;
});

for (const check of alignChecks) {
  check.addEventListener('change', () => {
    if (!check.checked) return;
    previewSettings.align = check.value;
    applyAlignment();
    savePreviewSettings();
  });
}

function loadPreviewSettings() {
  return new Promise(resolve => {
    chrome.storage.local.get('previewSettings', (data) => {
      previewSettings = normalizePreviewSettings(data.previewSettings);
      applyFontSize();
      syncControls();
      applyAlignment();
      resolve();
    });
  });
}

const previewStyles = new StyleManager();
const previewStorage = new PitchStorage(changedWords =>
  previewUi?.keepOpenThrough(() => scanner?.refresh(changedWords)));
previewUi = new PitchUI(previewStorage);
scanner = new SubtitleScanner(previewStorage, previewUi);
scanner.countingEnabled = false;
scanner.sentenceBreak = SENTENCE_BREAK;

seedFromQuery();
syncSentenceButton();
previewInput.focus();

Promise.allSettled([loadPreviewSettings(), previewStyles.ready, previewStorage.ready]).then(() => {
  previewReady = true;
  renderLines();
});
