// ===========================================================================
// video-manager.js
// ===========================================================================
//
// Hiding and showing the player's own controls, and answering the popup when
// it asks which of the two is currently true.

class VideoManager {

  constructor() {
    this.shouldHide = false;
    this.init();
    this.setupMessageListener();
    this.watchForNewVideos();
  }

  async init() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'local' && changes.hideVideoControls) {
        this.toggleControls(changes.hideVideoControls.newValue);
      }
    });
    const data = await chrome.storage.local.get('hideVideoControls');
    if (data.hideVideoControls) {
      this.toggleControls(true);
    }
  }

  setupMessageListener() {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg.type === 'SET_VIDEO_CONTROLS') {
        this.toggleControls(msg.hide);
        return;
      }
      if (msg.type === 'GET_VIDEO_STATE') {
        if (!document.querySelector('video')) return;
        const visibleVideo = document.querySelector('video[controls]');
        sendResponse({ isHidden: !visibleVideo });
      }
    });
  }

  watchForNewVideos() {
    const observer = new MutationObserver(mutations => {
      if (!this.shouldHide) return;
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          const videos = node.tagName === 'VIDEO' ? [node] : node.getElementsByTagName('video');
          for (const video of videos) video.removeAttribute('controls');
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  toggleControls(shouldHide) {
    this.shouldHide = !!shouldHide;
    document.querySelectorAll('video').forEach(video => {
      if (this.shouldHide) {
        video.removeAttribute('controls');
      } else {
        video.setAttribute('controls', 'true');
      }
    });
  }
}
