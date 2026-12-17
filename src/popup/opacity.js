// ===========================================================================
// opacity.js
// ===========================================================================
//
// The subtitle background opacity: the two buttons that change it and the
// percentage beside them.

const DEFAULT_OPACITY = 0.8;

const opDisplay = document.getElementById('op-val');
const btnDown = document.getElementById('btn-op-down');
const btnUp = document.getElementById('btn-op-up');

btnDown.onclick = () => changeOpacity(-0.1);
btnUp.onclick = () => changeOpacity(0.1);

function changeOpacity(delta) {
  chrome.storage.local.get(['captionOpacity'], (data) => {
    let val = data.captionOpacity !== undefined ? data.captionOpacity : DEFAULT_OPACITY;

    val = Math.min(1, Math.max(0, parseFloat((val + delta).toFixed(1))));

    chrome.storage.local.set({ captionOpacity: val });

    updateOpacityUI(val);
  });
}

function updateOpacityUI(val) {
  opDisplay.textContent = Math.round(val * 100) + '%';
}
