// ==UserScript==
// @name        Facebook Reel: Network Content Filter
// @namespace   UserScript
// @match       https://www.facebook.com/*
// @version     1.0.5m
// @license     MIT
// @author      Michael Nolan & Gemini & Claude
// @description Filter Facebook Reels at the network level by intercepting GraphQL responses before they render.
// @run-at      document-start
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       unsafeWindow
// @require http://localhost:8080/ncf-config.js
// @require http://localhost:8080/ncf-ui.js
// @require http://localhost:8080/ncf-core.js
// ==/UserScript==

(() => {
  'use strict';

  // Bridge privileged info to modular state
  if (typeof GM_info !== 'undefined') STATS.version = GM_info.script.version;

  let lastScrollTop = 0;
  const initScrollBackDetection = () => {
    const scrollContainer = document.querySelector('div[role="main"] div[tabindex="0"]') || 
                            document.querySelector('div[role="main"]');
    if (!scrollContainer) {
      setTimeout(initScrollBackDetection, 1000);
      return;
    }
    
    scrollContainer.addEventListener('scroll', () => {
      const currentTop = scrollContainer.scrollTop;
      const delta = currentTop - lastScrollTop;
      if (Math.abs(delta) > 100) {
        ScrollStateManager.setState(delta < 0 ? 1 : 2);
        if (delta < 0) { STATS.isSkipping = false; STATS.skipAttemptCount = 0; }
      }
      lastScrollTop = currentTop;
    }, { passive: true });
  };

  const initReelStateTracker = () => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const videoId = getReelId(entry.target);
          if (videoId && videoId !== STATS.currentReelId) {
            const name = getReelAuthor(entry.target);
            if (name) updateReelRegistry(videoId, name);
            debouncedUpdateUI();
          }
        }
      });
    }, { threshold: 0.3 });

    const observe = () => {
      document.querySelectorAll('div[role="article"], div[data-testid="reel_container"]').forEach(el => observer.observe(el));
    };
    observe();
    setInterval(observe, 5000);
  };

  const attachObservers = () => {
    const main = document.querySelector('div[role="main"]');
    if (!main) {
      setTimeout(attachObservers, 1000);
      return;
    }
    const mutationObserver = new MutationObserver(() => {
      enforceBlocking();
      debouncedUpdateUI();
    });
    mutationObserver.observe(main, {
      childList: true, // Only trigger on structural changes (new Reels)
      subtree: true,
      attributes: false // Ignore subtitle/aria-label updates for performance
    });
  };

  interceptFetch();
  bridgeInitialIdentity();
  attachObservers();
  initScrollBackDetection();
  initReelStateTracker();

  const performCheck = () => {
    syncReelIdentity();
    hookConsole();
    hookFbt();
    enforceBlocking();
    requestAnimationFrame(performCheck);
  };

  requestAnimationFrame(performCheck);
  console.log('[FR-NCF] Initialized.');
})();