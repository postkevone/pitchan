// ===========================================================================
// settings.js
// ===========================================================================
//
// The Y offset field, and its debounced writer.

const inpOffset = document.getElementById('inp-offset');

const SETTING_DEBOUNCE_MS = 300;

const settingTimers = new Map();

function saveSettingSoon(key, value) {
  clearTimeout(settingTimers.get(key));
  settingTimers.set(key, setTimeout(() => {
    settingTimers.delete(key);
    chrome.storage.local.set({ [key]: value });
  }, SETTING_DEBOUNCE_MS));
}

inpOffset.oninput = () => {
  const val = parseInt(inpOffset.value, 10);
  if (!isNaN(val)) {
    saveSettingSoon('verticalOffset', val);
  }
};
