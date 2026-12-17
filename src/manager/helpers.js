// ===========================================================================
// helpers.js
// ===========================================================================
//
// Small pure helpers with no state of their own.

function accentTintKey(accent) {
  if (accent === 0 || accent === 1 || accent === 2 || accent === 3) return String(accent);
  if (accent === ACCENT_INFLECTIVE) return 'k';
  if (accent === null) return 'n';
  return 'x';
}

function getBgClass(accent) {
  return `bg-${accentTintKey(accent)}`;
}

function getOverClass(accent) {
  return `over-${accentTintKey(accent)}`;
}

function escapeHtml(text) {
  if (!text) return '';
  return text.replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
