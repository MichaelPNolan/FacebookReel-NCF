// ==UserScript==
// @name        Facebook Reel: Network Content Filter
// @namespace   UserScript
// @match       https://www.facebook.com/*
// @version     0.5.15
// @license     MIT
// @author      Michael Nolan & Gemini & Claude
// @description Filter Facebook Reels at the network level by intercepting GraphQL responses before they render.
// @run-at      document-start
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       unsafeWindow
// ==/UserScript==

/*
  Mission Statement: This script is to help people fight against doomscrolling misinformation, distraction, 
  inappropriate content or whatever variation is what the user deems helpful to take back their time. 
  AI can help fight algorithms forced on users when leveraged to generate good software.
  Code is the architecture of our digital experience; let us build it with intentionality and respect for the human mind.
*/

(() => {
  'use strict';

  const win = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;

  // Load filters from localStorage or use defaults
  const loadSet = (key, defaults) => {
    try {
      let data = GM_getValue(key);
      if (data === undefined) {
        // Migration from legacy localStorage
        const legacy = localStorage.getItem(key);
        if (legacy) {
          data = JSON.parse(legacy);
          GM_setValue(key, data);
        }
      }
      if (data) return new Set(data);
    } catch (e) {
      console.error(`[FR-NCF] Error loading set ${key}:`, e);
    }
    return new Set(defaults);
  };

  const loadObj = (key, defaults) => {
    try {
      let data = GM_getValue(key);
      if (data === undefined) {
        // Migration from legacy localStorage
        const legacy = localStorage.getItem(key);
        if (legacy) {
          data = JSON.parse(legacy);
          GM_setValue(key, data);
        }
      }
      if (data) return data;
    } catch (e) {
      console.error(`[FR-NCF] Error loading object ${key}:`, e);
    }
    return defaults;
  };

  const saveSet = (key, set) => GM_setValue(key, [...set]);
  const saveObj = (key, obj) => GM_setValue(key, obj);

  // Configuration for Meta Text Tags (formerly AI Prefixes) used to identify specific patterns in metadata
  const META_TEXT_TAGS = loadSet('fr_ncf_meta_tags', loadSet('fr_ncf_ai_prefixes', ['May be', 'Image may contain', 'Video of', 'Reel showing', 'Image contains']));

  /**
   * Helper to check if a text contains ANY of our Meta Text Tags.
   */
  const isMetaTagMatch = (text) => {
    if (!text || typeof text !== 'string') return false;
    const lower = text.toLowerCase();
    return [...META_TEXT_TAGS].some(tag => lower.includes(tag.toLowerCase()));
  };

  const BLOCKED_CREATORS = loadSet('fr_ncf_creators', ['Suggested for you']);
  const ALLOWED_CREATORS = loadSet('fr_ncf_allowed', ['Meta']);
  const GENRE_DATA = loadObj('fr_ncf_genres', {});

  // --- Data Mapping for DOM Fallback (v0.5.9) ---
  // Store creator and metadata info from network interception to use when DOM scraping fails
  const CREATOR_DATA_MAP = new Map(); // video_id -> creator_name
  const METADATA_MAP = new Map();     // video_id -> combined_metadata_text

  const SESSION_WHITELISTED_IDS = new Set(); // Reels user manually unblocked
  // --- Refactored State Management ---
  const BANNED_VIDEO_IDS = new Set();
  let currentActiveReelId = null;
  let lastSkippedId = null;
  const SESSION_HANDLED_IDS = new Set();
  const RECENT_BLOCKED_REELS = []; // Track last ~10 blocked reels to prevent skip-loop
  const MAX_RECENT_BLOCKED = 10;
  
  /**
   * Track a blocked reel to prevent re-skipping when user scrolls back to it.
   * Maintains a rolling list of the last 10 blocked reels.
   */
  const addToRecentBlocked = (reelId) => {
    if (!reelId) return;
    // Remove if already exists (so it moves to end with most recent)
    const index = RECENT_BLOCKED_REELS.indexOf(reelId);
    if (index > -1) {
      RECENT_BLOCKED_REELS.splice(index, 1);
    }
    // Add to end (most recent)
    RECENT_BLOCKED_REELS.push(reelId);
    // Keep only last 10
    if (RECENT_BLOCKED_REELS.length > MAX_RECENT_BLOCKED) {
      RECENT_BLOCKED_REELS.shift();
    }
    console.log(`[FR-NCF] Added to recent blocked: ${reelId} (${RECENT_BLOCKED_REELS.length}/${MAX_RECENT_BLOCKED})`);
  };
  
  /**
   * Check if a reel was recently blocked to prevent re-skipping.
   */
  const isRecentlyBlocked = (reelId) => {
    return reelId && RECENT_BLOCKED_REELS.includes(reelId);
  };
  
  // --- Scroll-Back Detection ---
  let lastScrollTop = 0;
  let isScrollingUp = false;
  let scrollBackTimeout;
  const SCROLL_BACK_THRESHOLD = 100; // pixels to consider as meaningful scroll-back
  
  /**
   * Detects scroll direction to differentiate between natural scrolling and user scroll-back.
   * Allows graceful display of blocked content messages when user manually scrolls up.
   * CRITICAL: Prevents auto-scroll-down when user deliberately scrolls back to review blocked reels.
   */
  const initScrollBackDetection = () => {
    const main = document.querySelector('div[role="main"]');
    const scrollContainer = main?.querySelector('div[tabindex="0"]') || 
                            main?.querySelector('div[style*="overflow-y: scroll"]') ||
                            main;

    if (!scrollContainer) {
      setTimeout(initScrollBackDetection, 1000);
      return;
    }
    
    scrollContainer.addEventListener('scroll', () => {
      const currentScrollTop = scrollContainer.scrollTop;
      const scrollDelta = currentScrollTop - lastScrollTop;
      
      // Only update scroll direction on meaningful deltas
      if (Math.abs(scrollDelta) > SCROLL_BACK_THRESHOLD) {
        if (scrollDelta < 0) {
          // Scrolling up (negative delta) - user is manually going back
          isScrollingUp = true;
          ScrollStateManager.setState(1); // SCROLLING_UP state
          clearTimeout(scrollBackTimeout);
          // CRITICAL: Reset skip state when user initiates scroll-back
          // This prevents brute-force auto-scroll fallback from triggering
          STATS.isSkipping = false;
          STATS.skipAttemptCount = 0;
          console.log('[FR-NCF] Scroll-back detected: Scroll up in progress');
        } else if (scrollDelta > 0) {
          // Scrolling down (positive delta) - normal feed navigation
          // Reset scroll-back state when user scrolls down
          isScrollingUp = false;
          ScrollStateManager.setState(2); // SCROLLING_DOWN state
          clearTimeout(scrollBackTimeout);
          console.log('[FR-NCF] Scroll-back cleared: User scrolled down');
        }
      }
      
      // Reset isScrollingUp after 1500ms of no scroll activity
      clearTimeout(scrollBackTimeout);
      scrollBackTimeout = setTimeout(() => {
        isScrollingUp = false;
        console.log('[FR-NCF] Scroll-back timeout: isScrollingUp reset to false');
      }, 1500);
      
      lastScrollTop = currentScrollTop;
    }, { passive: true });
  };
  
  // Initialize scroll detection once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initScrollBackDetection);
  } else {
    setTimeout(initScrollBackDetection, 500);
  }
  
  // Persistent stats and settings
  const PERSISTENT_STATS = loadObj('fr_ncf_stats_persistent', { requests: 0, total: 0, blocked: 0 });
  const SETTINGS = loadObj('fr_ncf_settings', { 
    hideCounts: false, 
    hideCurr: false, 
    hideLast: false, 
    genreSortMode: 0, 
    genreDenseMode: false,
    debugMode: false,  // NEW: 0.4.2 - Debug mode for AI pattern discovery
    analyticsEnabled: false  // NEW: 0.4.2 - Toggle auto-save of blocking analytics (off by default)
  });

  const saveFilters = () => {
    saveSet('fr_ncf_creators', BLOCKED_CREATORS);
    saveSet('fr_ncf_meta_tags', META_TEXT_TAGS);
    saveObj('fr_ncf_genres', GENRE_DATA);
    console.log('[FR-NCF] Filters saved to script storage.');
  };

  // Debounced saving to prevent storage I/O loops
  let statsTimeout, settingsTimeout;
  const saveStats = () => {
    clearTimeout(statsTimeout);
    statsTimeout = setTimeout(() => {
      saveObj('fr_ncf_stats_persistent', { 
        requests: STATS.requests, 
        total: STATS.total, 
        blocked: STATS.blocked, 
        lastBlockedCreator: STATS.lastBlockedCreator 
      });
    }, 2000);
  };
  const saveSettings = () => {
    clearTimeout(settingsTimeout);
    settingsTimeout = setTimeout(() => saveObj('fr_ncf_settings', SETTINGS), 2000);
  };

  // --- Performance Optimization: Debounced updateUI ---
  let updateUITimeout;
  let pendingUIUpdate = false;
  const debouncedUpdateUI = () => {
    pendingUIUpdate = true;
    clearTimeout(updateUITimeout);
    updateUITimeout = setTimeout(() => {
      pendingUIUpdate = false;
      updateUI();
    }, 100); // Batch updates within 100ms window
  };

  // --- Genre Assignment Flash Effect ---
  const flashGenreButton = (button) => {
    if (!button) {
      console.error('[FR-NCF] flashGenreButton called with null button!');
      return;
    }
    
    const genreName = button.getAttribute('data-name');
    STATS.animatingGenreName = genreName;
    console.log(`[FR-NCF] flashGenreButton: Starting animation for "${genreName}"`);
    
    // Animation is now handled via class applied in updateUI() based on STATS.animatingGenreName
    // We just need to wait for the animation duration and then clean up.
    
    const cleanup = () => {
      console.log(`[FR-NCF] flashGenreButton: Animation finished for "${genreName}"`);
      STATS.animatingGenreName = null;
      updateUI();
      AnimationSequencer.animationComplete();
    };

    // Use a reliable timeout matching the CSS animation duration (1500ms)
    setTimeout(cleanup, 1500);
  };

  /**
   * Flashes a blocked placeholder to draw user attention when they scroll back to a blocked reel.
   * Creates a visual pulse effect on the shield icon and blocked message.
   * Delays scroll resume to give user time to read the message.
   */
  const flashBlockedPlaceholder = (placeholder) => {
    if (!placeholder) return;
    
    const shieldIcon = placeholder.querySelector('div[style*="font-size: 64px"]');
    const blockedText = placeholder.querySelector('div:nth-child(2)');
    
    if (!shieldIcon || !blockedText) return;
    
    const originalShieldFilter = shieldIcon.style.filter;
    const originalBlockedColor = blockedText.style.color;
    
    let flashCount = 0;
    const flashInterval = setInterval(() => {
      if (flashCount >= 4) {
        clearInterval(flashInterval);
        shieldIcon.style.filter = originalShieldFilter;
        blockedText.style.color = originalBlockedColor;
        return;
      }
      
      if (flashCount % 2 === 0) {
        // Flash on
        shieldIcon.style.filter = 'drop-shadow(0 0 20px rgba(255, 65, 65, 0.8))';
        blockedText.style.color = '#ff6565';
      } else {
        // Flash off
        shieldIcon.style.filter = originalShieldFilter;
        blockedText.style.color = originalBlockedColor;
      }
      
      flashCount++;
    }, 250);
  };

  // --- AnimationSequencer Module ---
  // Prevents animation interruption by queuing skip actions until animations complete
  const AnimationSequencer = (() => {
    let animationInProgress = false;
    let queuedSkipAction = null;
    let animationTimeout = null;
    
    return {
      /**
       * Queues a skip action to occur after animation completes.
       */
      queueSkipAction(action) {
        queuedSkipAction = action;
        
        if (animationInProgress) {
          console.log('[FR-NCF] AnimationSequencer: Skip action queued (animation in progress)');
        } else {
          console.log('[FR-NCF] AnimationSequencer: Executing skip action immediately');
          action();
        }
      },
      
      /**
       * Marks animation as complete, allowing queued actions to proceed.
       */
      animationComplete() {
        animationInProgress = false;
        clearTimeout(animationTimeout);
        if (queuedSkipAction) {
          console.log('[FR-NCF] AnimationSequencer: Animation complete, executing queued action');
          queuedSkipAction();
          queuedSkipAction = null;
        }
      },
      
      /**
       * Marks animation as in-flight with automatic timeout (1600ms).
       * Ensures animation state doesn't get stuck if UI doesn't call animationComplete().
       */
      startAnimation() {
        animationInProgress = true;
        clearTimeout(animationTimeout);
        animationTimeout = setTimeout(() => {
          console.warn('[FR-NCF] AnimationSequencer: Auto-timeout (animation took too long)');
          this.animationComplete();
        }, 1600);
        console.log('[FR-NCF] AnimationSequencer: Animation started');
      }
    };
  })();

  // --- ScrollStateManager Module ---
  // Prevents race conditions by gating evaluations during scroll-back states
  const ScrollStateManager = (() => {
    const STATE_ENUM = { NEUTRAL: 0, SCROLLING_UP: 1, SCROLLING_DOWN: 2 };
    let currentState = STATE_ENUM.NEUTRAL;
    let stateTimeout = null;
    
    return {
      /**
       * Update scroll state and auto-reset after timeout.
       * CRITICAL: Gates all skip evaluations when user is scrolling.
       */
      setState(newState) {
        currentState = newState;
        clearTimeout(stateTimeout);
        
        if (newState !== STATE_ENUM.NEUTRAL) {
          stateTimeout = setTimeout(() => {
            currentState = STATE_ENUM.NEUTRAL;
            console.log('[FR-NCF] ScrollStateManager: State reset to NEUTRAL after timeout');
          }, 1200); // v0.5.4: Extended to 1200ms to allow 'smooth' scroll and snap-lock to settle
          console.log(`[FR-NCF] ScrollStateManager: State changed to ${newState === STATE_ENUM.SCROLLING_UP ? 'SCROLLING_UP' : 'SCROLLING_DOWN'}`);
        }
      },
      
      /**
       * Check if it's safe to evaluate skip logic.
       * Returns false when user is scrolling to prevent race conditions.
       */
      canEvaluateSkip() {
        const safe = currentState === STATE_ENUM.NEUTRAL;
        if (!safe) {
          console.log(`[FR-NCF] ScrollStateManager: Blocking evaluation - in state ${currentState}`);
        }
        return safe;
      },
      
      /**
       * Get current scroll state for debugging.
       */
      getState() {
        return Object.entries(STATE_ENUM).find(([, val]) => val === currentState)?.[0] || 'UNKNOWN';
      }
    };
  })();

  // --- Performance Optimization: Creator Cache ---
  let cachedCreator = null;
  let cacheTimestamp = 0;
  const getCachedCreator = () => {
    const now = Date.now();
    // Invalidate cache after 500ms
    if (now - cacheTimestamp > 500) {
      cachedCreator = null;
    }
    if (!cachedCreator) {
      cachedCreator = getCurrentCreatorFromDOM();
      cacheTimestamp = now;
    }
    return cachedCreator;
  };

  console.log('[FR-NCF] Script Loading...');

  /**
   * Modular Navigation: Dispatches a trusted ArrowDown event.
   * v0.5.0: Enhanced with Targeted Scroll to satisfy CSS Scroll-Snap requirements.
   */
  const triggerNextReel = (isForced = false) => {
    // Method 0: Direct Button Interaction (User suggested / Most reliable)
    // This targets the specific "Next Card" button used by Facebook's React engine
    const nextButton = document.querySelector('div[aria-label="Next Card"][role="button"]') || 
                       document.querySelector('div[aria-label="Next"][role="button"]');
    if (nextButton) {
      nextButton.click();
      console.log('[FR-NCF] Navigation triggered: Button Click (Next Card)');
      return;
    }

    const main = document.querySelector('div[role="main"]');
    const scrollContainer = main?.querySelector('div[tabindex="0"]') || 
                            main?.querySelector('div[style*="overflow-y: scroll"]') ||
                            main;

    const eventParams = {
      key: 'ArrowDown',
      keyCode: 40,
      code: 'ArrowDown',
      which: 40,
      bubbles: true,
      cancelable: true,
      view: win
    };

    // Method 1: Global Keystroke (Most reliable for React-based hotkey listeners)
    win.dispatchEvent(new KeyboardEvent('keydown', eventParams));
    win.dispatchEvent(new KeyboardEvent('keypress', eventParams));
    win.dispatchEvent(new KeyboardEvent('keyup', eventParams));

    if (scrollContainer) {
      scrollContainer.focus();
      // Method 2: Container-specific Keystroke
      scrollContainer.dispatchEvent(new KeyboardEvent('keydown', eventParams));
      scrollContainer.dispatchEvent(new KeyboardEvent('keypress', eventParams));
      scrollContainer.dispatchEvent(new KeyboardEvent('keyup', eventParams));

      // Method 3: Targeted Scroll (Fixes CSS Scroll-Snap "Tug-of-War")
      // Instead of generic scrollBy, we find the next reel sibling and scroll it into view.
      // This tells the browser's snap engine exactly which element to lock onto.
      const activeVideo = Array.from(document.querySelectorAll('div[role="main"] video')).find(v => {
        const rect = v.getBoundingClientRect();
        return rect.top >= -100 && rect.top < (win.innerHeight / 2);
      });
      const activeReel = activeVideo?.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');

      if (activeReel && activeReel.nextElementSibling) {
        console.log('[FR-NCF] Navigation: scrollIntoView triggered on next reel sibling');
        activeReel.nextElementSibling.scrollIntoView({ behavior: 'auto', block: 'start' });
      } else if (STATS.skipAttemptCount > 0) {
        // Ultimate fallback if no sibling is found
        scrollContainer.scrollBy({ top: win.innerHeight || 900, behavior: 'instant' });
        console.log('[FR-NCF] Navigation: Brute force scroll fallback');
      }
    }
    console.log('[FR-NCF] Navigation triggered: Keystroke & Snap-Friendly Scroll');
  };

  /**
   * Injects a visual placeholder into a blocked reel container to replace the black screen.
   * Shows a clear "REEL BLOCKED" message indicating why content was filtered.
   * isScrollBack parameter indicates if user scrolled back to view this blocked reel.
   */
  const showBlockedPlaceholder = (container, reason, creator, isScrollBack = false) => {
    if (!container) return;
    
    // CRITICAL: Aggressively kill ALL video/audio content in this container immediately and repeatedly
    const killVideos = (root) => {
      const media = root.querySelectorAll('video, audio');
      if (media.length > 0) {
        media.forEach(m => {
          try {
            m.pause(); m.muted = true; m.volume = 0;
            m.src = ""; m.removeAttribute("src"); m.load();
            m.remove();
          } catch (e) { m.remove(); }
        });
        console.log(`[FR-NCF] Aggressive Media Cleanup: Killed ${media.length} elements in blocked container.`);
      }
    };

    killVideos(container);

    // v0.5.13: MutationObserver fail-safe to keep media dead if React re-inserts them
    if (!container._ncfObserver) {
      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          if (mutation.addedNodes.length > 0) {
            killVideos(container);
            break;
          }
        }
      });
      observer.observe(container, { childList: true, subtree: true });
      container._ncfObserver = observer;
    }

    // If placeholder already exists, just update it if this is a scroll-back
    const existingPlaceholder = container.querySelector('.fr-ncf-placeholder');
    if (existingPlaceholder) {
      if (isScrollBack) {
        const scrollBackIndicator = existingPlaceholder.querySelector('.fr-ncf-scrollback-indicator');
        if (!scrollBackIndicator) {
          const indicator = document.createElement('div');
          indicator.className = 'fr-ncf-scrollback-indicator';
          indicator.style.cssText = 'position:absolute; top:10px; right:10px; background:#ff7a00; color:#fff; padding:4px 8px; border-radius:4px; font-size:11px; font-weight:bold;';
          indicator.textContent = '↑ Scrolled Back';
          existingPlaceholder.appendChild(indicator);
        }
      }
      return;
    }
    
    // Find the genre that is blocking this creator (if any)
    const blockingGenreName = creator ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(creator)
    ) : null;

    const placeholder = document.createElement('div');
    placeholder.className = 'fr-ncf-placeholder';
    Object.assign(placeholder.style, {
      position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
      backgroundColor: '#0a0a0a', color: '#e4e6eb',
      display: 'flex', flexDirection: 'column',
      justifyContent: 'center', alignItems: 'center',
      zIndex: '100', fontFamily: 'Segoe UI, Helvetica, Arial, sans-serif',
      textAlign: 'center', padding: '30px', boxSizing: 'border-box', border: '1px solid #333'
    });
    
    let actionButtonsHtml = `
      <button class="fr-ncf-unblock-temp" style="background: #1877f2; border: none; color: white; padding: 8px 20px; border-radius: 6px; cursor: pointer; font-weight: bold; margin: 5px;">
        Unblock Video/Audio
      </button>
    `;

    if (blockingGenreName) {
      actionButtonsHtml += `
        <button class="fr-ncf-untag-genre" style="background: #444; border: 1px solid #666; color: #eee; padding: 8px 20px; border-radius: 6px; cursor: pointer; font-weight: bold; margin: 5px;">
          Remove from ${blockingGenreName}
        </button>
      `;
    }

    placeholder.innerHTML = `
      <div style="font-size: 64px; margin-bottom: 20px; filter: drop-shadow(0 0 10px rgba(255,65,65,0.3));">🛡️</div>
      <div style="font-size: 24px; font-weight: 800; color: #ff4141; margin-bottom: 15px; letter-spacing: 0.5px;">REEL BLOCKED</div>
      <div style="font-size: 14px; color: #b0b3b8; margin-bottom: 8px;">
        Filtered by: <strong style="color: #e4e6eb;">${reason}</strong>
      </div>
      <div style="font-size: 14px; color: #b0b3b8; margin-bottom: 25px;">
        Creator: <strong style="color: #e4e6eb;">${creator || 'Unknown'}</strong>
      </div>
      <div style="font-size: 13px; line-height: 1.5; color: #8a8d91; max-width: 320px; background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px;">
        This content was identified as a blocked creator or genre match. 
        Video and Audio elements have been removed to preserve your focus.
      </div>
      <div style="display: flex; flex-wrap: wrap; justify-content: center; margin-top: 25px;">
        ${actionButtonsHtml}
      </div>
      <div style="margin-top: 15px; font-size: 11px; color: #8a8d91;">(Requires scroll away/back to reload content)</div>
    `;

    placeholder.querySelector('.fr-ncf-unblock-temp').onclick = (e) => {
      e.stopPropagation();
      const id = currentActiveReelId || container.id;
      if (id) SESSION_WHITELISTED_IDS.add(id);
      placeholder.innerHTML = '<div style="color:#00ff41; font-weight:bold;">Whitelisted! Scroll away and back to view.</div>';
      setTimeout(() => placeholder.remove(), 2000);
    };

    if (blockingGenreName) {
      placeholder.querySelector('.fr-ncf-untag-genre').onclick = (e) => {
        e.stopPropagation();
        const index = GENRE_DATA[blockingGenreName].creators.indexOf(creator);
        if (index > -1) {
          GENRE_DATA[blockingGenreName].creators.splice(index, 1);
          saveFilters();
          const id = currentActiveReelId || container.id;
          if (id) SESSION_WHITELISTED_IDS.add(id);
          placeholder.innerHTML = `<div style="color:#00ff41; font-weight:bold;">Removed from ${blockingGenreName}! Scroll away and back.</div>`;
          setTimeout(() => placeholder.remove(), 2000);
          updateUI();
        }
      };
    }

    container.appendChild(placeholder);
  };

  // --- Performance Optimization: AI Context Cache ---
  let cachedMetaContext = null;
  let cachedMetaContextId = null;

  /**
   * Optimized content discovery - focuses on most likely locations first.
   * Removed expensive React fiber traversal.
   * ENHANCED: Logs discovered text for Meta pattern analysis
   */
  const findReelMetaContext = (reelNode) => {
    if (!reelNode) return null;
    const nodeId = reelNode.id || reelNode.dataset.videoid || reelNode.getAttribute('data-video-id') || null;
    
    // Return cached result for same node
    if (nodeId && nodeId === cachedMetaContextId) {
      return cachedMetaContext;
    }

    // v0.5.9: Start with metadata intercepted from network if available
    const networkMeta = nodeId && METADATA_MAP.get(nodeId);
    if (networkMeta) {
      cachedMetaContext = networkMeta;
      cachedMetaContextId = nodeId;
      return networkMeta;
    }

    const discoveredTexts = [];
    const seenTexts = new Set(); // Prevent duplicates

    /**
     * Helper to add unique discovered text. Returns true if the text is new and valid.
     * Deduplicates nested tags by checking against seenTexts.
     */
    const addDiscovery = (source, text, isTagMatch) => {
      if (!text || text.length < 3) return false;
      const cleanedText = text.replace(/\s+/g, ' ').trim();
      
      // Deduplicate nested elements (e.g., div textContent vs span textContent)
      if (seenTexts.has(cleanedText)) return false;

      // Filter out pure UI chrome / control labels that waste space in the Meta display
      if (cleanedText.match(/^(video|play|pause|mute|unmute|volume|seek|fullscreen|pip|settings|hd|sd|like|comment|share|report|save|more|follow|block|help|send|view|reels?|posts?|shared|sponsored)$/i)) return false;

      seenTexts.add(cleanedText);
      discoveredTexts.push({ source, text: cleanedText, isTagMatch });
      return true;
    };

    // SOURCE 1: Video element attributes
    const video = reelNode.querySelector('video');
    if (video) {
      if (video.getAttribute('aria-label')) {
        const isMatch = isMetaTagMatch(video.getAttribute('aria-label'));
        addDiscovery('video[aria-label]', video.getAttribute('aria-label'), isMatch);
      }
      if (video.getAttribute('title')) {
        const isMatch = isMetaTagMatch(video.getAttribute('title'));
        addDiscovery('video[title]', video.getAttribute('title'), isMatch);
      }
    }

    // SOURCE 2: aria-describedby (Official accessibility descriptions)
    if (video?.hasAttribute('aria-describedby')) {
      const descIds = video.getAttribute('aria-describedby').split(' ');
      for (const descId of descIds) {
        const descElement = document.getElementById(descId.trim());
        if (descElement) {
          const text = descElement.textContent?.trim();
          if (text && text.length > 3) {
            const isMatch = isMetaTagMatch(text);
            addDiscovery('aria-describedby', text, isMatch);
          }
        }
      }
    }

    // SOURCE 3: aria-labelledby (Another accessibility layer)
    if (video?.hasAttribute('aria-labelledby')) {
      const labelIds = video.getAttribute('aria-labelledby').split(' ');
      for (const labelId of labelIds) {
        const labelElement = document.getElementById(labelId.trim());
        if (labelElement) {
          const text = labelElement.textContent?.trim();
          if (text && text.length > 3) {
            const isMatch = isMetaTagMatch(text);
            addDiscovery('aria-labelledby', text, isMatch);
          }
        }
      }
    }

    // SOURCE 4: ALL elements with aria-label (cast wide net)
    const allAriaLabels = reelNode.querySelectorAll('[aria-label]');
    for (const el of allAriaLabels) {
      if (el === video) continue; // Already checked
      const label = el.getAttribute('aria-label')?.trim();
      if (label && label.length > 3) {
        const isMatch = isMetaTagMatch(label);
        const elementTag = el.tagName.toLowerCase();
        addDiscovery(`${elementTag}[aria-label]`, label, isMatch);
      }
    }

    // SOURCE 5: Source elements (picture > source, svg > title, etc.)
    const sourceElements = reelNode.querySelectorAll('source, svg title, svg desc');
    for (const el of sourceElements) {
      const text = (el.getAttribute('alt') || el.textContent)?.trim();
      if (text && text.length > 3) {
        const isMatch = isMetaTagMatch(text);
        addDiscovery(`${el.tagName.toLowerCase()}[content]`, text, isMatch);
      }
    }

    // SOURCE 6: All img elements (alt, title, aria-label)
    const allImages = reelNode.querySelectorAll('img');
    for (const img of allImages) {
      const alt = img.getAttribute('alt')?.trim();
      const title = img.getAttribute('title')?.trim();
      const ariaLabel = img.getAttribute('aria-label')?.trim();
      
      if (alt && alt.length > 3) {
        const isMatch = isMetaTagMatch(alt);
        addDiscovery('img[alt]', alt, isMatch);
      }
      if (title && title.length > 3) {
        const isMatch = isMetaTagMatch(title);
        addDiscovery('img[title]', title, isMatch);
      }
      if (ariaLabel && ariaLabel.length > 3) {
        const isMatch = isMetaTagMatch(ariaLabel);
        addDiscovery('img[aria-label]', ariaLabel, isMatch);
      }
    }

    // SOURCE 7: Text near video (captions, descriptions, overlays)
    const captionElements = reelNode.querySelectorAll(
      'div[class*="caption"], ' +
      'div[class*="description"], ' +
      'div[class*="overlay"], ' +
      'div[class*="text"], ' +
      'p[class*="caption"], ' +
      'span[class*="description"]'
    );
    for (const el of captionElements) {
      const text = el.textContent?.trim();
      if (text && text.length > 5 && !text.includes('Block') && !text.includes('Follow')) {
        const isMatch = isMetaTagMatch(text);
        addDiscovery(`${el.tagName.toLowerCase()}[${el.className.substring(0, 15)}}]`, text, isMatch);
      }
    }

    // SOURCE 8: All data-* attributes on any element
    const allDataAttrs = reelNode.querySelectorAll('[data-desc], [data-description], [data-content], [data-text], [data-caption], [data-alt], [data-label]');
    for (const el of allDataAttrs) {
      const text = (
        el.getAttribute('data-desc') || 
        el.getAttribute('data-description') || 
        el.getAttribute('data-content') || 
        el.getAttribute('data-text') ||
        el.getAttribute('data-caption') ||
        el.getAttribute('data-alt') ||
        el.getAttribute('data-label')
      )?.trim();
      if (text && text.length > 3) {
        const isMatch = isMetaTagMatch(text);
        const attrName = Array.from(el.attributes).find(attr => attr.name.startsWith('data-'))?.name;
        addDiscovery(`data[${attrName}]`, text, isMatch);
      }
    }

    // SOURCE 9: Title attributes on any element
    const allWithTitle = reelNode.querySelectorAll('[title]');
    for (const el of allWithTitle) {
      if (el === video) continue; // Already checked
      const title = el.getAttribute('title')?.trim();
      if (title && title.length > 3 && !title.includes('http') && !title.includes('timestamp')) {
        const isMatch = isMetaTagMatch(title);
        addDiscovery(`${el.tagName.toLowerCase()}[title]`, title, isMatch);
      }
    }

    // SOURCE 10: Placeholder, value, and content attributes
    const inputElements = reelNode.querySelectorAll('input[placeholder], textarea');
    for (const el of inputElements) {
      const placeholder = el.getAttribute('placeholder')?.trim();
      const value = el.value?.trim();
      
      if (placeholder && placeholder.length > 3) {
        const isTagMatch = isMetaTagMatch(placeholder);
        addDiscovery('input[placeholder]', placeholder, isTagMatch);
      }
      if (value && value.length > 3 && !value.includes('http')) {
        const isTagMatch = isMetaTagMatch(value);
        addDiscovery(`${el.tagName.toLowerCase()}[value]`, value, isTagMatch);
      }
    }

    // SOURCE 11: Scan for text in hidden descriptions or metadata divs
    const hiddenDescText = reelNode.querySelectorAll('div[style*="display:none"], div[hidden], div[aria-hidden="false"]');
    for (const el of hiddenDescText) {
      // Only grab if not just CSS classes or code
      const text = el.textContent?.trim();
      if (text && text.length > 10 && text.length < 500 && !text.includes('{') && !text.includes('<')) {
        const isMatch = isMetaTagMatch(text);
        addDiscovery(`hidden_div[${el.className.substring(0, 10)}]`, text, isMatch);
      }
    }

    // SOURCE 12: Scan nearby elements for video descriptions (also stream to live view)
    if (video) {
      const parent = video.parentElement?.parentElement; // Go up 2 levels
      if (parent) {
        const nearbyText = parent.querySelectorAll('div, span, p');
        for (const el of nearbyText) {
          // Skip if element contains the video or interactive elements
          if (el.contains(video) || el.querySelector('button, a, input')) continue;
          
          const text = el.textContent?.trim();
          if (text && text.length > 8 && text.length < 300) {
            // Filter out UI chrome
            if (text.match(/^(like|comment|share|report|save|more|follow|block|mute|help|send|view)/i)) continue;
            const isTagMatch = isMetaTagMatch(text);
            const sourceTag = `nearby_${el.tagName.toLowerCase()}`;
            
            // ALSO: Stream to live text view for real-time monitoring
            // Only proceed if this is new unique text for this reel to avoid nested tag duplicates
            if (addDiscovery(sourceTag, text, isTagMatch)) {
              // Hashtag detection for console view
              const hashtags = text.match(/#\w+/g);
              if (hashtags) {
                hashtags.forEach(tag => {
                  const hashEntry = `[${sourceTag}] • Hash: ${tag}`;
                  if (!STATS.discoveredTextStream.includes(hashEntry)) {
                    STATS.discoveredTextStream.push(hashEntry);
                  }
                });
              }

              // Stream human text (descriptions) if it's not a direct meta tag match
              if (!isTagMatch) {
                const textEntry = `[${sourceTag}] • Human: ${text.substring(0, 150)}${text.length > 150 ? '...' : ''}`;
                if (!STATS.discoveredTextStream.includes(textEntry)) {
                  STATS.discoveredTextStream.push(textEntry);
                }
              }
              if (STATS.discoveredTextStream.length > 100) {
                STATS.discoveredTextStream.shift();
              }
            }
          }
        }
      }
    }

    // Track pattern frequency and sources (Phase 1 analytics)
    if (discoveredTexts.length > 0) {
      discoveredTexts.forEach(item => {
        // Track source frequency
        STATS.sourceFrequency[item.source] = (STATS.sourceFrequency[item.source] || 0) + 1;
        
        // Extract patterns: first word, opening phrase (useful for Meta Text Tag discovery)
        const words = item.text.split(' ').slice(0, 3).join(' ');
        const key = item.isTagMatch ? `[TAG] ${words}` : `[HUMAN] ${words}`;
        STATS.patternFrequency[key] = (STATS.patternFrequency[key] || 0) + 1;
        
        // Store in harvested texts for export/analysis
        STATS.harvestedTexts.unshift({ text: item.text, source: item.source, isTagMatch: item.isTagMatch, time: Date.now() });
        if (STATS.harvestedTexts.length > 200) STATS.harvestedTexts.pop();
      });
    }

    // DEBUG: Log with debug mode for intensive metadata analysis
    if (SETTINGS.debugMode || (discoveredTexts.length > 0 && Math.random() < 0.05)) {
      console.log('[FR-NCF] Meta Discovery:', discoveredTexts);
    }

    // Assemble the top 3 unique metadata points for the HUD display.
    // We sort strictly by length descending to prioritize descriptive text over short junk/tags.
    const metaSummary = discoveredTexts
      .sort((a, b) => b.text.length - a.text.length)
      .slice(0, 3)
      .map(d => d.text)
      .join('\n');

    cachedMetaContext = metaSummary || null;
    cachedMetaContextId = nodeId;
    return cachedMetaContext;
  };

  /**
   * Hook console.log to store messages for debug console window (new v0.4.2)
   */
  const hookConsole = () => {
    if (!win.console._isNCFHooked) {
      const originalLog = win.console.log;
      win.console.log = function(...args) {
        originalLog.apply(console, args);
        
        // Store to STATS for console HUD display
        const msg = args.map(arg => {
          if (typeof arg === 'object') {
            try { return JSON.stringify(arg); } catch { return String(arg); }
          }
          return String(arg);
        }).join(' ');
        
        // Only store NCF-related logs
        if (msg.includes('[FR-NCF]')) {
          const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          STATS.consoleLogs.push(`[${timestamp}] ${msg}`);
          if (STATS.consoleLogs.length > 100) STATS.consoleLogs.shift();
        }
      };
      win.console._isNCFHooked = true;
    }
  };

  /**
   * Intercepts Facebook's internal string formatting engine (fbt).
   * This captures AI-generated descriptions before they hit the DOM.
   */
  const hookFbt = () => {
    if (win.fbt && win.fbt._ && !win.fbt._isNCFHooked) {
      const original = win.fbt._;
      win.fbt._ = function(string, args, options) {
        const result = original.apply(this, arguments);

        if (typeof result === 'string' && isMetaTagMatch(result)) {
          STATS.lastMetaContext = result;
        }
        return result;
      };
      win.fbt._isNCFHooked = true;
      console.log('[FR-NCF] Deep Hook: Internal string engine (fbt) intercepted.');
    }
  };

  /**
   * Logic Gate: Prevents spiraling and ensures synchronized skipping.
   */
  const evaluateSkipGate = (force = false) => {
    // CRITICAL GATE: Don't evaluate skip logic while user is scrolling
    // This prevents race conditions between multiple observers
    if (!ScrollStateManager.canEvaluateSkip() && !force) {
      console.log('[FR-NCF] evaluateSkipGate blocked by scroll state manager');
      return;
    }
    
    if (!currentActiveReelId || (STATS.isSkipping && !force)) return;

    const currentCreator = getCachedCreator();
    
    // v0.5.6: Find specific genre name for better logging
    const matchedGenre = currentCreator ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(currentCreator)
    ) : null;
    
    const isBlockedDirectly = currentCreator && BLOCKED_CREATORS.has(currentCreator);
    const shouldBlock = isBannedId || isBlockedDirectly || !!matchedGenre;
    
    // Check if we have already auto-skipped this specific reel in the current session
    const isAlreadyHandled = SESSION_HANDLED_IDS.has(currentActiveReelId);
    const hasNotFired = force || !isAlreadyHandled;

    if (shouldBlock) {
      const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : (matchedGenre || 'Genre'));
      const main = document.querySelector('div[role="main"]');
      const activeMedia = Array.from(main?.querySelectorAll('video, audio') || []).find(m => {
        const rect = m.getBoundingClientRect();
        return rect.top >= -100 && rect.top < (win.innerHeight / 2);
      });
      const activeReel = activeMedia?.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
      const isSameVideo = activeMedia?.src && (activeMedia.src === STATS.lastSkippedVideoSrc);

      if (hasNotFired && !isSameVideo) {
        console.log(`[FR-NCF] evaluateSkipGate: New content block [${reason}] -> ${currentActiveReelId}`);
        SESSION_HANDLED_IDS.add(currentActiveReelId);
        
        const blockMethod = isBannedId ? 'network' : 'dom';
        addToLog(currentCreator || currentActiveReelId, reason, blockMethod);

        if (activeReel) showBlockedPlaceholder(activeReel, reason, currentCreator);
        skipToNextReel(activeMedia, force);
        
        if (!SETTINGS.hideCounts) {
          STATS.blocked++;
          saveStats();
        }

        addToRecentBlocked(currentActiveReelId);
      } else {
        // Already handled or currently being skipped - just ensure visual protection
        if (activeReel) {
          showBlockedPlaceholder(activeReel, reason, currentCreator, isScrollingUp);
        }
      }
    }
  };

  /**
   * State Tracker: Uses IntersectionObserver for high-performance ID tracking.
   * Optimized to avoid memory leaks from repeated observations.
   */
  const initReelStateTracker = () => {
    const observedElements = new WeakSet(); // Track observed elements without memory leaks
    
    const observerOptions = {
      root: null,
      rootMargin: '0px',
      threshold: 0.6
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const videoId = entry.target.querySelector('video, audio')?.getAttribute('data-video-id') || 
                          entry.target.getAttribute('data-video-id') ||
                          getReelAuthor(entry.target);
          
          if (videoId && videoId !== currentActiveReelId) {
            currentActiveReelId = videoId;
            cachedCreator = null; // Invalidate creator cache
            // CRITICAL: Don't evaluate skip gate when user is scrolling back up
            // This prevents auto-scroll when user deliberately scrolls to review blocked reels
            if (!isScrollingUp && ScrollStateManager.canEvaluateSkip()) {
              evaluateSkipGate();
            } else {
              // Still show the blocked placeholder when scrolling back to a handled reel
              const currentCreator = getCachedCreator();
              const isBannedId = BANNED_VIDEO_IDS.has(currentActiveReelId);
              const isInBlockedGenre = currentCreator && Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(currentCreator));
              const isBlockedDirectly = currentCreator && BLOCKED_CREATORS.has(currentCreator);
              
              if (isBannedId || isBlockedDirectly || isInBlockedGenre) {
                const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : 'Genre');
                const main = document.querySelector('div[role="main"]');
                const activeMedia = Array.from(main?.querySelectorAll('video, audio') || []).find(m => {
                  const rect = m.getBoundingClientRect();
                  return rect.top >= -100 && rect.top < (win.innerHeight / 2);
                });
                const activeReel = activeMedia?.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
                if (activeReel) {
                  showBlockedPlaceholder(activeReel, reason, currentCreator, true);
                  
                  // If blocked by genre, flash the genre button in the HUD to show which genre is blocking
                  if (reason === 'Genre') {
                    // Find which genre is blocking this creator
                    for (const [genreName, genreData] of Object.entries(GENRE_DATA)) {
                      if (genreData.blocked && genreData.creators.includes(currentCreator)) {
                        // Find the genre button in the HUD by data-name attribute
                        const genreButton = document.querySelector(`.fr-genre-tag[data-name="${genreName}"]`);
                        if (genreButton) {
                          flashGenreButton(genreButton);
                          console.log(`[FR-NCF] Scroll-back: Flashing genre button for "${genreName}" blocking ${currentCreator}`);
                        }
                        break; // Only flash the first matching genre
                      }
                    }
                  }
                  
                  console.log(`[FR-NCF] Scroll-back detected: Showing blocked message for ${currentActiveReelId}`);
                }
              }
            }
            debouncedUpdateUI();
          }
        }
      });
    }, observerOptions);

    // Only observe new elements, don't repeatedly observe same elements
    const observeContainers = () => {
      const containers = document.querySelectorAll('div[role="article"], div[data-testid="reel_container"]');
      containers.forEach(el => {
        if (!observedElements.has(el)) {
          observer.observe(el);
          observedElements.add(el);
        }
      });
    };
    
    // Initial observation
    observeContainers();
    // Check for new containers every 5 seconds instead of 2 (less frequent)
    setInterval(observeContainers, 5000);
  };

  const skipToNextReel = (targetVideo, force = false) => {
    const now = Date.now();
    const timeSinceLastSkip = now - STATS.lastSkipTime;

    // --- Debounce the Skip (v0.5.1) ---
    // v0.5.4: Increased debounce to 1000ms to accommodate 'smooth' scroll duration
    if (timeSinceLastSkip < 1000 && !force) {
      console.log(`[FR-NCF] Skip debounced: only ${timeSinceLastSkip}ms since last skip.`);
      return;
    }

    if (STATS.isSkipping && !force) return;
    STATS.isSkipping = true;
    cachedCreator = null;
    STATS.lastSkipTime = now;
    SESSION_HANDLED_IDS.add(currentActiveReelId); // Ensure current reel is marked as handled

    if (targetVideo) {
      STATS.lastSkippedVideoSrc = targetVideo.src;

      const reelContainer = targetVideo.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
      if (reelContainer) {
        const currentCreator = getCachedCreator();
        // v0.5.6: Use more descriptive reasons for placeholder
        const reason = BANNED_VIDEO_IDS.has(currentActiveReelId) ? 'Network' : (BLOCKED_CREATORS.has(currentCreator) ? 'Creator' : 'Genre');
        showBlockedPlaceholder(reelContainer, reason, currentCreator);
      }
    }

    triggerNextReel(force);
    
    // Cooldown: Maintain lock for 1.5s to allow smooth transitions to settle
    setTimeout(() => { 
      STATS.isSkipping = false; 
    }, 1500);
    
    // Force UI update after new reel has time to load (2s) to ensure genre colors reflect new creator
    // This ensures the genre display properly resets to show which genres the NEW creator belongs to
    setTimeout(() => {
      cachedCreator = null; // Ensure fresh creator lookup
      updateUI(); // Force immediate update to reflect new reel's creator genres
    }, 2000);
  };

  // Debug stats tracker for the UI overlay
  const STATS = {
    total: PERSISTENT_STATS.total || 0,
    blocked: PERSISTENT_STATS.blocked || 0,
    requests: PERSISTENT_STATS.requests || 0,
    error: '',
    lastBlockedCreator: PERSISTENT_STATS.lastBlockedCreator || 'None',
    activeCreatorName: '', // Tracks current reel's creator for transition to LAST
    lastSkippedCreator: '', // Prevent skip loops
    skipAttemptCount: 0, // Track consecutive failures to skip same content
    isSkipping: false, // State lock to prevent double-skips
    authorRetryCount: 0, // Track retries for unidentified creators
    lastSkippedVideoSrc: '', // Prevent loop on same media element
    lastSkipTime: 0, // Track when we last attempted a skip
    lastMetaContext: null, // Tracks discovered metadata summary
    currentVideoSrc: '', // Track unique video identity
    log: [], // Store recent block/skip events
    isOptionsOpen: false, // Toggle state for the options HUD
    isMinimized: false, // Toggle state for HUD minimization
    managingGenre: null, // Name of the genre currently being managed
    animatingGenreName: null, // Track currently animating genre button
    managingMetaTags: false, // Formerly managingPrefixes
    isConsoleOpen: false, // Toggle state for console HUD window (new v0.4.2)
    consoleLogs: [], // Store console logs for display (last 100)
    discoveredTextStream: [], // Live stream of discovered nearby/descriptive text (new v0.4.2)
    consoleMode: 'logs', // Toggle between 'logs' and 'text' view
    // Analytics: Track blocking method effectiveness
    blockMethodStats: {
      network: 0, // GraphQL intercept (best - prevents download)
      creator: 0, // Direct creator block via network
      genre: 0, // Genre block via network
      domCreator: 0, // Creator block via DOM (after load)
      domGenre: 0, // Genre block via DOM (after load - wasteful)
      retries: 0 // Skip retry attempts
    },
    blockedList: [], // Detailed list of what was blocked: {creator, method, time}
    reelsSinceLastReport: 0, // Track for 20-reel report generation
    // Phase 1: Pattern Discovery (new in v0.4.2)
    patternFrequency: {}, // Track patterns: {"[TAG] Pattern": count, "[HUMAN] Pattern": count}
    sourceFrequency: {}, // Track which text sources yield content: {"source": count}
    harvestedTexts: [] // Store all discovered texts for analysis (last 200)
  };

  const addToLog = (name, reason, blockMethod = 'unknown') => {
    // v0.5.6: Simplified format: Name (Reason/Genre) - No timestamps
    STATS.log.unshift(`${name} (${reason})`);
    if (STATS.log.length > 5) STATS.log.pop();
    
    // Track blocking method effectiveness
    if (blockMethod === 'network' && reason === 'Network') STATS.blockMethodStats.network++;
    else if (blockMethod === 'network' && reason === 'Creator') STATS.blockMethodStats.creator++;
    else if (blockMethod === 'network' && reason === 'Genre') STATS.blockMethodStats.genre++;
    else if (blockMethod === 'dom' && reason.includes('Genre')) STATS.blockMethodStats.domGenre++;
    else if (blockMethod === 'dom' && reason.includes('Creator')) STATS.blockMethodStats.domCreator++;
    else if (reason.includes('RETRY') || reason.includes('Stuck')) STATS.blockMethodStats.retries++;
    
    // Add to detailed blocking history (keep last 100)
    STATS.blockedList.unshift({
      creator: name,
      method: blockMethod + ':' + reason,
      time: new Date().toLocaleTimeString()
    });
    if (STATS.blockedList.length > 100) STATS.blockedList.pop();
    
    updateUI();
  };

  /**
   * Generate analytics report showing which blocking methods actually work
   */
  const generateAnalyticsReport = () => {
    const blockedByCreator = {};
    STATS.blockedList.forEach(item => {
      if (!blockedByCreator[item.creator]) {
        blockedByCreator[item.creator] = [];
      }
      blockedByCreator[item.creator].push(item.method);
    });

    let detailedBlockList = 'DETAILED BLOCKED CONTENT:\n=============================\n';
    Object.entries(blockedByCreator).forEach(([creator, methods]) => {
      const methodCounts = {};
      methods.forEach(m => {
        methodCounts[m] = (methodCounts[m] || 0) + 1;
      });
      detailedBlockList += `${creator}:\n`;
      Object.entries(methodCounts).forEach(([method, count]) => {
        detailedBlockList += `  - ${method}: ${count}x\n`;
      });
    });

    const report = `
=== FACEBOOK REEL FILTER ANALYTICS REPORT ===
Generated: ${new Date().toLocaleString()}
Reels Analyzed: ${STATS.total}
Total Blocked: ${STATS.blocked}
Unique Creators Blocked: ${Object.keys(blockedByCreator).length}

BLOCKING METHOD EFFECTIVENESS:
=============================
Network-Level Blocks (BEST - Prevents Download):
  - GraphQL Intercept:               ${STATS.blockMethodStats.network} ✓
  - Creator Direct (Network):        ${STATS.blockMethodStats.creator}
  - Genre Direct (Network):          ${STATS.blockMethodStats.genre}
  - Network Total:                   ${STATS.blockMethodStats.network + STATS.blockMethodStats.creator + STATS.blockMethodStats.genre}

DOM-Level Blocks (AFTER LOAD - Inefficient):
  - Creator DOM Block:               ${STATS.blockMethodStats.domCreator}
  - Genre DOM Block:                 ${STATS.blockMethodStats.domGenre}
  - DOM Total:                       ${STATS.blockMethodStats.domCreator + STATS.blockMethodStats.domGenre}

Retry Attempts (Stuck Content):        ${STATS.blockMethodStats.retries}

${detailedBlockList}

ANALYSIS:
=========
Efficiency Breakdown:
  ** Network (prevents download):    ${STATS.blockMethodStats.network} [BEST]
  ** Early DOM (low waste):          ${STATS.blockMethodStats.creator + STATS.blockMethodStats.genre}
  ** Wasteful (post-load):           ${STATS.blockMethodStats.domCreator + STATS.blockMethodStats.domGenre} [BAD]
  ** Stuck/Retries:                  ${STATS.blockMethodStats.retries}

KEY FINDINGS:
=============
Network Interception: ${STATS.blockMethodStats.network > 0 ? '✓ WORKING - GraphQL blocking is functional' : '✗ DEAD CODE? - No network-level blocks detected'}
DOM Blocking: ${STATS.blockMethodStats.domCreator + STATS.blockMethodStats.domGenre > 0 ? '• Working but wastes bandwidth (blocks after download)' : '• Not being triggered'}

RECOMMENDATIONS:
================
1. If Network > 0: System is catching blocks at API level - GOOD
2. If Network = 0: Suggests network interception may not match Facebook's current API
3. High DOM blocks: Most blocks happen after load (Facebook may not expose creator in GraphQL)
4. For testing: Enable console (F12) and watch for network filter logs

Script Version: ✓ Working
    `;
    
    return report;
  };

  /**
   * Generate pattern frequency analysis report (Phase 1 - NEW v0.4.2)
   * Returns detailed text pattern discovery analysis
   */
  const generatePatternReport = () => {
    const sortedPatterns = Object.entries(STATS.patternFrequency)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50);
    
    const sortedSources = Object.entries(STATS.sourceFrequency)
      .sort((a, b) => b[1] - a[1]);

    let patternList = 'TOP TEXT PATTERNS (Last 50):\n=============================\n';
    sortedPatterns.forEach(([pattern, count]) => {
      patternList += `${count}x - ${pattern}\n`;
    });

    let sourceList = 'TEXT SOURCE FREQUENCY:\n=============================\n';
    sortedSources.forEach(([source, count]) => {
      sourceList += `${count}x - ${source}\n`;
    });

    const tagVsHumanStats = {
      tagPatterns: sortedPatterns.filter(p => p[0].includes('[TAG]')).length,
      humanPatterns: sortedPatterns.filter(p => p[0].includes('[HUMAN]')).length
    };

    const report = `
=== FACEBOOK REEL FILTER - META PATTERN DISCOVERY REPORT ===
Generated: ${new Date().toLocaleString()}
Phase: 1 - Metadata Harvest & Pattern Analysis

SUMMARY:
========
Total Patterns Detected: ${Object.keys(STATS.patternFrequency).length}
Total Text Sources Found: ${Object.keys(STATS.sourceFrequency).length}
Total Texts Harvested: ${STATS.harvestedTexts.length}
Meta Tag Patterns: ${tagVsHumanStats.tagPatterns}
Human Patterns: ${tagVsHumanStats.humanPatterns}

${sourceList}

${patternList}

RECENT DISCOVERED TEXTS (Last 10):
==================================
${STATS.harvestedTexts.slice(0, 10).map(t => `[${t.source}] ${t.isTagMatch ? '✓ TagMatch' : '• Human'}: ${t.text.substring(0, 80)}...`).join('\n')}

ACTION ITEMS:
=============
1. Review top [TAG] patterns - which represent meaningful content?
2. Update Meta Text Tags config with discovered patterns
3. Run on 100+ more reels for robust dataset
4. Compare Tag vs Human pattern ratios for accuracy

ADVANCED: Export Raw Data
===========================
All ${STATS.harvestedTexts.length} discovered texts available in browser console:
> STATS.harvestedTexts
> STATS.patternFrequency
> STATS.sourceFrequency
    `;
    
    return report;
  };

  /**
   * Save analytics report to downloadable file every 20 reels (only if enabled)
   */
  const checkAndSaveAnalyticsReport = () => {
    // Only track and auto-save if analytics is enabled
    if (!SETTINGS.analyticsEnabled) return;
    
    STATS.reelsSinceLastReport++;
    if (STATS.reelsSinceLastReport >= 20) {
      const report = generateAnalyticsReport();
      const blob = new Blob([report], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = win.document.createElement('a');
      a.href = url;
      a.download = `fb_reels_analytics_${new Date().toISOString().split('T')[0]}_${Date.now()}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      
      console.log('[FR-NCF] Analytics report saved. Stats reset for next cycle.');
      STATS.reelsSinceLastReport = 0;
    }
  };

  /**
   * Robustly extracts the author's name from a Reel container.
   */
  const getReelAuthor = (node) => {
    if (!node) return null;

    // 1. ARIA Check: "Reel by [Name]" or "Video by [Name]"
    const ariaEl = node.querySelector('[aria-label^="Reel by"], [aria-label*="Video by"]');
    if (ariaEl) {
      let name = ariaEl.getAttribute('aria-label').replace(/^(Reel|Video) by\s+/i, '');
      name = name.split('•')[0].split(' on Instagram')[0].trim();
      if (name) return name;
    }

    // 2 & 3. Anchor Traversal & Attribute Stability (Groups/Pages/Users)
    const links = Array.from(node.querySelectorAll('a'));
    for (const link of links) {
      const text = (link.innerText || link.textContent || '').trim();
      const href = link.getAttribute('href') || '';
      const hasHovercard = link.hasAttribute('data-hovercard');

      // Filter out generic UI noise
      if (!text || text.length < 2 || ['Follow', 'Suggested', 'Sponsored', 'Profile picture'].some(s => text.includes(s))) continue;

      // Check for Group, User, Page or Hovercard (Stable Attributes)
      if (hasHovercard || ['/groups/', '/user/', '/pages/', '/profile.php', '/reels/', 'instagram.com'].some(p => href.includes(p))) {
        // Handle "Name · Posted in Group", "Name shared a video", or "Name • Instagram"
        let cleaned = text.split('·')[0].split('•')[0];
        cleaned = cleaned.split('Posted in')[0];
        cleaned = cleaned.split('shared a')[0];
        cleaned = cleaned.trim();
        if (cleaned) return cleaned;
      }
    }
    // 5. Fallback Logging: Identify new tag patterns in Group headers
    const headerArea = node.querySelector('header, [data-testid="reel_header"]') || node;
    const spans = Array.from(headerArea.querySelectorAll('span')).slice(0, 3);
    if (spans.length > 0) {
      console.log('[FR-NCF] Author not found. Header spans:', spans.map(s => s.innerHTML));
    }

    return null;
  };

  /**
   * Scrapes the DOM to find the creator name of the currently visible Reel.
   */
  const getCurrentCreatorFromDOM = () => {
    const media = Array.from(document.querySelectorAll('div[role="main"] video, div[role="main"] audio'));
    const activeMedia = media.find(m => {
      const rect = m.getBoundingClientRect();
      return rect.top >= -100 && rect.top < (win.innerHeight / 2);
    });
    
    if (!activeMedia) return null;

    // 4. Parent Context: Use article/container to ensure we stay within the reel scope
    const activeReel = activeMedia.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
    if (!activeReel) return null;
    
    if (activeReel.innerText.includes('Suggested for you')) return 'Suggested for you';

    let name = getReelAuthor(activeReel);

    // v0.5.9: Fallback to data intercepted from network if DOM scraping fails
    const videoId = activeReel.id || activeReel.dataset?.videoid || activeReel.getAttribute('data-video-id');
    if (!name && videoId && CREATOR_DATA_MAP.has(videoId)) {
      name = CREATOR_DATA_MAP.get(videoId);
      console.log(`[FR-NCF] Creator found via network fallback: ${name}`);
    }

    return name;
  };

  // Create/Update the on-screen debug indicator
  const updateUI = () => {
    const btnStyle = 'background:#222; color:#0f4; border:1px solid #0f4; cursor:pointer; margin:2px; padding:2px 5px; font-size:10px;';
    const genreBtnBase = SETTINGS.genreDenseMode 
      ? 'cursor:pointer; margin:0; padding:1px 4px; font-size:14px; border:2px solid; font-weight:bold;'
      : 'cursor:pointer; margin:2px; padding:2px 4px; font-size:9px; border:2px solid; font-weight:bold;';
    const currentCreator = STATS.isSkipping ? null : getCachedCreator();

    let ui = document.getElementById('fr-ncf-overlay');

    if (!ui) {
      ui = document.createElement('div');
      ui.id = 'fr-ncf-overlay';
      
      // Container style
      Object.assign(ui.style, {
        position: 'fixed',
        bottom: '100px',
        left: '20px',
        backgroundColor: 'rgba(15, 15, 15, 0.95)',
        opacity: '0.6',
        color: '#00ff41',
        padding: '10px 15px',
        borderRadius: '6px',
        fontSize: '11px',
        zIndex: '2147483647',
        pointerEvents: 'auto', // Enable interaction for buttons
        fontFamily: 'monospace',
        border: '1px solid #00ff41',
        boxShadow: '0 0 15px rgba(0, 255, 65, 0.3)',
        maxHeight: 'calc(100vh - 150px)',
        overflowY: 'auto'
      });

      // Inject CSS Animations
      const style = document.createElement('style');
      style.textContent = `
        @keyframes fr-ncf-flash-red-blue {
          0%, 33%, 66%, 100% { 
            color: #2196F3; border-color: #2196F3; 
            box-shadow: 0 0 20px rgba(33, 150, 243, 0.9); 
          }
          16%, 50%, 83% { 
            color: #ff4141; border-color: #ff4141; 
            box-shadow: 0 0 20px rgba(255, 65, 65, 0.9); 
          }
        }
        .fr-ncf-flash-blocked {
          animation: fr-ncf-flash-red-blue 1.5s ease-in-out forwards !important;
        }
      `;
      document.head.appendChild(style);

      ui.onclick = (e) => {
        e.stopPropagation();
        const target = e.target.closest('button');
        if (!target) return;
        
        if (target.id === 'fr-btn-menu-toggle') {
          STATS.isOptionsOpen = !STATS.isOptionsOpen;
          if (STATS.isOptionsOpen) { STATS.managingGenre = null; STATS.managingMetaTags = false; STATS.isConsoleOpen = false; }
          updateUI();
        } else if (target.id === 'fr-btn-manage-prefixes') {
          STATS.managingMetaTags = !STATS.managingMetaTags;
          if (STATS.managingMetaTags) { STATS.managingGenre = null; STATS.isOptionsOpen = false; STATS.isConsoleOpen = false; }
          updateUI();
        } else if (target.id === 'fr-btn-minimize') {
          STATS.isMinimized = !STATS.isMinimized;
          updateUI();
        } else if (target.id === 'fr-btn-console') {
          STATS.isConsoleOpen = !STATS.isConsoleOpen;
          if (STATS.isConsoleOpen) { STATS.managingGenre = null; STATS.managingMetaTags = false; STATS.isOptionsOpen = false; }
          updateUI();
        } else if (target.id === 'fr-btn-block-user') {
          const currentCreator = getCurrentCreatorFromDOM();
          if (currentCreator && confirm(`Block creator: "${currentCreator}"?`)) {
            BLOCKED_CREATORS.add(currentCreator);
            saveFilters();
            if (!SETTINGS.hideCounts) {
              STATS.blocked++;
              saveStats();
            }
            STATS.lastBlockedCreator = currentCreator;
            
            // Force override locks for manual action
            STATS.isSkipping = false;
            lastSkippedId = null;
            cachedCreator = null;
            updateUI();
            
            // Find the active video to pass to the skip function
            const activeVideo = Array.from(document.querySelectorAll('div[role="main"] video')).find(v => {
              const rect = v.getBoundingClientRect();
              return rect.top >= -100 && rect.top < (win.innerHeight / 2);
            });
            if (currentActiveReelId) {
              BANNED_VIDEO_IDS.add(currentActiveReelId);
              evaluateSkipGate(true); // Force evaluation on manual click
            } else { skipToNextReel(activeVideo); }
          } else if (!currentCreator) {
            flashError('No creator detected!');
          }
        } else if (target.id === 'fr-btn-genre-sort') {
          SETTINGS.genreSortMode = ((SETTINGS.genreSortMode || 0) + 1) % 3;
          saveSettings();
          updateUI();
        } else if (target.id === 'fr-btn-genre-dense') {
          SETTINGS.genreDenseMode = !SETTINGS.genreDenseMode;
          saveSettings();
          updateUI();
        } else if (target.classList.contains('fr-genre-tag')) {
          console.log('[FR-NCF] Genre tag clicked:', target.getAttribute('data-name'));
          const currentCreator = getCurrentCreatorFromDOM();
          // Toggle Logic: Add if missing, remove if present
          const gName = target.getAttribute('data-name');
          if (currentCreator) {
            const index = GENRE_DATA[gName].creators.indexOf(currentCreator);
            // Color Toggling: If exists, remove. If not, add.
            if (index > -1) {
              GENRE_DATA[gName].creators.splice(index, 1);
              console.log(`[FR-NCF] Removed ${currentCreator} from genre ${gName}`);
            } else {
              GENRE_DATA[gName].creators.push(currentCreator);
              console.log(`[FR-NCF] Added ${currentCreator} to genre ${gName}, blocked=${GENRE_DATA[gName].blocked}`);
              if (GENRE_DATA[gName].blocked) {
                console.log('[FR-NCF] Genre is blocked - initiating flash and skip sequence');
                // CRITICAL: Set lock IMMEDIATELY to prevent IntersectionObserver firing for next reel
                // while flash is playing. This prevents double-skips.
                STATS.isSkipping = true;
                SESSION_HANDLED_IDS.add(currentActiveReelId);
                
                if (currentActiveReelId) BANNED_VIDEO_IDS.add(currentActiveReelId);
                
                addToLog(currentCreator, 'Genre');
                STATS.lastBlockedCreator = currentCreator;
                
                // Start animation sequence and flash the button
                AnimationSequencer.startAnimation();
                console.log('[FR-NCF] About to call flashGenreButton with element:', target);
                flashGenreButton(target);
                
                // Track that we're blocking this reel so we don't re-skip if user scrolls back
                if (currentActiveReelId) {
                  addToRecentBlocked(currentActiveReelId);
                }
                
                // Queue skip action to execute after animation completes
                const skipAction = () => {
                  console.log('[FR-NCF] Animation sequence complete - initiating skip');
                  // Get fresh activeVideo reference at skip time (not stale from click time)
                  const main = document.querySelector('div[role="main"]');
                  const currentActiveVideo = main?.querySelector('video');
                  
                  if (currentActiveVideo) {
                    skipToNextReel(currentActiveVideo, true); // Force skip when genre is blocked
                  }
                };
                
                AnimationSequencer.queueSkipAction(skipAction);
              }
            }
            saveFilters();
            // Don't update UI immediately if we're about to skip - let the skip complete first
            // This prevents visual interruptions to the flash effect
            if (!GENRE_DATA[gName]?.blocked) {
              updateUI();
            }
          } else if (!currentCreator) {
            flashError('No creator detected!');
          }
        } else if (target.classList.contains('fr-genre-toggle')) {
          const gName = target.getAttribute('data-name');
          GENRE_DATA[gName].blocked = !GENRE_DATA[gName].blocked;
          saveFilters();
          updateUI();
        }
      };

      ui.oncontextmenu = (e) => {
        const genreTag = e.target.closest('.fr-genre-tag');
        const statsArea = e.target.closest('#fr-stats-container');
        
        if (!genreTag && !statsArea) return;
        e.preventDefault();
        
        // Remove existing menu if any
        const oldMenu = document.getElementById('fr-ctx-menu');
        if (oldMenu) oldMenu.remove();

        const menu = document.createElement('div');
        menu.id = 'fr-ctx-menu';
        Object.assign(menu.style, {
          position: 'fixed',
          top: `${e.clientY}px`,
          left: `${e.clientX}px`,
          backgroundColor: '#111',
          border: '1px solid #00ff41',
          zIndex: '2147483647',
          display: 'flex',
          flexDirection: 'column',
          padding: '2px',
          boxShadow: '5px 5px 15px rgba(0,0,0,0.5)'
        });

        const gName = genreTag?.getAttribute('data-name');

        const createItem = (text, onClick) => {
          const item = document.createElement('button');
          item.innerText = text;
          Object.assign(item.style, {
            background: 'none', border: 'none', color: '#00ff41',
            textAlign: 'left', padding: '6px 12px', cursor: 'pointer',
            fontSize: '11px', fontFamily: 'monospace'
          });
          item.onmouseover = () => item.style.background = '#222';
          item.onmouseout = () => item.style.background = 'none';
          item.onclick = () => { onClick(); menu.remove(); };
          return item;
        };

        if (genreTag) {
          menu.appendChild(createItem('Rename Genre', () => {
            const newName = prompt(`Rename genre "${gName}" to:`, gName);
            if (newName && newName !== gName) {
              if (GENRE_DATA[newName]) {
                flashError('Name already exists!');
              } else {
                GENRE_DATA[newName] = GENRE_DATA[gName];
                delete GENRE_DATA[gName];
                saveFilters();
                updateUI();
              }
            }
          }));

          menu.appendChild(createItem('Manage Creators', () => {
            STATS.managingGenre = gName;
            STATS.isOptionsOpen = false;
            STATS.isConsoleOpen = false;
            updateUI();
          }));

          menu.appendChild(createItem('Delete Genre', () => {
            if (confirm(`Permanently delete genre "${gName}" and all associated creator tags?`)) {
              delete GENRE_DATA[gName];
              saveFilters();
              updateUI();
            }
          }));
        }

        if (statsArea) {
          menu.appendChild(createItem('Reset All Stats', () => {
            STATS.requests = 0; STATS.total = 0; STATS.blocked = 0;
            saveStats();
            updateUI();
          }));
        }

        document.body.appendChild(menu);

        // Close menu on click-away
        const closer = (ev) => { if (!menu.contains(ev.target)) { menu.remove(); window.removeEventListener('mousedown', closer); } };
        window.addEventListener('mousedown', closer);
      };

      (document.body || win.document.documentElement).appendChild(ui);
    }

    const flashError = (msg) => {
      STATS.error = msg;
      updateUI();
      setTimeout(() => { STATS.error = ''; updateUI(); }, 2000);
    };

    // Calculate current main HUD bounds for secondary HUD placement
    const mainRect = ui.getBoundingClientRect();

    // Secondary HUD: Genre Manager, Prefix Manager, or Options
    let manager = document.getElementById('fr-secondary-hud');
    if (STATS.managingGenre || STATS.isOptionsOpen || STATS.managingMetaTags) {
      if (!manager) {
        manager = document.createElement('div');
        manager.id = 'fr-secondary-hud';
        Object.assign(manager.style, {
          position: 'fixed',
          bottom: '100px',
          left: (mainRect.right + 20) + 'px',
          width: '200px',
          backgroundColor: 'rgba(15, 15, 15, 0.95)',
          color: '#00ff41',
          padding: '10px',
          borderRadius: '6px',
          fontSize: '11px',
          zIndex: '2147483646',
          fontFamily: 'monospace',
          border: '1px solid #2196F3',
          boxShadow: '0 0 15px rgba(33, 150, 243, 0.3)',
          maxHeight: 'calc(100vh - 150px)',
          overflowY: 'auto'
        });
        document.body.appendChild(manager);
        
        manager.onclick = (e) => {
          e.stopPropagation();
          const target = e.target.closest('button') || 
                         e.target.closest('#fr-set-hide-counts') ||
                         e.target.closest('#fr-set-hide-curr') ||
                         e.target.closest('#fr-set-hide-last') ||
                         e.target.closest('#fr-set-debug-mode') ||
                         e.target.closest('#fr-set-analytics-enabled');
          if (!target) return;

          if (target.id === 'fr-manager-close') {
            STATS.managingGenre = null; STATS.isOptionsOpen = false; STATS.managingMetaTags = false;
            updateUI();
          } else if (target.classList.contains('fr-manager-remove')) {
            const nameToRemove = target.getAttribute('data-name');
            GENRE_DATA[STATS.managingGenre].creators = GENRE_DATA[STATS.managingGenre].creators.filter(c => c !== nameToRemove);
            cachedCreator = null;
            saveFilters();
            updateUI();
          } else if (target.classList.contains('fr-meta-tag-remove')) {
            const tag = target.getAttribute('data-tag');
            META_TEXT_TAGS.delete(tag);
            saveFilters();
          } else if (target.id === 'fr-btn-add-meta-tag') {
            const tag = prompt('Add Meta Text Tag (e.g. "May be"):');
            if (tag) {
              META_TEXT_TAGS.add(tag);
              saveFilters();
            }
          } else if (target.id === 'fr-set-hide-counts') {
            SETTINGS.hideCounts = !SETTINGS.hideCounts;
            saveSettings();
          } else if (target.id === 'fr-set-hide-curr') {
            SETTINGS.hideCurr = !SETTINGS.hideCurr;
            saveSettings();
          } else if (target.id === 'fr-set-hide-last') {
            SETTINGS.hideLast = !SETTINGS.hideLast;
            saveSettings();
          } else if (target.id === 'fr-btn-new-genre') {
            const name = prompt('New Genre Name:');
            if (name && !GENRE_DATA[name]) {
              GENRE_DATA[name] = { blocked: false, creators: [] };
              saveFilters();
            }
          } else if (target.id === 'fr-btn-export') {
            const config = {
              creators: [...BLOCKED_CREATORS],
              meta_tags: [...META_TEXT_TAGS],
              allowed: [...ALLOWED_CREATORS],
              genres: GENRE_DATA,
              version: GM_info.script.version
            };
            const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = win.document.createElement('a');
            a.href = url;
            a.download = `fb_reels_filter_backup_${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
          } else if (target.id === 'fr-btn-import') {
            const fileInput = win.document.createElement('input');
            fileInput.type = 'file';
            fileInput.accept = '.json';
            fileInput.onchange = (ev) => {
              const file = ev.target.files[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = (readerEvent) => {
                try {
                  const data = JSON.parse(readerEvent.target.result);
                  if (data.creators) saveSet('fr_ncf_creators', new Set(data.creators));
                  if (data.meta_tags || data.ai_prefixes) saveSet('fr_ncf_meta_tags', new Set(data.meta_tags || data.ai_prefixes));
                  if (data.allowed) saveSet('fr_ncf_allowed', new Set(data.allowed));
                  if (data.genres) saveObj('fr_ncf_genres', data.genres);
                  alert('Configuration imported successfully! Reloading...');
                  win.location.reload();
                } catch (err) {
                  flashError('Import failed: Invalid JSON file');
                }
              };
              reader.readAsText(file);
            };
            fileInput.click();
          } else if (target.id === 'fr-btn-analytics-report') {
            // Generate and download analytics report on demand
            const report = generateAnalyticsReport();
            const blob = new Blob([report], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = win.document.createElement('a');
            a.href = url;
            a.download = `fb_reels_analytics_manual_${new Date().toISOString().split('T')[0]}_${Date.now()}.txt`;
            a.click();
            URL.revokeObjectURL(url);
            flashError('Analytics report downloaded!');
          } else if (target.id === 'fr-btn-pattern-report') {
            // NEW: Generate and download pattern discovery report (Phase 1)
            const patternReport = generatePatternReport();
            const blob = new Blob([patternReport], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = win.document.createElement('a');
            a.href = url;
            a.download = `fb_reels_patterns_${new Date().toISOString().split('T')[0]}_${Date.now()}.txt`;
            a.click();
            URL.revokeObjectURL(url);
            flashError('Pattern report downloaded!');
          } else if (target.id === 'fr-set-debug-mode') {
            // NEW: Toggle debug mode for enhanced AI pattern discovery logging
            SETTINGS.debugMode = !SETTINGS.debugMode;
            saveSettings();
            flashError(`Debug mode: ${SETTINGS.debugMode ? 'ON' : 'OFF'}`);
          } else if (target.id === 'fr-set-analytics-enabled') {
            // NEW: Toggle analytics auto-save (default off)
            SETTINGS.analyticsEnabled = !SETTINGS.analyticsEnabled;
            saveSettings();
            flashError(`Analytics auto-save: ${SETTINGS.analyticsEnabled ? 'ON (every 20 reels)' : 'OFF'}`);
          }
          updateUI();
        };
      }

      manager.style.left = (mainRect.right + 20) + 'px';
      
      // Fix for flashing/scrolling: Save scroll position before redraw
      const savedScrollTop = manager.scrollTop;

      if (STATS.managingGenre) {
        const creators = GENRE_DATA[STATS.managingGenre]?.creators || [];
        let listHtml = creators.map(c => `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; border-bottom:1px solid #222; padding:2px 0;">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">${c}</span>
            <button class="fr-manager-remove" data-name="${c}" style="background:none; border:none; color:#ff4141; cursor:pointer; font-size:10px;">[X]</button>
          </div>
        `).join('');

        manager.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #2196F3; padding-bottom:4px;">
            <strong style="color:#2196F3;">${STATS.managingGenre}</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          ${listHtml || '<div style="color:gray; font-style:italic;">No creators tagged</div>'}
        `;
      } else if (STATS.managingMetaTags) {
        const metaTagsHtml = [...META_TEXT_TAGS].map(t => `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; border-bottom:1px solid #222; padding:2px 0;">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; font-size:9px; color:#fff;">${t}</span>
            <button class="fr-meta-tag-remove" data-tag="${t}" style="${btnStyle} color:#ff4141; border-color:#411;">DEL</button>
          </div>
        `).join('');

        manager.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #ffff00; padding-bottom:4px;">
            <strong style="color:#ffff00;">META TEXT TAGS</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          <div style="max-height: 200px; overflow-y: auto; margin-bottom: 8px;">
            ${metaTagsHtml || '<div style="color:gray; font-style:italic;">No tags defined</div>'}
          </div>
          <button id="fr-btn-add-meta-tag" style="${btnStyle} width:100%;">+ Add Meta Tag</button>
        `;
      } else if (STATS.isOptionsOpen) {
        manager.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #ffff00; padding-bottom:4px;">
            <strong style="color:#ffff00;">OPTIONS</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          <div style="display:flex; align-items:center; margin-bottom:5px; cursor:pointer;" id="fr-set-hide-counts">
            <input type="checkbox" ${SETTINGS.hideCounts ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span>?hide counts</span>
          </div>
          <div style="display:flex; align-items:center; margin-bottom:5px; cursor:pointer;" id="fr-set-hide-curr">
            <input type="checkbox" ${SETTINGS.hideCurr ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span>?hide current</span>
          </div>
          <div style="display:flex; align-items:center; margin-bottom:10px; cursor:pointer;" id="fr-set-hide-last">
            <input type="checkbox" ${SETTINGS.hideLast ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span>?hide last</span>
          </div>
          <div style="display:flex; align-items:center; margin-bottom:10px; cursor:pointer;" id="fr-set-debug-mode">
            <input type="checkbox" ${SETTINGS.debugMode ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span>🔍 Debug Mode</span>
          </div>
          <div style="display:flex; align-items:center; margin-bottom:10px; cursor:pointer;" id="fr-set-analytics-enabled">
            <input type="checkbox" ${SETTINGS.analyticsEnabled ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span>📊 Auto-Save Analytics</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; border-top:1px solid #333; padding-top:8px;">
             <button id="fr-btn-new-genre" style="${btnStyle} width:100%;">+ New Genre</button>
             <button id="fr-btn-export" style="${btnStyle} width:100%;">Export JSON</button>
             <button id="fr-btn-import" style="${btnStyle} width:100%;">Import JSON</button>
             <button id="fr-btn-analytics-report" style="${btnStyle} width:100%; background:#166; border-color:#46f;">📊 Analytics</button>
             <button id="fr-btn-pattern-report" style="${btnStyle} width:100%; background:#516; border-color:#8f6;">🧬 Patterns</button>
          </div>
        `;
      }
      
      // Restore scroll position after redraw
      manager.scrollTop = savedScrollTop;
    } else if (manager) {
      manager.remove();
    }

    // Console HUD: Pattern Discovery & Debug Console (NEW - v0.4.2)
    let consoleHud = document.getElementById('fr-console-hud');
    if (STATS.isConsoleOpen) {
      if (!consoleHud) {
        consoleHud = document.createElement('div');
        consoleHud.id = 'fr-console-hud';
        Object.assign(consoleHud.style, {
          opacity: '0.97',
          position: 'fixed',
          top: '3vh',
          bottom: '3vh',
          left: (mainRect.right + 20) + 'px',
          width: '400px',
          backgroundColor: 'rgba(10, 10, 10, 0.97)',
          color: '#00ff41',
          padding: '10px',
          borderRadius: '6px',
          fontSize: '10px',
          zIndex: '2147483645',
          fontFamily: 'monospace',
          border: '1px solid #00ff41',
          boxShadow: '0 0 20px rgba(0, 255, 65, 0.3)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          wordWrap: 'break-word',
          whiteSpace: 'pre-wrap'
        });
        document.body.appendChild(consoleHud);

        consoleHud.onclick = (e) => {
          e.stopPropagation();
          const target = e.target.closest('button');
          if (target?.id === 'fr-console-close') {
            STATS.isConsoleOpen = false;
            updateUI();
          } else if (target?.id === 'fr-console-clear') {
            if (STATS.consoleMode === 'text') {
              STATS.discoveredTextStream = [];
            } else {
              STATS.consoleLogs = [];
            }
            updateUI();
          } else if (target?.id === 'fr-console-mode-toggle') {
            STATS.consoleMode = STATS.consoleMode === 'logs' ? 'text' : 'logs';
            updateUI();
          }
        };
      }

      consoleHud.style.left = (mainRect.right + 20) + 'px';

      // Initialize structure if not present
      if (!consoleHud.querySelector('#fr-console-scroll')) {
        consoleHud.innerHTML = `
          <div id="fr-console-header-ui" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:2px solid #00ff41; padding-bottom:4px;"></div>
          <div id="fr-console-summary-ui"></div>
          <div id="fr-console-scroll" style="font-size:9px; flex:1; overflow-y:auto; scroll-behavior:auto; border:1px solid #002200; background:rgba(0,5,0,0.5);"></div>
        `;
      }

      const scrollArea = consoleHud.querySelector('#fr-console-scroll');
      const wasPinned = scrollArea.scrollHeight - scrollArea.scrollTop - scrollArea.clientHeight < 50;

      // Update Header
      consoleHud.querySelector('#fr-console-header-ui').innerHTML = `
        <strong style="color:#00ff41;">🔬 Console [${wasPinned ? 'LIVE' : 'PAUSED'}]</strong>
        <div>
          <button id="fr-console-mode-toggle" style="background:${STATS.consoleMode === 'text' ? '#330' : '#033'}; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; margin-right:4px; font-size:8px;">${STATS.consoleMode === 'text' ? 'TEXT' : 'LOGS'}</button>
          <button id="fr-console-clear" style="background:#330; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; margin-right:4px; font-size:9px;">Clr</button>
          <button id="fr-console-close" style="background:#330; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; font-size:9px;">X</button>
        </div>
      `;

      // Update Summary
      consoleHud.querySelector('#fr-console-summary-ui').innerHTML = `
        <div style="color:${wasPinned ? '#00ff41' : '#ff9800'}; margin-bottom:8px; padding:4px; background:#001a00; border-left:2px solid ${wasPinned ? '#00ff41' : '#ff9800'}; font-size:9px;">
          ${wasPinned ? 'Real-time updates active.' : 'Viewing history - Scroll to bottom to resume.'}<br>
          Stream: ${STATS.discoveredTextStream.length}/100 | Harvested: ${STATS.harvestedTexts.length}
        </div>
      `;

      // Update Log Content only if at bottom (to prevent "dancing" while reading)
      if (wasPinned) {
        const contentDisplay = STATS.consoleMode === 'text' 
          ? (STATS.discoveredTextStream.slice(-60).map(text => 
              `<div style="margin:3px 0; padding:3px; background:#002200; border-left:2px solid #00cc00; padding-left:4px;">${text}</div>`
            ).join('') || '<div style="color:#666; padding:10px;">Waiting for human descriptions...</div>')
          : (STATS.consoleLogs.slice(-60).map(log => 
              `<div style="margin:2px 0; border-bottom:1px solid #003300; padding-bottom:2px;">${log}</div>`
            ).join('') || '<div style="color:#666; padding:10px;">No debug logs yet...</div>');

        // Only update DOM if the content has actually changed to minimize layout thrashing
        if (scrollArea.getAttribute('data-last-mode') !== STATS.consoleMode || scrollArea.childElementCount !== (STATS.consoleMode === 'text' ? STATS.discoveredTextStream.length : STATS.consoleLogs.length)) {
            scrollArea.innerHTML = contentDisplay;
            scrollArea.scrollTop = scrollArea.scrollHeight;
            scrollArea.setAttribute('data-last-mode', STATS.consoleMode);
        }
      }
    } else if (consoleHud) {
      consoleHud.remove();
    }

    // Dynamic HUD positioning and size based on minimization state
    Object.assign(ui.style, {
      bottom: STATS.isMinimized ? '20px' : '100px',
      width: STATS.isMinimized ? '180px' : 'auto',
      maxHeight: STATS.isMinimized ? 'none' : 'calc(100vh - 150px)',
      overflowY: STATS.isMinimized ? 'hidden' : 'auto'
    });

    const titleText = `R.Filter ${GM_info.script.version} ✔️`;

    // Dynamic Search status for UI
    const searchingHtml = STATS.authorRetryCount > 0 ? '<span style="color:orange">Searching...</span>' : '<span style="color:gray">Not Detected</span>';
    const currPart = SETTINGS.hideCurr ? '' : `CURR: <span style="color:#2196F3">${currentCreator || searchingHtml}</span>`;
    const lastPart = SETTINGS.hideLast ? '' : `LAST: <span style="color:#ff4141">${STATS.lastBlockedCreator}</span>`;
    const separator = (currPart && lastPart) ? ' | ' : '';
    const diagnosticLine = (currPart || lastPart) ? (currPart + separator + lastPart + '<br>') : '';

    if (STATS.isMinimized) {
      const minStats = [];
      if (!SETTINGS.hideCounts) minStats.push(`BLKD: ${STATS.blocked}`);
      if (!SETTINGS.hideCurr) minStats.push(`CURR: ${currentCreator || 'None'}`);
      
      const minStatsHtml = minStats.length > 0 ? `<div style="font-size:9px; color:#aaa; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${minStats.join(' | ')}</div>` : '';

      ui.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="font-size:10px;">${titleText}</strong>
          <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:14px; padding:0 5px;" title="Restore">□</button>
        </div>
        ${minStatsHtml}`;
    } else {
    const genreKeys = Object.keys(GENRE_DATA);
    if (SETTINGS.genreSortMode === 1) genreKeys.sort((a, b) => a.localeCompare(b));
    else if (SETTINGS.genreSortMode === 2) genreKeys.sort((a, b) => b.localeCompare(a));

    const sortLabels = ['OFF', 'A-Z', 'Z-A'];
    const miniBtnStyle = 'background:#111; color:#0f4; border:1px solid #444; cursor:pointer; padding:0 4px; font-size:10px; line-height:1.2; height:18px;';
    
    const displayMeta = STATS.lastMetaContext || (STATS.authorRetryCount > 0 ? 'Searching...' : 'None yet');
    const metaHtml = `
      <div style="margin-top:8px; border-top:1px solid #333; padding-top:5px; display:flex; align-items:center; gap:8px;">
        <strong style="font-size:13px; color:#fff; flex-shrink:0;">Meta:</strong>
        <button id="fr-btn-manage-prefixes" style="${miniBtnStyle}">Meta Text tags</button>
      </div>
      <div style="color:#fff; font-size:9px; font-style:italic; line-height:1.2; white-space:pre-wrap; max-width:min(25vw, 350px); overflow-wrap:break-word; margin-top:2px;">
        ${displayMeta}
      </div>
    `;
    let genreHtml = `<div style="margin-top:2px; display:flex; align-items:center; gap:6px;">
      <strong style="font-size:13px;">GENRES:</strong>
      <button id="fr-btn-genre-sort" title="Toggle Sort" style="${miniBtnStyle}">${sortLabels[SETTINGS.genreSortMode || 0]}</button>
      <button id="fr-btn-genre-dense" title="Toggle Density" style="${miniBtnStyle}">${SETTINGS.genreDenseMode ? 'LRG' : 'STD'}</button>
    </div>`;

    const getActiveMedia = () => {
      return Array.from(document.querySelectorAll('div[role="main"] video, div[role="main"] audio')).find(m => {
        const rect = m.getBoundingClientRect();
        return rect.top >= -100 && rect.top < (win.innerHeight / 2);
      });
    };

    const getActiveReel = (media) => {
      const active = media || getActiveMedia();
      return active?.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
    };

    genreKeys.forEach(name => {
      const g = GENRE_DATA[name];
      const isManaging = name === STATS.managingGenre;
      const isAnimating = name === STATS.animatingGenreName;
      const isMatch = currentCreator && g.creators.includes(currentCreator);
      const isBlocked = g.blocked;
      const count = g.creators ? g.creators.length : 0;

      let color = '#00ff41'; // Default green
      let glow = '';
      let border = '2px solid';

      if (isManaging) {
        color = '#ffff00'; // Yellow
        glow = 'box-shadow: 0 0 10px rgba(255, 255, 0, 0.4);';
      } else if (isMatch && isBlocked) {
        color = '#ff4141'; // Red text
        glow = 'box-shadow: 0 0 15px rgba(33, 150, 243, 0.8);'; // Blue glow
        border = '2px solid #2196F3'; // Blue border
      } else if (isMatch) {
        color = '#2196F3'; // Blue for match
      } else if (isBlocked) {
        color = '#ff4141'; // Red for blocked
      }

      const rowStyle = SETTINGS.genreDenseMode ? 'display:flex; align-items:center; margin-top:0;' : 'display:flex; align-items:center; margin-top:2px;';
      const animClass = isAnimating ? 'fr-ncf-flash-blocked' : '';
      
      genreHtml += `
        <div style="${rowStyle}">
          <button class="fr-genre-tag ${animClass}" data-name="${name}" title="Left-click: Tag creator | Right-click: Options" 
            style="${genreBtnBase} ${isAnimating ? '' : `background:#111; color:${color}; border-color:${color}; ${glow} border:${border};`} flex-grow:1;">
            + ${name} (${count})
          </button>
          <button class="fr-genre-toggle" data-name="${name}" 
            style="${genreBtnBase} ${isManaging ? 'border-color:#ffff00;' : ''} background:${isBlocked ? '#411' : '#111'}; color:${color}; border-color:${color};">
            ${isBlocked ? 'BLOCKED' : 'BLOCK'}
          </button>
        </div>
      `;
    });



    // v0.5.2: Fixed height log container to prevent HUD jitter
    let logHtml = `
      <div style="margin-top:8px; border-top:1px solid #333; padding-top:5px; height:85px; overflow:hidden; box-sizing:border-box;">
        <div style="color:#aaa; font-weight:bold; margin-bottom:4px; font-size:10px;">ACTIVITY LOG:</div>
        <div id="fr-log-entries" style="display:flex; flex-direction:column; gap:2px;">
          ${STATS.log.map(entry => `
            <div style="font-size:9px; color:#ffff00; height:12px; line-height:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              ${entry}
            </div>
          `).join('')}
        </div>
      </div>`;
    
    const statsDisplay = SETTINGS.hideCounts ? '' : `
      <div id="fr-stats-container" style="cursor:context-menu; border-bottom:1px solid #222; margin-bottom:4px; padding-bottom:2px;" title="Right-click to reset counters">
        REQS: ${STATS.requests} | SEEN: ${STATS.total} | BLKD: ${STATS.blocked}
      </div>
    `;

    ui.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
        <strong>${titleText}</strong>
        <div>
          <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:16px; padding:0 5px; line-height:1;" title="Minimize">_</button>
          <button id="fr-btn-console" style="background:none; border:none; color:${STATS.isConsoleOpen ? '#ffff00' : '#0f4'}; cursor:pointer; font-size:16px; padding:0 5px; line-height:1;" title="Console">◆</button>
          <button id="fr-btn-menu-toggle" style="background:none; border:none; color:${STATS.isOptionsOpen ? '#ffff00' : '#0f4'}; cursor:pointer; font-size:16px; padding:0 5px; line-height:1;" title="Options">☰</button>
        </div>
      </div>

      ${statsDisplay}
      <span style="color:yellow; margin-left:5px;">${STATS.error}</span><br>
      ${diagnosticLine}
      <button id="fr-btn-block-user" style="${btnStyle}">Block Current</button>
      ${metaHtml}
      ${genreHtml}
      ${logHtml}
    `;
    }

    // Toggle visibility based on whether we are on a Reels page
    ui.style.display = (win.location.href.includes('reel') ? 'block' : 'none');
  };

  /**
   * Deeply scans an object for Reel/Video nodes and filters them.
   */
  const processDataNode = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;

    // If this is an edge/node structure (common in FB GraphQL), recurse into the node
    if (obj.node && typeof obj.node === 'object') {
      obj.node = processDataNode(obj.node);
      return obj.node === null ? null : obj;
    }

    // Expanded list of Typenames FB uses for Reel/Video content
    const isReel = (
      obj.__typename === 'Reel' || 
      obj.__typename === 'Video' || 
      obj.__typename === 'ShortFormVideoContext' ||
      obj.__typename === 'FBShortsReel' ||
      obj.__typename === 'ExploreFeedItem' ||
      obj.__typename === 'ReelPlaybackItem' ||
      obj.__typename === 'Audio' || 
      obj.__typename === 'FBShortsAudio' || 
      obj.__typename === 'Music' || 
      obj.__typename === 'MusicVideo' || 
      obj.__typename === 'Media' || 
      obj.__typename === 'MediaNode' || 
      obj.__typename === 'MediaStream' || 
      obj.video_id !== undefined ||
      obj.video_id_for_unit !== undefined ||
      obj.is_reel === true
    );
    
    if (isReel) {
      const videoId = obj.video_id || obj.id || obj.video_id_for_unit || null;
      // Try several common GraphQL paths for creator names
      const creatorName = (
        obj.actors?.[0]?.name ||
        obj.owner?.name || obj.author?.name || obj.video_owner?.name || 
        obj.owner?.display_name || obj.user?.name || obj.owner?.id || 
        obj.persona?.name || ''
      ).trim();
      
      // Extract and cache metadata (v0.5.9)
      const msgText = obj.message?.text || '';
      const hashtags = obj.message?.ranges?.map(r => r.entity?.name).filter(Boolean).join(' ') || '';
      const combinedMeta = (msgText + ' ' + hashtags).trim();

      if (videoId) {
        if (creatorName) CREATOR_DATA_MAP.set(videoId, creatorName);
        if (combinedMeta) METADATA_MAP.set(videoId, combinedMeta);
        
        // Maintain map sizes to prevent memory bloat
        if (CREATOR_DATA_MAP.size > 200) CREATOR_DATA_MAP.delete(CREATOR_DATA_MAP.keys().next().value);
        if (METADATA_MAP.size > 200) METADATA_MAP.delete(METADATA_MAP.keys().next().value);
      }

      if (ALLOWED_CREATORS.has(creatorName)) return obj;

      // Check if creator is in a blocked genre
      const isInBlockedGenre = Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(creatorName));

      // Check against blocklists (v0.5.9: including metadata pattern matching at network level)
      const isMetaMatch = combinedMeta && isMetaTagMatch(combinedMeta);
      const shouldBlock = BLOCKED_CREATORS.has(creatorName) || isInBlockedGenre || isMetaMatch;

      if (shouldBlock) {
        if (videoId && !BANNED_VIDEO_IDS.has(videoId)) {
          BANNED_VIDEO_IDS.add(videoId);
          if (!SETTINGS.hideCounts) {
            STATS.blocked++;
            saveStats();
          }
          
          STATS.lastBlockedCreator = creatorName || 'Unknown';
          const reason = isMetaMatch ? 'Meta' : (isInBlockedGenre ? 'Genre' : 'Creator');
          addToLog(creatorName || 'Unknown', reason, 'network');
        }
        
        console.log(`[FR-NCF] Filtered Reel from: ${creatorName}`);
        return null; // Nullifying the entry prevents the UI from rendering it
      }
    }

    // Recursively process arrays (e.g., lists of Reels)
    if (Array.isArray(obj)) {
      return obj.map(processDataNode).filter(item => item !== null);
    }

    // Recursively process nested objects
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        obj[key] = processDataNode(obj[key]);
      }
    }

    return obj;
  };

  /**
   * Helper to process raw string responses (handles FB's JSON prefix)
   */
  const filterRawResponse = (text) => {
    try {
      const jsonStart = text.indexOf('{');
      if (jsonStart === -1) return text;

      const prefix = text.substring(0, jsonStart);
      const jsonChunks = text.substring(jsonStart).split('\n').filter(line => line.trim());

      const filteredChunks = jsonChunks.map(chunk => {
        try {
          const data = JSON.parse(chunk);
          const filteredData = processDataNode(data);
          return filteredData ? JSON.stringify(filteredData) : null;
        } catch (e) {
          return chunk;
        }
      }).filter(c => c !== null);

      updateUI();
      return prefix + filteredChunks.join('\n');
    } catch (err) {
      return text;
    }
  };

  /**
   * Intercepts XMLHttpRequest (XHR)
   */
  const interceptXHR = () => {
    const originalSend = win.XMLHttpRequest.prototype.send;
    const originalOpen = win.XMLHttpRequest.prototype.open;

    win.XMLHttpRequest.prototype.open = function(method, url) {
      this._url = url;
      return originalOpen.apply(this, arguments);
    };

    win.XMLHttpRequest.prototype.send = function() {
      // XHR modification is extremely limited in modern browsers for responseText.
      // We rely primarily on Fetch, but monitor XHR for debug.
      return originalSend.apply(this, arguments);
    };
  };

  /**
   * Intercepts the fetch API
   */
  const interceptFetch = () => {
    const originalFetch = win.fetch;
    win.fetch = async (...args) => {
      let url = args[0];
      if (url instanceof Request) url = url.url;
      if (url instanceof URL) url = url.href;
      url = String(url || '');

      if (!url.includes('/api/graphql/')) {
        return originalFetch(...args);
      }

      if (!SETTINGS.hideCounts) {
        STATS.requests++;
        saveStats();
      }
      updateUI();

      const response = await originalFetch(...args);
      
      if (url.includes('/api/graphql/')) {
        const clone = response.clone(); 
        return clone.text().then(text => {
          const newBody = filterRawResponse(text);
          
          // If lengths differ, we know we removed something
          if (newBody.length !== text.length) {
            console.log('[FR-NCF] Successfully filtered content from GraphQL response.');
            
            // Create a new response with the filtered body
            // We copy headers to maintain original response characteristics
            const modifiedResponse = new Response(newBody, {
              status: response.status,
              statusText: response.statusText,
              headers: response.headers
            });

            // Define the url property because the constructor doesn't set it
            Object.defineProperty(modifiedResponse, 'url', { value: response.url });
            
            return modifiedResponse;
          }
          
          return response;
        }).catch(err => {
          console.error('[FR-NCF] Fetch processing error:', err);
          return response;
        });
      }

      return response;
    };
  };

  interceptFetch();
  interceptXHR();

  win.addEventListener('load', initReelStateTracker);

  // Startup Audit
  console.log(`[FR-NCF] Audit: ${BLOCKED_CREATORS.size} creators, ${Object.keys(GENRE_DATA).length} genres. HideStats: ${SETTINGS.hideCounts}`);

  /**
   * Logic to check the current Reel and skip if necessary
   */
  const checkAndEnforceSkip = () => {
    // CRITICAL GATE: Don't enforce skip while user is scrolling
    // This prevents fighting against user's manual navigation
    if (!ScrollStateManager.canEvaluateSkip()) {
      console.log('[FR-NCF] checkAndEnforceSkip blocked by scroll state manager');
      return;
    }
    
    const main = document.querySelector('div[role="main"]');
    const media = main?.querySelector('video, audio');
    
    // Use media src to detect when a new media has actually loaded
    if (media && media.src !== STATS.currentVideoSrc) {
      // v0.5.1: Do NOT reset STATS.isSkipping here. 
      // Resetting on src change during a "snap-back" causes the bounce loop.
      // Rely on the cooldown in skipToNextReel instead.
      cachedCreator = null; 

      STATS.currentVideoSrc = media.src;
      STATS.skipAttemptCount = 0; // Reset attempts when content successfully changes
      STATS.authorRetryCount = 0; // Reset author search retries
      STATS.lastMetaContext = null; // Clear context for new reel
      if (!SETTINGS.hideCounts) {
        STATS.total++;
        saveStats();
      }
      checkAndSaveAnalyticsReport(); // Check if we should generate report (every 20 reels)
      updateUI();

      // Redraw Bug Fix: Force follow-up scans to catch React's delayed DOM updates for creator info
      setTimeout(() => { cachedCreator = null; updateUI(); }, 300);
      setTimeout(() => { cachedCreator = null; updateUI(); }, 800);
    }

    // Find the active reel container again for localized keyword check
    const activeMedia = Array.from(document.querySelectorAll('div[role="main"] video, div[role="main"] audio'))
    .find(m => {
      const rect = m.getBoundingClientRect();
      return rect.top >= -100 && rect.top < (win.innerHeight / 2);
    });
    
    const activeReel = activeMedia?.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
    const currentCreator = getCachedCreator();
    
    if (win.location.href.includes('reel') && currentCreator) {
      // v0.5.6: Identify specific genre for log clarity
      const matchedGenre = Object.keys(GENRE_DATA).find(gName => 
        GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(currentCreator)
      );
      const isBlockedDirectly = BLOCKED_CREATORS.has(currentCreator);
      const isBannedId = BANNED_VIDEO_IDS.has(currentActiveReelId);
      const shouldBlock = isBannedId || isBlockedDirectly || !!matchedGenre;
      
      if (!shouldBlock) return;

      // --- PHASE 1: BLOCKING ENFORCEMENT ---
      const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : (matchedGenre || 'Genre'));
      
      if (isScrollingUp) {
        // SCROLL-BACK: User deliberately went back, show placeholder instead of skipping
        if (activeReel) {
          showBlockedPlaceholder(activeReel, reason, currentCreator, true);
        }
        return;
      }

      // FIRST ENCOUNTER: Attempt to skip past it
      if (activeReel) {
        // Show placeholder as an immediate fail-safe to kill audio/video while skip is in progress
        showBlockedPlaceholder(activeReel, reason, currentCreator, false);
      }

      // --- PHASE 2: NAVIGATION ---
      if (STATS.isSkipping || !ScrollStateManager.canEvaluateSkip()) {
        return;
      }

      if (!currentActiveReelId) {
        currentActiveReelId = activeReel?.getAttribute('data-video-id') || 
                             activeReel?.querySelector('video')?.getAttribute('data-video-id');
      }

      if (currentActiveReelId && SESSION_WHITELISTED_IDS.has(currentActiveReelId)) return;
      if (currentActiveReelId && (SESSION_HANDLED_IDS.has(currentActiveReelId) || isRecentlyBlocked(currentActiveReelId))) return;

      // v0.6.1: Prevent "Unknown" blocks in DOM fallback
      if (shouldBlock && (currentCreator || isBannedId)) {
        const isSameVideo = video.src && (video.src === STATS.lastSkippedVideoSrc);

        if (video.src && !isSameVideo) {
          console.log(`[FR-NCF] checkAndEnforceSkip: Authoritative skip [${reason}]`);
          addToLog(currentCreator, reason, 'dom');
          
          if (!SETTINGS.hideCounts) {
            STATS.blocked++;
            saveStats();
          }
          if (currentActiveReelId) SESSION_HANDLED_IDS.add(currentActiveReelId);
          
          addToRecentBlocked(currentActiveReelId);
          skipToNextReel(activeVideo);
        }
      }
    } else if (win.location.href.includes('reel') && !currentCreator && video) {
      // If creator is unknown, increment retry count to allow periodic rescans via Interval/Observer
      if (STATS.authorRetryCount < 15) {
        STATS.authorRetryCount++;
      }
    }
  };

  // --- Performance Optimization: Targeted MutationObserver ---
  // Only observe main feed area, not entire document
  let mutationThrottle = false;
  const domObserver = new MutationObserver(() => {
    if (mutationThrottle) return;
    mutationThrottle = true;
    
    checkAndEnforceSkip();
    debouncedUpdateUI();
    
    // Throttle callbacks to max 4 per second
    setTimeout(() => { mutationThrottle = false; }, 250);
  });

  // Wait for DOM to be ready, then attach observer to main feed only
  const attachDOMObserver = () => {
    const main = document.querySelector('div[role="main"]');
    if (main) {
      domObserver.observe(main, {
        subtree: true,
        childList: false, // Don't monitor structure changes (too noisy)
        attributes: true,
        attributeFilter: ['aria-label', 'alt'] // Only watch relevant attributes
      });
    } else {
      setTimeout(attachDOMObserver, 1000);
    }
  };
  attachDOMObserver();

  // --- Performance Optimization: Use RequestAnimationFrame instead of setInterval ---
  let lastCheckTime = 0;
  let lastMetadataScan = 0;
  
  const performCheck = () => {
    const now = Date.now();

    // Periodically update metadata context outside of the UI loop
    if (now - lastMetadataScan > 2000 && !STATS.isSkipping) {
      const activeVideo = Array.from(document.querySelectorAll('div[role="main"] video')).find(v => {
        const rect = v.getBoundingClientRect();
        return rect.top >= -100 && rect.top < (win.innerHeight / 2);
      });
      const activeReel = activeVideo?.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
      if (activeReel) {
        STATS.lastMetaContext = findReelMetaContext(activeReel);
      }
      lastMetadataScan = now;
    }

    // Only run heavy checks every 1 second
    if (now - lastCheckTime > 1000) {
      hookConsole(); // Hook console if not already hooked
      hookFbt();
      checkAndEnforceSkip(); // Safety heartbeat to ensure UI/Logic isn't stale
      debouncedUpdateUI();
      lastCheckTime = now;
    }
    requestAnimationFrame(performCheck);
  };
  requestAnimationFrame(performCheck);

  console.log('[FR-NCF] Initialized.');
})();