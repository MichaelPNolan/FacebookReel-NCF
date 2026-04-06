// ==UserScript==
// @name        Facebook Reel: Network Content Filter
// @namespace   UserScript
// @match       https://www.facebook.com/*
// @version     1.0.0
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
  Metadata analysis can help fight algorithms forced on users when leveraged to generate good software.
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

  // Configuration for Meta Text Tags used to identify specific patterns in metadata
  // v0.9.1: Switched to Object to support per-tag toggles
  let loadedMetaTags = loadObj('fr_ncf_meta_tags', {
    '[AI-generated]': true,
    '[Self-Disclosed AI]': true,
    '[Auto-generated]': true,
    '[Gaming]': true,
    '[Live Broadcast]': true
  });

  // v0.9.1 Fix: Handle legacy array data conversion to Object
  if (Array.isArray(loadedMetaTags)) {
    const converted = {};
    loadedMetaTags.forEach(tag => { if (tag) converted[tag] = true; });
    loadedMetaTags = converted;
  }
  const META_TEXT_TAGS = loadedMetaTags;

  /**
   * Helper to check if a text contains ANY of our Metadata Tags.
   */
  const getMatchedMetaTag = (text) => {
    if (!text || typeof text !== 'string') return null;
    const lower = text.toLowerCase();
    // Only match tags that are currently enabled
    for (const [tag, enabled] of Object.entries(META_TEXT_TAGS)) {
      if (enabled && lower.includes(tag.toLowerCase())) return tag;
    }
    return null;
  };

  const isMetaTagMatch = (text) => !!getMatchedMetaTag(text);

  const BLOCKED_CREATORS = loadSet('fr_ncf_creators', ['Suggested for you']);
  const ALLOWED_CREATORS = loadSet('fr_ncf_allowed', ['Meta']);
  const GENRE_DATA = loadObj('fr_ncf_genres', {});

  // --- Data Mapping for DOM Fallback (v0.5.9) ---
  // Store creator and metadata info from network interception to use when DOM scraping fails
  const CREATOR_DATA_MAP = new Map(); // video_id -> creator_name
  const METADATA_MAP = new Map();     // video_id -> combined_metadata_text

  const SESSION_WHITELISTED_IDS = new Set(); // Reels user manually unblocked
  
  // --- SESSION REEL REGISTRY (v0.6.0) ---
  // Volatile session list of the last 200 reels seen. 
  // Ensures blocked reels retain their identity on scroll-back.
  const SESSION_REEL_REGISTRY = new Map(); // id -> { name, isBlocked, timestamp }
  const MAX_REGISTRY_SIZE = 100; // Reduced from 200 to prevent memory issues

  // Unified registry management (v0.7.4: Merged updateReelRegistry and registerReel)
  const updateReelRegistry = (reelId, creatorName, isBlocked = false, blockReason = null) => {
      if (!reelId || reelId === 'searching' || reelId === 'none') return;

      // Prioritize network data if available
      if (CREATOR_DATA_MAP.has(reelId)) {
          creatorName = CREATOR_DATA_MAP.get(reelId);
          console.log(`[FR-NCF] RegisterReel: Using network creator for ${reelId}: ${creatorName}`);
      }

      // Fallback to DOM scraping if network data is missing
      if (!creatorName || creatorName === 'Unknown') {
          const activeReel = getActiveReel();
          // v0.9.5: Strict Identity Check - Only scrape name if container ID matches precisely
          if (activeReel && getReelId(activeReel) === reelId) {
              creatorName = getReelAuthor(activeReel);
              if (creatorName && !['Unknown', 'Searching...'].includes(creatorName)) {
                  console.log(`[FR-NCF] RegisterReel: Using DOM creator for ${reelId}: ${creatorName}`);
              }
          }
      }

      const hasValidName = creatorName && !['Unknown', 'Searching...'].includes(creatorName);

      // Registry management with size constraints
      if (SESSION_REEL_REGISTRY.has(reelId)) {
          const entry = SESSION_REEL_REGISTRY.get(reelId);
          if (creatorName && creatorName !== 'Unknown') {
              entry.name = creatorName;
          }
          if (isBlocked) entry.isBlocked = true;
          if (blockReason) entry.blockReason = blockReason;
          entry.timestamp = Date.now();
      } else {
          if (SESSION_REEL_REGISTRY.size >= MAX_REGISTRY_SIZE) {
              const oldestKey = SESSION_REEL_REGISTRY.keys().next().value;
              SESSION_REEL_REGISTRY.delete(oldestKey);
              console.log(`[FR-NCF] Registry: Removed oldest entry for ${oldestKey}`);
          }
          // v1.0.0: Assign sequential number immediately to preserve navigation history
          STATS.statNum++;
          SESSION_REEL_REGISTRY.set(reelId, {
              name: creatorName || 'Unknown',
              isBlocked,
              blockReason: blockReason || null,
              timestamp: Date.now(),
              statNum: STATS.statNum
          });
          console.log(`[FR-NCF] Registry: Registered #${STATS.statNum} [${reelId}] as ${creatorName || 'Unknown'}`);
      }
  };

  // Enhanced logging function with registry association
  const logReelState = (reelId, creatorName = 'Unknown', direction = null, status = '') => {
      if (!reelId || reelId === 'none') return; // v0.9.9: Allow 'searching' state for navigation logs

      // Ensure registry entry exists before logging (skip if still searching)
      if (reelId !== 'searching' && !SESSION_REEL_REGISTRY.has(reelId)) updateReelRegistry(reelId, creatorName);
      
      const entry = (reelId && reelId !== 'searching') ? SESSION_REEL_REGISTRY.get(reelId) : null;
      const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      const currentName = creatorName || entry?.name || 'Searching...';
      if (direction === '[BACK]' && entry?.statNum) { console.log(`[FR-NCF] Navigation: Scrolled back to #${entry.statNum} (${reelId})`); }
      
      const assignedNum = entry?.statNum || (reelId === 'searching' ? '??' : '!!');

      // 2. Prevent Spam: Check the very last log entry
      const lastLog = STATS.reelIdLogs[STATS.reelIdLogs.length - 1];
      const isSameReelAsLastLog = lastLog && lastLog.includes(`ID: ${reelId}`) && !lastLog.includes('[AUTOSKIP]');

      // v0.8.7: Reliable status updates (AUTOSKIP) for high-speed transitions
      if (status && isSameReelAsLastLog) {
          let updatedLog = lastLog;
          const statusTag = `[${status}]`;

          if (!updatedLog.includes(statusTag)) {
              const insertPos = updatedLog.indexOf('] ') + 2;
              let addition = statusTag + ' ';
              
              if (status === 'AUTOSKIP' && !updatedLog.includes('[BLOCKED]')) {
                  addition = '[BLOCKED] ' + addition;
              }
              
              updatedLog = updatedLog.slice(0, insertPos) + addition + updatedLog.slice(insertPos);
              STATS.reelIdLogs[STATS.reelIdLogs.length - 1] = updatedLog;
              
              // REINSTATED: Clear console feedback for skip events (v1.0.0 uses IDs view)
              console.log(`[FR-NCF] Skip Event: ${updatedLog}`);
              updateUI();
          }
          return;
      }

      // If this is a heartbeat/identity update and we're already logging this reel, just update the name
      if (!direction && !status && isSameReelAsLastLog) {
          // v0.9.5: Stricter update to prevent stale name pollution in the ReelID console
          if (currentName && !['Unknown', 'Searching...'].includes(currentName) && 
             (lastLog.includes('Unknown') || lastLog.includes('Searching...'))) {
              STATS.reelIdLogs[STATS.reelIdLogs.length - 1] = `[${timestamp}] [#${assignedNum}] ID: ${reelId} | [BY] ${currentName}`;
              updateUI();
          }
          return;
      }

      // 3. Navigation Logging: Only log if direction is provided AND it's different from the last event
      if (direction || status) {
          // v0.9.3: Relax navigation duplicate check to ensure BACK/NEXT transitions are always recorded
          const isNavRepeat = isSameReelAsLastLog && direction && lastLog.includes(direction);
          if (isNavRepeat && !status) return; 
          
          const dirTag = direction ? `${direction} ` : '';
          
          // v0.8.4 Fix: More inclusive block detection for logging
          const isInBlockedGenre = entry.name && Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(entry.name));
          const isBlocked = BANNED_VIDEO_IDS.has(reelId) || 
                            entry.isBlocked || 
                            (SESSION_WHITELISTED_IDS.has(reelId) === false && (BLOCKED_CREATORS.has(entry.name) || isInBlockedGenre));
          
          let statusTag = isBlocked ? '[BLOCKED] ' : '';
          if (status === 'AUTOSKIP') statusTag = '[BLOCKED] [AUTOSKIP] ';
          
          const logEntry = `[${timestamp}] [#${assignedNum}] ${dirTag}${statusTag}ID: ${reelId} | [BY] ${currentName}`;

          if (STATS.reelIdLogs.length > 200) STATS.reelIdLogs.shift();
          STATS.reelIdLogs.push(logEntry);
          console.log(`[FR-NCF] Reel Navigation: ${logEntry}`);
          updateUI();
      }
  };

  // --- Refactored State Management ---
  const BANNED_VIDEO_IDS = new Set();
  const processedScripts = new WeakSet(); // v0.9.3: Track processed SJS scripts
  let lastSkippedId = null;
  const SESSION_HANDLED_IDS = new Set();
  const RECENT_SKIP_IDS = []; // Track last ~10 skipped reels to prevent skip-loop
  const MAX_RECENT_SKIPS = 10;
  
  /**
   * Track a skipped reel to prevent re-skipping loops.
   */
  const addToRecentSkips = (reelId) => {
    if (!reelId) return;
    const index = RECENT_SKIP_IDS.indexOf(reelId);
    if (index > -1) RECENT_SKIP_IDS.splice(index, 1);
    RECENT_SKIP_IDS.push(reelId);
    if (RECENT_SKIP_IDS.length > MAX_RECENT_SKIPS) RECENT_SKIP_IDS.shift();
    console.log(`[FR-NCF] Added to recent skips: ${reelId}`);
  };
  
  /**
   * Check if a reel was recently skipped.
   */
  const isRecentlySkipped = (reelId) => {
    return reelId && RECENT_SKIP_IDS.includes(reelId);
  };
  
  // --- Scroll-Back Detection ---
  let lastScrollTop = 0;
  let isScrollingUp = false;
  let scrollBackTimeout;
  const SCROLL_BACK_THRESHOLD = 100; // pixels to consider as meaningful scroll-back

  // Console HUD drag/resize state (module-level to persist across updateUI calls)
  let isDraggingConsole = false;
  let dragStartXConsole, dragStartYConsole, initialLeftConsole, initialTopConsole;
  let isResizingConsole = false;
  let resizeStartWidthConsole, resizeStartHeightConsole, resizeStartXConsole, resizeStartYConsole;

  let isResizingManager = false;
  let resizeStartWidthManager, resizeStartHeightManager, resizeStartXManager, resizeStartYManager;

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
    dontKillMedia: false, // v0.8.8: Debug toggle to prevent DOM stripping
    debugMode: false,  // NEW: 0.4.2 - Debug mode for Metadata pattern discovery
    analyticsEnabled: false,  // NEW: 0.4.2 - Toggle auto-save of blocking analytics (off by default)
    consoleHudLeft: '', // v0.9.0: Saved console HUD left position
    consoleHudTop: '',  // v0.9.0: Saved console HUD top position
    consoleHudWidth: '', // v0.9.0: Saved console HUD width
    consoleHudHeight: '', // v0.9.0: Saved console HUD height
    consoleHudOpacity: '', // v0.9.0: Saved console HUD opacity
    genreManagerWidth: '220px', // v0.9.1: Persistent width for secondary HUD
    genreManagerHeight: '300px'  // v0.9.1: Persistent height for secondary HUD
  });

  const saveFilters = () => {
    saveSet('fr_ncf_creators', BLOCKED_CREATORS);
    saveObj('fr_ncf_meta_tags', META_TEXT_TAGS);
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
    }, 50); // Reduced from 100ms to 50ms for more responsive updates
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

  // --- Performance Optimization: Creator Cache (v0.6.0: ID-Aware) ---
  let cachedCreator = null;
  let lastCachedId = null;
  const getCachedCreator = () => {
    const currentId = STATS.currentReelId;

    // Invalidate if ID changed or is null
    if (!currentId || lastCachedId !== currentId) {
      cachedCreator = null;
      lastCachedId = currentId;
    }

    if (!cachedCreator) {
      cachedCreator = getCurrentCreatorFromDOM();
    }
    // Note: Do NOT update STATS.activeCreatorName here to avoid conflicts with transition logic
    // STATS.activeCreatorName is only updated during proper reel transitions in checkAndEnforceSkip()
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
    
    // v0.9.4: Strengthened Idempotency - Check for placeholder OR suppressive attribute.
    // Prevents "secondary waves" of media killing if React re-renders partially.
    const existingPlaceholder = container.querySelector('.fr-ncf-placeholder');
    if (existingPlaceholder || container.hasAttribute('data-ncf-blocked')) {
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
      // Quick surgical cleanup if React re-spawned media elements behind our placeholder
      const media = container.querySelectorAll('video, audio');
      if (media.length > 0) {
          media.forEach(m => {
              try { m.pause(); m.src = ""; m.remove(); } catch(e) {}
          });
          console.log(`[FR-NCF] Surgical Cleanup: Suppressed ${media.length} re-spawned media elements.`);
      }
      return;
    }

    // v0.8.13 Serious Refactor: Preserve Identity before destruction
    const currentId = getReelId(container) || STATS.currentReelId;
    
    if (currentId && /^\d+$/.test(currentId)) {
        container.setAttribute('data-ncf-id', currentId);
        const media = container.querySelector('video, audio');
        if (media && media.hasAttribute('aria-label')) {
            container.setAttribute('data-ncf-label', media.getAttribute('aria-label'));
        }
    }

    // v0.8.8 Toggle: Skip destruction if debugging
    if (SETTINGS.dontKillMedia) return;

    // v0.8.13: Improved suppressive action - Surgical Media Cleanup
    const killMediaSurgically = (root) => {
        const mediaElements = root.querySelectorAll('video, audio');
        mediaElements.forEach(m => {
            // Capture ID one last time before death to ensure persistence
            const mId = m.getAttribute('data-video-id');
            if (mId && /^\d+$/.test(mId)) container.setAttribute('data-ncf-id', mId);
            
            try {
                m.pause();
                m.src = ""; 
                m.load();
                m.remove();
            } catch (e) { m.remove(); }
        });
        if (mediaElements.length > 0) console.log(`[FR-NCF] Surgical Media Cleanup: Suppressed ${mediaElements.length} elements.`);
    };

    killMediaSurgically(container);

    // Ensure identity is persistent on the container even if React tries to re-render interior nodes
    if (currentId) {
        container.setAttribute('data-video-id', currentId);
        container.setAttribute('data-ncf-blocked', 'true');
    }
    
    // Find the genre that is blocking this creator (if any)
    const blockingGenreName = creator ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(creator)
    ) : null;

    const placeholder = document.createElement('div');
    placeholder.className = 'fr-ncf-placeholder';
    if (currentId) { 
        placeholder.setAttribute('data-video-id', currentId); 
        placeholder.setAttribute('data-ncf-id', currentId);
        placeholder.setAttribute('aria-label', `Blocked Reel by ${creator || 'Unknown'}`); 
    }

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
      const id = STATS.currentReelId || container.id;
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
          const id = STATS.currentReelId || container.id;
          if (id) SESSION_WHITELISTED_IDS.add(id);
          placeholder.innerHTML = `<div style="color:#00ff41; font-weight:bold;">Removed from ${blockingGenreName}! Scroll away and back.</div>`;
          setTimeout(() => placeholder.remove(), 2000);
          updateUI();
        }
      };
    }

    container.appendChild(placeholder);
  };

  // --- Performance Optimization: Metadata Context Cache ---
  let cachedMetaContext = null;
  let cachedMetaContextId = null;

  /**
   * v0.9.6: Refined Deep Search Utility
   * Finds values by key and validates based on target criteria (e.g., must contain 'text' property).
   */
  const findValDeep = (obj, targetKey, validateFn = null, maxDepth = 40) => {
    if (!obj || typeof obj !== 'object') return null;
    const stack = [{ node: obj, depth: 0 }];
    while (stack.length > 0) {
      const { node, depth } = stack.pop();
      if (depth > maxDepth || !node || typeof node !== 'object') continue;
      if (Object.prototype.hasOwnProperty.call(node, targetKey)) {
        const val = node[targetKey];
        if (!validateFn || validateFn(val)) return val;
      }
      for (const key in node) {
        // Skip obvious UI-state keys to improve performance
        if (['Overlay', 'Scrubber', 'Button', 'Controller', 'State'].some(k => key.includes(k))) continue;
        if (typeof node[key] === 'object' && node[key] !== null) {
          stack.push({ node: node[key], depth: depth + 1 });
        }
      }
    }
    return null;
  };

  /**
   * v0.9.6: Optimized content discovery.
   * Restored Source 9 (Nearby Text) and ensured it populates the HUD Meta area.
   */
  const findReelMetaContext = (reelNode) => {
    if (!reelNode) return null;
    const nodeId = reelNode.id || reelNode.dataset.videoid || reelNode.getAttribute('data-video-id') || null;
    
    // Return cached result for same node
    if (nodeId && nodeId === cachedMetaContextId) {
      return cachedMetaContext;
    }
    
    // v0.9.3: If the reel is blocked, prioritize registry metadata and skip DOM scraping
    const registryEntry = nodeId ? SESSION_REEL_REGISTRY.get(nodeId) : null;
    if (registryEntry?.isBlocked) {
      if (registryEntry.meta) {
        cachedMetaContext = registryEntry.meta;
        return registryEntry.meta;
      }
      // If we are blocked but have no meta stored, we still return null to prevent re-scraping the placeholder
      return null;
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
      
      // v0.9.9: Metric Filter - Skip engagement clusters like 255K4.1K52K
      if (cleanedText.match(/(\d+[KMB]\d+)/i) || (cleanedText.length < 12 && cleanedText.match(/^[\d.KMB]+$/i))) return false;
      
      // v0.9.3: Strict exclusion for script-injected placeholder text
      if (cleanedText.includes("preserve your focus") || 
          cleanedText.includes("REEL BLOCKED") || 
          cleanedText.includes("Video and Audio elements have been removed")) return false;

      
      // Deduplicate nested elements (e.g., div textContent vs span textContent)
      if (seenTexts.has(cleanedText)) return false;

      // Filter out pure UI chrome / control labels that waste space in the Meta display
      if (cleanedText.match(/^(video|play|pause|mute|unmute|volume|seek|fullscreen|pip|settings|hd|sd|like|comment|share|report|save|more|follow|block|help|send|view|reels?|posts?|shared|sponsored)$/i)) return false;

      seenTexts.add(cleanedText);
      discoveredTexts.push({ source, text: cleanedText, isTagMatch });
      return true;
    };

    // SOURCE 1: Media element attributes (Video/Audio)
    const media = reelNode.querySelector('video, audio');
    if (media) {
      const tag = media.tagName.toLowerCase();
      const label = media.getAttribute('aria-label');
      const title = media.getAttribute('title');
      if (label) addDiscovery(`${tag}[aria-label]`, label, isMetaTagMatch(label), media);
      if (title) addDiscovery(`${tag}[title]`, title, isMetaTagMatch(title), media);
    }

    // SOURCE 2: aria-describedby & aria-labelledby (Official accessibility descriptions)
    if (media) {
      ['aria-describedby', 'aria-labelledby'].forEach(attr => {
        if (media.hasAttribute(attr)) {
          const ids = media.getAttribute(attr).split(' ');
          ids.forEach(id => {
            const el = document.getElementById(id.trim());
            const text = el?.textContent?.trim();
            if (text) addDiscovery(attr, text, isMetaTagMatch(text), el);
          });
        }
      });
    }

    // SOURCE 3: Structural ARIA (cast wide net on container)
    const allAria = reelNode.querySelectorAll('[aria-label], [aria-description]');
    allAria.forEach(el => {
      if (el === media) return;
      const label = el.getAttribute('aria-label');
      const desc = el.getAttribute('aria-description');
      if (label) addDiscovery('aria-label', label, isMetaTagMatch(label), el);
      if (desc) addDiscovery('aria-desc', desc, isMetaTagMatch(desc), el);
    });

    // SOURCE 4: Dynamic Overlays & Subtitles (Scanning for specific classes and patterns)
    const dynamicText = reelNode.querySelectorAll(
      'div[class*="subtitle"], div[class*="caption"], div[class*="overlay"], div[class*="text"], div[class*="description"], ' +
      'span[class*="subtitle"], span[class*="caption"], span[class*="text"], span[class*="description"], ' +
      'p[class*="subtitle"], p[class*="caption"], p[class*="description"], ' +
      'div[role="presentation"], div[aria-live="polite"], [data-testid*="overlay"], [data-testid*="description"]'
    );
    
    // v0.9.3: Filter out any elements belonging to our own placeholders
    const validDynamicText = Array.from(dynamicText).filter(el => !el.closest('.fr-ncf-placeholder'));

    validDynamicText.forEach(el => {
      const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      // Skip interactive elements
      if (el.querySelector('button, a, input')) return;
      const overlayText = el.textContent?.trim();
      if (overlayText && overlayText.length > 3 && overlayText.length < 1000) {
        // v0.9.1: Log Meta matches to discovered stream for visibility
        const matched = getMatchedMetaTag(overlayText);
        if (matched) {
          const entry = `[${timestamp}] [MetaMatch] • TAG: ${matched} | TEXT: ${overlayText.substring(0, 80)}`;
          if (!STATS.discoveredTextStream.includes(entry)) {
            STATS.discoveredTextStream.push(entry);
          }
        }
        addDiscovery('dynamic_text', overlayText, isMetaTagMatch(overlayText), el);
      }
    });

    // SOURCE 5: Source elements & SVG titles
    const extras = reelNode.querySelectorAll('source, svg title, svg desc, img[alt]');
    extras.forEach(el => {
      const text = (el.getAttribute('alt') || el.textContent)?.trim();
      if (text) addDiscovery(el.tagName.toLowerCase(), text, isMetaTagMatch(text), el);
    });

    // SOURCE 6: Data Attributes (Facebook's internal markers)
    const dataEls = reelNode.querySelectorAll('[data-desc], [data-description], [data-content], [data-text], [data-caption]');
    dataEls.forEach(el => {
      const text = (el.getAttribute('data-desc') || el.getAttribute('data-description') || el.getAttribute('data-content') || el.getAttribute('data-text') || el.getAttribute('data-caption'))?.trim();
      if (text) addDiscovery('data-attr', text, isMetaTagMatch(text), el);
    });

    // SOURCE 7: Hidden Metadata Divs
    const hidden = reelNode.querySelectorAll('div[style*="display:none"], div[hidden], div[aria-hidden="true"]');
    hidden.forEach(el => {
      const text = el.textContent?.trim();
      if (text && text.length > 10 && text.length < 1000 && !text.includes('{')) {
        addDiscovery('hidden_meta', text, isMetaTagMatch(text), el);
      }
    });

    // SOURCE 8: Broad ARIA Search (ARIA references anywhere in container)
    const refs = reelNode.querySelectorAll('[aria-labelledby], [aria-describedby]');
    refs.forEach(el => {
      ['aria-labelledby', 'aria-describedby'].forEach(attr => {
        if (el.hasAttribute(attr)) {
          const ids = el.getAttribute(attr).split(' ');
          ids.forEach(id => {
            const labelEl = document.getElementById(id.trim());
            const text = labelEl?.textContent?.trim();
            if (text) addDiscovery(`broad_${attr}`, text, isMetaTagMatch(text), labelEl);
          });
        }
      });
    });
    // v0.9.6 Restored Source 9: Nearby Human Descriptions (Stream to HUD)  
    const parent = reelNode.parentElement;
    if (parent) {
      const nearby = parent.querySelectorAll('div, span, p');
      const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      nearby.forEach(el => {
        if (el.contains(reelNode) || el.querySelector('button, a')) return;
        const nearbyText = el.textContent?.trim();
        if (nearbyText && nearbyText.length > 8 && nearbyText.length < 500) {
          const isTag = isMetaTagMatch(nearbyText);
          if (addDiscovery('nearby_text', nearbyText, isTag)) {
            // Live Stream to Console HUD
            const entry = `[${timestamp}] [nearby] • ${isTag ? 'MATCH' : 'TEXT'}: ${nearbyText.substring(0, 100)}`;
            if (!STATS.discoveredTextStream.includes(entry)) {
              STATS.discoveredTextStream.push(entry);
              if (STATS.discoveredTextStream.length > 100) STATS.discoveredTextStream.shift();
            }
          }
        }
      });
    }

    // Analytics Tracking
    if (discoveredTexts.length > 0) {
      discoveredTexts.forEach(item => {
        STATS.sourceFrequency[item.source] = (STATS.sourceFrequency[item.source] || 0) + 1;
        const words = item.text.split(' ').slice(0, 3).join(' ');
        const key = item.isTagMatch ? `[TAG] ${words}` : `[TEXT] ${words}`;
        STATS.patternFrequency[key] = (STATS.patternFrequency[key] || 0) + 1;
        STATS.harvestedTexts.unshift({ text: item.text, source: item.source, isTagMatch: item.isTagMatch, time: Date.now() });
        if (STATS.harvestedTexts.length > 200) STATS.harvestedTexts.pop();
      });
    }

    // v0.9.9: Prioritize Tag matches and commit "perfect" text to HUD
    const metaSummary = discoveredTexts
      .sort((a, b) => {
        if (a.isTagMatch !== b.isTagMatch) return a.isTagMatch ? -1 : 1;
        return b.text.length - a.text.length;
      })
      .slice(0, 4)
      .map(d => d.text)
      .join('\n');

    cachedMetaContext = metaSummary || null;
    cachedMetaContextId = nodeId;
    
    // Commit to global stats for HUD visibility
    if (cachedMetaContext) {
        STATS.lastMetaContext = cachedMetaContext;
    }

    // v0.8.11 Fix: Store metadata in registry to prevent "blindness" on scroll-back
    if (nodeId && SESSION_REEL_REGISTRY.has(nodeId)) {
      SESSION_REEL_REGISTRY.get(nodeId).meta = cachedMetaContext;
    }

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
   * This captures auto-generated metadata descriptions before they hit the DOM.
   */
  const hookFbt = () => {
    if (win.fbt && win.fbt._ && !win.fbt._isNCFHooked) {
      const original = win.fbt._;
      win.fbt._ = function(string, args, options) {
        const result = original.apply(this, arguments);
        
        // v0.9.3: Redirect fbt discovery to stream instead of polluting active HUD
        const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (typeof result === 'string' && result.length > 5 && isMetaTagMatch(result)) {
          const entry = `[${timestamp}] [FBT] • TAG MATCH: ${result.substring(0, 100)}`;
          if (!STATS.discoveredTextStream.includes(entry)) {
            STATS.discoveredTextStream.push(entry);
            if (STATS.discoveredTextStream.length > 100) STATS.discoveredTextStream.shift();
            // Fallback: update HUD only if it's currently empty/searching
            if (!STATS.lastMetaContext) { STATS.lastMetaContext = result; updateUI(); }
          }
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
    
    if (!STATS.currentReelId || (STATS.isSkipping && !force)) return;

    const currentCreator = getCachedCreator();
    const isBannedId = BANNED_VIDEO_IDS.has(STATS.currentReelId);
    
    // v0.5.6: Find specific genre name for better logging
    const matchedGenre = currentCreator ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(currentCreator)
    ) : null;

    const isBlockedDirectly = currentCreator && BLOCKED_CREATORS.has(currentCreator);
    const shouldBlock = isBannedId || isBlockedDirectly || !!matchedGenre;
    
    // Check if we have already auto-skipped this specific reel in the current session
    const isAlreadyHandled = SESSION_HANDLED_IDS.has(STATS.currentReelId);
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
        console.log(`[FR-NCF] evaluateSkipGate: New content block [${reason}] -> ${STATS.currentReelId}`);
        SESSION_HANDLED_IDS.add(STATS.currentReelId);
        
        const blockMethod = isBannedId ? 'network' : 'dom';
        addToLog(currentCreator || STATS.currentReelId, reason, blockMethod);

        if (activeReel) showBlockedPlaceholder(activeReel, reason, currentCreator);
        skipToNextReel(activeMedia, force);
        
        if (!SETTINGS.hideCounts) {
          STATS.blocked++;
          saveStats();
        }

        addToRecentSkips(STATS.currentReelId);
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
      threshold: 0.3 // Lower threshold to catch earlier intersections for lazy-loaded content
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const videoId = getReelId(entry.target) || getReelAuthor(entry.target);
          
          if (videoId && videoId !== STATS.currentReelId) {
            console.log(`[FR-NCF] Observer Intersection: ${STATS.currentReelId} -> ${videoId}`);
            // Don't update STATS.currentReelId here - let checkAndEnforceSkip handle it
            // to ensure proper transition logic for activeCreatorName/previousCreatorName
            cachedCreator = null; 
            
            // Try to identify and register creator immediately on intersection
            const name = getReelAuthor(entry.target);
            if (name) updateReelRegistry(videoId, name);

            // Always check for blocked content and evaluate skip gate
            const currentCreator = getCachedCreator();
            const isBannedId = BANNED_VIDEO_IDS.has(STATS.currentReelId);
            const isInBlockedGenre = currentCreator && Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(currentCreator));
            const isBlockedDirectly = currentCreator && BLOCKED_CREATORS.has(currentCreator);

            if (isBannedId || isBlockedDirectly || isInBlockedGenre) {
              const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : 'Genre');
              const activeReel = entry.target;
              const isScrollBack = ScrollStateManager.getState() === 'SCROLLING_UP';
              if (activeReel) {
                showBlockedPlaceholder(activeReel, reason, currentCreator, isScrollBack);

                if (reason === 'Genre') {
                  for (const [genreName, genreData] of Object.entries(GENRE_DATA)) {
                    if (genreData.blocked && genreData.creators.includes(currentCreator)) {
                      const genreButton = document.querySelector(`.fr-genre-tag[data-name="${genreName}"]`);
                      if (genreButton) flashGenreButton(genreButton);
                      break;
                    }
                  }
                }

                // Evaluate skip gate to ensure blocked content is actually skipped
                // Use force=true to bypass scroll state checks when we know content is blocked
                if (!isScrollBack) evaluateSkipGate(true);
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

  const skipToNextReel = (targetMedia, force = false, expectedId = null) => {
    const now = Date.now();
    const timeSinceLastSkip = now - STATS.lastSkipTime;

    // --- Debounce the Skip (v0.5.1) ---
    // v0.5.4: Increased debounce to 1000ms to accommodate 'smooth' scroll duration
    if (timeSinceLastSkip < 1000 && !force) {
      console.log(`[FR-NCF] Skip debounced: only ${timeSinceLastSkip}ms since last skip.`);
      return;
    }

    if (STATS.isSkipping && !force) return;

    // v0.6.2: Identity Guard. If an expected ID was provided (e.g. from a delayed genre block),
    // verify we are still looking at that card before performing any UI or navigation actions.
    if (targetMedia && expectedId) {
      const container = targetMedia.closest('div[role="article"], div[data-testid="reel_container"]');
      const actualId = getReelId(container);
      if (actualId && actualId !== expectedId) {
        console.warn(`[FR-NCF] skipToNextReel aborted: ID mismatch (${actualId} vs expected ${expectedId}).`);
        STATS.isSkipping = false;
        return;
      }
    }

    STATS.isSkipping = true;
    cachedCreator = null;
    STATS.lastSkipTime = now;
    SESSION_HANDLED_IDS.add(STATS.currentReelId); // Ensure current reel is marked as handled

    if (targetMedia) {
      STATS.lastSkippedVideoSrc = targetMedia.src;

      const reelContainer = targetMedia.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
      if (reelContainer) {
        const currentCreator = getCachedCreator();
        // v0.5.6: Use more descriptive reasons for placeholder
        const reason = BANNED_VIDEO_IDS.has(STATS.currentReelId) ? 'Network' : (BLOCKED_CREATORS.has(currentCreator) ? 'Creator' : 'Genre');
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
    previousReelId: null, // v0.7.9: Tracks the ID of the reel just left to resolve its name in the HUD
    lastSkippedCreator: '', // Prevent skip loops
    skipAttemptCount: 0, // Track consecutive failures to skip same content
    isSkipping: false, // State lock to prevent double-skips
    authorRetryCount: 0, // Track retries for unidentified creators
    statNum: 0, // Session reel counter
    lastSkippedVideoSrc: '', // Prevent loop on same media element
    sessionStartTime: Date.now(), // v0.9.3: Track session start for bootstrap logic
    lastSkipTime: 0, // Track when we last attempted a skip
    lastMetaContext: null, // Tracks discovered metadata summary
    currentReelId: null, // Primary identity tracker for centered card (v0.6.0)
    scannedScriptsCount: 0, // v0.9.7: Track successfully scanned scripts
    activeCreatorName: null, // v0.9.3: Primary name source for HUD to prevent transition bleeding
    currentVideoSrc: '', // Secondary track for media change detection
    log: [], // Store recent block/skip events
    isOptionsOpen: false, // Toggle state for the options HUD
    isMinimized: false, // Toggle state for HUD minimization
    managingGenre: null, // Name of the genre currently being managed
    animatingGenreName: null, // Track currently animating genre button
    managingMetaTags: false, // Formerly managingPrefixes
    genreManagerPage: 0, // v0.9.1: Current page for genre manager pagination
    isConsoleOpen: false, // Toggle state for console HUD window (new v0.4.2)
    consoleLogs: [], // Store console logs for display (last 100)
    discoveredTextStream: [], // Live stream of discovered nearby/descriptive text (new v0.4.2)
    reelIdLogs: [], // NEW v0.6.4: Track ReelID transitions
    // v0.6.4: Toggle between 'logs', 'text', and 'reelid' view
    consoleView: { logs: false, text: false, reelid: true }, 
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
    // v0.9.4: Specificity Guard - Ensure "Genre" isn't logged if we have a specific name
    let logReason = reason;
    if (reason === 'Genre' && name) {
        const specificGenre = Object.keys(GENRE_DATA).find(g => GENRE_DATA[g].blocked && GENRE_DATA[g].creators.includes(name));
        if (specificGenre) logReason = specificGenre;
    }

    // v0.9.4: Duplicate prevention - Don't log the same block event twice for the same creator/reason
    const logMsg = `BLOCKED: ${name} (${logReason})`;
    if (STATS.log.length > 0 && STATS.log[0] === logMsg) return;

    STATS.log.unshift(logMsg);
    if (STATS.log.length > 5) STATS.log.pop();

    // v0.7.8: Update lastBlockedCreator globally for the HUD LAST: field
    if (name && !['Unknown', 'none', 'Searching...'].includes(name)) STATS.lastBlockedCreator = name;
    
    // Track blocking method effectiveness
    if (blockMethod === 'network' && (reason === 'Network' || reason === 'network')) STATS.blockMethodStats.network++;
    else if (blockMethod === 'network' && reason === 'Creator') STATS.blockMethodStats.creator++;
    else if (blockMethod === 'network' && reason === 'Genre') STATS.blockMethodStats.genre++;
    else if (blockMethod === 'dom' && reason.includes('Genre')) STATS.blockMethodStats.domGenre++;
    else if (blockMethod === 'dom' && reason.includes('Creator')) STATS.blockMethodStats.domCreator++;
    else if (reason.includes('RETRY') || reason.includes('Stuck')) STATS.blockMethodStats.retries++;
    
    // Add to detailed blocking history (keep last 100)
    STATS.blockedList.unshift({
      creator: name,
      method: blockMethod + ':' + logReason,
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
   * Identifies the primary media element (video or audio) in the center of the viewport.
   */
  const getActiveMedia = () => {
    return Array.from(document.querySelectorAll('div[role="main"] video, div[role="main"] audio')).find(m => {
      const rect = m.getBoundingClientRect();
      return rect.top >= -100 && rect.top < (win.innerHeight / 2);
    });
  };

  /**
   * Alternate Method for acquiring Reel ID (v0.8.0 testing)
   * Uses URL, Meta tags, and DOM Fallbacks.
   */
  const getFBReelId = () => {
    const urlPattern = /\/(?:reel|reels)\/(\d+)/;

    // Method 1: Direct URL check
    const urlMatch = win.location.pathname.match(urlPattern);
    if (urlMatch?.[1]) return urlMatch[1];

    // Method 2: Open Graph Metadata (FB's internal source of truth)
    const metaOgUrl = document.querySelector('meta[property="og:url"]')?.content;
    const metaMatch = metaOgUrl?.match(urlPattern);
    if (metaMatch?.[1]) return metaMatch[1];

    // Method 3: Focused Link Scraper
    const focusedLink = document.querySelector('a[href*="/reel/"]');
    const linkMatch = focusedLink?.href.match(urlPattern);
    if (linkMatch?.[1]) return linkMatch[1];

    return null;
  };

  /**
   * Robustly extracts a unique ID for a reel card.
   */
  const getReelId = (node) => {
    if (!node) return null;
    
    // v0.8.13 Serious Refactor: Highest priority for persistent identity handles
    const persistentId = node.getAttribute('data-ncf-id') || node.getAttribute('data-video-id');
    if (persistentId && /^\d+$/.test(persistentId)) return persistentId;
    
    // Check for our own placeholders or unblock buttons
    const internalRef = node.querySelector('[data-ncf-id], .fr-ncf-placeholder, .fr-ncf-unblock-temp');
    let id = internalRef?.getAttribute('data-ncf-id') || internalRef?.getAttribute('data-video-id') || internalRef?.getAttribute('data-id');
    
    if (!id || !/^\d+$/.test(id)) {
      id = node.getAttribute('data-id') || node.dataset?.videoid || (node.id && /^\d+$/.test(node.id) ? node.id : null);
    }

    // 2. Try URL patterns in links (highly reliable for Reels)
    if (!id || !/^\d+$/.test(id)) {
      const reelLink = node.querySelector('a[href*="/reels/"]');
      if (reelLink) {
        const match = reelLink.getAttribute('href')?.match(/\/reels\/(\d+)/);
        if (match) id = match[1];
      }
    }

    // 3. Fallback to child media attributes
    if (!id || !/^\d+$/.test(id)) {
      id = node.querySelector('video, audio')?.getAttribute('data-video-id');
    }

    if (id && /^\d+$/.test(id)) {
        node.setAttribute('data-ncf-id', id); // Defensive stamping
        return id;
    }
    
    return (id && /^\d+$/.test(id)) ? id : (node.id && /^\d+$/.test(node.id) ? node.id : null);
  };

  /**
   * Identifies the Reel container element in the center of the viewport.
   * Works even if media elements have been removed (blocked state).
   */
  const getActiveReel = () => {
    // Priority 1: Check elements at the precise center of viewport
    const centerX = win.innerWidth / 2;
    const centerY = win.innerHeight / 2;
    const elAtCenter = document.elementFromPoint(centerX, centerY);
    const containerAtCenter = elAtCenter?.closest('div[role="article"], div[data-testid="reel_container"]');
    if (containerAtCenter) return containerAtCenter;

    // Priority 2: Fallback to finding container via active media
    const media = getActiveMedia();
    if (media) {
      const container = media.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
      if (container) return container;
    }

    // Priority 3: Fallback to checking all potential containers in viewport
    const containers = Array.from(document.querySelectorAll('div[role="article"], div[data-testid="reel_container"]'));
    return containers.find(c => {
      const rect = c.getBoundingClientRect();
      // Card is "active" if its top is near top of screen or covers the center
      return rect.top >= -200 && rect.top < (win.innerHeight / 2);
    });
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
      if (!text || text.length < 2 || ['Follow', 'Suggested', 'Sponsored', 'Profile picture', 'Log In'].some(s => text.includes(s))) continue;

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
    return null;
  };

  /**
   * Scrapes the DOM to find the creator name of the currently visible Reel.
   * Utilizes registry for persistent identification.
   */
  const getCurrentCreatorFromDOM = () => {
    const activeReel = getActiveReel();
    if (!activeReel) return null;
    
    // v0.6.1: Aggressive identity recovery. Use the observer's current ID if DOM-scraping fails.
    // This ensures CURR identity persists even after a reel is blocked and media is removed.
    const reelId = getReelId(activeReel);
    
    // v0.8.10 Fix: Prevent identity "stutter" or stale data during transitions.
    // Do not trust DOM scraping if the centered reel ID doesn't match the tracked session ID.
    // v1.0.0: Allow identity resolution if we are currently in a 'searching' state.
    if (reelId && STATS.currentReelId && STATS.currentReelId !== 'searching' && reelId !== STATS.currentReelId) return null;

    const id = reelId || STATS.currentReelId;
    
    let name = getReelAuthor(activeReel);

    // PERSISTENCE: Save discovered name to registry
    if (name && id) {
      updateReelRegistry(id, name);
    } 
    
    // PERSISTENCE: Recover from registry if DOM is stripped (blocked state)
    if ((!name || name === 'Searching...') && id && SESSION_REEL_REGISTRY.has(id)) {
      name = SESSION_REEL_REGISTRY.get(id).name;
    }

    // PERSISTENCE: Fallback to network map
    if ((!name || name === 'Searching...') && id && CREATOR_DATA_MAP.has(id)) {
      name = CREATOR_DATA_MAP.get(id);
      updateReelRegistry(id, name);
    }

    return name;
  };

  // Create/Update the on-screen debug indicator
  const updateUI = () => {
    const btnStyle = 'background:#222; color:#0f4; border:1px solid #0f4; cursor:pointer; margin:2px; padding:2px 5px; font-size:10px;';
    const genreBtnBase = SETTINGS.genreDenseMode 
      ? 'cursor:pointer; margin:0; padding:1px 4px; font-size:14px; border:2px solid; font-weight:bold;'
      : 'cursor:pointer; margin:2px; padding:2px 4px; font-size:9px; border:2px solid; font-weight:bold;';

    // v0.8.9 Fix: Robust Creator Resolution for HUD.
    // If the ID is in flux or the creator is unknown, we explicitly show "Searching..." 
    // to prevent "stuck" genre highlights from the previous reel.
    const entry = STATS.currentReelId ? SESSION_REEL_REGISTRY.get(STATS.currentReelId) : null;
    
    // v0.8.9 Fix: Prioritize activeCreatorName (hydrated during sync) or registry over cached DOM scraping.
    // v1.0.0: Prioritize activeCreatorName (hydrated during sync) or registry over cached DOM scraping.
    // Ensure we don't fall back to 'Searching...' strings which break genre highlighting.
    const resolvedName = (STATS.activeCreatorName && STATS.activeCreatorName !== 'Unknown') ? STATS.activeCreatorName : 
                        ((entry?.name && !['Unknown', 'Searching...', 'none'].includes(entry.name)) ? entry.name : getCachedCreator());
                        
    const currentCreator = (resolvedName && !['Unknown', 'Searching...', 'none'].includes(resolvedName)) ? resolvedName : null;
    const displayCreator = currentCreator || (STATS.authorRetryCount > 0 ? 'Searching...' : 'Not Detected');
    let titleText = `R.Filter ${GM_info.script.version} (S:${STATS.scannedScriptsCount}) ✔️`;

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

      // v0.9.1: Switched to onmousedown to ensure reliability against high-frequency innerHTML redraws
      ui.onmousedown = (e) => {
        if (e.button !== 0) return; // Only process left-click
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
            if (STATS.currentReelId) {
              BANNED_VIDEO_IDS.add(STATS.currentReelId);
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
                SESSION_HANDLED_IDS.add(STATS.currentReelId);
                
                if (STATS.currentReelId) BANNED_VIDEO_IDS.add(STATS.currentReelId);
                
                addToLog(currentCreator, 'Genre');
                STATS.lastBlockedCreator = currentCreator;
                
                const targetIdAtClick = STATS.currentReelId;
                // Start animation sequence and flash the button
                AnimationSequencer.startAnimation();
                console.log('[FR-NCF] About to call flashGenreButton with element:', target);
                flashGenreButton(target);
                
                // Track that we're blocking this reel so we don't re-skip if user scrolls back
                if (STATS.currentReelId) {
                  addToRecentSkips(STATS.currentReelId);
                }
                
                // Queue skip action to execute after animation completes
                const skipAction = () => {
                  console.log('[FR-NCF] Animation sequence complete - initiating skip');
                  // Get fresh activeVideo reference at skip time (not stale from click time)
                  const main = document.querySelector('div[role="main"]');
                  const currentActiveVideo = main?.querySelector('video');
                  
                  if (currentActiveVideo) {
                    skipToNextReel(currentActiveVideo, true, targetIdAtClick); // Force skip with identity tether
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
            STATS.genreManagerPage = 0; // Reset pagination on open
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
          width: SETTINGS.genreManagerWidth || '220px',
          height: SETTINGS.genreManagerHeight || '300px',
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
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        });
        document.body.appendChild(manager);
        
        // v0.9.3: Right-click rename for Meta Tags
        manager.oncontextmenu = (e) => {
          const metaTagSpan = e.target.closest('.fr-meta-tag-text');
          if (!metaTagSpan) return;
          e.preventDefault();
          e.stopPropagation();
          
          const oldTag = metaTagSpan.getAttribute('data-tag');
          const newTag = prompt(`Rename meta tag "${oldTag}" to:`, oldTag);
          if (newTag && newTag !== oldTag) {
            const enabled = META_TEXT_TAGS[oldTag];
            delete META_TEXT_TAGS[oldTag];
            META_TEXT_TAGS[newTag] = enabled;
            saveFilters();
            updateUI();
          }
        };

        // v0.9.1: Switched to onmousedown for secondary HUD reliability
        manager.onmousedown = (e) => {
          if (e.button !== 0) return; // Only process left-click
          e.stopPropagation();
          const target = e.target.closest('button') ||
                         e.target.closest('input[type="checkbox"]') ||
                         e.target.closest('#fr-set-hide-counts') ||
                         e.target.closest('#fr-set-hide-curr') ||
                         e.target.closest('#fr-set-hide-last') ||
                         e.target.closest('#fr-set-dont-kill-media') ||
                         e.target.closest('#fr-set-nearby-scan') ||
                         e.target.closest('#fr-set-analytics-enabled');
          if (!target) return;

          if (target.id === 'fr-manager-close') {
            STATS.managingGenre = null; STATS.isOptionsOpen = false; STATS.managingMetaTags = false;
            updateUI();
          } else if (target.id === 'fr-btn-genre-prev') {
            STATS.genreManagerPage = Math.max(0, STATS.genreManagerPage - 1);
            updateUI();
          } else if (target.id === 'fr-btn-genre-next') {
            const creators = GENRE_DATA[STATS.managingGenre]?.creators || [];
            const totalPages = Math.ceil(creators.length / 10);
            STATS.genreManagerPage = Math.min(totalPages - 1, STATS.genreManagerPage + 1);
            updateUI();
          } else if (target.classList.contains('fr-manager-remove')) {
            const nameToRemove = target.getAttribute('data-name');
            GENRE_DATA[STATS.managingGenre].creators = GENRE_DATA[STATS.managingGenre].creators.filter(c => c !== nameToRemove);
            cachedCreator = null;
            saveFilters();
          } else if (target.classList.contains('fr-meta-tag-toggle')) {
            const tag = target.getAttribute('data-tag');
            META_TEXT_TAGS[tag] = !META_TEXT_TAGS[tag];
            saveFilters();
          } else if (target.id === 'fr-set-dont-kill-media') {
            SETTINGS.dontKillMedia = !SETTINGS.dontKillMedia;
            saveFilters();
            updateUI();
          } else if (target.id === 'fr-set-nearby-scan') {
            SETTINGS.enableNearbyScanning = !SETTINGS.enableNearbyScanning;
            saveSettings();
            updateUI();
          } else if (target.classList.contains('fr-meta-tag-remove')) {
            const tag = target.getAttribute('data-tag');
            delete META_TEXT_TAGS[tag];
            saveFilters();
          } else if (target.id === 'fr-btn-add-meta-tag') {
            const tag = prompt('Add Meta Text Tag (e.g. "May be"):');
            META_TEXT_TAGS[tag] = true;
            saveFilters();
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
                  if (data.meta_tags || data.ai_prefixes) {
                    let tags = data.meta_tags || data.ai_prefixes;
                    if (Array.isArray(tags)) {
                      const obj = {};
                      tags.forEach(t => obj[t] = true);
                      tags = obj;
                    }
                    saveObj('fr_ncf_meta_tags', tags);
                  }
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
          } else if (target.id === 'fr-set-analytics-enabled') {
            // NEW: Toggle analytics auto-save (default off)
            SETTINGS.analyticsEnabled = !SETTINGS.analyticsEnabled;
            saveSettings();
            flashError(`Analytics auto-save: ${SETTINGS.analyticsEnabled ? 'ON (every 20 reels)' : 'OFF'}`);
          }
          updateUI();
        };
      }

      // v0.9.2: Robust structure initialization for persistent resizability
      if (!manager.querySelector('#fr-manager-content')) {
        manager.innerHTML = `
          <div id="fr-manager-header" style="flex-shrink:0; display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #2196F3; padding-bottom:4px; user-select:none;"></div>
          <div id="fr-manager-content" style="flex-grow:1; overflow:hidden; margin-bottom:4px;"></div>
          <div id="fr-manager-footer" style="flex-shrink:0; user-select:none;"></div>
          <div id="fr-manager-resize-handle" style="position:absolute; bottom:0; right:0; width:20px; height:20px; background:linear-gradient(135deg, transparent 50%, #2196F3 50%); cursor:se-resize; z-index:100; border-radius: 0 0 6px 0;"></div>
        `;

        const resizeHandle = manager.querySelector('#fr-manager-resize-handle');
        resizeHandle.addEventListener('mousedown', (e) => {
          isResizingManager = true;
          resizeStartXManager = e.clientX;
          resizeStartYManager = e.clientY;
          const rect = manager.getBoundingClientRect();
          resizeStartWidthManager = rect.width;
          resizeStartHeightManager = rect.height;
          e.preventDefault();
          e.stopPropagation();
        });

        document.addEventListener('mousemove', (e) => {
          if (!isResizingManager) return;
          const dx = e.clientX - resizeStartXManager;
          const dy = e.clientY - resizeStartYManager;
          manager.style.width = Math.max(180, resizeStartWidthManager + dx) + 'px';
          manager.style.height = Math.max(150, resizeStartHeightManager + dy) + 'px';
          e.preventDefault();
        });

        document.addEventListener('mouseup', () => {
          if (isResizingManager) {
            isResizingManager = false;
            SETTINGS.genreManagerWidth = manager.style.width;
            SETTINGS.genreManagerHeight = manager.style.height;
            saveSettings();
            updateUI();
          }
        });
      }

      const mHeader = manager.querySelector('#fr-manager-header');
      const mContent = manager.querySelector('#fr-manager-content');
      const mFooter = manager.querySelector('#fr-manager-footer');

      manager.style.left = (mainRect.right + 20) + 'px';
      
      // Fix for flashing/scrolling: Save scroll position before redraw
      const savedScrollTop = manager.scrollTop;

      if (STATS.managingGenre) {
        const allCreators = GENRE_DATA[STATS.managingGenre]?.creators || [];
        
        // v0.9.2: Fill available space with rows based on window height
        // Overhead (95px) = Header(35) + Footer(40) + Window Padding(20)
        const currentHeight = manager.clientHeight || parseInt(SETTINGS.genreManagerHeight) || 300;
        const itemsPerPage = Math.max(1, Math.floor((currentHeight - 95) / 22));
        
        const totalPages = Math.ceil(allCreators.length / itemsPerPage) || 1;

        // Bound check for pagination in case items were removed
        if (STATS.genreManagerPage >= totalPages) STATS.genreManagerPage = Math.max(0, totalPages - 1);
        const start = STATS.genreManagerPage * itemsPerPage;
        const pageCreators = allCreators.slice(start, start + itemsPerPage);

        let listHtml = pageCreators.map(c => `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; border-bottom:1px solid #222; padding:2px 0;">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">${c}</span>
            <button class="fr-manager-remove" data-name="${c}" style="background:none; border:none; color:#ff4141; cursor:pointer; font-size:10px;">[X]</button>
          </div>
        `).join('');

        const mBtnStyle = 'background:#111; color:#0f4; border:1px solid #444; cursor:pointer; padding:2px 4px; font-size:10px;';
        const paginationHtml = allCreators.length > itemsPerPage ? `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; border-top:1px solid #333; padding-top:5px;">
            <button id="fr-btn-genre-prev" ${STATS.genreManagerPage === 0 ? 'disabled style="opacity:0.3; cursor:default; '+mBtnStyle+'"' : 'style="'+mBtnStyle+'"'}>< Prev</button>
            <span style="font-size:9px; color:#aaa;">${STATS.genreManagerPage + 1}/${totalPages}</span>
            <button id="fr-btn-genre-next" ${STATS.genreManagerPage >= totalPages - 1 ? 'disabled style="opacity:0.3; cursor:default; '+mBtnStyle+'"' : 'style="'+mBtnStyle+'"'} >Next ></button>
          </div>
        ` : '';

        mHeader.innerHTML = `
          <strong style="color:#2196F3;">${STATS.managingGenre}</strong>
          <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
        `;
        mHeader.style.borderBottomColor = '#2196F3';
        mContent.style.overflowY = 'hidden';
        mContent.innerHTML = listHtml || '<div style="color:gray; font-style:italic;">No creators tagged</div>';
        mFooter.innerHTML = paginationHtml;
      } else if (STATS.managingMetaTags) {
        const nearbyToggleHtml = `
          <div style="display:flex; align-items:center; margin-bottom:10px; border-bottom:1px solid #444; padding-bottom:5px; cursor:pointer;" id="fr-set-nearby-scan">
            <input type="checkbox" ${SETTINGS.enableNearbyScanning ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span style="color:#0f4; font-size:10px;">Enable Nearby Text Scanning</span>
          </div>
        `;
        const metaTagsHtml = Object.entries(META_TEXT_TAGS).map(([t, enabled]) => `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; border-bottom:1px solid #222; padding:2px 0;">
            <input type="checkbox" class="fr-meta-tag-toggle" data-tag="${t}" ${enabled ? 'checked' : ''} style="margin-right:8px; cursor:pointer;">
            <span class="fr-meta-tag-text" data-tag="${t}" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; font-size:9px; color:${enabled ? '#fff' : '#666'}; cursor:context-menu;" title="Right-click to rename">${t}</span>
            <button class="fr-meta-tag-remove" data-tag="${t}" style="${btnStyle} color:#ff4141; border-color:#411;">DEL</button>
          </div>
        `).join('');

        mHeader.innerHTML = `
          <strong style="color:#ffff00;">META TEXT TAGS</strong>
          <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
        `;
        mHeader.style.borderBottomColor = '#ffff00';
        mContent.style.overflowY = 'auto';
        mContent.innerHTML = nearbyToggleHtml + (metaTagsHtml || '<div style="color:gray; font-style:italic;">No tags defined</div>');
        mFooter.innerHTML = `<button id="fr-btn-add-meta-tag" style="${btnStyle} width:100%;">+ Add Meta Tag</button>`;
      } else if (STATS.isOptionsOpen) {
        mHeader.innerHTML = `
          <strong style="color:#ffff00;">OPTIONS</strong>
          <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
        `;
        mHeader.style.borderBottomColor = '#ffff00';
        mContent.style.overflowY = 'auto';
        mContent.innerHTML = `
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
          <div style="display:flex; align-items:center; margin-bottom:10px; cursor:pointer;" id="fr-set-dont-kill-media">
            <input type="checkbox" ${SETTINGS.dontKillMedia ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span style="color:#ff7a00;">🛠️ Don't Kill Media</span>
          </div>
          <div style="display:flex; align-items:center; margin-bottom:10px; cursor:pointer;" id="fr-set-analytics-enabled">
            <input type="checkbox" ${SETTINGS.analyticsEnabled ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span>📊 Auto-Save Analytics</span>
          </div>
        `;
        mFooter.innerHTML = `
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

        // Initial default positioning
        consoleHud.style.left = (mainRect.right + 20) + 'px';
        consoleHud.style.top = '3vh';
        consoleHud.style.bottom = '3vh';

        // Load saved console HUD position and size
        if (SETTINGS.consoleHudLeft) consoleHud.style.left = SETTINGS.consoleHudLeft;
        if (SETTINGS.consoleHudTop) {
          consoleHud.style.top = SETTINGS.consoleHudTop;
          consoleHud.style.bottom = 'auto'; // Disable bottom constraint if top is saved
        }
        if (SETTINGS.consoleHudWidth) consoleHud.style.width = SETTINGS.consoleHudWidth;
        if (SETTINGS.consoleHudHeight) consoleHud.style.height = SETTINGS.consoleHudHeight;
        consoleHud.style.opacity = SETTINGS.consoleHudOpacity || '0.97';

        // Make console HUD draggable and resizable (moved after UI updates)
        // Note: Elements are queried after header-ui and resize handle are created/updated

        // v0.9.1: Switched to onmousedown for console HUD reliability
        consoleHud.onmousedown = (e) => {
          if (e.button !== 0) return; // Only process left-click
          e.stopPropagation();
          const target = e.target.closest('button') || e.target.closest('#fr-console-debug-toggle');
          if (target?.id === 'fr-console-close') {
            STATS.isConsoleOpen = false;
            updateUI();
          } else if (target?.id === 'fr-console-clear') {
            // v1.0.0: Clear all active views
            if (STATS.consoleView.text) STATS.discoveredTextStream = [];
            if (STATS.consoleView.reelid) STATS.reelIdLogs = [];
            if (STATS.consoleView.logs) STATS.consoleLogs = [];

            updateUI();
          } else if (target?.id === 'fr-console-debug-toggle') {
            SETTINGS.debugMode = !SETTINGS.debugMode;
            if (SETTINGS.debugMode) {
              STATS.discoveredTextStream.push("[SYSTEM] Debug Mode Enabled: Extracting deep JSON metadata...");
            }
            saveSettings();
            updateUI();
          } else if (target?.classList.contains('fr-console-view-btn')) {
            const mode = target.getAttribute('data-mode');
            STATS.consoleView[mode] = !STATS.consoleView[mode];

            updateUI();
          }
        };
      }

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

      // Helper for multi-view button styling
      const getBtnStyle = (active) => `background:${active ? '#0f4' : '#111'}; border:1px solid #00ff41; color:${active ? '#000' : '#0f4'}; cursor:pointer; padding:2px 4px; margin-right:4px; font-size:8px; font-weight:bold; transition:all 0.1s;`;
      const logsBtn = `<button class="fr-console-view-btn" data-mode="logs" style="${getBtnStyle(STATS.consoleView.logs)}" title="Toggle Debug Logs">LOGS</button>`;
      const metaBtn = `<button class="fr-console-view-btn" data-mode="text" style="${getBtnStyle(STATS.consoleView.text)}" title="Toggle Metadata Discovery">META</button>`;
      const idBtn = `<button class="fr-console-view-btn" data-mode="reelid" style="${getBtnStyle(STATS.consoleView.reelid)}" title="Toggle ReelID Transitions">IDs</button>`;

      // Update Header with drag handle and opacity slider
      consoleHud.querySelector('#fr-console-header-ui').innerHTML = `
        <div id="fr-console-header-drag" style="cursor:move; flex:1; user-select:none; padding-right:10px;">
          <strong style="color:#00ff41;">🔬 Console [${wasPinned ? 'LIVE' : 'PAUSED'}]</strong>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <label title="Toggle Deep Metadata Discovery" id="fr-console-debug-toggle" style="display:flex; align-items:center; cursor:pointer; font-size:10px; color:#0f4; border:1px solid #444; padding:2px 4px; border-radius:3px; background:rgba(0,50,0,0.3);">
            <input type="checkbox" ${SETTINGS.debugMode ? 'checked' : ''} style="margin-right:4px; pointer-events:none;"> DEBUG 🔍
          </label>
          <input type="range" id="fr-console-opacity-slider" min="20" max="100" value="${SETTINGS.consoleHudOpacity ? parseInt(SETTINGS.consoleHudOpacity * 100) : 97}" style="width:60px; cursor:pointer;">
          <div style="display:flex; gap:2px; margin:0 4px;">${logsBtn}${metaBtn}${idBtn}</div>
          <button id="fr-console-clear" style="background:#330; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; margin-right:4px; font-size:9px;">Clr</button>
          <button id="fr-console-close" style="background:#330; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; font-size:9px;">X</button>
        </div>
      `;

      // Add opacity slider event listener (moved after header UI creation)
      const opacitySlider = consoleHud.querySelector('#fr-console-opacity-slider');
      if (opacitySlider) {
        opacitySlider.addEventListener('input', (e) => {
          const opacity = e.target.value / 100;
          consoleHud.style.opacity = opacity;
          SETTINGS.consoleHudOpacity = opacity;
          saveSettings();
        });
      }

      // Add resize handle to the console HUD (only if not already present)
      let resizeHandle = consoleHud.querySelector('#fr-console-resize-handle');
      if (!resizeHandle) {
        resizeHandle = document.createElement('div');
        resizeHandle.id = 'fr-console-resize-handle';
        resizeHandle.style.cssText = `
          position:absolute;
          bottom:0;
          right:0;
          width:15px;
          height:15px;
          background:rgba(0,255,65,0.3);
          cursor:se-resize;
          z-index:10;
        `;
        consoleHud.appendChild(resizeHandle);
      }

      // Update Summary
      const activeModeLabels = Object.entries(STATS.consoleView).filter(([, v]) => v).map(([k]) => k.toUpperCase());
      const logLength = (STATS.consoleView.logs ? STATS.consoleLogs.length : 0) + 
                        (STATS.consoleView.text ? STATS.discoveredTextStream.length : 0) + 
                        (STATS.consoleView.reelid ? STATS.reelIdLogs.length : 0);

      consoleHud.querySelector('#fr-console-summary-ui').innerHTML = `
        <div style="color:${wasPinned ? '#00ff41' : '#ff9800'}; margin-bottom:8px; padding:4px; background:#001a00; border-left:2px solid ${wasPinned ? '#00ff41' : '#ff9800'}; font-size:9px;">
          ${wasPinned ? 'Real-time updates active.' : 'Viewing history - Scroll to bottom to resume.'}<br>
          Stream: ${logLength} entries | Active: ${activeModeLabels.join(' + ') || 'NONE'}
        </div>
      `;

      const lastCount = parseInt(scrollArea.getAttribute('data-last-count') || '0');
      const currentModeKey = JSON.stringify(STATS.consoleView);

      if (wasPinned || scrollArea.innerHTML.includes('Waiting')) {
        let combined = [];
        if (STATS.consoleView.logs) combined.push(...STATS.consoleLogs.slice(-60).map(l => ({v: l, c: '#0f4'})));
        if (STATS.consoleView.text) combined.push(...STATS.discoveredTextStream.slice(-60).map(l => ({v: l, c: '#0ff'})));
        if (STATS.consoleView.reelid) combined.push(...STATS.reelIdLogs.slice(-60).map(l => ({v: l, c: '#f0f'})));
        
        // Chronological sort using the [HH:MM:SS] timestamp
        combined.sort((a, b) => {
            const ta = a.v.match(/\[(\d{2}:\d{2}:\d{2})\]/)?.[1] || "";
            const tb = b.v.match(/\[(\d{2}:\d{2}:\d{2})\]/)?.[1] || "";
            return ta.localeCompare(tb);
        });

        const contentDisplay = combined.map(item => `<div style="margin:2px 0; border-bottom:1px solid #003300; padding-bottom:2px; color:${item.c};">${item.v}</div>`).join('') || '<div style="color:#666; padding:10px;">Waiting for activity...</div>';

        if (scrollArea.getAttribute('data-last-mode') !== currentModeKey || lastCount !== logLength) {
            scrollArea.innerHTML = contentDisplay;
            scrollArea.scrollTop = scrollArea.scrollHeight;
            scrollArea.setAttribute('data-last-mode', STATS.consoleMode);
            scrollArea.setAttribute('data-last-count', logLength);
        }
      }
    } else if (consoleHud) {
      consoleHud.remove();
    }

    // Make console HUD draggable and resizable (moved after UI updates)
    // Note: Elements are queried after header-ui and resize handle are created/updated
    if (STATS.isConsoleOpen) {
      const headerDrag = consoleHud.querySelector('#fr-console-header-drag');
      if (headerDrag) {
        headerDrag.addEventListener('mousedown', (e) => {
          isDraggingConsole = true;
          dragStartXConsole = e.clientX;
          dragStartYConsole = e.clientY;
          const rect = consoleHud.getBoundingClientRect();
          initialLeftConsole = rect.left;
          initialTopConsole = rect.top;
          e.preventDefault();
        });

        document.addEventListener('mousemove', (e) => {
          if (!isDraggingConsole) return;
          const dx = e.clientX - dragStartXConsole;
          const dy = e.clientY - dragStartYConsole;
          consoleHud.style.left = (initialLeftConsole + dx) + 'px';
          consoleHud.style.top = (initialTopConsole + dy) + 'px';
          consoleHud.style.bottom = 'auto'; // Override bottom positioning when dragging
          e.preventDefault();
        });

        document.addEventListener('mouseup', () => {
          isDraggingConsole = false;
          // Save position when dragging stops
          SETTINGS.consoleHudLeft = consoleHud.style.left;
          SETTINGS.consoleHudTop = consoleHud.style.top;
          saveSettings();
        });
      }

      // Make console HUD resizable
      const resizeHandle = consoleHud.querySelector('#fr-console-resize-handle');
      if (resizeHandle) {
        resizeHandle.addEventListener('mousedown', (e) => {
          isResizingConsole = true;
          resizeStartXConsole = e.clientX;
          resizeStartYConsole = e.clientY;
          const rect = consoleHud.getBoundingClientRect();
          resizeStartWidthConsole = rect.width;
          resizeStartHeightConsole = rect.height;
          e.preventDefault();
        });

        document.addEventListener('mousemove', (e) => {
          if (!isResizingConsole) return;
          const dx = e.clientX - resizeStartXConsole;
          const dy = e.clientY - resizeStartYConsole;
          let newWidth = Math.max(200, resizeStartWidthConsole + dx);  // Minimum width 200px
          let newHeight = Math.max(150, resizeStartHeightConsole + dy); // Minimum height 150px
          consoleHud.style.width = newWidth + 'px';
          consoleHud.style.height = newHeight + 'px';
          e.preventDefault();
        });

        document.addEventListener('mouseup', () => {
          isResizingConsole = false;
          // Save size when resizing stops
          SETTINGS.consoleHudWidth = consoleHud.style.width;
          SETTINGS.consoleHudHeight = consoleHud.style.height;
          saveSettings();
        });
      }
    }

    // Dynamic HUD positioning and size based on minimization state
    Object.assign(ui.style, {
      bottom: STATS.isMinimized ? '20px' : '100px',
      width: STATS.isMinimized ? '180px' : 'auto',
      maxHeight: STATS.isMinimized ? 'none' : 'calc(100vh - 150px)',
      overflowY: STATS.isMinimized ? 'hidden' : 'auto'
    });

    // Assign value for minimized state
    titleText = `R.Filter ${GM_info.script.version} ✔️`;

    // Dynamic Search status for UI
    const searchingHtml = `<span style="color:orange">${displayCreator}</span>`;
    const currPart = SETTINGS.hideCurr ? '' : `CURR: <span style="color:#2196F3">${searchingHtml}</span>`;
    
    // v0.7.9: Robust LAST display - Look up the previous reel in the registry and wait for a valid name.
    const prevEntry = STATS.previousReelId ? SESSION_REEL_REGISTRY.get(STATS.previousReelId) : null;
    const lastDisplay = (prevEntry && prevEntry.name && !['none', 'Searching...', 'Unknown'].includes(prevEntry.name)) 
                        ? prevEntry.name : (STATS.lastBlockedCreator || 'None');

    const lastPart = SETTINGS.hideLast ? '' : `LAST: <span style="color:#ff4141">${lastDisplay}</span>`;
    const separator = (currPart && lastPart) ? ' | ' : '';
    const diagnosticLine = (currPart || lastPart) ? (currPart + separator + lastPart + '<br>') : '';

    if (STATS.isMinimized) {
      const minStats = [];
      if (!SETTINGS.hideCounts) minStats.push(`BLKD: ${STATS.blocked}`);
      if (!SETTINGS.hideCurr) minStats.push(`CURR: ${currentCreator || 'None'}`);
      
      const minStatsHtml = minStats.length > 0 ? `<div style="font-size:9px; color:#aaa; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${minStats.join(' | ')}</div>` : '';

      ui.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="font-size:10px;">R.Filter ${GM_info.script.version} ✔️</strong>
          <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:14px; padding:0 5px;" title="Restore">□</button>
        </div>
        ${minStatsHtml}`;
    } else {
    const genreKeys = Object.keys(GENRE_DATA);
    titleText = `R.Filter ${GM_info.script.version} (S:${STATS.scannedScriptsCount}) ✔️`; 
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
      <div style="color:#fff; font-size:9px; font-style:italic; line-height:1.2; white-space:pre-wrap; max-width:min(25vw, 350px); overflow-wrap:break-word; margin-top:2px; min-height:2.4em;">
        ${displayMeta}
      </div>
    `;
    let genreHtml = `<div style="margin-top:2px; display:flex; align-items:center; gap:6px;">
      <strong style="font-size:13px;">GENRES:</strong>
      <button id="fr-btn-genre-sort" title="Toggle Sort" style="${miniBtnStyle}">${sortLabels[SETTINGS.genreSortMode || 0]}</button>
      <button id="fr-btn-genre-dense" title="Toggle Density" style="${miniBtnStyle}">${SETTINGS.genreDenseMode ? 'LRG' : 'STD'}</button>
    </div>`;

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
   * v0.9.1: Deep-search helper for Relay/GraphQL caches.
   * Uses an iterative stack-based approach for performance on 100kb+ objects.
   */
  const findKeyDeep = (obj, targetKey, maxDepth = 50) => {
    if (!obj || typeof obj !== 'object') return null;
    
    const stack = [{ node: obj, depth: 0 }];
    while (stack.length > 0) {
      const { node, depth } = stack.pop();
      
      if (depth > maxDepth) continue;
      if (!node || typeof node !== 'object') continue;

      if (Object.prototype.hasOwnProperty.call(node, targetKey)) {
        return node[targetKey];
      }

      // Add children to stack
      for (const key in node) {
        if (typeof node[key] === 'object' && node[key] !== null) {
          stack.push({ node: node[key], depth: depth + 1 });
        }
      }
    }
    return null;
  };

  /**
   * v0.9.1: Primary scraper for the initial page load metadata.
   * Extracts the Relay/GraphQL payload from static <script> tags.
   */
  const extractInitialReelPayload = () => {
    const scripts = document.querySelectorAll('script[type="application/json"][data-sjs]');
    const MIN_LEN = 50000; // v0.9.3: Targeted threshold for primary SSR payloads

    if (SETTINGS.debugMode) console.log(`[FR-NCF] SJS Search: Found ${scripts.length} candidate scripts.`);

    for (const script of scripts) {
      if (processedScripts.has(script)) continue;
      processedScripts.add(script);

      const contentLen = parseInt(script.getAttribute('data-content-len') || '0');
      const rawContent = script.textContent;
      const isRelay = rawContent.includes('ScheduledServerJS') || rawContent.includes('RelayPrefetchedStreamCache');

      if (SETTINGS.debugMode) {
        console.log(`[FR-NCF] Script Check: len=${contentLen} (min=${MIN_LEN}), isRelay=${isRelay}`);
      }

      // Filter by size threshold and specific internal Relay keys
      if (contentLen > MIN_LEN && isRelay) {
        try {
          const payload = JSON.parse(rawContent);
          
          // Deep search for "fields of interest"
          const videoData = findKeyDeep(payload, 'video') || findKeyDeep(payload, 'node');
          
          if (videoData && typeof videoData === 'object') {
            if (SETTINGS.debugMode) {
              const topKeys = Object.keys(videoData).slice(0, 5).join(', ');
              STATS.discoveredTextStream.push(`[SJS-Success] Found video data (${contentLen}b). Keys: ${topKeys}`);
            }
            // Pass to existing processor to update registry and check for blocks
            processDataNode(videoData);
            return videoData;
          } else {
            // Fallback: Check for Meta Text Tags if standard keys are missing
            const matchedTag = getMatchedMetaTag(rawContent);
            if (matchedTag) {
              if (SETTINGS.debugMode) {
                STATS.discoveredTextStream.push(`[SJS-Hint] No video key, but raw text matches Tag: ${matchedTag}`);
              }
            } else if (SETTINGS.debugMode) {
              const topKeys = Object.keys(payload).slice(0, 5).join(', ');
              STATS.discoveredTextStream.push(`[SJS-Fail] Parsed ${contentLen}b script but no video keys or Meta Tags. Keys: ${topKeys}`);
            }
            STATS.lastMetaContext = nearbyText; // v0.9.7: Restore HUD priority for nearby text
          }
        } catch (e) {
          console.error('[FR-NCF] Failed to parse primary metadata payload:', e);
        }
      }
    }
    return null;
  };

  /**
   * v0.9.3: Ongoing SJS Payload Scanner.
   * Catches metadata in script tags added via mutations during scrolling/hydration.
   * Uses WeakSet to prevent redundant parsing of 100KB+ payloads.
   */
  const scanSJSPayloads = () => {
    const scripts = document.querySelectorAll('script[type="application/json"][data-sjs]');
    const MIN_LEN = 50000; // v0.9.6: Focus on primary hydration chunks

    scripts.forEach(script => {
      if (processedScripts.has(script)) return;
      processedScripts.add(script);

      const contentLen = parseInt(script.getAttribute('data-content-len') || '0');
      const scriptId = script.id || 'no-id';

      // v0.9.7: Restore visibility for all seen chunks in debug mode
      if (SETTINGS.debugMode && contentLen > 1000) {
          STATS.discoveredTextStream.push(`[SJS-See] Chunk ID:${scriptId} Size:${contentLen}b`);
      }

      if (contentLen < MIN_LEN) {
          if (SETTINGS.debugMode && contentLen > 1000) STATS.discoveredTextStream.push(`[SJS-Skip] Chunk ${scriptId} too small (${contentLen}b)`);
          return;
      }

      const rawContent = script.textContent;
      const isInteresting = rawContent.includes('ScheduledServerJS') || 
                            rawContent.includes('RelayPrefetchedStreamCache') ||
                            rawContent.includes('short_form_video_context') || 
                            rawContent.includes('"User"') ||
                            rawContent.includes('results');

      if (isInteresting) {
        STATS.scannedScriptsCount++;
        if (SETTINGS.debugMode) STATS.discoveredTextStream.push(`[SJS-Scan] Processing high-interest chunk (${contentLen}b)...`);
        if (SETTINGS.debugMode) console.log(`[FR-NCF] SJS Scan started for ${contentLen}b chunk.`);

        try {
          const payload = JSON.parse(rawContent);
          processDataNode(payload);
          if (SETTINGS.debugMode) console.log(`[FR-NCF] SJS Mutation caught: ${contentLen} bytes`);
        } catch (e) {}
      }
    });
  };

  /**
   * v0.9.1: Bridge the "Initial Blindness" gap.
   * Runs on script start to identify the first reel delivered via SSR.
   */
  const bridgeInitialIdentity = () => {
    let attempts = 0;
    const maxAttempts = 15;

    if (SETTINGS.debugMode) console.log('[FR-NCF] Identity Bridge: Starting polling sequence...');

    const poll = setInterval(() => {
      attempts++;
      const initialData = extractInitialReelPayload();
      
      if (initialData || attempts >= maxAttempts) {
        clearInterval(poll);
        if (initialData) {
          const videoId = initialData.video_id || initialData.id;
          const creator = initialData.owner?.name || initialData.actors?.[0]?.name;
          if (videoId && creator) {
            console.log(`[FR-NCF] Identity Bridge: Found initial reel ${videoId} by ${creator}`);
            updateReelRegistry(videoId, creator);
            STATS.currentReelId = videoId;
            debouncedUpdateUI();
          }
        } else if (SETTINGS.debugMode) {
          console.warn('[FR-NCF] Identity Bridge: Timed out without finding SSR data.');
        }
      }
    }, 1000);
  };
  // Execute the bridge immediately to catch the SSR data
  bridgeInitialIdentity();

  /**
   * Deeply scans an object for Reel/Video nodes and filters them.
   */
  const processDataNode = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;

    // v0.9.3: Identify if we are in the initial bootstrap phase to associate ID-less metadata with first reel
    const isBootstrap = STATS.statNum === 0 || (Date.now() - STATS.sessionStartTime < 5000);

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
      obj.__typename === 'User' ||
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
      // v1.0.0: Unify metadata extraction to prevent ReferenceErrors
      const extracted = extractMetadataFromObject(obj);
      const videoId = obj.video_id || obj.id || obj.video_id_for_unit || null;
      
      const creatorName = (
        extracted.creator || obj.owner?.name || obj.name ||
        obj.actors?.[0]?.name || obj.author?.name || 
        obj.owner?.display_name || obj.user?.name || ''
      ).trim();
      
      // v1.0.0 Fix: Resolved ReferenceError (meta -> extracted)
      const aiFlag = obj.ai_generated_detected_info?.was_detected_as_ai_generated ? '[AI-generated]' : '';
      const aiSelfFlag = obj.ai_generated_self_disclosure_renderer ? '[Self-Disclosed AI]' : '';
      const gamingFlag = obj.is_gaming_video ? '[Gaming]' : '';
      const tagString = (extracted.tags || []).map(t => `#${t}`).join(' ');

      const combinedMeta = `${extracted.caption || obj.message?.text || ''} ${tagString} ${aiFlag} ${aiSelfFlag} ${gamingFlag}`.trim();

      // v0.9.1: Auto-log deep metadata to the Console [TEXT] mode for discovery when Debug is ON
      if (SETTINGS.debugMode && videoId) {
        const deepLog = `[DeepMeta] ID: ${videoId} | Creator: ${creatorName || 'Unknown'} | Tags: ${combinedMeta}`;
        if (!STATS.discoveredTextStream.some(s => s.includes(videoId.slice(-6)))) {
           STATS.discoveredTextStream.push(deepLog);
           if (STATS.discoveredTextStream.length > 100) STATS.discoveredTextStream.shift();
        }
      }

      if (videoId) {
        if (creatorName && creatorName !== 'Unknown') CREATOR_DATA_MAP.set(videoId, creatorName);
        if (combinedMeta) METADATA_MAP.set(videoId, combinedMeta);
        
        // Maintain map sizes to prevent memory bloat
        if (CREATOR_DATA_MAP.size > 200) CREATOR_DATA_MAP.delete(CREATOR_DATA_MAP.keys().next().value);
        if (METADATA_MAP.size > 200) METADATA_MAP.delete(METADATA_MAP.keys().next().value);
        
        // v0.9.3: Proactively update registry and UI if this data belongs to the current reel
        if (videoId === STATS.currentReelId) {
           if (creatorName && creatorName !== 'Unknown') updateReelRegistry(videoId, creatorName);
           if (combinedMeta) {
             const entry = SESSION_REEL_REGISTRY.get(videoId);
             if (entry) entry.meta = combinedMeta;
             STATS.lastMetaContext = combinedMeta;
           }
        }
      } else if (isBootstrap && (creatorName || combinedMeta)) {
        // v0.9.3: Associate bootstrap metadata with current identity if no explicit ID is present
        if (creatorName && creatorName !== 'Unknown') {
          if (STATS.currentReelId) updateReelRegistry(STATS.currentReelId, creatorName);
          STATS.activeCreatorName = creatorName;
        }
        if (combinedMeta && !STATS.lastMetaContext) STATS.lastMetaContext = combinedMeta;
      }

      if (ALLOWED_CREATORS.has(creatorName)) return obj;

      // Check if creator is in a blocked genre
      const isInBlockedGenre = Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(creatorName));

      // Check against blocklists (v0.5.9: including metadata pattern matching at network level)
      const matchedTag = combinedMeta ? getMatchedMetaTag(combinedMeta) : null;
      const shouldBlock = BLOCKED_CREATORS.has(creatorName) || isInBlockedGenre || !!matchedTag;

      if (shouldBlock) {
        if (videoId && !BANNED_VIDEO_IDS.has(videoId)) {
          BANNED_VIDEO_IDS.add(videoId);
          if (!SETTINGS.hideCounts) {
            STATS.blocked++;
            saveStats();
          }
          
          STATS.lastBlockedCreator = creatorName || 'Unknown';
          const reason = matchedTag ? `Meta:${matchedTag}` : (isInBlockedGenre ? 'Genre' : 'Creator');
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
   * Phase 1: High-Speed Identity Sync (v0.8.6)
   * Runs every frame to ensure HUD and Logs track movement instantly.
   */
  const syncReelIdentity = () => {
    const activeReel = getActiveReel();
    const reelId = getReelId(activeReel);

    // URL and Physical ID Check
    const urlId = win.location.href.match(/\/reels\/(\d+)/)?.[1];
    const physicalId = (reelId && reelId !== 'searching') ? reelId : null;
    
    // v0.8.4 FIX: Prioritize physical presence (reelId) then URL to solve identity blindness
    let effectiveId = physicalId || urlId || (activeReel ? (reelId || 'searching') : 'none');
    
    // v0.9.3: Explicitly track ID changes to manage context cleanup
    let idChanged = effectiveId !== STATS.currentReelId;

    // v0.8.12: Predictive Navigation (Session Sequence Map)
    // If we are blind but scrolling BACK, look up the registry for the previous session number
    if (effectiveId === 'searching' && isScrollingUp && STATS.previousReelId) {
        const prevEntry = SESSION_REEL_REGISTRY.get(STATS.previousReelId);
        if (prevEntry?.statNum) {
            const targetNum = prevEntry.statNum - 1;
            for (const [id, entry] of SESSION_REEL_REGISTRY.entries()) {
                if (entry.statNum === targetNum) {
                    effectiveId = id;
                    idChanged = effectiveId !== STATS.currentReelId;
                    console.log(`[FR-NCF] Predictive Identity: Determined ID ${id} via Sequence Map (#${targetNum})`);
                    break;
                }
            }
        }
    }
    
    // v0.9.3: Clear active metadata context immediately when entering a 'searching' state to prevent bleeding
    // v0.9.4: Only clear if we are genuinely in flux (not stationary on a known blocked container)
    const isStationaryOnBlocked = !isScrollingUp && activeReel?.hasAttribute('data-ncf-blocked');
    if (effectiveId === 'searching' && !isScrollingUp && !isStationaryOnBlocked && STATS.lastMetaContext) {
        STATS.lastMetaContext = null;
        STATS.activeCreatorName = null;
        debouncedUpdateUI();
    }

    if (effectiveId !== 'none' && idChanged) {
      // v0.8.9: Immediate Cache Invalidation on transition to prevent stale data "blindness"
      const departingId = STATS.currentReelId;
      STATS.previousReelId = departingId;

      // 1. STATE SWAP
      STATS.currentReelId = effectiveId;
      
      // v0.9.7: Proactively trigger scans on reel change to identify new creators immediately
      scanSJSPayloads();
      
      // v1.0.0: Force fresh lookup and clear cache on ID change
      STATS.lastMetaContext = null; 
      cachedMetaContext = null; 
      cachedMetaContextId = effectiveId; 
      cachedCreator = null;
      
      // v0.8.12: Proactive Container Stamping
      // Stamp the container IMMEDIATELY so it survives any future killVideos calls
      if (activeReel && effectiveId && /^\d+$/.test(effectiveId)) { activeReel.setAttribute('data-ncf-id', effectiveId); activeReel.setAttribute('data-video-id', effectiveId); }
      
      // v0.8.4: Robust Identity Resolution to prevent misattribution during fast transitions
      const registryEntry = SESSION_REEL_REGISTRY.get(effectiveId);
      
      // v0.9.5: Refined Identity Resolution - Strict registry lookup
      if (registryEntry) {
          if (!STATS.lastMetaContext) STATS.lastMetaContext = registryEntry.meta || METADATA_MAP.get(effectiveId) || null;
          if (registryEntry.name && !['Unknown', 'Searching...'].includes(registryEntry.name)) {
              STATS.activeCreatorName = registryEntry.name;
          } else {
              STATS.activeCreatorName = null;
          }
      } else {
          STATS.activeCreatorName = null;
      }

      // v0.9.5: Prioritize synced identity or network data over generic search strings
      let currentName = STATS.activeCreatorName || 
                        (CREATOR_DATA_MAP.get(effectiveId) || (urlId ? CREATOR_DATA_MAP.get(urlId) : null) || 'Searching...');
      
      // Only trust the DOM for the name if the physical card ID matches our effective identity
      // v0.9.5: Verify container identity matches before accepting a DOM-scraped name
      if (['Searching...', 'Unknown'].includes(currentName) && activeReel && getReelId(activeReel) === effectiveId) {
          currentName = getReelAuthor(activeReel) || 'Searching...';
      }

      // v1.0.0: Register every identity transition immediately, name or no name.
      updateReelRegistry(effectiveId, currentName);

      // 2. LOGGING: Sequence-Based Direction Detection
      const oldEntry = departingId ? SESSION_REEL_REGISTRY.get(departingId) : null;
      const newEntry = effectiveId ? SESSION_REEL_REGISTRY.get(effectiveId) : null;
      
      let direction = '[NEXT]';
      if (oldEntry?.statNum && newEntry?.statNum) {
          // Compare session numbers to determine direction regardless of scroll event timing
          if (newEntry.statNum < oldEntry.statNum) direction = '[BACK]';
      } else if (isScrollingUp) {
          direction = '[BACK]';
      }

      logReelState(effectiveId, currentName, direction);
      
      // Update global stats
      if (!SETTINGS.hideCounts) {
        STATS.total++;
        saveStats();
      }
      
      updateUI();
    } else if (effectiveId !== 'none' && !idChanged) {
      // v1.0.0: Identity Heartbeat - If name was "Searching..." but is now known, update the log immediately
      const currentName = STATS.activeCreatorName || getCachedCreator();
      const lastLog = STATS.reelIdLogs[STATS.reelIdLogs.length - 1];
      
      if (lastLog && lastLog.includes(`ID: ${effectiveId}`) && 
         (lastLog.includes('Searching...') || lastLog.includes('Unknown')) && 
         currentName && !['Searching...', 'Unknown'].includes(currentName)) {
          logReelState(effectiveId, currentName); // Call without direction to trigger heartbeat update
      }
    }
  };

  /**
   * v0.9.6: Extract human-readable metadata from SJS payloads.
   */
  const extractMetadataFromObject = (obj) => {
    const result = { creator: null, caption: null, tags: [], videoId: null };
    try {
      // v0.9.7: Direct check for video container attributes
      const isVideoObj = obj.video_id || obj.__typename === 'Video' || (obj.id && (obj.owner || obj.author));
      const video = isVideoObj ? obj : (findValDeep(obj, 'video') || findValDeep(obj, 'node'));
      if (video) {
        result.videoId = video.video_id || video.id || video.post_id || video.video_id_for_unit || null;
        result.creator = video.owner?.name || video.creation_story?.actors?.[0]?.name || video.author?.name || video.name || video.owner?.display_name || null;
      }
      
      const message = findValDeep(obj, 'message', (v) => v && typeof v.text === 'string');
      if (message) {
        result.caption = message.text || null;
        if (Array.isArray(message.ranges)) {
          result.tags = message.ranges
            .filter(r => r.entity?.__typename === 'Hashtag')
            .map(r => r.entity.name)
            .filter(Boolean);
        }
      }
    } catch (e) {
      if (SETTINGS.debugMode) console.error('[FR-NCF] Metadata extraction error:', e);
    }
    return result;
  };

  /**
   * Phase 2: Throttled Skip Enforcement (v0.8.6)
   */
  const enforceBlocking = () => {
    const activeReel = getActiveReel();
    const reelId = getReelId(activeReel);
    const media = activeReel?.querySelector('video, audio');
    const urlId = win.location.href.match(/\/reels\/(\d+)/)?.[1];
    const effectiveId = (reelId && reelId !== 'searching') ? reelId : (urlId || STATS.currentReelId);

    // v0.8.9 Guard: Prevent "Stuck Genre" blindness.
    // If the physical ID doesn't match the synchronized ID, wait for sync to settle.
    if (!effectiveId || (effectiveId !== STATS.currentReelId && effectiveId !== 'searching')) return;

    if (activeReel && effectiveId) {
      // Force immediate cache invalidation and reset for new card
      cachedCreator = null; 
      STATS.authorRetryCount = 0;
      checkAndSaveAnalyticsReport();

      if (media && media.src && media.src !== STATS.currentVideoSrc) {
          STATS.currentVideoSrc = media.src;
          updateUI();
      }
    }

    // v0.9.5: Use synced identity for skip enforcement to avoid "bleeding" names from old/recycled containers
    const currentCreator = STATS.isSkipping ? null : (STATS.activeCreatorName || getCachedCreator());
    
    // Record current creator in registry for persistent identity
    const registryEntry = effectiveId ? SESSION_REEL_REGISTRY.get(effectiveId) : null;

    // --- PHASE 3: SKIP ENFORCEMENT (Gated) ---
    // CRITICAL GATE: Don't enforce skip while user is scrolling
    if (!ScrollStateManager.canEvaluateSkip()) {
      return;
    }

    if (win.location.href.includes('reel') && currentCreator) {
      const matchedGenre = (registryEntry?.blockReason && registryEntry.blockReason !== 'Genre') ? registryEntry.blockReason : Object.keys(GENRE_DATA).find(gName => 
        GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(currentCreator)
      );
      const isBlockedDirectly = BLOCKED_CREATORS.has(currentCreator);
      const isBannedId = BANNED_VIDEO_IDS.has(reelId);
      const shouldBlock = isBannedId || isBlockedDirectly || !!matchedGenre;
      
      if (!shouldBlock) return;

      // Update registry with block status
      const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : (matchedGenre || 'Genre'));
      if (reelId) updateReelRegistry(reelId, currentCreator, true, reason);

      // --- PHASE 1: BLOCKING ENFORCEMENT ---
      
      if (isScrollingUp) {
        if (activeReel) {
          showBlockedPlaceholder(activeReel, reason, currentCreator, true);
        }
        return;
      }

      // FIRST ENCOUNTER
      if (activeReel) {
        showBlockedPlaceholder(activeReel, reason, currentCreator, false);
      }

      // --- PHASE 2: NAVIGATION ---
      if (STATS.isSkipping || !ScrollStateManager.canEvaluateSkip()) return;

      if (reelId && (SESSION_HANDLED_IDS.has(reelId) || isRecentlySkipped(reelId))) return;

      // Prevent "Unknown" blocks in DOM fallback
      if (shouldBlock && (currentCreator || isBannedId)) {
        console.log(`[FR-NCF] checkAndEnforceSkip: Authoritative skip [${reason}]`);
        addToLog(currentCreator || 'Unknown', reason, 'dom');
        logReelState(effectiveId, currentCreator, null, 'AUTOSKIP'); // v0.8.11 Fix: Use effectiveId to ensure logging on blocked reels
        
        if (!SETTINGS.hideCounts) {
          STATS.blocked++;
          saveStats();
        }
        if (reelId) SESSION_HANDLED_IDS.add(reelId);
        
        addToRecentSkips(reelId);
        skipToNextReel(media, false, reelId);
      }
    } else if (win.location.href.includes('reel') && !currentCreator && media) {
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

    enforceBlocking();
    debouncedUpdateUI();

    // Throttle callbacks to max 4 per second
    setTimeout(() => { mutationThrottle = false; }, 250);
  });

  // --- Additional MutationObserver for lazy loading detection ---
  // Observe childList changes to catch dynamically inserted content
  let lazyLoadThrottle = false;
  const lazyLoadObserver = new MutationObserver(() => {
    if (lazyLoadThrottle) return;
    lazyLoadThrottle = true;

    // Check for newly inserted reel elements and trigger immediate update
    enforceBlocking();
    // Priority update for lazy-loaded content
    updateUI();

    // Throttle to prevent excessive updates
    setTimeout(() => { lazyLoadThrottle = false; }, 50);
  });

  // Wait for DOM to be ready, then attach observers to main feed only
  const attachObservers = () => {
    const main = document.querySelector('div[role="main"]');
    if (main) {
      // Main MutationObserver for attribute changes (less frequent)
      domObserver.observe(main, {
        subtree: true,
        childList: false, // Don't monitor structure changes (too noisy)
        attributes: true,
        attributeFilter: ['aria-label', 'alt'] // Only watch relevant attributes
      });

      // Additional MutationObserver for lazy loading detection (childList changes)
      lazyLoadObserver.observe(main, {
        childList: true, // Monitor for inserted/removed nodes
        subtree: true
      });
    } else {
      setTimeout(attachObservers, 1000);
    }
  };
  attachObservers();

  // --- Performance Optimization: Use RequestAnimationFrame instead of setInterval ---
  let lastCheckTime = 0;
  let lastMetadataScan = 0;
  
  const performCheck = () => {
    const now = Date.now();

    // Periodically update metadata context outside of the UI loop
    if (now - lastMetadataScan > 1000 && !STATS.isSkipping) {
      const activeReel = getActiveReel();
      if (activeReel) {
        STATS.lastMetaContext = findReelMetaContext(activeReel);
      }
      lastMetadataScan = now;
    }

    // v0.8.6/0.8.7: High-Speed Identity Sync runs every frame.
    // CRITICAL: Must run BEFORE enforceBlocking to ensure arrival is logged before potential skip.
    syncReelIdentity();

    // Run identity sync and skip enforcement every 250ms for high responsiveness
    if (now - lastCheckTime > 250) {
      hookConsole(); 
      hookFbt();
      scanSJSPayloads(); // NEW: Process metadata from script tag mutations
      enforceBlocking(); // Throttled skip logic
      lastCheckTime = now;
    }

    requestAnimationFrame(performCheck);
  };
  requestAnimationFrame(performCheck);

  console.log('[FR-NCF] Initialized.');
})();