// ===========================================================================
// scan-key.js
// ===========================================================================
//
// Which modifier key Yomitan uses, mirrored here because it cannot be read
// from Yomitan itself.

const DEFAULT_SCAN_MODIFIERS = ['Alt'];
const scanModBoxes = document.querySelectorAll('.scan-mod');

chrome.storage.local.get(['scanModifiers'], (data) => {
  const active = Array.isArray(data.scanModifiers) ? data.scanModifiers : DEFAULT_SCAN_MODIFIERS;
  scanModBoxes.forEach(box => {
    box.checked = active.includes(box.value);
  });
});

scanModBoxes.forEach(box => {
  box.onchange = () => {
    const active = [...scanModBoxes].filter(b => b.checked).map(b => b.value);
    chrome.storage.local.set({ scanModifiers: active });
  };
});
