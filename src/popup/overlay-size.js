// ===========================================================================
// overlay-size.js
// ===========================================================================
//
// How large the tagging popup is drawn over the subtitles: the two buttons
// that change it and the percentage beside them.

const DEFAULT_OVERLAY_SIZE = 30;
const OVERLAY_SIZE_MIN = 10;
const OVERLAY_SIZE_MAX = 100;
const OVERLAY_SIZE_STEP = 5;

const sizeDisplay = document.getElementById('size-val');
const btnSizeDown = document.getElementById('btn-size-down');
const btnSizeUp = document.getElementById('btn-size-up');

btnSizeDown.onclick = () => changeOverlaySize(-OVERLAY_SIZE_STEP);
btnSizeUp.onclick = () => changeOverlaySize(OVERLAY_SIZE_STEP);

function changeOverlaySize(delta) {
  chrome.storage.local.get(['overlaySize'], (data) => {
    const held = data.overlaySize !== undefined ? data.overlaySize : DEFAULT_OVERLAY_SIZE;
    const val = Math.min(OVERLAY_SIZE_MAX, Math.max(OVERLAY_SIZE_MIN, held + delta));

    chrome.storage.local.set({ overlaySize: val });

    updateOverlaySizeUI(val);
  });
}

function updateOverlaySizeUI(val) {
  sizeDisplay.textContent = `${val}%`;
}
