// ===========================================================================
// note-editor.js
// ===========================================================================
//
// The editor for a symbol's description, built once and reused.

class NoteEditor {

  constructor() {
    this.overlay = null;
    this.resolve = null;
  }

  build() {
    if (this.overlay) return;

    const overlay = document.createElement('div');
    overlay.id = 'ab-note-editor';
    overlay.innerHTML = `
      <div class="ab-note-panel">
        <div class="ab-note-title"><span class="ab-note-heading"></span> <span class="ab-note-word"></span></div>
        <textarea rows="4" spellcheck="false"></textarea>
        <div class="ab-note-actions">
          <button data-note-action="cancel">Cancel</button>
          <button data-note-action="save">Save</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    this.overlay = overlay;
    this.textarea = overlay.querySelector('textarea');
    this.wordLabel = overlay.querySelector('.ab-note-word');
    this.headingLabel = overlay.querySelector('.ab-note-heading');

    overlay.addEventListener('click', (e) => {
      const action = e.target.dataset && e.target.dataset.noteAction;
      if (action === 'save') this.close(this.textarea.value);
      else if (action === 'cancel') this.close(null);
      else if (e.target === overlay) this.close(null);
    });

    overlay.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close(null);
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.close(this.textarea.value);
      }
    }, true);
  }

  edit(subject, text = '', heading = 'Description for') {
    this.build();

    if (this.resolve) this.close(null);

    this.headingLabel.textContent = heading;
    this.wordLabel.textContent = subject;
    this.textarea.value = text || '';
    this.overlay.classList.add('is-open');
    this.textarea.focus();
    this.textarea.setSelectionRange(this.textarea.value.length, this.textarea.value.length);

    return new Promise(resolve => { this.resolve = resolve; });
  }

  close(value) {
    if (this.overlay) this.overlay.classList.remove('is-open');
    const resolve = this.resolve;
    this.resolve = null;
    if (resolve) resolve(value);
  }

  get isOpen() {
    return !!this.resolve;
  }
}

const noteEditor = new NoteEditor();
