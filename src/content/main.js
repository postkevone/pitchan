// ===========================================================================
// main.js
// ===========================================================================
//
// The scanner binding and its keyboard shortcut, and the startup that decides
// whether this page is one the extension runs on at all. Loaded last.

let scanner = null;

window.addEventListener('keydown', (e) => {
  if (noteEditor.isOpen || conjugationReport.isOpen) return;
  if (e.altKey && e.code === 'KeyR') scanner?.refresh();
}, true);

const currentURL = window.location.href;

chrome.storage.local.get("urlConfig", (data) => {
  let activePatterns = [];
  const config = data.urlConfig || {};
  const disabledDefaults = config.disabledDefaults || DEFAULT_PATTERNS.slice(3);
  const customPatterns = config.customPatterns || [];

  DEFAULT_PATTERNS.forEach(str => {
    if (!disabledDefaults.includes(str)) {
      activePatterns.push(new RegExp(str));
    }
  });

  customPatterns.forEach(item => {
    if (item.enabled) {
      try {
        activePatterns.push(new RegExp(item.pattern));
      } catch (e) {
        console.warn("Invalid custom regex:", item.pattern);
      }
    }
  });

  const isSupported = activePatterns.some(regex => regex.test(currentURL));

  if (!isSupported || window.__abPitchTrackerLoaded) return;
  window.__abPitchTrackerLoaded = true;

  new VideoManager();

  whenSubtitlesExist(startTracker);
});

function startTracker() {
  new StyleManager();
  let ui = null;
  const storage = new PitchStorage(changedWords =>
    ui?.keepOpenThrough(() => scanner?.refresh(changedWords)));
  ui = new PitchUI(storage);
  scanner = new SubtitleScanner(storage, ui);
}

function whenSubtitlesExist(callback) {
  const SUBTITLE_ROOTS = '.current-caption, .sidebar-captions, .subtitle-line, .asbplayer-subtitles, .asb-subtitles';

  if (document.querySelector(SUBTITLE_ROOTS)) {
    callback();
    return;
  }

  let checkQueued = false;
  const observer = new MutationObserver(() => {
    if (checkQueued) return;
    checkQueued = true;
    setTimeout(() => {
      checkQueued = false;
      if (!document.querySelector(SUBTITLE_ROOTS)) return;
      observer.disconnect();
      callback();
    }, SUBTITLE_POLL_MS);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}
