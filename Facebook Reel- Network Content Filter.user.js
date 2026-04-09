// ==UserScript==
// @name        Facebook Reel: Network Content Filter
// @namespace   UserScript
// @match       https://www.facebook.com/*
// @version     1.1.5
// @license     MIT
// @author      Michael Nolan & Gemini & Claude
// @description Filter Facebook Reels at the network level by intercepting GraphQL responses before they render.
// @run-at      document-start
// @grant       GM_getValue
// @grant       GM_setValue
// @grant       unsafeWindow
// @grant       GM_addStyle
// ==/UserScript==

/*
  Mission Statement: This script is to help people fight against doomscrolling misinformation, distraction,
  inappropriate content or whatever variation is what the user deems helpful to take back their time. 
  Metadata analysis can help fight algorithms forced on users when leveraged to generate good software.
  Code is the architecture of our digital experience; let us build it with intentionality and respect for the human mind.
*/

(() => {
  'use strict';

  const UI_STYLES = `.fr-ncf-hud{position:fixed;background:rgba(15,15,15,.95);color:#0f4;padding:10px 15px;border-radius:6px;font:11px monospace;border:1px solid #0f4;box-shadow:0 0 15px rgba(0,255,65,.3);overflow-y:auto;z-index:2147483647;pointer-events:auto}#fr-ncf-overlay{bottom:100px;left:20px;opacity:.6;max-height:calc(100vh - 150px)}#fr-ncf-overlay.minimized{bottom:20px;width:180px;max-height:none;overflow-y:hidden}#fr-secondary-hud{position:fixed;bottom:100px;width:200px;z-index:2147483646;background:rgba(15,15,15,.95);color:#0f4;padding:10px;border-radius:6px;font:11px monospace;border:1px solid #2196F3;box-shadow:0 0 15px rgba(33,150,243,.3);max-height:calc(100vh - 150px);overflow-y:auto}#fr-console-hud{position:fixed;z-index:2147483645;background:rgba(10,10,10,.97);color:#0f4;padding:10px;border-radius:6px;font:10px monospace;border:1px solid #0f4;box-shadow:0 0 20px rgba(0,255,65,.3);display:flex;flex-direction:column;overflow:hidden;word-wrap:break-word;white-space:pre-wrap;opacity:.97}.fr-btn-main{background:#222;color:#0f4;border:1px solid #0f4;cursor:pointer;margin:2px;padding:2px 5px;font-size:10px}.fr-btn-danger{background:#222;color:#ff4141;border:1px solid #ff4141;cursor:pointer;margin:2px;padding:2px 5px;font-size:10px}.fr-btn-mini{background:#111;color:#0f4;border:1px solid #444;cursor:pointer;padding:0 4px;font-size:10px;line-height:1.2;height:18px}.fr-genre-tag,.fr-genre-toggle{cursor:pointer;border:2px solid;font-weight:700;background:#111;color:#0f4;margin:2px;padding:2px 4px;font-size:9px}.fr-genre-dense .fr-genre-tag,.fr-genre-dense .fr-genre-toggle{margin:0;padding:1px 4px;font-size:14px}.fr-genre-tag.managing{color:#ff0;border-color:#ff0;box-shadow:0 0 10px rgba(255,255,0,.4)}.fr-genre-tag.match{color:#2196F3;border-color:#2196F3}.fr-genre-tag.blocked{color:#ff4141;border-color:#ff4141}.fr-genre-tag.match.blocked{color:#ff4141;border-color:#2196F3;box-shadow:0 0 15px rgba(33,150,243,.8)}.fr-genre-toggle.blocked{background:#000;color:#ff4141;border-color:#ff4141}.fr-ncf-placeholder{position:absolute;top:0;left:0;width:100%;height:100%;background:#0a0a0a;color:#e4e6eb;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:100;font-family:Segoe UI,Helvetica,Arial,sans-serif;text-align:center;padding:30px;box-sizing:border-box;border:1px solid #333}.fr-ncf-placeholder .shield{font-size:64px;margin-bottom:20px;filter:drop-shadow(0 0 10px rgba(255,65,65,.3))}.fr-ncf-placeholder .title{font-size:24px;font-weight:800;color:#ff4141;margin-bottom:15px;letter-spacing:.5px}.fr-ncf-placeholder .meta-row{font-size:14px;color:#b0b3b8;margin-bottom:8px}.fr-ncf-placeholder .meta-row strong{color:#e4e6eb}.fr-ncf-placeholder .desc-box{font-size:13px;line-height:1.5;color:#8a8d91;max-width:320px;background:rgba(255,255,255,.05);padding:15px;border-radius:8px}.fr-ncf-placeholder .footer-note{margin-top:15px;font-size:11px;color:#8a8d91}.fr-ncf-unblock-temp{background:#1877f2;border:none;color:#fff;padding:8px 20px;border-radius:6px;cursor:pointer;font-weight:700;margin:5px}.fr-ncf-untag-genre{background:#444;border:1px solid #666;color:#eee;padding:8px 20px;border-radius:6px;cursor:pointer;font-weight:700;margin:5px;white-space:nowrap}.fr-ncf-scrollback-indicator{position:absolute;top:10px;right:10px;background:#ff7a00;color:#fff;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700}@keyframes fr-ncf-flash-red-blue{0%,33%,66%,100%{color:#2196F3;border-color:#2196F3;box-shadow:0 0 20px rgba(33,150,243,.9)}16%,50%,83%{color:#ff4141;border-color:#ff4141;box-shadow:0 0 20px rgba(255,65,65,.9)}}.fr-ncf-flash-blocked{animation:fr-ncf-flash-red-blue 1.5s ease-in-out forwards!important}#fr-ctx-menu{position:fixed;background:#111;border:1px solid #0f4;z-index:2147483647;display:flex;flex-direction:column;padding:2px;box-shadow:5px 5px 15px rgba(0,0,0,.5)}.fr-ctx-item{background:none;border:none;color:#0f4;text-align:left;padding:6px 12px;cursor:pointer;font:11px monospace}.fr-ctx-item:hover{background:#222}#fr-console-scroll{font-size:9px;flex:1;overflow-y:auto;scroll-behavior:auto;border:1px solid #002200;background:rgba(0,5,0,.5)}.fr-log-text-entry{margin:3px 0;padding:3px;background:#002200;border-left:2px solid #00cc00;padding-left:4px}.fr-log-id-entry{margin:2px 0;border-bottom:1px solid #003300;padding-bottom:2px;color:#f0f}.fr-log-debug-entry{margin:2px 0;border-bottom:1px solid #003300;padding-bottom:2px}.fr-stats-container{cursor:context-menu;border-bottom:1px solid #222;margin-bottom:4px;padding-bottom:2px}.fr-log-container{margin-top:8px;border-top:1px solid #333;padding-top:5px;height:85px;overflow:hidden;box-sizing:border-box}.fr-log-entry{font-size:9px;color:#ff0;height:12px;line-height:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fr-secondary-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2196F3;padding-bottom:4px}.fr-secondary-header.meta{border-bottom-color:#ff0}.fr-secondary-item{display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;border-bottom:1px solid #222;padding:2px 0}.fr-secondary-item span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}.fr-console-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:2px solid #0f4;padding-bottom:4px;cursor:move;user-select:none}.fr-console-summary{color:#0f4;margin-bottom:8px;padding:4px;background:#001a00;border-left:2px solid #0f4;font-size:9px}.fr-console-summary.paused{color:#ff9800;border-left-color:#ff9800}.fr-meta-section{margin-top:8px;border-top:1px solid #333;padding-top:5px;display:flex;align-items:center;gap:8px}.fr-meta-display{color:#fff;font-size:9px;font-style:italic;line-height:1.2;white-space:pre-wrap;max-width:min(25vw,350px);overflow-wrap:break-word;margin-top:2px}.fr-option-row{display:flex;align-items:center;margin-bottom:5px;cursor:pointer}.fr-option-row input{pointer-events:none;margin-right:8px}.fr-placeholder-overlay{font-family:Segoe UI,Helvetica,Arial,sans-serif;text-align:center;color:#e4e6eb;display:flex;flex-direction:column;align-items:center}.fr-console-resize-handle{position:absolute;bottom:0;right:0;width:15px;height:15px;cursor:se-resize;background:linear-gradient(135deg,transparent 50%,#0f4 50%)}`;
  // HUD Drag/Resize States
  let isDraggingConsole = false, dragStartXConsole, dragStartYConsole, initialLeftConsole, initialTopConsole;
  let isResizingConsole = false, resizeStartWidthConsole, resizeStartHeightConsole, resizeStartXConsole, resizeStartYConsole;


  // Inject Styles
  if (typeof GM_addStyle !== 'undefined') {
      GM_addStyle(UI_STYLES);
  } else {
      const style = document.createElement('style');
      style.textContent = UI_STYLES;
      (document.head || document.documentElement).appendChild(style);
  }

  const win = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;

  // Helper for consistent logging and token saving
  const log = (...msg) => console.log('[FR-NCF]', ...msg);

  /**
   * Centralized Token-Shaving Logger
   * Reduces function body size while maintaining detailed debug output.
   */
  const L = (key, ...args) => {
    const templates = {
      reg_net: "[FR-NCF] Registry: Net Match",
      reg_dom: "[FR-NCF] Registry: DOM Match",
      reg_add: "[FR-NCF] Registry: Added",
      reg_del: "[FR-NCF] Registry: Purged Oldest"
    };
    if (SETTINGS.debugMode) console.log(`${templates[key] || key}:`, ...args);
  };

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
  const META_TEXT_TAGS = loadSet('fr_ncf_meta_tags', ['May be', 'Image may contain', 'Video of', 'Reel showing', 'Image contains']);

  /**
   * Helper to check if a text contains ANY of our Metadata Tags.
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
  
  // --- SESSION REEL REGISTRY (v0.6.0) ---
  // Volatile session list of the last 200 reels seen. 
  // Ensures blocked reels retain their identity on scroll-back.
  const SESSION_REEL_REGISTRY = new Map(); // id -> { name, isBlocked, timestamp }
  const MAX_REGISTRY_SIZE = 500; // v1.1.4: Expanded to track more reels before purging

  // Optimized Registry Management (v1.1.4 Token-Shaving Edition)
   /*
   * ARCHITECTURAL RULE: Do NOT remove L() logging calls. 
   * They are required for HUD Activity Log synchronization.
   * Optimize logic only; maintain all L() hooks.
   */
  const updateReelRegistry = (id, name, isBlocked = false) => {
    if (!id || id === 'searching' || id === 'none') return;

    let resolved = CREATOR_DATA_MAP.get(id) || name;
    if (CREATOR_DATA_MAP.has(id)) L('reg_net', id, resolved);

    if (!resolved || resolved === 'Unknown') {
      const active = getActiveReel();
      if (active) {
        resolved = getReelAuthor(active);
        L('reg_dom', id, resolved);
      }
    }

    const entry = SESSION_REEL_REGISTRY.get(id);
    const isValid = resolved && !['Unknown', 'Searching...', 'none'].includes(resolved);

    if (entry) {
      if (isValid) entry.name = resolved;
      if (isBlocked) entry.isBlocked = true;
      entry.timestamp = Date.now();
    } else {
      if (SESSION_REEL_REGISTRY.size >= MAX_REGISTRY_SIZE) {
        const oldest = SESSION_REEL_REGISTRY.keys().next().value;
        SESSION_REEL_REGISTRY.delete(oldest);
        L('reg_del', oldest);
      }
      SESSION_REEL_REGISTRY.set(id, { name: resolved || 'Unknown', isBlocked, timestamp: Date.now(), statNum: null });
      L('reg_add', id, resolved);
    }
  };

  // Enhanced logging function with registry association
  const logReelState = (reelId, creatorName = 'Unknown', direction = '', status = '') => {
      if (!reelId || reelId === 'searching' || reelId === 'none') return;

      // Ensure registry entry exists before logging
      if (!SESSION_REEL_REGISTRY.has(reelId)) updateReelRegistry(reelId, creatorName);
      
      const entry = SESSION_REEL_REGISTRY.get(reelId);
      // v1.1.4: Registry-First Name Resolution. Favor known names over transient searching states.
      const currentName = (creatorName && !['Searching...', 'Unknown', 'none'].includes(creatorName)) 
          ? creatorName 
          : (entry.name || 'Unknown');

      // 1. Assign or retrieve persistent session number for this specific Reel
      if (!entry.statNum) {
          STATS.statNum++;
          entry.statNum = STATS.statNum;
      }
      const assignedNum = entry.statNum;

      // 2. Prevent Spam: Check the very last log entry
      const lastLog = STATS.reelIdLogs[STATS.reelIdLogs.length - 1];
      const isSameReelAsLastLog = lastLog && lastLog.includes(`ID: ${reelId}`);
      
      // v0.8.4 Update: Handle status flags (like AUTOSKIP) for the current log entry
      if (status === 'AUTOSKIP' && isSameReelAsLastLog) {
          let updatedLog = lastLog;
          if (!updatedLog.includes('[AUTOSKIP]')) {
              if (!updatedLog.includes('[BLOCKED]')) {
                  const insertPos = updatedLog.indexOf('] ') + 2;
                  updatedLog = updatedLog.slice(0, insertPos) + '[BLOCKED] [AUTOSKIP] ' + updatedLog.slice(insertPos);
              } else {
                  updatedLog = updatedLog.replace('[BLOCKED]', '[BLOCKED] [AUTOSKIP]');
              }
              STATS.reelIdLogs[STATS.reelIdLogs.length - 1] = updatedLog;
              log(`Log Updated: ${STATS.reelIdLogs[STATS.reelIdLogs.length - 1]}`);
              updateUI();
          }
          return;
      }

      // If this is a heartbeat/identity update and we're already logging this reel, just update the name
      if (!direction && !status && isSameReelAsLastLog) {
          if (currentName !== 'Unknown' && (lastLog.includes('Unknown') || lastLog.includes('Searching...'))) {
              STATS.reelIdLogs[STATS.reelIdLogs.length - 1] = `[#${assignedNum}] ID: ${reelId} | [BY] ${currentName}`;
              updateUI();
          }
          return;
      }

      // 3. Navigation Logging: Only log if direction is provided AND it's different from the last event
      if (direction || status) {
          if (isSameReelAsLastLog && lastLog.includes(direction)) return;

          const dirTag = direction ? `${direction} ` : '';
          
          // v0.8.4 Fix: More inclusive block detection for logging
          const isInBlockedGenre = entry.name && Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(entry.name));
          const isBlocked = BANNED_VIDEO_IDS.has(reelId) || 
                            entry.isBlocked || 
                            (SESSION_WHITELISTED_IDS.has(reelId) === false && (BLOCKED_CREATORS.has(entry.name) || isInBlockedGenre));
          
          let statusTag = isBlocked ? '[BLOCKED] ' : '';
          if (status === 'AUTOSKIP') statusTag = '[BLOCKED] [AUTOSKIP] ';
          
          const logEntry = `[#${assignedNum}] ${dirTag}${statusTag}ID: ${reelId} | [BY] ${currentName}`;

          if (STATS.reelIdLogs.length > 200) STATS.reelIdLogs.shift();
          STATS.reelIdLogs.push(logEntry); 
          console.log(`[FR-NCF] Reel Navigation: ${logEntry}`);
          updateUI();
      }
  };

  // --- Refactored State Management ---
  const BANNED_VIDEO_IDS = new Set();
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
    log(`Added to recent skips: ${reelId}`);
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
          log('Scroll-back detected: Scroll up in progress');
        } else if (scrollDelta > 0) {
          // Scrolling down (positive delta) - normal feed navigation
          // Reset scroll-back state when user scrolls down
          isScrollingUp = false;
          ScrollStateManager.setState(2); // SCROLLING_DOWN state
          clearTimeout(scrollBackTimeout);
          log('Scroll-back cleared: User scrolled down');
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
  
  // Helper for flashing temporary messages
  const flashError = (msg) => {
    STATS.error = msg;
    updateUI();
    setTimeout(() => { STATS.error = ''; updateUI(); }, 2000);
  };

  // Persistent stats and settings
  const PERSISTENT_STATS = loadObj('fr_ncf_stats_persistent', { requests: 0, total: 0, blocked: 0 });
  const SETTINGS = loadObj('fr_ncf_settings', { 
    hideCounts: false, 
    hideCurr: false, 
    hideLast: false, 
    genreSortMode: 0, 
    genreDenseMode: false, // NEW: 0.4.2 - Debug mode for Metadata pattern discovery
    debugMode: false,
    // NEW: 0.8.17 - Meta Source Configuration
    metaSource1Enabled: true, // Structural ARIA on any element
    metaSource2Enabled: true, // Source elements & SVG titles
    metaSource3Enabled: true, // Data Attributes
    metaSource4Enabled: true, // Broad ARIA Search
    metaSource5Enabled: true  // Nearby Human Descriptions
  });

  const saveFilters = () => {
    saveSet('fr_ncf_creators', BLOCKED_CREATORS);
    saveSet('fr_ncf_meta_tags', META_TEXT_TAGS);
    saveObj('fr_ncf_genres', GENRE_DATA);
    log('Filters saved to script storage.');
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
      log(`flashGenreButton: Animation finished for "${genreName}"`);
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
          log('AnimationSequencer: Skip action queued (animation in progress)');
        } else {
          log('AnimationSequencer: Executing skip action immediately');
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
          log('AnimationSequencer: Animation complete, executing queued action');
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
          log('AnimationSequencer: Auto-timeout (animation took too long)');
          this.animationComplete();
        }, 1600);
        log('AnimationSequencer: Animation started');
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
            log('ScrollStateManager: State reset to NEUTRAL after timeout');
          }, 1200); // v0.5.4: Extended to 1200ms to allow 'smooth' scroll and snap-lock to settle
          log(`ScrollStateManager: State changed to ${newState === STATE_ENUM.SCROLLING_UP ? 'SCROLLING_UP' : 'SCROLLING_DOWN'}`);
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
    }

    if (!cachedCreator) {
      cachedCreator = getCurrentCreatorFromDOM();
      lastCachedId = currentId;
    }
    // Note: Do NOT update STATS.activeCreatorName here to avoid conflicts with transition logic
    // STATS.activeCreatorName is only updated during proper reel transitions in checkAndEnforceSkip()
    return cachedCreator;
  };

  log('Script Loading...');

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
        log('Navigation: Brute force scroll fallback');
      } 
    }
    console.log('[FR-NCF] Navigation triggered: Keystroke & Snap-Friendly Scroll');
  };

  /**
   * Injects a visual placeholder into a blocked reel container to replace the black screen.
   * Shows a clear "REEL BLOCKED" message indicating why content was filtered.
   * isScrollBack parameter indicates if user scrolled back to view this blocked reel.
   */
  const showBlockedPlaceholder = (container, reason, creator, isScrollBack = false, targetId = null) => {
    if (!container) return;
    
    // v1.1.3+: One-Shot Identity Guard. 
    // Verify the container still matches the intended target before destructive cleanup.
    const currentId = getReelId(container);
    if (targetId && currentId && currentId !== targetId) return;

    // Immediate stamp to prevent recursive calls during the same execution frame
    if (container.hasAttribute('data-ncf-blocked')) return;
    container.setAttribute('data-ncf-blocked', 'true');

    // v1.1.2: Identify the specific video player stage specifically before cleaning up
    const video = container.querySelector('video');
    // Use the video's parent as the stage if possible, otherwise fallback to the article
    const videoStage = video ? video.parentElement : container;

    // Ensure the stage is positioned so the absolute placeholder anchors correctly
    if (win.getComputedStyle(videoStage).position === 'static') {
      videoStage.style.position = 'relative';
    }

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

    // v1.1.3: Persistent Identity Stamping
    // We stamp the container with creator and reason BEFORE destruction.
    const id = STATS.currentReelId || container.id;
    if (id && /^\d+$/.test(id)) container.setAttribute('data-ncf-id', id);
    if (creator) container.setAttribute('data-ncf-creator', creator);
    if (reason) container.setAttribute('data-ncf-reason', reason);

    // v1.1.3: Improved MutationObserver fail-safe to keep media dead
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


    const existingPlaceholder = videoStage.querySelector('.fr-ncf-placeholder');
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
    
    let actionButtonsHtml = `
      <button class="fr-ncf-unblock-temp">
        Unblock Video/Audio
      </button>
    `;

    if (blockingGenreName) {
      actionButtonsHtml += `
        <button class="fr-ncf-untag-genre">
          Remove from ${blockingGenreName}
        </button>
      `;
    }

    placeholder.innerHTML = `
      <div class="shield">🛡️</div>
      <div class="title">REEL BLOCKED</div>
      <div class="meta-row">
        Filtered by: <strong>${reason}</strong>
      </div>
      <div class="meta-row" style="margin-bottom: 25px;">
        Creator: <strong>${creator || 'Unknown'}</strong>
      </div>
      <div class="desc-box">
        This content was identified as a blocked creator or genre match. 
        Video and Audio elements have been removed to preserve your focus.
      </div>
      <div style="display: flex; flex-wrap: wrap; justify-content: center; margin-top: 25px;">
        ${actionButtonsHtml}
      </div>
      <div class="footer-note">(Requires scroll away/back to reload content)</div>
    `;

    placeholder.querySelector('.fr-ncf-unblock-temp').onmousedown = (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const id = STATS.currentReelId || container.id;
      if (id) SESSION_WHITELISTED_IDS.add(id);
      placeholder.innerHTML = '<div style="color:#00ff41; font-weight:bold;">Whitelisted! Scroll away and back to view.</div>';
      setTimeout(() => placeholder.remove(), 2000);
    };

    if (blockingGenreName) {
      placeholder.querySelector('.fr-ncf-untag-genre').onmousedown = (e) => {
        if (e.button !== 0) return;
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

    videoStage.appendChild(placeholder);
  };

  // --- Performance Optimization: Metadata Context Cache ---
  let cachedMetaContext = null;
  let cachedMetaContextId = null;

  /**
   * Optimized content discovery - focuses on most likely locations first.
   * Removed expensive React fiber traversal.
   * ENHANCED: Logs discovered text for Meta pattern analysis
   */
  const findReelMetaContext = (reelNode, nodesToScan = [reelNode]) => {
    if (!reelNode) return null;
    const nodeId = reelNode.id || reelNode.dataset.videoid || reelNode.getAttribute('data-video-id') || null;
    
    // SPEC SECTION 3: State Transition Logic (Cleanup Identity Bleed)
    // Reset flags at the start of a fresh scan
    STATS.isVerified = false;
    STATS.isFollowing = false;
    STATS.alternateCreator = null;

    // Return cached result for same node
    if (nodeId && nodeId === cachedMetaContextId) {
      return { metaSummary: cachedMetaContext }; 
    }

    // v0.5.9: Start with metadata intercepted from network if available
    const networkMeta = nodeId && METADATA_MAP.get(nodeId);
    if (networkMeta) {
      cachedMetaContext = networkMeta;
      cachedMetaContextId = nodeId;
      return { metaSummary: networkMeta };
    }

    const discoveredTexts = [];
    const seenTexts = new Set(); // Prevent duplicates

    /**
     * Helper to add unique discovered text. Returns true if the text is new and valid.
     * Deduplicates nested tags by checking against seenTexts.
     */
    const addDiscovery = (source, text, isTagMatch, reelIdForLog) => {
      if (!text) return false;
      let cleanedText = text.replace(/\s+/g, ' ').trim();

      // SPEC SECTION 1: Surgical Metadata Cleaning
      const verifiedRegex = /verified account/i;
      if (verifiedRegex.test(cleanedText)) {
        STATS.isVerified = true;
        cleanedText = cleanedText.replace(verifiedRegex, '').trim();
      }

      const followingRegex = /^following\b/i; // Anchored to start to catch "Following Username"
      if (followingRegex.test(cleanedText)) {
        STATS.isFollowing = true;
        const alt = cleanedText.replace(followingRegex, '').trim();
        if (alt && alt !== cleanedText) STATS.alternateCreator = alt;
        cleanedText = alt;
      }

      if (cleanedText.length < 3) return false;
      const lowerText = cleanedText.toLowerCase();

      
      // Deduplicate nested elements (e.g., div textContent vs span textContent)
      if (seenTexts.has(cleanedText)) return false;
      if (cleanedText.match(/^(play|pause|mute|unmute|volume|seek|fullscreen|pip|settings|hd|sd|comment|share|report|save|more|follow|block|help|send|view|reels?|posts?|shared|sponsored)$/i)) return false;

      // Filter out telemetry noise (concatenated counts like 21.3K7132.8K or 4.5K234778)
      if (cleanedText.match(/^[\d.KMB]+$/i)) return false;

      seenTexts.add(cleanedText);
      discoveredTexts.push({ source, text: cleanedText, isTagMatch });

      // Unique entry per Reel to allow "React" to trigger for every new video
      const entry = `[${reelIdForLog || 'INIT'}] ${source}: ${cleanedText.substring(0, 100)}${cleanedText.length > 100 ? '...' : ''}`;
      if (!STATS.discoveredTextStream.includes(entry)) {
        STATS.discoveredTextStream.push(entry);
        if (STATS.discoveredTextStream.length > 100) STATS.discoveredTextStream.shift();
        return true;
      }
      return false;
    };

    const media = reelNode.querySelector('video, audio');

    // SOURCE 1: Structural ARIA (cast wide net on container)
    if (SETTINGS.metaSource1Enabled && nodesToScan && nodesToScan.length > 0) {
      nodesToScan.forEach(root => {
        if (root.nodeType !== Node.ELEMENT_NODE) return;
        const allAria = root.querySelectorAll('[aria-label]:not([data-ncf-scanned]), [aria-description]:not([data-ncf-scanned])');
      allAria.forEach(el => {
        if (el === media) return;
        el.setAttribute('data-ncf-scanned', 'true'); // Mark as scanned
        const label = el.getAttribute('aria-label');
        const desc = el.getAttribute('aria-description');

        [label, desc].forEach(val => {
          if (!val) return;
          const t = val.trim();

          // Filter out UI noise as requested
          if (["Shared with Public", "Previous items", "Next items", "Change Position", "Menu", "Change volume"].some(p => t.includes(p))) return;

          if (t === "Remove Like" || t === "Change Like reaction" || t === "React") {
            STATS.isLiked = true;
            return;
          }

          addDiscovery(val === label ? '[S1] aria-label' : '[S1] aria-desc', t, isMetaTagMatch(t), nodeId);
        });
      });
      });
    }

    // SOURCE 2: Source elements, SVG titles, and Image alt text
    if (SETTINGS.metaSource2Enabled) {
    const extras = reelNode.querySelectorAll('source, svg title, svg desc, img[alt]');
    extras.forEach(el => { // TODO: Add data-ncf-scanned to these elements
      const text = (el.getAttribute('alt') || el.textContent)?.trim();
      if (text) addDiscovery(`[S2] ${el.tagName.toLowerCase()}`, text, isMetaTagMatch(text));
    });
    }

    // SOURCE 3: Data Attributes (Facebook's internal markers like data-ft, data-tooltip-content)
    if (SETTINGS.metaSource3Enabled) {
    reelNode.querySelectorAll('*:not([data-ncf-scanned])').forEach(el => { // TODO: Add data-ncf-scanned to these elements
      for (const attr of el.attributes) {
        if (attr.name.startsWith('data-')) {
          const val = attr.value?.trim();
          if (val && val.length > 20 && val.length < 500 && !val.includes('{')) {
            addDiscovery('[S3] data-any', val, isMetaTagMatch(val));
          }
        }
      }
    });
    }

    // SOURCE 4: Broad Text Search (TreeWalker for dates, times, and general text)
    // Attempts to find date-related information and other human-readable text.
    if (SETTINGS.metaSource4Enabled) {
      const walker = document.createTreeWalker(
        reelNode,
        NodeFilter.SHOW_TEXT,
        null,
        false
      );

      let node;
      while ((node = walker.nextNode())) {
        const text = node.textContent?.trim();

        if (!text) continue;

        // Match relative or absolute dates
        if (
          /\b(\d+\s?(s|m|h|d|w|mo|y)\b)/i.test(text) ||   // 3d, 2h, etc.
          /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(text) ||
          /\b\d{4}\b/.test(text) // year // TODO: Add data-ncf-scanned to these elements
        ) {
          addDiscovery('[S4] date_text', text, isMetaTagMatch(text));
        }
      }
    }

    // SOURCE 5: Nearby Human Descriptions (General text from adjacent elements like captions/hashtags)
    if (SETTINGS.metaSource5Enabled) {
      const parent = reelNode.parentElement;
      if (parent) {
        // v1.1.4+: Broaden search to include elements that might contain hashtags (anchors)
        const nearby = parent.querySelectorAll('div, span, p');
        nearby.forEach(el => {
          if (el.contains(media || reelNode)) return;
          
          // Allow anchors if they are hashtags, but still block generic buttons/links
          const interactive = el.querySelectorAll('a, button');
          const hasForbiddenInteractive = Array.from(interactive).some(item => {
            const h = item.getAttribute('href') || '';
            const t = item.textContent.trim();
            // It's a "good" link if it's a hashtag link or starts with #
            return !h.includes('/hashtag/') && !t.startsWith('#');
          });
          if (hasForbiddenInteractive) return;

          const text = el.textContent?.trim();
          // v1.1.4+: Improved detection for special characters and hashtags
          // Lower length threshold (3 instead of 8) if it contains quotes or hashtags
          const minLen = /[#"']/.test(text) ? 3 : 8;
          if (text && text.length >= minLen && text.length < 300) {
            const isTag = isMetaTagMatch(text);
            addDiscovery('[S5] nearby_text', text, isTag);
          }
        });
      }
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

    // v1.1.4+: Return discovery list. Assembly is now handled by persistent set logic.
    const texts = discoveredTexts.map(d => d.text);
    const hashtags = [...new Set(texts.filter(t => t.includes('#')))].join(' ');
    const otherDescs = texts.filter(t => !t.includes('#'))
      .sort((a, b) => b.length - a.length)
      .slice(0, 3);

    const metaSummary = [hashtags, ...otherDescs].filter(s => s && s.trim()).join('\n');

    cachedMetaContext = metaSummary || null;
    activeMetadataSet: new Set(), // Persistent set of unique metadata strings for the active reel
      STATS.activeMetadataSet = new Set(); // Reset persistent metadata for new reel
    cachedMetaContextId = nodeId;
    return { metaSummary, discoveredTexts };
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
      log('evaluateSkipGate blocked by scroll state manager');
      return;
    }
    
    const reelId = STATS.currentReelId;
    if (!reelId || (STATS.isSkipping && !force)) return;

    let currentCreator = getCachedCreator();
    
    // v1.1.3: Registry Priority. If DOM returns "Searching" but registry knows the name, use it.
    const regEntry = SESSION_REEL_REGISTRY.get(reelId);
    if ((!currentCreator || currentCreator === 'Searching...') && regEntry?.name && regEntry.name !== 'Unknown') {
      currentCreator = regEntry.name;
    }

    
    // v0.5.6: Find specific genre name for better logging
    const matchedGenre = currentCreator ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(currentCreator)
    ) : null;
    
    const isBlockedDirectly = currentCreator && BLOCKED_CREATORS.has(currentCreator);
    const shouldBlock = isBannedId || isBlockedDirectly || !!matchedGenre;
    
    // Check if we have already auto-skipped this specific reel in the current session
    const isAlreadyHandled = SESSION_HANDLED_IDS.has(reelId);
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
        log(`evaluateSkipGate: New content block [${reason}] -> ${reelId}`);
        SESSION_HANDLED_IDS.add(reelId);
        
        const blockMethod = isBannedId ? 'network' : 'dom';
        addToLog(currentCreator || STATS.currentReelId, reason, blockMethod);

        if (activeReel) showBlockedPlaceholder(activeReel, reason, currentCreator);
        skipToNextReel(activeMedia, force);
        
        if (!SETTINGS.hideCounts) {
          STATS.blocked++;
          saveStats();
        }

        addToRecentSkips(reelId);
      } else {
        // Already handled or currently being skipped - just ensure visual protection
        // v1.1.3: Protection against "Progressive Damage"
        // Only call placeholder logic if it's actually missing to prevent re-triggering cleanup
        const hasPlaceholder = activeReel?.querySelector('.fr-ncf-placeholder');
        if (activeReel && !hasPlaceholder) showBlockedPlaceholder(activeReel, reason, currentCreator, isScrollingUp, reelId);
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
            log(`Observer Intersection: ${STATS.currentReelId} -> ${videoId}`);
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
              if (activeReel) {
                showBlockedPlaceholder(activeReel, reason, currentCreator, true);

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
                evaluateSkipGate(true);
              }
            }
            updateUI();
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
      log(`Skip debounced: only ${timeSinceLastSkip}ms since last skip.`);
      return;
    }

    if (STATS.isSkipping && !force) return;

    // v0.6.2: Identity Guard. If an expected ID was provided (e.g. from a delayed genre block),
    // verify we are still looking at that card before performing any UI or navigation actions.
    if (targetMedia && expectedId) {
      const container = targetMedia.closest('div[role="article"], div[data-testid="reel_container"]');
      const actualId = getReelId(container);
      if (actualId && actualId !== expectedId) {
        log(`skipToNextReel aborted: ID mismatch (${actualId} vs expected ${expectedId}).`);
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
    lastLoggedReelId: null, // Track last logged reel to prevent redundant HUD logs
    statNum: 0, // Session reel counter
    lastSkippedVideoSrc: '', // Prevent loop on same media element
    lastSkipTime: 0, // Track when we last attempted a skip
    lastMetaContext: null, // Tracks discovered metadata summary
    currentReelId: null, // Primary identity tracker for centered card (v0.6.0)
    currentVideoSrc: '', // Secondary track for media change detection
    isLiked: false, // NEW v0.8.17: Track if reel is already liked
    isVerified: false, // v1.1.4+: Track verified status
    isFollowing: false, // NEW v0.8.17: Track if creator is followed
    alternateCreator: null, // NEW v0.8.17: Fallback name from Source 3
    log: [], // Store recent block/skip events
    isOptionsOpen: false, // Toggle state for the options HUD
    isMinimized: false, // Toggle state for HUD minimization
    managingGenre: null, // Name of the genre currently being managed
    animatingGenreName: null, // Track currently animating genre button
    managingMetaTags: false, // Formerly managingPrefixes
    isConsoleOpen: false, // Toggle state for console HUD window (new v0.4.2)
    consoleLogs: [], // Store console logs for display (last 100)
    discoveredTextStream: [], // Live stream of discovered nearby/descriptive text (new v0.4.2)
    reelIdLogs: [], // NEW v0.6.4: Track ReelID transitions
    consoleMode: 'logs', // Toggle between 'logs', 'text', and 'reelid' view
    // Phase 1: Pattern Discovery (new in v0.4.2)
    patternFrequency: {}, // Track patterns: {"[TAG] Pattern": count, "[HUMAN] Pattern": count}
    sourceFrequency: {}, // Track which text sources yield content: {"source": count}
    harvestedTexts: [] // Store all discovered texts for analysis (last 200)
  };

  const addToLog = (name, reason, blockMethod = 'unknown') => {
    // v1.1.3+: Identity-Locked Deduplication
    const reelId = STATS.currentReelId;
    if (STATS.lastLoggedReelId === reelId) return;
    STATS.lastLoggedReelId = reelId;

    const entry = SESSION_REEL_REGISTRY.get(reelId);
    const statPrefix = entry?.statNum ? `[#${entry.statNum}] ` : '';

    const logMsg = `${statPrefix}BLOCKED: ${name} (${reason})`;
    STATS.log.unshift(logMsg);
    if (STATS.log.length > 5) STATS.log.pop();

    // v0.7.8: Update lastBlockedCreator globally for the HUD LAST: field
    if (name && !['Unknown', 'none', 'Searching...'].includes(name)) STATS.lastBlockedCreator = name;
    
    updateUI();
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
    
    // Testing v0.8.0: Check global identity first
    const globalId = getFBReelId();
    
    // v0.6.7: Comprehensive identity extraction (URL + Attributes)
    // 1. Try internal persistent tag (v0.8.4) then common attributes
    let id = node.getAttribute('data-ncf-id') ||
             node.getAttribute('data-video-id') || 
             node.getAttribute('data-id') || 
             node.dataset?.videoid ||
             (node.id && /^\d+$/.test(node.id) ? node.id : null);
             
    // 2. Try URL patterns in links (highly reliable for Reels)
    if (!id || !/^\d+$/.test(id)) {
      const reelLink = node.querySelector('a[href*="/reels/"]');
      if (reelLink) {
        const href = reelLink.getAttribute('href');
        const match = href.match(/\/reels\/(\d+)/);
        if (match) id = match[1];
      }
    }

    // 3. Fallback to child media attributes
    if (!id || !/^\d+$/.test(id)) {
      id = node.querySelector('video, audio')?.getAttribute('data-video-id');
    }

    if (id && !/^\d+$/.test(id)) id = null;
    return id || globalId || null;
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
    const id = getReelId(activeReel) || STATS.currentReelId;
    
    let name = getReelAuthor(activeReel);

    // PERSISTENCE: Save discovered name to registry
    if (name && id) {
      updateReelRegistry(id, name);
    } 
    
    // PERSISTENCE: Recover from registry if DOM is stripped (blocked state)
    if (!name && id && SESSION_REEL_REGISTRY.has(id)) {
      name = SESSION_REEL_REGISTRY.get(id).name;
    }

    // PERSISTENCE: Fallback to network map
    if (!name && id && CREATOR_DATA_MAP.has(id)) {
      name = CREATOR_DATA_MAP.get(id);
      updateReelRegistry(id, name);
    }
    
    // v0.8.17: Recovery via alternate metadata (Source 3 "Following [Name]")
    if (!name && STATS.alternateCreator) name = STATS.alternateCreator;

    return name;
  };

  // Create/Update the on-screen debug indicator
  const updateUI = () => {
    // v0.8.4 Fix: Prioritize Registry for CURR display to avoid blindness on blocked reels
    const entry = SESSION_REEL_REGISTRY.get(STATS.currentReelId);
    const currentCreator = STATS.isSkipping ? null : (entry?.name && entry.name !== 'Unknown' ? entry.name : getCachedCreator());

    let ui = document.getElementById('fr-ncf-overlay');

    if (!ui) {
      ui = document.createElement('div');
      ui.id = 'fr-ncf-overlay';
      ui.className = 'fr-ncf-hud';
      
      ui.onmousedown = (e) => {
        if (e.button !== 0) return;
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
        const genreTag = e.target.closest('.fr-genre-tag, .fr-genre-toggle');
        const statsArea = e.target.closest('#fr-stats-container');
        
        console.log('[FR-NCF] Context menu opened. Target:', e.target);
        console.log('[FR-NCF] Detected genreTag:', genreTag);
        console.log('[FR-NCF] Detected statsArea:', statsArea);

        if (!genreTag && !statsArea) return;
        e.preventDefault();
        
        // Remove existing menu if any
        const oldMenu = document.getElementById('fr-ctx-menu');
        if (oldMenu) oldMenu.remove();
        
        const menu = document.createElement('div');
        menu.id = 'fr-ctx-menu';
        menu.style.top = `${e.clientY}px`;
        menu.style.left = `${e.clientX}px`;
        
        const gName = genreTag?.getAttribute('data-name');

        const createItem = (text, onClick) => {
          const item = document.createElement('button');
          item.className = 'fr-ctx-item';
          item.textContent = text;
          item.onmousedown = (e) => { if (e.button === 0) { onClick(); menu.remove(); } };
          return item;
        };

        if (genreTag && gName) {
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

    // Calculate current main HUD bounds for secondary HUD placement
    const mainRect = ui.getBoundingClientRect();

    // Secondary HUD: Genre Manager, Prefix Manager, or Options
    let manager = document.getElementById('fr-secondary-hud');
    if (STATS.managingGenre || STATS.isOptionsOpen || STATS.managingMetaTags) {
      if (!manager) {
        manager = document.createElement('div');
        manager.id = 'fr-secondary-hud';
        document.body.appendChild(manager);
        
        manager.onmousedown = (e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          const target = e.target.closest('button') || 
                         e.target.closest('#fr-set-hide-counts') ||
                         e.target.closest('#fr-set-hide-curr') ||
                         e.target.closest('#fr-set-hide-last') ||
                         e.target.closest('#fr-set-debug-mode'); // Removed trailing ||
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
            // NEW: Toggle debug mode for enhanced Metadata pattern discovery logging
            SETTINGS.debugMode = !SETTINGS.debugMode;
            saveSettings();
            flashError(`Debug mode: ${SETTINGS.debugMode ? 'ON' : 'OFF'}`);
          } // Removed the redundant closing brace here
          updateUI();
        };
      }

      manager.style.left = (mainRect.right + 20) + 'px';
      
      // Fix for flashing/scrolling: Save scroll position before redraw
      const savedScrollTop = manager.scrollTop;

      if (STATS.managingGenre) {
        const creators = GENRE_DATA[STATS.managingGenre]?.creators || [];
        let listHtml = creators.map(c => `
          <div class="fr-secondary-item">
            <span>${c}</span>
            <button class="fr-manager-remove" data-name="${c}" style="background:none; border:none; color:#ff4141; cursor:pointer; font-size:10px;">[X]</button>
          </div>
        `).join('');

        manager.innerHTML = `
          <div class="fr-secondary-header">
            <strong style="color:#2196F3;">${STATS.managingGenre}</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          ${listHtml || '<div style="color:gray; font-style:italic;">No creators tagged</div>'}
        `;
      } else if (STATS.managingMetaTags) {
        const metaTagsHtml = [...META_TEXT_TAGS].map(t => `
          <div class="fr-secondary-item">
            <span style="font-size:9px; color:#fff;">${t}</span>
            <button class="fr-meta-tag-remove fr-btn-main" data-tag="${t}" style="color:#ff4141; border-color:#411;">DEL</button>
          </div>
        `).join('');

        manager.innerHTML = `
          <div class="fr-secondary-header meta">
            <strong style="color:#ffff00;">META TEXT TAGS</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          <div style="max-height: 200px; overflow-y: auto; margin-bottom: 8px;">
            ${metaTagsHtml || '<div style="color:gray; font-style:italic;">No tags defined</div>'}
          </div>
          <button id="fr-btn-add-meta-tag" class="fr-btn-main" style="width:100%;">+ Add Meta Tag</button>
        `;
      } else if (STATS.isOptionsOpen) {
        manager.innerHTML = `
          <div class="fr-secondary-header meta">
            <strong style="color:#ffff00;">OPTIONS</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          <div class="fr-option-row" id="fr-set-hide-counts">
            <input type="checkbox" ${SETTINGS.hideCounts ? 'checked' : ''}>
            <span>?hide counts</span>
          </div>
          <div class="fr-option-row" id="fr-set-hide-curr">
            <input type="checkbox" ${SETTINGS.hideCurr ? 'checked' : ''}>
            <span>?hide current</span>
          </div>
          <div class="fr-option-row" id="fr-set-hide-last" style="margin-bottom:10px;">
            <input type="checkbox" ${SETTINGS.hideLast ? 'checked' : ''}>
            <span>?hide last</span>
          </div>
          <div class="fr-option-row" id="fr-set-debug-mode">
            <input type="checkbox" ${SETTINGS.debugMode ? 'checked' : ''}>
            <span>🔍 Debug Mode</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; border-top:1px solid #333; padding-top:8px;" class="fr-btn-column">
             <button id="fr-btn-new-genre" class="fr-btn-main" style="width:100%;">+ New Genre</button>
             <button id="fr-btn-export" class="fr-btn-main" style="width:100%;">Export JSON</button>
             <button id="fr-btn-import" class="fr-btn-main" style="width:100%;">Import JSON</button>
             <button id="fr-btn-pattern-report" class="fr-btn-main" style="width:100%; background:#516; border-color:#8f6;">🧬 Patterns</button>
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
        document.body.appendChild(consoleHud);

        consoleHud.onmousedown = (e) => {
          if (e.button !== 0) return;
          const target = e.target.closest('button') || e.target.closest('.fr-option-row');
          if (target) {
            e.stopPropagation();
            if (target.id === 'fr-console-close') {
              STATS.isConsoleOpen = false;
              updateUI();
            } else if (target.id === 'fr-console-clear') {
              if (STATS.consoleMode === 'text') STATS.discoveredTextStream = [];
              else if (STATS.consoleMode === 'reelid') STATS.reelIdLogs = [];
              else STATS.consoleLogs = [];
              updateUI();
            } else if (target.id === 'fr-console-mode-toggle') {
              if (STATS.consoleMode === 'logs') STATS.consoleMode = 'text';
              else if (STATS.consoleMode === 'text') STATS.consoleMode = 'reelid';
              else STATS.consoleMode = 'logs';
              updateUI();
            }
          } else if (e.target.closest('#fr-console-header-ui')) {
            isDraggingConsole = true;
            dragStartXConsole = e.clientX;
            dragStartYConsole = e.clientY;
            const rect = consoleHud.getBoundingClientRect();
            initialLeftConsole = rect.left;
            initialTopConsole = rect.top;
            e.preventDefault();
          } else if (e.target.id === 'fr-console-resize-handle') {
            isResizingConsole = true;
            resizeStartXConsole = e.clientX;
            resizeStartYConsole = e.clientY;
            const rect = consoleHud.getBoundingClientRect();
            resizeStartWidthConsole = rect.width;
            resizeStartHeightConsole = rect.height;
            e.preventDefault();
          }
        };
      }

      if (SETTINGS.consoleHudLeft) {
        consoleHud.style.left = SETTINGS.consoleHudLeft;
        consoleHud.style.top = SETTINGS.consoleHudTop || '20px';
      } else {
        consoleHud.style.left = (mainRect.right + 20) + 'px';
        consoleHud.style.top = '20px';
      }
      consoleHud.style.width = SETTINGS.consoleHudWidth || '450px';
      consoleHud.style.height = SETTINGS.consoleHudHeight || '500px';

      // Initialize structure if not present
      if (!consoleHud.querySelector('#fr-console-scroll')) {
        consoleHud.innerHTML = `
          <div id="fr-console-header-ui" class="fr-console-header"></div>
          <div id="fr-console-summary-ui"></div>
          <div id="fr-meta-options-ctx-menu-container"></div>
          <div id="fr-console-scroll"></div>
          <div id="fr-console-resize-handle" class="fr-console-resize-handle"></div>
        `;
      }

      // Add contextmenu listener for MetaSourceOptions label
      consoleHud.oncontextmenu = (e) => {
        if (e.target.id === 'fr-meta-options-label') {
          e.preventDefault(); // Prevent default browser context menu

          // Remove existing menu if any
          const oldMenu = document.getElementById('fr-meta-options-ctx-menu');
          if (oldMenu) oldMenu.remove();

          const menu = document.createElement('div');
          menu.id = 'fr-meta-options-ctx-menu';
          menu.style.cssText = `
            position: fixed;
            background-color: #0a0a0a;
            border: 1px solid #ff4141;
            z-index: 2147483647;
            display: flex;
            flex-direction: column;
            padding: 2px;
            box-shadow: 2px 2px 5px rgba(0,0,0,0.8);
            top: ${e.clientY}px;
            left: ${e.clientX}px;
            color: #e4e6eb;
            font-family: monospace;
            font-size: 11px;
          `;

          const metaSourceLabels = [
            'Structural ARIA',
            'Source/SVG/Img Alt',
            'Data Attributes (Generic)',
            'Date/Time Text (TreeWalker)',
            'Nearby Human Descriptions'
          ];

          let menuHtml = '';
          for (let i = 1; i <= 5; i++) {
            const settingKey = `metaSource${i}Enabled`;
            const isChecked = SETTINGS[settingKey];
            menuHtml += `
              <div class="fr-option-row fr-meta-ctx-item" data-source="${i}" style="margin-bottom:4px; padding:2px 5px; cursor:pointer; display:flex; align-items:center;">
                <input type="checkbox" ${isChecked ? 'checked' : ''} style="pointer-events:none;">
                <span style="color:#0f4; margin-left:8px;">${i}. ${metaSourceLabels[i-1]}</span>
              </div>
            `;
          }
          menu.innerHTML = menuHtml;

          document.body.appendChild(menu);

          // Attach click handlers to the new menu items
          menu.querySelectorAll('.fr-meta-ctx-item').forEach(item => {
            item.onmousedown = (ev) => {
              if (ev.button !== 0) return; // Only left-click
              ev.stopPropagation();

              const sourceNum = item.getAttribute('data-source');
              const settingKey = `metaSource${sourceNum}Enabled`;
              SETTINGS[settingKey] = !SETTINGS[settingKey];
              saveSettings();
              flashError(`Meta Source ${sourceNum}: ${SETTINGS[settingKey] ? 'Enabled' : 'Disabled'}`);
              updateUI(); // Refresh UI to reflect changes (e.g., if debug mode is on)
              menu.remove(); // Close menu after selection
            };
          });

          // Close menu on click-away
          const closer = (ev) => {
            if (!menu.contains(ev.target) && ev.button === 0) { // Only left-click away
              menu.remove();
              window.removeEventListener('mousedown', closer);
            }
          };
          window.addEventListener('mousedown', closer);
        }
      };

      const scrollArea = consoleHud.querySelector('#fr-console-scroll');
      const wasPinned = scrollArea.scrollHeight - scrollArea.scrollTop - scrollArea.clientHeight < 50;

      // Update Header
      consoleHud.querySelector('#fr-console-header-ui').innerHTML = `
        <div style="display:flex; flex-direction:column; width:100%;">
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
            <strong style="color:#00ff41; font-size:10px;">🔬 Console [${wasPinned ? 'LIVE' : 'PAUSED'}]</strong>
            <div style="margin-right:40px; display:flex; gap:4px;">
              <button id="fr-console-mode-toggle" style="background:${STATS.consoleMode === 'text' ? '#330' : (STATS.consoleMode === 'reelid' ? '#303' : '#033')}; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; font-size:8px;">${STATS.consoleMode.toUpperCase()}</button>
              <button id="fr-console-clear" style="background:#330; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; font-size:9px;">Clr</button>
              <button id="fr-console-close" style="background:#330; border:1px solid #00ff41; color:#00ff41; cursor:pointer; padding:2px 4px; font-size:9px;">X</button>
            </div>
          </div>
          ${STATS.consoleMode === 'text' ? `<div id="fr-meta-options-label" style="color:#00ff41; cursor:context-menu; font-size:9px; border-top:1px solid #222; margin-top:4px; padding-top:2px; text-align:right; margin-right:40px;">MetaSourceOptions (Right-Click)</div>` : ''}
        </div>
      `;

      // Update Summary
      consoleHud.querySelector('#fr-console-summary-ui').innerHTML = `
        <div class="fr-console-summary ${wasPinned ? '' : 'paused'}">
          ${wasPinned ? 'Real-time updates active.' : 'Viewing history - Scroll to bottom to resume.'}<br>
          Stream: ${STATS.consoleMode === 'text' ? STATS.discoveredTextStream.length : (STATS.consoleMode === 'reelid' ? STATS.reelIdLogs.length : STATS.consoleLogs.length)}/100 | Mode: ${STATS.consoleMode}
        </div>
      `;

      // Update Log Content only if at bottom (to prevent "dancing" while reading)
      // v0.6.8: Ensure content updates if mode changed or count changed, regardless of "Waiting" state
      const logLength = STATS.consoleMode === 'text' ? STATS.discoveredTextStream.length : (STATS.consoleMode === 'reelid' ? STATS.reelIdLogs.length : STATS.consoleLogs.length);
      const lastCount = parseInt(scrollArea.getAttribute('data-last-count') || '0');

      if (wasPinned || scrollArea.innerHTML.includes('Waiting')) {
        let contentDisplay = '';
        if (STATS.consoleMode === 'text') {
          contentDisplay = STATS.discoveredTextStream.slice(-60).map(text => 
            `<div class="fr-log-text-entry">${text}</div>`
          ).join('') || '<div style="color:#666; padding:10px;">Waiting for human descriptions... (Right-click "MetaSourceOptions" above to configure)</div>';
        } else if (STATS.consoleMode === 'reelid') {
          contentDisplay = STATS.reelIdLogs.slice(-60).map(log => 
            `<div class="fr-log-id-entry">${log}</div>`
          ).join('') || '<div style="color:#666; padding:10px;">Waiting for ReelID transitions...</div>';
        } else {
          contentDisplay = STATS.consoleLogs.slice(-60).map(log => 
            `<div class="fr-log-debug-entry">${log}</div>`
          ).join('') || '<div style="color:#666; padding:10px;">No debug logs yet...</div>';
        }

        if (scrollArea.getAttribute('data-last-mode') !== STATS.consoleMode || lastCount !== logLength) {
            scrollArea.innerHTML = contentDisplay;
            scrollArea.scrollTop = scrollArea.scrollHeight;
            scrollArea.setAttribute('data-last-mode', STATS.consoleMode);
            scrollArea.setAttribute('data-last-count', logLength);
        }
      }
    } else if (consoleHud) {
      consoleHud.remove();
    }

    // Toggle classes for state-based styling
    ui.classList.toggle('minimized', STATS.isMinimized);
    ui.classList.toggle('fr-genre-dense', SETTINGS.genreDenseMode);
    if (manager) manager.classList.toggle('fr-genre-dense', SETTINGS.genreDenseMode);
    
    const titleText = `R.Filter ${GM_info.script.version} ✔️`;

    // Dynamic Search status for UI
    const searchingHtml = STATS.authorRetryCount > 0 ? '<span style="color:orange">Searching...</span>' : '<span style="color:gray">Not Detected</span>';
    
    // v1.1.4+: Status badges moved next to Block button
    const statusIcons = (STATS.isLiked ? ' 👍' : '') + 
                        (STATS.isVerified ? ' <span style="color:#2196F3; font-weight:bold;">[Verified]</span>' : '') + 
                        (STATS.isFollowing ? ' <span style="color:#0f4; font-weight:bold;">[Following]</span>' : '');

    // SPEC SECTION 2: HUD Identity Layout & Symbols
    let displayCreator = currentCreator || searchingHtml;
    if (STATS.isVerified) {
      displayCreator += ` <span style="color:#2196F3; font-weight:bold; cursor:help;" title="Verified">✓</span>`;
    }
    if (STATS.isFollowing) {
      displayCreator += ` <span style="color:#0f4; font-weight:bold; cursor:help;" title="Following">~</span>`;
    }

    const currPart = SETTINGS.hideCurr ? '' : `CURR: <span style="color:#2196F3">${displayCreator}</span>`;
    
    // v0.7.9: Robust LAST display - Look up the previous reel in the registry and wait for a valid name.
    const prevEntry = STATS.previousReelId ? SESSION_REEL_REGISTRY.get(STATS.previousReelId) : null;
    const lastDisplay = (prevEntry && prevEntry.name && !['none', 'Searching...', 'Unknown'].includes(prevEntry.name)) 
                        ? prevEntry.name : (STATS.lastBlockedCreator || 'None');

    const lastPart = SETTINGS.hideLast ? '' : `LAST: <span style="color:#ff4141">${lastDisplay}</span>`;

    let diagnosticLine = '';
    if (currPart) diagnosticLine += currPart + '<br>';
    if (lastPart) diagnosticLine += lastPart + '<br>';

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
    const displayMeta = STATS.lastMetaContext || (STATS.authorRetryCount > 0 ? 'Searching...' : 'None yet');
    const metaHtml = `
      <div class="fr-meta-section">
        <strong style="font-size:13px; color:#fff; flex-shrink:0;">Meta:</strong>
        <button id="fr-btn-manage-prefixes" class="fr-btn-mini">Meta Text tags</button>
      </div>
      <div class="fr-meta-display">
        ${displayMeta}
      </div>
    `;
    let genreHtml = `<div style="margin-top:2px; display:flex; align-items:center; gap:6px;" class="fr-genre-container">
      <strong style="font-size:13px;">GENRES:</strong>
      <button id="fr-btn-genre-sort" title="Toggle Sort" class="fr-btn-mini">${sortLabels[SETTINGS.genreSortMode || 0]}</button>
      <button id="fr-btn-genre-dense" title="Toggle Density" class="fr-btn-mini">${SETTINGS.genreDenseMode ? 'LRG' : 'STD'}</button>
    </div>`;

    genreKeys.forEach(name => {
      const g = GENRE_DATA[name];
      const isManaging = name === STATS.managingGenre;
      const isAnimating = name === STATS.animatingGenreName;
      const isMatch = currentCreator && g.creators.includes(currentCreator);
      const isBlocked = g.blocked;
      const count = g.creators ? g.creators.length : 0;

      let tagClasses = ['fr-genre-tag'];
      if (isManaging) tagClasses.push('managing');
      if (isMatch) tagClasses.push(isBlocked ? 'blocked' : 'match');
      if (isBlocked) tagClasses.push('blocked');
      if (isAnimating) tagClasses.push('fr-ncf-flash-blocked');

      let toggleClasses = ['fr-genre-toggle'];
      if (isBlocked) {
        toggleClasses.push('fr-btn-danger'); // Red text/border
        toggleClasses.push('blocked'); // Dark red background
      } else {
        toggleClasses.push('fr-btn-main'); // Green text/border, default background
      }
      if (isManaging) toggleClasses.push('managing');

      genreHtml += `
        <div style="display:flex; align-items:center; margin-top:${SETTINGS.genreDenseMode ? '0' : '2px'};">
          <button class="${tagClasses.join(' ')}" data-name="${name}" title="Left-click: Tag creator | Right-click: Options" 
            style="flex-grow:1;">
            + ${name} (${count})
          </button>
          <button class="${toggleClasses.join(' ')}" data-name="${name}">
            ${isBlocked ? 'BLOCKED' : 'BLOCK'}
          </button>
        </div>
      `;
    });



    // v0.5.2: Fixed height log container to prevent HUD jitter
    let logHtml = `
      <div class="fr-log-container">
        <div style="color:#aaa; font-weight:bold; margin-bottom:4px; font-size:10px;">ACTIVITY LOG:</div>
        <div id="fr-log-entries" style="display:flex; flex-direction:column; gap:2px;">
          ${STATS.log.map(entry => `
            <div class="fr-log-entry">
              ${entry}
            </div>
          `).join('')}
        </div>
      </div>`;
    
    const statsDisplay = SETTINGS.hideCounts ? '' : `
      <div id="fr-stats-container" class="fr-stats-container" title="Right-click to reset counters">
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
      <div style="display:flex; align-items:center; gap:5px; margin-bottom:2px;">
        <button id="fr-btn-block-user" class="fr-btn-danger">Block Current</button>
        <div style="font-size:10px; white-space:nowrap;">${statusIcons}</div>
      </div>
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
        if (CREATOR_DATA_MAP.size > 500) CREATOR_DATA_MAP.delete(CREATOR_DATA_MAP.keys().next().value);
        if (METADATA_MAP.size > 500) METADATA_MAP.delete(METADATA_MAP.keys().next().value);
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
            log('Successfully filtered content from GraphQL response.');
            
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
  log(`Audit: ${BLOCKED_CREATORS.size} creators, ${Object.keys(GENRE_DATA).length} genres. HideStats: ${SETTINGS.hideCounts}`);

  /**
   * Logic to check the current Reel and skip if necessary
   */
  const checkAndEnforceSkip = () => {
    const activeReel = getActiveReel();
    const reelId = getReelId(activeReel);
    const media = activeReel?.querySelector('video, audio');

    // --- 0.7.8 Simplified Identity Tracking ---
    const urlId = win.location.href.match(/\/reels\/(\d+)/)?.[1];
    const physicalId = (reelId && reelId !== 'searching') ? reelId : null;
    
    // v0.8.4 FIX: Prioritize physical presence (reelId) then URL to solve identity blindness
    const effectiveId = physicalId || (urlId || (activeReel ? 'searching' : 'none'));

    if (activeReel && effectiveId !== 'none' && effectiveId !== STATS.currentReelId) {
      // --- 0.7.9 Identity Handoff ---
      // Capture the ID of the reel we are leaving so the HUD can look back at the registry history.
      if (STATS.currentReelId && !['none', 'searching'].includes(STATS.currentReelId)) {
      }
      
      const departingId = STATS.currentReelId; // Capture exactly where we are leaving from
      STATS.previousReelId = departingId;

      // 1. STATE SWAP
      STATS.currentReelId = effectiveId;
      
      // v0.8.4: Robust Identity Resolution to prevent misattribution during fast transitions
      const registryEntry = SESSION_REEL_REGISTRY.get(effectiveId);
      let currentName = (registryEntry?.name && registryEntry.name !== 'Unknown') 
          ? registryEntry.name 
          : (CREATOR_DATA_MAP.get(effectiveId) || (urlId ? CREATOR_DATA_MAP.get(urlId) : null) || 'Searching...');
      
      // Only trust the DOM for the name if the physical card ID matches our effective identity
      if (currentName === 'Searching...' && getReelId(activeReel) === effectiveId) {
          currentName = getReelAuthor(activeReel) || 'Searching...';
      }

      updateReelRegistry(effectiveId, currentName);

      // 2. LOGGING: Sequence-Based Direction Detection
      const oldEntry = SESSION_REEL_REGISTRY.get(departingId);
      const newEntry = SESSION_REEL_REGISTRY.get(effectiveId);
      
      let direction = '[NEXT]';
      if (oldEntry?.statNum && newEntry?.statNum) {
          // Compare session numbers to determine direction regardless of scroll event timing
          if (newEntry.statNum < oldEntry.statNum) direction = '[BACK]';
      } else if (isScrollingUp) {
          direction = '[BACK]';
      }

      logReelState(effectiveId, currentName, direction);
      
      // Force immediate cache invalidation and reset for new card
      cachedCreator = null; 
      STATS.authorRetryCount = 0;
      STATS.lastMetaContext = null;
      
      // Reset v0.8.17 status flags for new reel
      STATS.isLiked = false;
      STATS.isVerified = false;
      STATS.isFollowing = false;
      STATS.alternateCreator = null;
      
      // Update global stats for new reels seen
      if (!SETTINGS.hideCounts) {
        STATS.total++;
        saveStats(); 
      }
      
      updateUI();

      // React Sync: Force follow-up scans to catch delayed DOM updates
      setTimeout(() => { cachedCreator = null; updateUI(); }, 300);
      setTimeout(() => { cachedCreator = null; updateUI(); }, 800); 
    } else if (media && media.src && media.src !== STATS.currentVideoSrc) {
      // Backup Detection: Source change (handles same ID but different content if FB reuses nodes)
      STATS.currentVideoSrc = media.src;
      updateUI();
    }

    const currentCreator = STATS.isSkipping ? null : getCachedCreator();
    
    // Record current creator in registry for persistent identity
    if (reelId && currentCreator) {
      updateReelRegistry(reelId, currentCreator); 
      // Update logs if the name was previously unknown
      logReelState(reelId, currentCreator);
    }

    // --- PHASE 3: SKIP ENFORCEMENT (Gated) ---
    // CRITICAL GATE: Don't enforce skip while user is scrolling
    if (!ScrollStateManager.canEvaluateSkip()) {
      return;
    }

    if (win.location.href.includes('reel') && currentCreator) {
      const matchedGenre = Object.keys(GENRE_DATA).find(gName => 
        GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(currentCreator)
      );
      const isBlockedDirectly = BLOCKED_CREATORS.has(currentCreator);
      const isBannedId = BANNED_VIDEO_IDS.has(reelId);
      const shouldBlock = isBannedId || isBlockedDirectly || !!matchedGenre;
      
      if (!shouldBlock) return;

      // Update registry with block status
      if (reelId) updateReelRegistry(reelId, currentCreator, true);

      // --- PHASE 1: BLOCKING ENFORCEMENT ---
      const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : (matchedGenre || 'Genre'));
      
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
        logReelState(reelId, currentCreator, null, 'AUTOSKIP'); // Mark the existing log entry for this reel as autoskipped
        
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

    checkAndEnforceSkip();
    updateUI();

    // Throttle callbacks to max 4 per second
    setTimeout(() => { mutationThrottle = false; }, 250);
  });

  // --- Additional MutationObserver for lazy loading detection ---
  // Observe childList changes to catch dynamically inserted content
  let lazyLoadThrottle = false;
  const lazyLoadObserver = new MutationObserver((mutations) => {
    // Incremental scan logic
    const activeReel = getActiveReel();
    if (!activeReel || !STATS.currentReelId) return;

    const newNodes = [];
    mutations.forEach(m => m.addedNodes.forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE && activeReel.contains(node)) newNodes.push(node);
    }));

    if (newNodes.length > 0) {
        const result = findReelMetaContext(activeReel, newNodes);
        if (result?.discoveredTexts) {
            // v1.1.4+: Accumulate new discoveries into the persistent set to handle "see more" expansion
            result.discoveredTexts.forEach(d => STATS.activeMetadataSet.add(d.text));
            
            // Re-calculate the cumulative summary from the set
            const texts = Array.from(STATS.activeMetadataSet);
            const hashtags = [...new Set(texts.filter(t => t.includes('#')))].join(' ');
            const otherDescs = texts.filter(t => !t.includes('#'))
                .sort((a, b) => b.length - a.length)
                .slice(0, 3)
                .map(t => t);
            
            STATS.lastMetaContext = [hashtags, ...otherDescs].filter(s => s && s.trim()).join('\n');
            updateUI();
        }
    }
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

  // v1.1.1+: Global HUD Drag/Resize Listeners
  // Moved to global scope to prevent multiple attachments during updateUI calls
  document.addEventListener('mousemove', (e) => {
    const consoleHud = document.getElementById('fr-console-hud');
    if (isDraggingConsole && consoleHud) {
      consoleHud.style.left = (initialLeftConsole + e.clientX - dragStartXConsole) + 'px';
      consoleHud.style.top = (initialTopConsole + e.clientY - dragStartYConsole) + 'px';
    } else if (isResizingConsole && consoleHud) {
      consoleHud.style.width = (resizeStartWidthConsole + e.clientX - resizeStartXConsole) + 'px';
      consoleHud.style.height = (resizeStartHeightConsole + e.clientY - resizeStartYConsole) + 'px';
    }
  });

  document.addEventListener('mouseup', () => {
    const consoleHud = document.getElementById('fr-console-hud');
    if (isDraggingConsole && consoleHud) {
      isDraggingConsole = false;
      SETTINGS.consoleHudLeft = consoleHud.style.left;
      SETTINGS.consoleHudTop = consoleHud.style.top;
      saveSettings();
    }
    if (isResizingConsole && consoleHud) {
      isResizingConsole = false;
      SETTINGS.consoleHudWidth = consoleHud.style.width;
      SETTINGS.consoleHudHeight = consoleHud.style.height;
      saveSettings();
    }
  });

  // --- Performance Optimization: Use RequestAnimationFrame instead of setInterval ---
  let lastCheckTime = 0;
  let lastMetadataScan = 0;

  const performCheck = () => {
    const now = Date.now();

    // Periodically update metadata context outside of the UI loop for initial scan
    // Subsequent scans for new elements are handled by lazyLoadObserver
    // This ensures that the initial comprehensive scan happens, and then incremental scans take over.
    // Only update if we haven't processed new elements recently via the observer.
    if (now - lastMetadataScan > 1000 && !STATS.isSkipping) {
      const activeReel = getActiveReel();
      if (activeReel) {
        const result = findReelMetaContext(activeReel); // Scans whole reel periodically
        if (result?.discoveredTexts) {
            result.discoveredTexts.forEach(d => STATS.activeMetadataSet.add(d.text));
            
            const texts = Array.from(STATS.activeMetadataSet);
            const hashtags = [...new Set(texts.filter(t => t.includes('#')))].join(' ');
            const otherDescs = texts.filter(t => !t.includes('#'))
                .sort((a, b) => b.length - a.length)
                .slice(0, 3)
                .map(t => t);
            
            STATS.lastMetaContext = [hashtags, ...otherDescs].filter(s => s && s.trim()).join('\n');
            updateUI();
        }
      }
      lastMetadataScan = now;
    }

    // Run identity sync and skip enforcement every 250ms for high responsiveness
    if (now - lastCheckTime > 250) {
      hookConsole(); 
      hookFbt(); 
      checkAndEnforceSkip(); // Heartbeat to sync UI/Logic with active card
      lastCheckTime = now;
    }
    requestAnimationFrame(performCheck);
  };
  requestAnimationFrame(performCheck);

  console.log('[FR-NCF] Initialized.');
})(); 