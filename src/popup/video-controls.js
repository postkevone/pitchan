// ===========================================================================
// video-controls.js
// ===========================================================================
//
// Hiding and showing the video player's own controls, and asking the page
// which of the two it is currently doing.

let isControlsHidden = false;

const btnToggle = document.getElementById('btn-video-toggle');

function sendToActiveTab(message, callback) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0] || !tabs[0].id) return;
    chrome.tabs.sendMessage(tabs[0].id, message, (response) => {
      if (chrome.runtime.lastError) return;
      callback?.(response);
    });
  });
}

sendToActiveTab({ type: 'GET_VIDEO_STATE' }, (response) => {
  if (response) {
    isControlsHidden = response.isHidden;
    updateToggleUI(isControlsHidden);
  }
});

btnToggle.onclick = () => {
  const newState = !isControlsHidden;

  chrome.storage.local.set({ hideVideoControls: newState });
  sendToActiveTab({ type: 'SET_VIDEO_CONTROLS', hide: newState });

  isControlsHidden = newState;

  updateToggleUI(newState);
};

function updateToggleUI(isHidden) {
  btnToggle.textContent = isHidden ? "Show Native Video Controls" : "Hide Native Video Controls";
}
