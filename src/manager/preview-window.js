const PREVIEW_WINDOW_WIDTH = 890;
const PREVIEW_WINDOW_HEIGHT = 520;

let previewWindowId = null;

function previewWindowUrl(word) {
  return chrome.runtime.getURL(`preview/preview.html?text=${encodeURIComponent(word)}`);
}

function openPreviewWindow(word) {
  if (!word) return;
  if (previewWindowId === null) {
    createPreviewWindow(word);
    return;
  }
  chrome.windows.get(previewWindowId, { populate: true }, (win) => {
    const tab = !chrome.runtime.lastError && win && win.tabs && win.tabs[0];
    if (!tab) {
      previewWindowId = null;
      createPreviewWindow(word);
      return;
    }
    chrome.tabs.update(tab.id, { url: previewWindowUrl(word) });
    chrome.windows.update(win.id, { focused: true });
  });
}

function createPreviewWindow(word) {
  chrome.windows.getCurrent((current) => {
    const options = {
      url: previewWindowUrl(word),
      type: 'popup',
      width: PREVIEW_WINDOW_WIDTH,
      height: PREVIEW_WINDOW_HEIGHT,
      focused: true
    };
    if (current && Number.isFinite(current.left) && Number.isFinite(current.width)) {
      options.left = Math.round(current.left + (current.width - PREVIEW_WINDOW_WIDTH) / 2);
      options.top = Math.round(current.top + (current.height - PREVIEW_WINDOW_HEIGHT) / 2);
    }
    chrome.windows.create(options, (win) => {
      if (win) previewWindowId = win.id;
    });
  });
}

chrome.windows.onRemoved.addListener((id) => {
  if (id === previewWindowId) previewWindowId = null;
});
