class ConjugationReport {

  constructor() {
    this.overlay = null;
    this.resolve = null;
  }

  build() {
    if (this.overlay) return;

    const overlay = document.createElement('div');
    overlay.id = 'ab-conj-report';
    overlay.innerHTML = `
      <div class="ab-note-panel ab-conj-report-panel">
        <div class="ab-note-title ab-conj-report-title"></div>
        <ol class="ab-conj-report-list"></ol>
        <div class="ab-note-actions">
          <button data-conj-report="close">Close</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    this.overlay = overlay;
    this.title = overlay.querySelector('.ab-conj-report-title');
    this.list = overlay.querySelector('.ab-conj-report-list');

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay || e.target.closest('[data-conj-report="close"]')) this.close();
    });

    overlay.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        this.close();
      }
    }, true);
  }

  show(base, generated, skipped) {
    this.build();
    if (this.resolve) this.close();

    const off = skipped.filter(item => item.off).length;
    const offText = off ? ` (${off} OFF)` : '';
    this.title.textContent = `${base}: ${generated} generated${offText}, ${skipped.length - off} skipped`;
    this.list.textContent = '';
    for (const item of skipped) {
      const li = document.createElement('li');
      li.className = 'ab-conj-report-item';

      const term = document.createElement('span');
      term.className = 'ab-conj-report-term';
      term.textContent = item.term;

      const reading = document.createElement('span');
      reading.className = 'ab-conj-report-reading';
      reading.textContent = item.reading;

      const reason = document.createElement('span');
      reason.className = 'ab-conj-report-reason';
      reason.textContent = item.reason;

      li.append(term, reading, reason);
      this.list.appendChild(li);
    }

    this.overlay.classList.add('is-open');
    this.overlay.querySelector('[data-conj-report="close"]').focus();
    return new Promise(resolve => { this.resolve = resolve; });
  }

  close() {
    if (this.overlay) this.overlay.classList.remove('is-open');
    const resolve = this.resolve;
    this.resolve = null;
    if (resolve) resolve();
  }

  get isOpen() {
    return !!this.resolve;
  }
}

const conjugationReport = new ConjugationReport();

const CONJUGATION_TOAST_MS = 3000;
const CONJUGATION_TOAST_GAP = 10;
const CONJUGATION_TOAST_BOTTOM = 32;

class ConjugationToast {

  constructor() {
    this.el = null;
    this.timer = null;
  }

  show(message) {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'ab-conj-toast';
      document.body.appendChild(this.el);
    }

    this.el.textContent = message;
    this.place();
    clearTimeout(this.timer);
    this.el.classList.remove('is-visible');
    void this.el.offsetWidth;
    this.el.classList.add('is-visible');
    this.timer = setTimeout(() => this.el.classList.remove('is-visible'), CONJUGATION_TOAST_MS);
  }

  place() {
    const rendered = selector => [...document.querySelectorAll(selector)]
      .filter(el => el.textContent.trim())
      .map(el => el.getBoundingClientRect())
      .filter(rect => rect.width && rect.height);
    const subtitles = rendered(SUBTITLE_SELECTOR);
    const tops = subtitles.concat(rendered('#ab-pitch-ui')).map(rect => rect.top);

    const above = tops.length ? window.innerHeight - Math.min(...tops) + CONJUGATION_TOAST_GAP : 0;
    const highest = window.innerHeight - this.el.offsetHeight - CONJUGATION_TOAST_GAP;
    const bottom = Math.min(Math.max(CONJUGATION_TOAST_BOTTOM, above), highest);

    const half = this.el.offsetWidth / 2;
    const center = subtitles.length
      ? (Math.min(...subtitles.map(rect => rect.left)) + Math.max(...subtitles.map(rect => rect.right))) / 2
      : window.innerWidth / 2;
    const left = Math.min(Math.max(center, half + CONJUGATION_TOAST_GAP), window.innerWidth - half - CONJUGATION_TOAST_GAP);

    this.el.style.setProperty('--ab-toast-bottom', `${bottom}px`);
    this.el.style.setProperty('--ab-toast-left', `${left}px`);
  }
}

const conjugationToast = new ConjugationToast();
