// ===========================================================================
// url-settings.js
// ===========================================================================
//
// Which sites the extension runs on.

document.getElementById('url-settings').onclick = () => {
  const listDiv = document.getElementById('url-list-container');
  if (listDiv.classList.contains('hidden-section')) {
    listDiv.classList.remove('hidden-section');
  } else {
    listDiv.classList.add('hidden-section');
  }
};

function defaultUrlConfig() {
  return {
    disabledDefaults: DEFAULT_PATTERNS.slice(3),
    customPatterns: []
  };
}

function saveUrlConfig() {
  chrome.storage.local.set({ urlConfig: urlConfig }, () => {
    renderUrlList();
  });
}

function renderUrlList() {
  const wrapper = document.getElementById('url-rows-wrapper');
  wrapper.innerHTML = '';

  DEFAULT_PATTERNS.forEach((pattern) => {
    const isEnabled = !urlConfig.disabledDefaults.includes(pattern);

    const row = document.createElement('div');
    row.className = `url-row${isEnabled ? '' : ' url-disabled'}`;
    row.innerHTML = `
            <span class="url-pattern">${pattern}</span>
            <span class="url-inputs">
              <span></span>
              <select class="select-input form-control" data-default="${pattern}">
                  <option value="enabled" ${isEnabled ? 'selected' : ''}>Enabled</option>
                  <option value="disabled" ${!isEnabled ? 'selected' : ''}>Disabled</option>
              </select>
            </span>`;
    wrapper.appendChild(row);
  });

  urlConfig.customPatterns.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = `url-row${item.enabled ? '' : ' url-disabled'}`;
    row.innerHTML = `
            <span class="url-pattern">${item.pattern}</span>
            <span class="url-inputs">
              <select class="select-input form-control" data-custom-idx="${index}">
                  <option value="enabled" ${item.enabled ? 'selected' : ''}>Enabled</option>
                  <option value="disabled" ${!item.enabled ? 'selected' : ''}>Disabled</option>
              </select>
              <button class="delete-btn btn danger" data-del-idx="${index}">Delete</button>
            </span>`;
    wrapper.appendChild(row);
  });

  attachUrlListeners();
}

function attachUrlListeners() {
  document.querySelectorAll('select[data-default]').forEach(select => {
    select.onchange = (e) => {
      const pattern = e.target.dataset.default;
      const isEnabled = e.target.value === 'enabled';

      if (isEnabled) {
        urlConfig.disabledDefaults = urlConfig.disabledDefaults.filter(p => p !== pattern);
      } else {
        if (!urlConfig.disabledDefaults.includes(pattern)) {
          urlConfig.disabledDefaults.push(pattern);
        }
      }
      saveUrlConfig();
    };
  });

  document.querySelectorAll('select[data-custom-idx]').forEach(select => {
    select.onchange = (e) => {
      const idx = parseInt(e.target.dataset.customIdx, 10);
      const isEnabled = e.target.value === 'enabled';
      urlConfig.customPatterns[idx].enabled = isEnabled;
      saveUrlConfig();
    };
  });

  document.querySelectorAll('button[data-del-idx]').forEach(btn => {
    btn.onclick = (e) => {
      const idx = parseInt(e.target.dataset.delIdx, 10);
      if (confirm("Delete this custom pattern?")) {
        urlConfig.customPatterns.splice(idx, 1);
        saveUrlConfig();
      }
    };
  });
}

document.getElementById('btn-add-url').onclick = () => {
  const input = document.getElementById('new-url-pattern');
  const pattern = input.value.trim();

  if (!pattern) return alert("Enter a Regex pattern");

  try {
    new RegExp(pattern);
  } catch (e) {
    return alert("Invalid Regular Expression: " + e.message);
  }

  const isDupDefault = DEFAULT_PATTERNS.includes(pattern);
  const isDupCustom = urlConfig.customPatterns.some(p => p.pattern === pattern);

  if (isDupDefault) return alert("This pattern is already in the Default list.");
  if (isDupCustom) return alert("This pattern is already in the Custom list.");

  urlConfig.customPatterns.push({ pattern: pattern, enabled: true });
  saveUrlConfig();
  input.value = '';
}
