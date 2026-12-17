// ===========================================================================
// main.js
// ===========================================================================
//
// Page wiring and startup. Loaded last, so everything it reads is already
// defined.

document.getElementById('btn-manage').onclick = () => {
  chrome.tabs.create({ url: '/manager/manager.html' });
};

document.getElementById('btn-preview').onclick = () => {
  chrome.tabs.create({ url: '/preview/preview.html' });
};

document.getElementById('btn-conjugator').onclick = () => {
  chrome.tabs.create({ url: '/conjugator/conjugator.html' });
};

chrome.storage.local.get(['captionOpacity', 'overlaySize', 'verticalOffset'], (data) => {
  const currentOp = data.captionOpacity !== undefined ? data.captionOpacity : DEFAULT_OPACITY;
  updateOpacityUI(currentOp);

  const currentSize = data.overlaySize !== undefined ? data.overlaySize : DEFAULT_OVERLAY_SIZE;
  updateOverlaySizeUI(currentSize);

  if (data.verticalOffset !== undefined) {
    inpOffset.value = data.verticalOffset;
  }
});
