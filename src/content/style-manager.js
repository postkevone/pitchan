// ===========================================================================
// style-manager.js
// ===========================================================================
//
// The stylesheet built from the user's palette, injected into the page and
// re-emitted whenever a color or a symbol changes.

class StyleManager {

  constructor() {
    this.colors = { ...DEFAULT_COLORS };
    this.opacity = 0.8;
    this.overlaySize = DEFAULT_OVERLAY_SIZE;
    this.styleEl = null;
    this.symbols = [];
    this.ready = this.init();
  }

  async init() {

    this.styleEl = document.createElement('style');
    this.styleEl.id = 'ab-dynamic-styles';
    document.head.appendChild(this.styleEl);

    const data = await chrome.storage.local.get(["colors", "captionOpacity",
      "overlaySize", "pitchSymbols"]);
    if (data.colors) this.colors = { ...DEFAULT_COLORS, ...data.colors };
    if (data.captionOpacity !== undefined) this.opacity = data.captionOpacity;
    if (data.overlaySize !== undefined) this.overlaySize = data.overlaySize;
    if (data.pitchSymbols && Array.isArray(data.pitchSymbols.list)) {
      this.symbols = data.pitchSymbols.list;
    }

    this.updateStyles();

    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'local') {
        let needsUpdate = false;
        if (changes.colors) {
          this.colors = { ...DEFAULT_COLORS, ...changes.colors.newValue };
          needsUpdate = true;
        }
        if (changes.captionOpacity) {
          this.opacity = changes.captionOpacity.newValue;
          needsUpdate = true;
        }
        if (changes.overlaySize) {
          this.overlaySize = changes.overlaySize.newValue !== undefined
            ? changes.overlaySize.newValue
            : DEFAULT_OVERLAY_SIZE;
          needsUpdate = true;
        }
        if (changes.pitchSymbols) {
          const config = changes.pitchSymbols.newValue;
          this.symbols = config && Array.isArray(config.list) ? config.list : [];
          needsUpdate = true;
        }
        if (needsUpdate) this.updateStyles();
      }
    });
  }

  updateStyles() {
    const c = this.colors;
    const scale = (this.overlaySize || DEFAULT_OVERLAY_SIZE) / DEFAULT_OVERLAY_SIZE;

    const textColors = [
      ['.pitch-0', c[0]],
      ['.pitch-1', c[1]],
      ['.pitch-n', c[2]],
      ['.pitch-o', c[3]],
      ['.pitch-k', c.kifuku],
      ['.pitch-x', c.null],
      ['.no-pitch', c.nopitch],
      ['.set-bracket', c.nopitch]
    ];

    const sidebarScopes = ['.sidebar-captions', 'td.asb-subtitles'];
    const sidebarRules = textColors
      .flatMap(([cls, color]) => sidebarScopes.map(
        scope => `${scope} ${cls} { color: ${color} !important; }`))
      .join('\n      ');

    this.styleEl.textContent = `
      ${textColors.map(([cls, color]) => `${cls} { color: ${color} !important; }`).join('\n      ')}

      ${sidebarRules}

      ${this.markRules()}

      .btn-0 { background: ${c[0]}; }
      .btn-1 { background: ${c[1]}; }
      .btn-2 { background: ${c[2]}; }
      .btn-3 { background: ${c[3]}; }
      .btn-inflective { background: ${c.kifuku}; }
      .btn-set-conj { background: ${c.kifuku}; }
      .btn-x { background: ${c.null}; }
      .btn-unknown { background: ${c.nopitch}; }

      #ab-pitch-ui {
        transform: scale(${scale});
        transform-origin: top left;
      }

      .mora-drop { color: ${c[2]}; }
      .btn-mora { background: ${c[2]}; }

      ${this.symbolRules()}
      .mora-drop.mora-heiban { color: ${c[0]}; }
      .mora-drop.mora-kifuku { color: ${c.kifuku}; }
      .mora-drop.mora-atamadaka { color: ${c[1]}; }

      :root { --ab-inflective-bg: ${hexToRgba(c.kifuku, 0.25)}; }

      ${inflectiveEditorRules(c)}

      .current-caption:not(:empty),
      video + div:has(.subtitle-line):not(:has(.pitch-clone)),
      .asbplayer-subtitles-container-bottom:not(:empty):not(:has(.pitch-clone)),
      .asbplayer-subtitles-container-top:not(:empty):not(:has(.pitch-clone)),
      .pitch-clone {
        background: rgba(0, 0, 0, ${this.opacity}) !important;
        border-radius: 4px;
      }
      .current-caption p,
      .subtitle-line,
      .asbplayer-subtitles > span {
        opacity: 1;
        transition: opacity 0.1s ease-out;
      }
      .current-caption p:not(:has(span)),
      .subtitle-line:not(:has(span)),
      .asbplayer-subtitles > span:not(:has(span)) {
        opacity: 0;
        transition: none;
      }

      .subtitle-line::selection, 
      .asbplayer-subtitles::selection {
          background: transparent !important;
          color: transparent !important;
      }

      .current-caption span::selection,
      .subtitle-line span::selection,
      .asbplayer-subtitles span::selection,
      .pitch-clone span::selection {
          background-color: rgba(255, 255, 255, 0.3) !important;
      }
    `;
  }

  /* The palette the marks under an overridden Set piece are drawn from: the
     same six colors as the text, handed over as a custom property per row
     rather than as a color, since a row is one layer of a background list and a
     shorthand has no color property to set from outside.
     One rule per row and accent — the row is in the class name because the
     layers differ only by which variable they read, and a class that says which
     row it is spares the scanner from writing a color into the span and this
     sheet from having to know how deep any particular stack goes. */
  markRules() {
    const keys = [['0', this.colors[0]], ['1', this.colors[1]],
    ['n', this.colors[2]], ['o', this.colors[3]], ['k', this.colors.kifuku],
    ['x', this.colors.null], ['u', this.colors.nopitch]];

    const rules = [];
    for (let row = 0; row < MARK_ROWS_MAX; row++) {
      for (const [key, color] of keys) {
        rules.push(`.${markColorClass(row, key)} { --ab-mark-c${row}: ${color}; }`);
      }
    }
    return rules.join('\n      ');
  }

  symbolRules() {
    return withBuiltinSymbols(this.symbols).map(sym => {
      const color = symbolColor(sym, this.colors);
      return `
      .symbol-mark[data-symbol-id="${sym.id}"] { color: ${color}; }
      .btn-symbol[data-symbol-id="${sym.id}"] { color: ${color}; border-color: ${color}; }${
        sym.kind !== 'numeric' ? '' : `
      .btn-mora[data-symbol-id="${sym.id}"],
      .btn-mora-plus[data-symbol-id="${sym.id}"] {
        background: var(--ab-bg-btn) !important;
        color: ${color};
        border-color: ${color};
      }`}`;
    }).join('');
  }
}
