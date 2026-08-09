// ==UserScript==
// @name        Facebook Reel: Network Content Filter
// @namespace   UserScript
// @match       https://www.facebook.com/*
// @version     1.2.1
// @license     MIT
// @author      Michael Nolan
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

// These UI_STYLES are compressed to save token use for AI agent productivity
const UI_STYLES = `.fr-ncf-hud{position:fixed;background:rgba(15,15,15,.95);color:#0f4;padding:10px 15px;border-radius:6px;font:11px monospace;border:1px solid #0f4;box-shadow:0 0 15px rgba(0,255,65,.3);overflow-y:auto;z-index:2147483647;pointer-events:auto}#fr-ncf-overlay{bottom:100px;left:20px;opacity:.6;max-height:calc(100vh - 150px)}#fr-ncf-overlay.minimized{bottom:20px;width:180px;max-height:none;overflow-y:hidden}#fr-secondary-hud{position:fixed;bottom:100px;width:200px;z-index:2147483647;background:rgba(15,15,15,.95);color:#0f4;padding:10px;border-radius:6px;font:11px monospace;border:1px solid #2196F3;box-shadow:0 0 15px rgba(33,150,243,.3);overflow:hidden}#fr-console-hud{position:fixed;z-index:2147483645;background:rgba(10,10,10,.97);color:#0f4;padding:10px;border-radius:6px;font:10px monospace;border:1px solid #0f4;box-shadow:0 0 20px rgba(0,255,65,.3);display:flex;flex-direction:column;overflow:hidden;word-wrap:break-word;white-space:pre-wrap;opacity:.97}.fr-btn-main{background:#222;color:#0f4;border:1px solid #0f4;cursor:pointer;margin:2px;padding:2px 5px;font-size:10px}.fr-btn-danger{background:#222;color:#ff4141;border:1px solid #ff4141;cursor:pointer;margin:2px;padding:2px 5px;font-size:10px}.fr-btn-mini{background:#111;color:#0f4;border:1px solid #444;cursor:pointer;padding:0 4px;font-size:10px;line-height:1.2;height:18px}.fr-genre-tag,.fr-genre-toggle{cursor:pointer;border:2px solid;font-weight:700;background:#111;color:#0f4;margin:2px;padding:2px 4px;font-size:9px}.fr-genre-dense .fr-genre-tag,.fr-genre-dense .fr-genre-toggle{margin:0;padding:1px 4px;font-size:14px}.fr-genre-tag.managing{color:#ff0;border-color:#ff0;box-shadow:0 0 10px rgba(255,255,0,.4)}.fr-genre-tag.match{color:#2196F3;border-color:#2196F3}.fr-genre-tag.blocked{color:#ff4141;border-color:#ff4141}.fr-genre-tag.match.blocked{color:#ff4141;border-color:#2196F3;box-shadow:0 0 15px rgba(33,150,243,.8)}.fr-genre-toggle.blocked{background:#000;color:#ff4141;border-color:#ff4141}.fr-ncf-placeholder{position:absolute;top:0;left:0;width:100%;height:100%;background:#0a0a0a;color:#e4e6eb;display:flex;flex-direction:column;justify-content:center;align-items:center;z-index:100;font-family:Segoe UI,Helvetica,Arial,sans-serif;text-align:center;padding:30px;box-sizing:border-box;border:1px solid #333}.fr-ncf-placeholder .shield{font-size:64px;margin-bottom:20px;filter:drop-shadow(0 0 10px rgba(255,65,65,.3))}.fr-ncf-placeholder .title{font-size:24px;font-weight:800;color:#ff4141;margin-bottom:15px;letter-spacing:.5px}.fr-ncf-placeholder .meta-row{font-size:14px;color:#b0b3b8;margin-bottom:8px}.fr-ncf-placeholder .meta-row strong{color:#e4e6eb}.fr-ncf-placeholder .desc-box{font-size:13px;line-height:1.5;color:#8a8d91;max-width:320px;background:rgba(255,255,255,.05);padding:15px;border-radius:8px}.fr-ncf-placeholder .footer-note{margin-top:15px;font-size:11px;color:#8a8d91}.fr-ncf-unblock-temp{background:#1877f2;border:none;color:#fff;padding:8px 20px;border-radius:6px;cursor:pointer;font-weight:700;margin:5px}.fr-ncf-untag-genre{background:#444;border:1px solid #666;color:#eee;padding:8px 20px;border-radius:6px;cursor:pointer;font-weight:700;margin:5px;white-space:nowrap}.fr-ncf-scrollback-indicator{position:absolute;top:10px;right:10px;background:#ff7a00;color:#fff;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:700}@keyframes fr-ncf-flash-red-blue{0%,33%,66%,100%{color:#2196F3;border-color:#2196F3;box-shadow:0 0 20px rgba(33,150,243,.9)}16%,50%,83%{color:#ff4141;border-color:#ff4141;box-shadow:0 0 20px rgba(255,65,65,.9)}}.fr-ncf-flash-blocked{animation:fr-ncf-flash-red-blue 1.5s ease-in-out forwards!important}#fr-ctx-menu{position:fixed;background:#111;border:1px solid #0f4;z-index:2147483647;display:flex;flex-direction:column;padding:2px;box-shadow:5px 5px 15px rgba(0,0,0,.5)}.fr-ctx-item{background:none;border:none;color:#0f4;text-align:left;padding:6px 12px;cursor:pointer;font:11px monospace}.fr-ctx-item:hover{background:#222}#fr-console-scroll{font-size:9px;flex:1;overflow-y:auto;scroll-behavior:auto;border:1px solid #002200;background:rgba(0,5,0,.5)}.fr-log-text-entry{margin:3px 0;padding:3px;background:#002200;border-left:2px solid #00cc00;padding-left:4px}.fr-log-id-entry{margin:2px 0;border-bottom:1px solid #003300;padding-bottom:2px;color:#f0f}.fr-log-debug-entry{margin:2px 0;border-bottom:1px solid #003300;padding-bottom:2px}.fr-stats-container{cursor:context-menu;border-bottom:1px solid #222;margin-bottom:4px;padding-bottom:2px}.fr-log-container{margin-top:8px;border-top:1px solid #333;padding-top:5px;height:85px;overflow:hidden;box-sizing:border-box}.fr-log-entry{font-size:9px;color:#ff0;height:12px;line-height:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fr-secondary-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #2196F3;padding-bottom:4px}.fr-secondary-header.meta{border-bottom-color:#ff0}.fr-secondary-item{display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;border-bottom:1px solid #222;padding:2px 0}.fr-secondary-item span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}.fr-console-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:2px solid #0f4;padding-bottom:4px;cursor:move;user-select:none}.fr-console-summary{color:#0f4;margin-bottom:8px;padding:4px;background:#001a00;border-left:2px solid #0f4;font-size:9px}.fr-console-summary.paused{color:#ff9800;border-left-color:#ff9800}.fr-meta-section{margin-top:8px;border-top:1px solid #333;padding-top:5px;display:flex;align-items:center;gap:8px}.fr-meta-display{color:#fff;font-size:9px;font-style:italic;line-height:1.2;white-space:pre-wrap;max-width:min(25vw,350px);overflow-wrap:break-word;margin-top:2px}.fr-option-row{display:flex;align-items:center;margin-bottom:5px;cursor:pointer}.fr-option-row input{pointer-events:none;margin-right:8px}.fr-placeholder-overlay{font-family:Segoe UI,Helvetica,Arial,sans-serif;text-align:center;color:#e4e6eb;display:flex;flex-direction:column;align-items:center}.fr-console-resize-handle{position:absolute;bottom:0;right:0;width:15px;height:15px;cursor:se-resize;background:linear-gradient(135deg,transparent 50%,#0f4 50%)}.fr-nav-btn{background:#333;color:#0f4;border:1px solid #0f4;padding:2px 8px;cursor:pointer;font:bold 10px monospace}.fr-nav-btn:disabled{color:#444;border-color:#444;cursor:default}`;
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
        const legacy = localStorage.getItem(key);
        if (legacy) { data = JSON.parse(legacy); GM_setValue(key, data); }
      }
      if (data) return new Set(data);
    } catch (e) { console.error(`[FR-NCF] Error loading set ${key}:`, e); } 
    return new Set(defaults);
  };

  const loadObj = (key, defaults) => {
    try {
      let data = GM_getValue(key);
      if (data === undefined) {
        const legacy = localStorage.getItem(key);
        if (legacy) { data = JSON.parse(legacy); GM_setValue(key, data); }
      }
      if (data) return data;
    } catch (e) { console.error(`[FR-NCF] Error loading object ${key}:`, e); } 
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
  const GENRE_DATA = loadObj('fr_ncf_genres', {});

  // Performance Optimization: Runtime Set Map for O(1) Genre lookups
  const GENRE_CREATOR_SETS = new Map();
  const refreshGenreSets = () => {
    GENRE_CREATOR_SETS.clear();
    Object.keys(GENRE_DATA).forEach(gName => {
      const creators = GENRE_DATA[gName].creators || [];
      GENRE_CREATOR_SETS.set(gName, new Set(creators.filter(c => 
        c && !['Searching...', 'Unknown', 'none'].includes(c)
      )));
    });
  };
  refreshGenreSets();

  // --- Data Mapping for DOM Fallback (v0.5.9) ---
  // Store creator and metadata info from network interception to use when DOM scraping fails
  const CREATOR_DATA_MAP = new Map(); // video_id -> creator_name
  const METADATA_MAP = new Map();     // video_id -> combined_metadata_text

  const SESSION_WHITELISTED_IDS = new Set(); // Reels user manually unblocked

  // --- Timeline Reel Creator Cache (v1.1.9, fixed v1.2.1) ---
  // When a reel is opened from the timeline, the URL initially has ?s=single_unit
  // then reloads without it. We persist the creator name across that reload.
  const TIMELINE_CREATOR_CACHE = loadObj('fr_ncf_timeline_cache', {});
  const isTimelineOriginated = () => win.location.search.includes('s=single_unit');

  let timelineCacheConsumed = false; // Session flag: only consume once per page load

  const saveTimelineCreator = (reelId, creatorName) => {
    if (!reelId || !isValidCreator(creatorName)) return;
    TIMELINE_CREATOR_CACHE[reelId] = { name: creatorName, ts: Date.now() };
    // Prune entries older than 5 minutes
    const cutoff = Date.now() - 300000;
    for (const id of Object.keys(TIMELINE_CREATOR_CACHE)) {
      if (TIMELINE_CREATOR_CACHE[id].ts < cutoff) delete TIMELINE_CREATOR_CACHE[id];
    }
    GM_setValue('fr_ncf_timeline_cache', TIMELINE_CREATOR_CACHE);
    log(`Timeline cache saved: ${reelId} -> ${creatorName}`);
  };

  // Consume: returns cached name and removes the entry. Only fires once per page load.
  const consumeTimelineCreator = (reelId) => {
    if (timelineCacheConsumed) return null;
    const entry = TIMELINE_CREATOR_CACHE[reelId];
    if (entry && (Date.now() - entry.ts) < 300000) {
      const name = entry.name;
      delete TIMELINE_CREATOR_CACHE[reelId];
      GM_setValue('fr_ncf_timeline_cache', TIMELINE_CREATOR_CACHE);
      timelineCacheConsumed = true;
      log(`Timeline cache consumed: ${reelId} -> ${name}`);
      return name;
    }
    return null;
  };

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
      if (active && isReelContainerReady(active)) {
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
          : (entry?.name || 'Unknown');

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
      // Retry: DOM may not be ready yet (especially after timeline->reels navigation)
      setTimeout(initScrollBackDetection, 1000);
      return;
    }

    const handleScroll = () => {
      // Read scroll position from multiple sources — reels page may scroll via different elements
      const currentScrollTop = Math.max(
        scrollContainer.scrollTop || 0,
        document.documentElement.scrollTop || 0,
        document.body.scrollTop || 0
      );
      const scrollDelta = currentScrollTop - lastScrollTop;
      
      if (Math.abs(scrollDelta) > SCROLL_BACK_THRESHOLD) {
        if (scrollDelta < 0) {
          isScrollingUp = true;
          ScrollStateManager.setState(1);
          clearTimeout(scrollBackTimeout);
          STATS.isSkipping = false;
          STATS.skipAttemptCount = 0; 
          log('Scroll-back detected: Scroll up in progress');
        } else if (scrollDelta > 0) {
          isScrollingUp = false;
          ScrollStateManager.setState(2);
          clearTimeout(scrollBackTimeout);
          log('Scroll-back cleared: User scrolled down');
        }
      }
      
      clearTimeout(scrollBackTimeout);
      scrollBackTimeout = setTimeout(() => {
        isScrollingUp = false;
      }, 1500);
      
      lastScrollTop = currentScrollTop;
    };

    // Attach to the detected scroll container
    scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    // Also attach to window as fallback (reels page may scroll via window)
    window.addEventListener('scroll', handleScroll, { passive: true });
    log('Scroll-back detection initialized');
  };
  
  // Initialize scroll detection once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initScrollBackDetection);
  } else {
    setTimeout(initScrollBackDetection, 500);
  }
  
  // Helper for flashing temporary messages
  // Sentinel values that indicate creator name is not yet resolved
  const INVALID_NAMES = ['Searching...', 'Unknown', 'none'];
  const isValidCreator = (name) => name && !INVALID_NAMES.includes(name);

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
    refreshGenreSets();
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


  // --- AnimationSequencer Module ---
  // Prevents animation interruption by queuing skip actions until animations complete
 const AnimationSequencer = (() => {
  let isAnim, action, timer; // Implicitly undefined, which evaluates as falsy

  return {
    queueSkipAction: fn => {
      action = fn;
      isAnim ? log('Anim: Queued') : (log('Anim: Instant'), action(), action = null);
    },
    
    animationComplete() {
      isAnim = false;
      clearTimeout(timer);
      if (action) { log('Anim: Done'); action(); action = null; }
    },
    
    startAnimation() {
      isAnim = true;
      clearTimeout(timer);
      timer = setTimeout(() => (log('Anim: Timeout'), this.animationComplete()), 1600);
      log('Anim: Started');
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

    // Persist blocking identity in the session registry so HUD can show it on return
    try {
      if (id) {
        updateReelRegistry(id, creator || 'Unknown', true);
        STATS.lastBlockedCreator = creator || STATS.lastBlockedCreator;
        // Surface the block reason into the meta context so HUD shows it clearly
        STATS.lastMetaContext = `Filtered by: ${reason || 'Blocked'}`;
        // Ensure a log entry exists for HUD history
        addToLog(creator || 'Unknown', reason || 'Blocked', 'dom');
      }
    } catch (e) { console.error('[FR-NCF] showBlockedPlaceholder registry persist error:', e); }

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

    // Prevent the placeholder from capturing global pointer/focus events which can block navigation.
    placeholder.style.pointerEvents = 'none';
    placeholder.tabIndex = -1;

    // Re-enable pointer events only for actionable buttons inside the placeholder
    const unblockBtn = placeholder.querySelector('.fr-ncf-unblock-temp');
    if (unblockBtn) unblockBtn.style.pointerEvents = 'auto';
    const untagBtn = placeholder.querySelector('.fr-ncf-untag-genre');
    if (untagBtn) untagBtn.style.pointerEvents = 'auto';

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

    // Ensure placeholder doesn't steal focus from the feed; blur if it does.
    setTimeout(() => {
      try { if (document.activeElement && placeholder.contains(document.activeElement)) (document.activeElement).blur(); } catch(e) {}
    }, 0);
  };

  // --- Performance Optimization: Metadata Context Cache ---
  let cachedMetaContext = null;
  let cachedMetaContextId = null;

  // Minimal helpers to reduce duplication and token use in metadata harvesting
  const normalizeText = (text) => {
    if (!text || typeof text !== 'string') return null;
    let t = text.replace(/\s+/g, ' ').trim();
    if (t.length < 3) return null;
    if (/^(play|pause|mute|unmute|volume|seek|fullscreen|pip|settings|hd|sd|comment|share|report|save|more|follow|block|help|send|view|reels?|posts?|shared|sponsored)$/i.test(t)) return null;
    if (/^[\d.KMB]+$/i.test(t)) return null;
    return t;
  };

  const recordDiscovery = (source, text, isTag, reelId, discoveredTexts, seenTexts) => {
    const cleaned = normalizeText(text);
    if (!cleaned) return false;

    // Strip known labels after recording their presence so they don't pollute the displayed meta
    let out = cleaned;
    if (/verified account/i.test(out)) { STATS.isVerified = true; out = out.replace(/verified account/i, '').trim(); }
    if (/^following\b/i.test(out)) { STATS.isFollowing = true; const alt = out.replace(/^following\b/i, '').trim(); if (alt) STATS.alternateCreator = alt; out = alt; }

    if (!out || out.length < 3) return false;
    if (seenTexts.has(out)) return false;
    seenTexts.add(out);
    discoveredTexts.push({ source, text: out, isTagMatch: !!isTag });

    const entry = `[${reelId || 'INIT'}] ${source}: ${out.substring(0,100)}${out.length>100? '...' : ''}`;
    if (!STATS.discoveredTextStream.includes(entry)) {
      STATS.discoveredTextStream.push(entry);
      if (STATS.discoveredTextStream.length > 100) STATS.discoveredTextStream.shift();
    }

    STATS.sourceFrequency[source] = (STATS.sourceFrequency[source] || 0) + 1;
    const words = out.split(' ').slice(0,3).join(' ');
    const key = (isTag ? `[TAG] ${words}` : `[TEXT] ${words}`);
    STATS.patternFrequency[key] = (STATS.patternFrequency[key] || 0) + 1;

    STATS.harvestedTexts.unshift({ text: out, source, isTagMatch: !!isTag, time: Date.now() });
    if (STATS.harvestedTexts.length > 200) STATS.harvestedTexts.pop();
    return true;
  };

  const markScanned = (el) => { try { el && el.setAttribute && el.setAttribute('data-ncf-scanned','true'); } catch (e) {} };

  /**
   * Optimized content discovery - focused, helper-driven implementation.
   * Preserves prior behavior: caching, network metadata, analytics, and side-effects.
   */
  const findReelMetaContext = (reelNode, nodesToScan = [reelNode]) => {
    if (!reelNode) return null;
    const nodeId = reelNode.id || reelNode.dataset.videoid || reelNode.getAttribute('data-video-id') || null;

    // Reset transient flags
    STATS.isVerified = false; STATS.isFollowing = false; STATS.alternateCreator = null;

    // Return cached result if available
    if (nodeId && nodeId === cachedMetaContextId) return { metaSummary: cachedMetaContext };

    // Prefer intercepted network metadata when present
    const networkMeta = nodeId && METADATA_MAP.get(nodeId);
    if (networkMeta) { cachedMetaContext = networkMeta; cachedMetaContextId = nodeId; L('meta_net', nodeId); return { metaSummary: networkMeta }; }

    const discoveredTexts = [];
    const seenTexts = new Set();
    const media = reelNode.querySelector('video, audio');

    // SOURCE 1: Structural ARIA
    if (SETTINGS.metaSource1Enabled && nodesToScan && nodesToScan.length) {
      nodesToScan.forEach(root => {
        if (root.nodeType !== Node.ELEMENT_NODE) return;
        const allAria = root.querySelectorAll('[aria-label]:not([data-ncf-scanned]), [aria-description]:not([data-ncf-scanned])');
        allAria.forEach(el => {
          if (el === media) return;
          markScanned(el);
          const label = el.getAttribute('aria-label') || '';
          const desc = el.getAttribute('aria-description') || '';
          if (label) recordDiscovery('[S1] aria-label', label, isMetaTagMatch(label), nodeId, discoveredTexts, seenTexts);
          if (desc) recordDiscovery('[S1] aria-desc', desc, isMetaTagMatch(desc), nodeId, discoveredTexts, seenTexts);
        });
      });
    }

    // SOURCE 2: source/img/svg titles
    if (SETTINGS.metaSource2Enabled) {
      reelNode.querySelectorAll('source, svg title, svg desc, img[alt]').forEach(el => {
        const text = (el.getAttribute('alt') || el.textContent || '').trim();
        if (text) { recordDiscovery(`[S2] ${el.tagName.toLowerCase()}`, text, isMetaTagMatch(text), nodeId, discoveredTexts, seenTexts); markScanned(el); }
      });
    }

    // SOURCE 3: data-* attributes (single pass)
    if (SETTINGS.metaSource3Enabled) {
      reelNode.querySelectorAll('*:not([data-ncf-scanned])').forEach(el => {
        for (const attr of el.attributes) {
          if (!attr.name.startsWith('data-')) continue;
          const val = (attr.value || '').trim();
          if (val && val.length > 20 && val.length < 500 && !val.includes('{')) {
            if (recordDiscovery('[S3] data-any', val, isMetaTagMatch(val), nodeId, discoveredTexts, seenTexts)) markScanned(el);
          }
        }
      });
    }

    // SOURCE 4: TreeWalker text scan for dates/times
    if (SETTINGS.metaSource4Enabled) {
      const walker = document.createTreeWalker(reelNode, NodeFilter.SHOW_TEXT, null, false);
      let n; while ((n = walker.nextNode())) {
        const t = (n.textContent || '').trim();
        if (!t) continue;
        if (/\b(\d+\s?(s|m|h|d|w|mo|y)\b)/i.test(t) || /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(t) || /\b\d{4}\b/.test(t)) {
          recordDiscovery('[S4] date_text', t, isMetaTagMatch(t), nodeId, discoveredTexts, seenTexts);
        }
      }
    }

    // SOURCE 5: Nearby human descriptions (captions/hashtags)
    if (SETTINGS.metaSource5Enabled) {
      const parent = reelNode.parentElement;
      if (parent) {
        parent.querySelectorAll('div, span, p').forEach(el => {
          if (el.contains(media || reelNode)) return;
          const interactive = el.querySelectorAll('a, button');
          const hasForbiddenInteractive = Array.from(interactive).some(item => {
            const h = item.getAttribute('href') || ''; const t = (item.textContent || '').trim(); return !h.includes('/hashtag/') && !t.startsWith('#');
          });
          if (hasForbiddenInteractive) return;
          const text = (el.textContent || '').trim();
          const minLen = /[#\"']/.test(text) ? 3 : 8;
          if (text && text.length >= minLen && text.length < 300) recordDiscovery('[S5] nearby_text', text, isMetaTagMatch(text), nodeId, discoveredTexts, seenTexts);
        });
      }
    }

    // Compose analytics and summary
    const texts = discoveredTexts.map(d => d.text);
    const hashtags = [...new Set(texts.filter(t => t.includes('#')))].join(' ');
    const otherDescs = texts.filter(t => !t.includes('#')).sort((a,b) => b.length - a.length).slice(0,3);
    const metaSummary = [hashtags, ...otherDescs].filter(s => s && s.trim()).join('\n');

    cachedMetaContext = metaSummary || null;
    STATS.activeMetadataSet = new Set(); // reset persistent metadata for new reel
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
    // Suppress evaluations immediately after a programmatic skip to avoid pre-emptive blocking
    if (Date.now() < (STATS.skipFreezeUntil || 0) && !force) {
      log('evaluateSkipGate blocked by skip freeze');
      return;
    }
    
    const reelId = STATS.currentReelId;
    if (!reelId || (STATS.isSkipping && !force)) return;

    let currentCreator = getCachedCreator();
    const regEntry = SESSION_REEL_REGISTRY.get(reelId);
    if ((!currentCreator || currentCreator === 'Searching...') && regEntry?.name && regEntry.name !== 'Unknown') currentCreator = regEntry.name;

    const isBannedId = BANNED_VIDEO_IDS.has(reelId);
    const matchedGenre = currentCreator ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_CREATOR_SETS.get(gName)?.has(currentCreator)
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
                    if (genreData.blocked && GENRE_CREATOR_SETS.get(genreName)?.has(currentCreator)) {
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
      // Match containers by role/attribute, and also find containers via video elements
      // (timeline-originated reels may not have role="article" or data-testid)
      const explicit = document.querySelectorAll('div[role="article"], div[data-testid="reel_container"]');
      const viaVideo = document.querySelectorAll('div[role="main"] video');
      const allContainers = new Set();
      explicit.forEach(el => allContainers.add(el));
      viaVideo.forEach(v => {
        const container = v.closest('div[role="article"], div[data-testid="reel_container"]') ||
                          v.closest('div[role="main"] > div > div');
        if (container) allContainers.add(container);
      });
      allContainers.forEach(el => {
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
    // Do not mark current reel as handled here; wait until a block is confirmed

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
    // Brief grace period after navigation: suppress immediate re-block evaluations
    STATS.skipFreezeUntil = Date.now() + 800;
    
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
    skipFreezeUntil: 0, // Timestamp to suppress immediate re-blocking after navigation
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
    managerPage: 0, // Current page for genre manager pagination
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

    const entry = reelId ? SESSION_REEL_REGISTRY.get(reelId) : null;
    const statPrefix = entry?.statNum ? `[#${entry.statNum}] ` : '';

    // Sanitize Name: Don't allow "Searching..." or "Unknown" to enter the Activity Log
    let displayName = name;
    if (!name || ['Searching...', 'Unknown', 'none'].includes(name)) {
      displayName = (entry?.name && !['Searching...', 'Unknown', 'none'].includes(entry.name)) 
          ? entry.name 
          : `Reel ${reelId || 'ID'}`;
    }

    const logMsg = `${statPrefix}BLOCKED: ${displayName} (${reason})`;
    STATS.log.unshift(logMsg);
    if (STATS.log.length > 5) STATS.log.pop();

    // v0.7.8: Update lastBlockedCreator globally for the HUD LAST: field
    if (name && !['Unknown', 'none', 'Searching...'].includes(name)) STATS.lastBlockedCreator = name;
    
    setUIDirty('main');
    setUIDirty('console');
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
   * Checks whether the active reel container has actual reel-page content
   * (not stale timeline elements). Prevents premature scraping during
   * timeline→reel transitions where the URL has changed but the DOM
   * hasn't re-rendered yet.
   */
  const isReelContainerReady = (container) => {
    if (!container) return false;

    // If URL still has ?s=single_unit, Facebook is transitioning from timeline to reel.
    // The DOM has stale timeline content — wait for the clean /reel/ID URL.
    if (isTimelineOriginated()) return false;

    // Must have media (video/audio) — baseline for any reel
    const hasMedia = container.querySelector('video, audio');
    if (!hasMedia) return false;

    // Strong signal: reel-specific elements that only appear on actual reel pages
    const hasReelAria = container.querySelector('[aria-label^="Reel by"], [aria-label*="Video by"], [aria-label^="Reel from"]');
    const hasOwnerLink = container.querySelector('[aria-label="See Owner Profile"]');
    if (hasReelAria || hasOwnerLink) return true;

    // On /reel/ URL + has video player: reel page is loading, container is transitioning
    // This is safe because on a /reel/ URL the container IS the reel, not a timeline post
    if (win.location.pathname.includes('/reel/') && container.querySelector('[aria-label="Video player"]')) return true;

    return false;
  };

  /**
   * Robustly extracts the author's name from a Reel container.
   */
  const getReelAuthor = (node) => {
    if (!node) return null;

    // Validate: reject strings that are clearly not person/page names
    const isPlausibleCreatorName = (s) => {
      if (!s || s.length < 2 || s.length > 80) return false;
      const lower = s.toLowerCase();
      // Reject UI labels, actions, system text
      if (/^(actions for|see owner|hide post|shared with|video player|leave a|send this|play |change |settings|previous|next items|like:|react|comment|subscribe|search reel|view story)/i.test(lower)) return false;
      if (['follow', 'following', 'suggested', 'sponsored', 'profile picture', 'log in', 'subscribe', 'view story'].some(n => lower === n)) return false;
      // Must contain at least one letter
      if (!/[a-zA-Z]/.test(s)) return false;
      return true;
    };

    // Strip trailing UI text from names (e.g. "Frank Niu View story" -> "Frank Niu")
    const cleanCreatorName = (s) => {
      if (!s) return s;
      return s.replace(/\s*(view story|see owner profile|subscribe|follow|shared with public)\s*$/i, '').trim();
    };

    // 1. ARIA Check: "Reel by [Name]", "Video by [Name]", "Reel from [Name]"
    const ariaEl = node.querySelector('[aria-label^="Reel by"], [aria-label*="Video by"], [aria-label^="Reel from"]');
    if (ariaEl) {
      let name = ariaEl.getAttribute('aria-label').replace(/^(Reel|Video)\s+(by|from)\s+/i, '');
      name = name.split('•')[0].split(' on Instagram')[0].trim();
      if (name && isPlausibleCreatorName(name)) return name;
    }

    const allAria = node.querySelectorAll('[aria-label]');

    // 1b. Detect post author from "Actions for this post by [Name]" — skip this name
    let postAuthor = null;
    for (const el of allAria) {
      const label = el.getAttribute('aria-label') || '';
      const actionsMatch = label.match(/\bActions\s+for\b.*?\bby\s+(.+)/i);
      if (actionsMatch) {
        postAuthor = actionsMatch[1].split('·')[0].split('•')[0].trim();
        break;
      }
    }

    // 1c. Aria-labels on A/SVG/IMG elements — profile pictures and profile links
    // Skip the post author (who shared the reel) to find the actual reel creator
    for (const el of allAria) {
      const tag = el.tagName;
      if (tag !== 'A' && tag !== 'SVG' && tag !== 'IMG') continue;
      const raw = (el.getAttribute('aria-label') || '').trim();
      const label = cleanCreatorName(raw);
      if (!label || !isPlausibleCreatorName(label) || label.length > 60 || !/^[A-Z]/.test(label)) continue;
      if (postAuthor && label === postAuthor) continue;
      return label;
    }

    // 2. Anchor Traversal — profile links with text content
    const links = Array.from(node.querySelectorAll('a'));
    for (const link of links) {
      const rawText = (link.innerText || link.textContent || '').trim();
      const text = cleanCreatorName(rawText);
      const href = link.getAttribute('href') || '';
      const hasHovercard = link.hasAttribute('data-hovercard');

      if (!isPlausibleCreatorName(text)) continue;

      if (hasHovercard || ['/groups/', '/user/', '/pages/', '/profile.php', '/reels/', 'instagram.com', '/?id='].some(p => href.includes(p)) ||
          /^https?:\/\/(www\.)?facebook\.com\/[A-Za-z][A-Za-z0-9.]{2,}(?:\?|$)/.test(href)) {
        let cleaned = text.split('·')[0].split('•')[0];
        cleaned = cleaned.split('Posted in')[0].split('shared a')[0];
        cleaned = cleanCreatorName(cleaned.trim());
        if (cleaned && isPlausibleCreatorName(cleaned)) return cleaned;
      }
    }

    // 3. Possessive pattern: "[Name]'s Reel" or "[Name]'s Video"
    for (const el of allAria) {
      const label = el.getAttribute('aria-label') || '';
      const possessiveMatch = label.match(/^([A-Z][\w\s.'-]+?)'?s\s+(Reel|Video|Post)\b/i);
      if (possessiveMatch) {
        const name = possessiveMatch[1].trim();
        if (isPlausibleCreatorName(name)) return name;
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
    
    const id = getReelId(activeReel) || STATS.currentReelId;
    
    // Priority 1: Preserved attributes from placeholder/registry
    let name = activeReel.getAttribute && activeReel.getAttribute('data-ncf-creator');

    // Priority 2: Network-intercepted GraphQL data (authoritative — from actual API response)
    if (!name && id && CREATOR_DATA_MAP.has(id)) {
      const mapName = CREATOR_DATA_MAP.get(id);
      if (isValidCreator(mapName)) {
        name = mapName;
        updateReelRegistry(id, name);
      }
    }

    // Priority 3: DOM scraping (fallback — can pick up wrong elements on timeline/group posts)
    // Only scrape if container has reel-specific content (prevents stale timeline data)
    if (!name && isReelContainerReady(activeReel)) {
      name = getReelAuthor(activeReel);
    }

    // Priority 4: Session registry
    if (!name && id && SESSION_REEL_REGISTRY.has(id)) {
      const regName = SESSION_REEL_REGISTRY.get(id).name;
      if (isValidCreator(regName)) name = regName;
    }

    // Priority 5: Timeline cache (consumed once, only after reload)
    if (!name && id && !isTimelineOriginated()) {
      const cached = consumeTimelineCreator(id);
      if (cached) {
        name = cached;
        updateReelRegistry(id, name);
      }
    }

    // Save discovered name to registry
    if (name && id && isValidCreator(name)) {
      updateReelRegistry(id, name);
    }

    // Timeline save: persist across ?s=single_unit reload
    if (name && id && isValidCreator(name) && isTimelineOriginated()) {
      saveTimelineCreator(id, name);
      log(`Timeline: saved creator "${name}" for ${id}`);
    }

    // v0.8.17: Recovery via alternate metadata (Source 3 "Following [Name]")
    if (!name && STATS.alternateCreator) name = STATS.alternateCreator;

    return name;
  };

  // Create/Update the on-screen debug indicator
  // UI dirty flags for selective rendering (future use). Defaults to full render.
  STATS.uiDirty = STATS.uiDirty || { main: false, manager: false, console: false };

  const setUIDirty = (section) => {
    if (!STATS.uiDirty) STATS.uiDirty = { main: false, manager: false, console: false };
    if (section && STATS.uiDirty.hasOwnProperty(section)) STATS.uiDirty[section] = true;
  };

  const clearUIDirty = (section) => {
    if (!STATS.uiDirty) return;
    if (!section) STATS.uiDirty = { main: false, manager: false, console: false };
    else if (STATS.uiDirty.hasOwnProperty(section)) STATS.uiDirty[section] = false;
  };

  // Optimized Orchestrator: Selective redraw based on dirty flags
  const updateUI = (force = false) => {
    if (force) {
      renderMainHUD();
      renderSecondaryHUD();
      renderConsoleHUD();
      clearUIDirty();
      return;
    }

    if (STATS.uiDirty.main) {
      renderMainHUD();
      clearUIDirty('main');
    }
    if (STATS.uiDirty.manager) {
      renderSecondaryHUD();
      clearUIDirty('manager');
    }
    if (STATS.uiDirty.console) {
      renderConsoleHUD();
      clearUIDirty('console');
    }
  };

  // Compatibility wrapper for full refreshes
  const renderAllUI = () => {
    updateUI(true);
  };

  /**
   * Component: Main HUD (Identity, Genres, Activity Log)
   */
  const renderMainHUD = () => {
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
          if (STATS.isOptionsOpen) { STATS.managingGenre = null; STATS.managingMetaTags = false; STATS.isConsoleOpen = false; setUIDirty('console'); }
          setUIDirty('main'); updateUI();
        } else if (target.id === 'fr-btn-manage-prefixes') {
          STATS.managingMetaTags = !STATS.managingMetaTags;
          if (STATS.managingMetaTags) { STATS.managingGenre = null; STATS.isOptionsOpen = false; STATS.isConsoleOpen = false; setUIDirty('console'); }
          setUIDirty('main'); updateUI();
        } else if (target.id === 'fr-btn-minimize') {
          STATS.isMinimized = !STATS.isMinimized;
          setUIDirty('main'); updateUI();
        } else if (target.id === 'fr-btn-console') {
          STATS.isConsoleOpen = !STATS.isConsoleOpen;
          if (STATS.isConsoleOpen) { STATS.managingGenre = null; STATS.managingMetaTags = false; STATS.isOptionsOpen = false; }
          setUIDirty('main'); setUIDirty('console'); updateUI();
        } else if (target.id === 'fr-btn-block-user') {
          const currentCreator = getCurrentCreatorFromDOM();
          if (isValidCreator(currentCreator) && confirm(`Block creator: "${currentCreator}"?`)) {
            BLOCKED_CREATORS.add(currentCreator);
            saveFilters();
            if (!SETTINGS.hideCounts) {
              STATS.blocked++;
              saveStats();
            }
            STATS.lastBlockedCreator = currentCreator;
        setUIDirty('main');
            // Force override locks for manual action
            STATS.isSkipping = false;
            lastSkippedId = null;
            cachedCreator = null;
            updateUI(true);
            
            // Find the active video to pass to the skip function
            const activeVideo = Array.from(document.querySelectorAll('div[role="main"] video')).find(v => {
              const rect = v.getBoundingClientRect();
              return rect.top >= -100 && rect.top < (win.innerHeight / 2);
            });
            if (STATS.currentReelId) {
              BANNED_VIDEO_IDS.add(STATS.currentReelId);
              evaluateSkipGate(true); // Force evaluation on manual click
            } else { skipToNextReel(activeVideo); }
          } else {
            flashError('Creator name not established!');
          }
        } else if (target.id === 'fr-btn-genre-sort') {
          SETTINGS.genreSortMode = ((SETTINGS.genreSortMode || 0) + 1) % 3;
          saveSettings(); setUIDirty('main'); updateUI();
        } else if (target.id === 'fr-btn-genre-dense') {
          SETTINGS.genreDenseMode = !SETTINGS.genreDenseMode;
          saveSettings(); setUIDirty('main'); updateUI();
        } else if (target.classList.contains('fr-genre-tag')) {
          console.log('[FR-NCF] Genre tag clicked:', target.getAttribute('data-name'));
          const currentCreator = getCurrentCreatorFromDOM();
          // Toggle Logic: Add if missing, remove if present
          const gName = target.getAttribute('data-name');
          if (isValidCreator(currentCreator)) {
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
                setUIDirty('main'); updateUI(); // Trigger animation render
                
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
              } else { setUIDirty('main'); }
            }
            saveFilters();
            updateUI();
          } else {
            flashError('Creator name not established!');
          }
        } else if (target.classList.contains('fr-genre-toggle')) {
          const gName = target.getAttribute('data-name');
          GENRE_DATA[gName].blocked = !GENRE_DATA[gName].blocked;
          saveFilters(); setUIDirty('main'); updateUI();
        }
      };

      ui.oncontextmenu = (e) => {
        const blockBtn = e.target.closest('#fr-btn-block-user');
        if (blockBtn) {
          e.preventDefault();
          const menu = document.createElement('div');
          menu.id = 'fr-ctx-menu'; menu.style.top = `${e.clientY}px`; menu.style.left = `${e.clientX}px`;
          const item = document.createElement('button'); item.className = 'fr-ctx-item'; item.textContent = 'Manage Creators';
          item.onmousedown = (ev) => { ev.stopPropagation(); STATS.managingGenre = 'Just Blocked'; STATS.managerPage = 0; STATS.isOptionsOpen = false; STATS.isConsoleOpen = false; STATS.managingMetaTags = false; updateUI(true); menu.remove(); };
          menu.appendChild(item); document.body.appendChild(menu);
          return;
        }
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
                updateUI(true);
              }
            }
          }));

          menu.appendChild(createItem('Manage Creators', () => {
            const event = window.event; if (event) event.stopPropagation();
            STATS.managingGenre = gName;
            STATS.managerPage = 0;
            STATS.isOptionsOpen = false;
            STATS.isConsoleOpen = false;
            STATS.managingMetaTags = false;
            updateUI(true);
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
            updateUI(true);
          }));
        }

        document.body.appendChild(menu);

        // Close menu on click-away
        const closer = (ev) => { if (!menu.contains(ev.target)) { menu.remove(); window.removeEventListener('mousedown', closer); } };
        window.addEventListener('mousedown', closer);
      };

      (document.body || win.document.documentElement).appendChild(ui);
    }

    ui.style.display = (win.location.href.includes('reel') ? 'block' : 'none');
    ui.classList.toggle('minimized', STATS.isMinimized);
    ui.classList.toggle('fr-genre-dense', SETTINGS.genreDenseMode);

    if (STATS.isMinimized) {
      const minStats = [];
      if (!SETTINGS.hideCounts) minStats.push(`BLKD: ${STATS.blocked}`);
      if (!SETTINGS.hideCurr) minStats.push(`CURR: ${currentCreator || 'None'}`);
      ui.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="font-size:10px;">R.Filter ✔️</strong>
          <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:14px; padding:0 5px;" title="Restore">□</button>
        </div>
        ${minStats.length > 0 ? `<div style="font-size:9px; color:#aaa; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${minStats.join(' | ')}</div>` : ''}`;
      return;
    }

    const titleText = `R.Filter ${GM_info.script.version} ✔️`;
    const statusIcons = (STATS.isLiked ? ' 👍' : '') + 
                        (STATS.isVerified ? ' <span style="color:#2196F3; font-weight:bold;">[Verified]</span>' : '') + 
                        (STATS.isFollowing ? ' <span style="color:#0f4; font-weight:bold;">[Following]</span>' : '');

    let displayCreator = currentCreator
      || (STATS.authorRetryCount >= 30 ? '<span style="color:#f66">Not Found</span>'
      : STATS.authorRetryCount > 0 ? '<span style="color:orange">Searching...</span>'
      : '<span style="color:gray">Not Detected</span>');
    if (STATS.isVerified) displayCreator += ` <span style="color:#2196F3; font-weight:bold;">✓</span>`;
    if (STATS.isFollowing) displayCreator += ` <span style="color:#0f4; font-weight:bold;">~</span>`;

    const prevEntry = STATS.previousReelId ? SESSION_REEL_REGISTRY.get(STATS.previousReelId) : null;
    const lastDisplay = (prevEntry && prevEntry.name && !['none', 'Searching...', 'Unknown'].includes(prevEntry.name)) 
                        ? prevEntry.name : (STATS.lastBlockedCreator || 'None');

    const genreKeys = Object.keys(GENRE_DATA);
    if (SETTINGS.genreSortMode === 1) genreKeys.sort((a, b) => a.localeCompare(b));
    else if (SETTINGS.genreSortMode === 2) genreKeys.sort((a, b) => b.localeCompare(a));

    const displayMetaRaw = STATS.lastMetaContext || (STATS.authorRetryCount > 0 ? 'Searching...' : 'None yet');
    const displayMetaHtml = (displayMetaRaw === 'Searching...' || displayMetaRaw === 'None yet') ? displayMetaRaw : 
      String(displayMetaRaw).replace(/&(?!amp;|lt;|gt;|quot;|#\d+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/(#\w[\w-]*)/g, '<span style="color:#ff7a00;">$1</span>').replace(/\n/g, '<br>');

    let genreHtml = `<div style="margin-top:2px; display:flex; align-items:center; gap:6px;" class="fr-genre-container">
      <strong style="font-size:13px;">GENRES:</strong>
      <button id="fr-btn-genre-sort" title="Toggle Sort" class="fr-btn-mini">${['OFF', 'A-Z', 'Z-A'][SETTINGS.genreSortMode || 0]}</button>
      <button id="fr-btn-genre-dense" title="Toggle Density" class="fr-btn-mini">${SETTINGS.genreDenseMode ? 'LRG' : 'STD'}</button>
    </div>`;

    genreKeys.forEach(name => {
      const g = GENRE_DATA[name];
      const isMatch = currentCreator && GENRE_CREATOR_SETS.get(name)?.has(currentCreator);
      const isBlocked = g.blocked;
      let tagClasses = ['fr-genre-tag'];
      if (name === STATS.managingGenre) tagClasses.push('managing');
      if (isMatch) tagClasses.push(isBlocked ? 'blocked' : 'match');
      if (isBlocked) tagClasses.push('blocked');
      if (name === STATS.animatingGenreName) tagClasses.push('fr-ncf-flash-blocked');

      genreHtml += `
        <div style="display:flex; align-items:center; margin-top:${SETTINGS.genreDenseMode ? '0' : '2px'};">
          <button class="${tagClasses.join(' ')}" data-name="${name}" style="flex-grow:1;">+ ${name} (${g.creators.length})</button>
          <button class="fr-genre-toggle ${isBlocked ? 'blocked' : 'fr-btn-main'}" data-name="${name}">${isBlocked ? 'BLOCKED' : 'BLOCK'}</button>
        </div>`;
    });

    ui.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
        <strong>${titleText}</strong>
        <div>
          <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:16px; padding:0 5px;">_</button>
          <button id="fr-btn-console" style="background:none; border:none; color:${STATS.isConsoleOpen ? '#ff0' : '#0f4'}; cursor:pointer; font-size:16px; padding:0 5px;">◆</button>
          <button id="fr-btn-menu-toggle" style="background:none; border:none; color:${STATS.isOptionsOpen ? '#ff0' : '#0f4'}; cursor:pointer; font-size:16px; padding:0 5px;">☰</button>
        </div>
      </div>
      ${SETTINGS.hideCounts ? '' : `<div id="fr-stats-container" class="fr-stats-container">REQS: ${STATS.requests} | SEEN: ${STATS.total} | BLKD: ${STATS.blocked}</div>`}
      <span style="color:yellow; margin-left:5px;">${STATS.error}</span><br>
      ${SETTINGS.hideCurr ? '' : `CURR: <span style="color:#2196F3">${displayCreator}</span><br>`}
      ${SETTINGS.hideLast ? '' : `LAST: <span style="color:#ff4141">${lastDisplay}</span><br>`}
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
        <button id="fr-btn-block-user" class="fr-genre-tag blocked${currentCreator && BLOCKED_CREATORS.has(currentCreator) ? ' match' : ''}" 
                style="margin:0; font-size:${SETTINGS.genreDenseMode ? '14px' : '10px'}; padding:2px 6px; flex-shrink:0;">
          Block Current
        </button>
        <div style="font-size:10px; white-space:nowrap; overflow:hidden;">${statusIcons}</div>
      </div>
      <div class="fr-meta-section"><strong style="font-size:13px; color:#fff;">Meta:</strong> <button id="fr-btn-manage-prefixes" class="fr-btn-mini">Meta tags</button></div>
      <div class="fr-meta-display">${displayMetaHtml}</div>
      ${genreHtml}
      <div class="fr-log-container"><div style="color:#aaa; font-weight:bold; font-size:10px;">ACTIVITY LOG:</div>
      <div id="fr-log-entries" style="display:flex; flex-direction:column; gap:2px;">
        ${STATS.log.map(entry => `<div class="fr-log-entry">${entry}</div>`).join('')}
      </div></div>`;

    if (STATS.isOptionsOpen || STATS.managingGenre || STATS.managingMetaTags) setUIDirty('manager');
    if (STATS.isConsoleOpen) setUIDirty('console');
  };

  /**
   * Component: Secondary HUD (Options/Manager)
   */
  const renderSecondaryHUD = () => {
    let manager = document.getElementById('fr-secondary-hud');
    const mainHUD = document.getElementById('fr-ncf-overlay');
    if (!mainHUD) return;
    const mainRect = mainHUD.getBoundingClientRect();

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
                         e.target.closest('#fr-set-debug-mode');
          if (!target) return;

          if (target.id === 'fr-manager-close') {
            STATS.managingGenre = null; STATS.isOptionsOpen = false; STATS.managingMetaTags = false;
            updateUI(true);
          } else if (target.id === 'fr-manager-prev') {
            STATS.managerPage = Math.max(0, STATS.managerPage - 1); setUIDirty('manager'); updateUI();
          } else if (target.id === 'fr-manager-next') {
            const listLen = STATS.managingGenre === 'Just Blocked' ? BLOCKED_CREATORS.size : (GENRE_DATA[STATS.managingGenre]?.creators.length || 0);
            if ((STATS.managerPage + 1) * 20 < listLen) STATS.managerPage++; setUIDirty('manager'); updateUI();
          } else if (target.classList.contains('fr-manager-remove')) {
            const nameToRemove = target.getAttribute('data-name');
            if (STATS.managingGenre === 'Just Blocked') BLOCKED_CREATORS.delete(nameToRemove);
            else GENRE_DATA[STATS.managingGenre].creators = GENRE_DATA[STATS.managingGenre].creators.filter(c => c !== nameToRemove);
            cachedCreator = null;
            saveFilters(); setUIDirty('manager'); setUIDirty('main'); updateUI();
          } else if (target.classList.contains('fr-meta-tag-remove')) {
            const tag = target.getAttribute('data-tag');
            META_TEXT_TAGS.delete(tag);
            saveFilters(); setUIDirty('manager'); updateUI();
          } else if (target.id === 'fr-btn-add-meta-tag') {
            const tag = prompt('Add Meta Text Tag (e.g. "May be"):');
            if (tag) {
              META_TEXT_TAGS.add(tag); saveFilters(); setUIDirty('manager'); updateUI();
            }
          } else if (target.id === 'fr-set-hide-counts') {
            SETTINGS.hideCounts = !SETTINGS.hideCounts; saveSettings(); setUIDirty('main'); updateUI();
          } else if (target.id === 'fr-set-hide-curr') {
            SETTINGS.hideCurr = !SETTINGS.hideCurr; saveSettings(); setUIDirty('main'); updateUI();
          } else if (target.id === 'fr-set-hide-last') {
            SETTINGS.hideLast = !SETTINGS.hideLast; saveSettings(); setUIDirty('main'); updateUI();
          } else if (target.id === 'fr-btn-new-genre') {
            const name = prompt('New Genre Name:');
            if (name && !GENRE_DATA[name]) {
              GENRE_DATA[name] = { blocked: false, creators: [] }; saveFilters(); setUIDirty('main'); setUIDirty('manager'); updateUI();
            }
          } else if (target.id === 'fr-btn-export') {
            const config = {
              creators: [...BLOCKED_CREATORS],
              meta_tags: [...META_TEXT_TAGS],
              genres: GENRE_DATA,
              version: GM_info.script.version
            };
            const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = win.document.createElement('a');
            a.href = url;
            a.download = `fb_reels_filter_backup_${new Date().toISOString().split('T')[0]}.json`;
            (document.body || document.documentElement).appendChild(a); a.click(); a.remove();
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
            const patternReport = generatePatternReport();
            const blob = new Blob([patternReport], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = win.document.createElement('a');
            a.href = url;
            a.download = `fb_reels_patterns_${new Date().toISOString().split('T')[0]}_${Date.now()}.txt`;
            a.click();
            URL.revokeObjectURL(url);
            flashError('Pattern report downloaded!');
          } else if (target.id === 'fr-btn-dump-debug') {
            collectDebugSnapshot(getActiveReel(), STATS.currentReelId, 'manual_button');
            downloadDebugDump();
          } else if (target.id === 'fr-set-debug-mode') {
            SETTINGS.debugMode = !SETTINGS.debugMode; saveSettings();
            flashError(`Debug mode: ${SETTINGS.debugMode ? 'ON' : 'OFF'}`);
          }
        };
      }

      manager.style.left = (mainRect.right + 20) + 'px';
      manager.classList.toggle('fr-genre-dense', SETTINGS.genreDenseMode);
      const savedScrollTop = manager.scrollTop;

      if (STATS.managingGenre) {
        const fullList = STATS.managingGenre === 'Just Blocked' ? [...BLOCKED_CREATORS] : (GENRE_DATA[STATS.managingGenre]?.creators || []);
        const page = STATS.managerPage || 0;
        const paginated = fullList.slice(page * 20, (page + 1) * 20);
        const listHtml = paginated.map(c => `<div class="fr-secondary-item"><span>${c}</span><button class="fr-manager-remove" data-name="${c}" style="background:none; border:none; color:#ff4141; cursor:pointer; font-size:10px;">[X]</button></div>`).join('');
        const navHtml = `<div style="display:flex; justify-content:space-between; margin-top:8px; padding-top:5px; border-top:1px solid #333;">
          <button id="fr-manager-prev" class="fr-nav-btn" ${page===0?'disabled':''}>&lt; Prev</button><span style="font-size:9px;">${page+1}/${Math.ceil(fullList.length/20)||1}</span><button id="fr-manager-next" class="fr-nav-btn" ${(page+1)*20>=fullList.length?'disabled':''}>Next &gt;</button></div>`;
        manager.innerHTML = `<div class="fr-secondary-header"><strong style="color:#2196F3;">${STATS.managingGenre}</strong><button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button></div><div>${listHtml || '<div style="color:gray; font-style:italic;">No creators</div>'}</div>${navHtml}`;
      } else if (STATS.managingMetaTags) {
        const metaTagsHtml = [...META_TEXT_TAGS].map(t => `<div class="fr-secondary-item"><span style="font-size:9px; color:#fff;">${t}</span><button class="fr-meta-tag-remove fr-btn-main" data-tag="${t}" style="color:#ff4141; border-color:#411;">DEL</button></div>`).join('');
        manager.innerHTML = `<div class="fr-secondary-header meta"><strong style="color:#ffff00;">META TEXT TAGS</strong><button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button></div><div style="max-height: 200px; overflow-y: auto; margin-bottom: 8px;">${metaTagsHtml || '<div style="color:gray; font-style:italic;">No tags defined</div>'}</div><button id="fr-btn-add-meta-tag" class="fr-btn-main" style="width:100%;">+ Add Meta Tag</button>`;
      } else if (STATS.isOptionsOpen) {
        manager.innerHTML = `<div class="fr-secondary-header meta"><strong style="color:#ffff00;">OPTIONS</strong><button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button></div><div class="fr-option-row" id="fr-set-hide-counts"><input type="checkbox" ${SETTINGS.hideCounts ? 'checked' : ''}><span>?hide counts</span></div><div class="fr-option-row" id="fr-set-hide-curr"><input type="checkbox" ${SETTINGS.hideCurr ? 'checked' : ''}><span>?hide current</span></div><div class="fr-option-row" id="fr-set-hide-last" style="margin-bottom:10px;"><input type="checkbox" ${SETTINGS.hideLast ? 'checked' : ''}><span>?hide last</span></div><div class="fr-option-row" id="fr-set-debug-mode"><input type="checkbox" ${SETTINGS.debugMode ? 'checked' : ''}><span>🔍 Debug Mode</span></div><div style="display:flex; flex-direction:column; gap:4px; border-top:1px solid #333; padding-top:8px;" class="fr-btn-column"><button id="fr-btn-new-genre" class="fr-btn-main" style="width:100%;">+ New Genre</button><button id="fr-btn-export" class="fr-btn-main" style="width:100%;">Export JSON</button><button id="fr-btn-import" class="fr-btn-main" style="width:100%;">Import JSON</button><button id="fr-btn-pattern-report" class="fr-btn-main" style="width:100%; background:#516; border-color:#8f6;">🧬 Patterns</button><button id="fr-btn-dump-debug" class="fr-btn-main" style="width:100%; background:#535; border-color:#8a8;">Dump Debug</button></div>`;
      }
      manager.scrollTop = savedScrollTop;
    } else if (manager) {
      manager.remove();
    }
  };

  // Click-Outside Listener for Secondary HUD
  document.addEventListener('mousedown', (e) => {
    const manager = document.getElementById('fr-secondary-hud');
    const hud = document.getElementById('fr-ncf-overlay');
    if (manager && !manager.contains(e.target) && hud && !hud.contains(e.target)) {
      STATS.managingGenre = null; STATS.isOptionsOpen = STATS.managingMetaTags = false;
      updateUI(true);
    }
  });

  /**
   * Component: Console HUD
   */
  const renderConsoleHUD = () => {
    const mainHUD = document.getElementById('fr-ncf-overlay');
    const mainRect = mainHUD?.getBoundingClientRect() || { right: 20 };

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
              setUIDirty('main'); updateUI();
            } else if (target.id === 'fr-console-clear') {
              if (STATS.consoleMode === 'text') STATS.discoveredTextStream = [];
              else if (STATS.consoleMode === 'reelid') STATS.reelIdLogs = [];
              else STATS.consoleLogs = [];
              setUIDirty('console'); updateUI();
            } else if (target.id === 'fr-console-mode-toggle') {
              if (STATS.consoleMode === 'logs') STATS.consoleMode = 'text';
              else if (STATS.consoleMode === 'text') STATS.consoleMode = 'reelid';
              else STATS.consoleMode = 'logs';
              setUIDirty('console'); updateUI();
            }
          } else if (e.target.id === 'fr-console-header-ui' || e.target.closest('#fr-console-header-ui')) {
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

      if (!consoleHud.querySelector('#fr-console-scroll')) {
        consoleHud.innerHTML = `<div id="fr-console-header-ui" class="fr-console-header"></div><div id="fr-console-summary-ui"></div><div id="fr-meta-options-ctx-menu-container"></div><div id="fr-console-scroll"></div><div id="fr-console-resize-handle" class="fr-console-resize-handle"></div>`;
      }

      const scrollArea = consoleHud.querySelector('#fr-console-scroll');
      const wasPinned = scrollArea.scrollHeight - scrollArea.scrollTop - scrollArea.clientHeight < 50;

      consoleHud.querySelector('#fr-console-header-ui').innerHTML = `<div style="display:flex; flex-direction:column; width:100%;"><div style="display:flex; justify-content:space-between; align-items:center; width:100%;"><strong style="color:#0f4; font-size:10px;">🔬 Console [${wasPinned ? 'LIVE' : 'PAUSED'}]</strong><div style="margin-right:40px; display:flex; gap:4px;"><button id="fr-console-mode-toggle" style="background:${STATS.consoleMode === 'text' ? '#330' : (STATS.consoleMode === 'reelid' ? '#303' : '#033')}; border:1px solid #0f4; color:#0f4; cursor:pointer; padding:2px 4px; font-size:8px;">${STATS.consoleMode.toUpperCase()}</button><button id="fr-console-clear" style="background:#330; border:1px solid #0f4; color:#0f4; cursor:pointer; padding:2px 4px; font-size:9px;">Clr</button><button id="fr-console-close" style="background:#330; border:1px solid #0f4; color:#0f4; cursor:pointer; padding:2px 4px; font-size:9px;">X</button></div></div>${STATS.consoleMode === 'text' ? `<div id="fr-meta-options-label" style="color:#0f4; cursor:context-menu; font-size:9px; border-top:1px solid #222; margin-top:4px; padding-top:2px; text-align:right; margin-right:40px;">MetaSourceOptions</div>` : ''}</div>`;
      consoleHud.querySelector('#fr-console-summary-ui').innerHTML = `<div class="fr-console-summary ${wasPinned ? '' : 'paused'}">${wasPinned ? 'Real-time updates active.' : 'Viewing history - Scroll to bottom to resume.'}<br>Stream: ${STATS.consoleMode === 'text' ? STATS.discoveredTextStream.length : (STATS.consoleMode === 'reelid' ? STATS.reelIdLogs.length : STATS.consoleLogs.length)}/100</div>`;

      const logLength = STATS.consoleMode === 'text' ? STATS.discoveredTextStream.length : (STATS.consoleMode === 'reelid' ? STATS.reelIdLogs.length : STATS.consoleLogs.length);
      if (wasPinned || scrollArea.innerHTML.includes('Waiting')) {
        let contentDisplay = '';
        if (STATS.consoleMode === 'text') contentDisplay = STATS.discoveredTextStream.slice(-60).map(t => `<div class="fr-log-text-entry">${t}</div>`).join('') || '<div style="color:#666; padding:10px;">Waiting for text...</div>';
        else if (STATS.consoleMode === 'reelid') contentDisplay = STATS.reelIdLogs.slice(-60).map(l => `<div class="fr-log-id-entry">${l}</div>`).join('') || '<div style="color:#666; padding:10px;">Waiting for ReelIDs...</div>';
        else contentDisplay = STATS.consoleLogs.slice(-60).map(l => `<div class="fr-log-debug-entry">${l}</div>`).join('') || '<div style="color:#666; padding:10px;">No logs yet...</div>';

        if (scrollArea.getAttribute('data-last-mode') !== STATS.consoleMode || scrollArea.getAttribute('data-last-count') !== String(logLength)) {
          scrollArea.innerHTML = contentDisplay; scrollArea.scrollTop = scrollArea.scrollHeight;
          scrollArea.setAttribute('data-last-mode', STATS.consoleMode); scrollArea.setAttribute('data-last-count', logLength);
        }
      }
    } else if (consoleHud) {
      consoleHud.remove();
    }
  };

  /**
   * Deeply scans an object for Reel/Video nodes and filters them.
   */
  // Helper: Keep map sizes bounded
  const maintainMapSize = (map, max = 500) => {
    try {
      if (map.size > max) map.delete(map.keys().next().value);
    } catch (e) { /* noop */ }
  };

  // Helper: Extract common reel info and perform caching
  const extractReelInfo = (obj) => {
    if (!obj || typeof obj !== 'object') return { isReel: false };

    // Object Pollution Guard: Discard Audio/Music/Ads immediately
    const NOISE_TYPES = ['Audio', 'FBShortsAudio', 'Music', 'MusicVideo', 'Ad', 'Promotion'];
    if (NOISE_TYPES.includes(obj.__typename)) return { isReel: false };

    // Strict Typename Verification
    // "Video" included for timeline-originated reels where data is under attachments[0].media
    const VALID_REEL_TYPES = ['ShortFormVideoContext', 'FBShortsReel', 'Reel', 'Video'];
    const isReel = VALID_REEL_TYPES.includes(obj.__typename);
    if (!isReel) return { isReel: false };

    // For "Video" typename, require owner.name to avoid matching random video objects
    if (obj.__typename === 'Video' && !obj.owner?.name) return { isReel: false };

    const videoId = obj.video_id || obj.id || null;
    const creatorName = (
      obj.actors?.[0]?.name ||
      obj.owner?.name || obj.author?.name || obj.video_owner?.name ||
      obj.owner?.display_name || obj.user?.name || obj.owner?.id ||
      obj.persona?.name ||
      // Timeline-originated fields: post-based GraphQL responses
      obj.creation_story?.actor?.name ||
      obj.attachments?.[0]?.media?.owner?.name ||
      obj.comet_sections?.content?.story?.comet_sections?.actor_photo?.story?.actor?.name ||
      obj.structured_informations?.[0]?.title?.text ||
      ''
    ).trim();

    const msgText = obj.message?.text || '';
    const hashtags = obj.message?.ranges?.map(r => r.entity?.name).filter(Boolean).join(' ') || '';
    const combinedMeta = (msgText + ' ' + hashtags).trim();

    // Cache mappings centrally
    if (videoId) {
      if (creatorName) CREATOR_DATA_MAP.set(videoId, creatorName);
      if (combinedMeta) METADATA_MAP.set(videoId, combinedMeta);
      maintainMapSize(CREATOR_DATA_MAP); maintainMapSize(METADATA_MAP);
    }

    setUIDirty('main');

    const isMetaMatch = combinedMeta && isMetaTagMatch(combinedMeta);
    const matchedGenreName = creatorName ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_CREATOR_SETS.get(gName)?.has(creatorName)
    ) : null;

    return { isReel: true, videoId, creatorName, combinedMeta, isMetaMatch, isInBlockedGenre: !!matchedGenreName, matchedGenreName };
  };

  const processDataNode = (obj) => {
    if (!obj || typeof obj !== 'object') return obj;

    // If this is an edge/node structure, recurse into the node
    if (obj.node && typeof obj.node === 'object') {
      obj.node = processDataNode(obj.node);
      return obj.node === null ? null : obj;
    }

    // Handle arrays early
    if (Array.isArray(obj)) return obj.map(processDataNode).filter(item => item !== null);

    // Extract reel info and centralize caching
    const info = extractReelInfo(obj);
    if (info.isReel) {
      const { videoId, creatorName, combinedMeta, isMetaMatch, isInBlockedGenre, matchedGenreName } = info;

      const shouldBlock = BLOCKED_CREATORS.has(creatorName) || isInBlockedGenre || isMetaMatch;
      if (shouldBlock) {
        if (videoId && !BANNED_VIDEO_IDS.has(videoId)) {
          BANNED_VIDEO_IDS.add(videoId);
        if (!SETTINGS.hideCounts) { STATS.blocked++; saveStats(); }
          STATS.lastBlockedCreator = creatorName || 'Unknown';
          const reason = isMetaMatch ? 'Meta' : (matchedGenreName || 'Creator');
          addToLog(creatorName || 'Unknown', reason, 'network');
        }
        console.log(`[FR-NCF] Filtered Reel from: ${creatorName}`);
        return null;
      }
    }

    // Recurse into nested objects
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
        } catch (e) { return chunk; }
      }).filter(c => c !== null);

      setUIDirty('main');
      setUIDirty('console');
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
        setUIDirty('main');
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

  // Small helpers to keep `checkAndEnforceSkip` concise but behavior-preserving
  const getEffectiveId = (activeReel) => {
    const reelId = getReelId(activeReel);
    const urlId = win.location.href.match(/\/reels\/(\d+)/)?.[1];
    const physicalId = (reelId && reelId !== 'searching') ? reelId : null;
    return physicalId || (urlId || (activeReel ? 'searching' : 'none'));
  };

  const calcBlockInfo = (reelId, currentCreator) => {
    const matchedGenre = currentCreator ? Object.keys(GENRE_DATA).find(gName => 
      GENRE_DATA[gName].blocked && GENRE_CREATOR_SETS.get(gName)?.has(currentCreator)
    ) : null;
    const isBlockedDirectly = currentCreator && BLOCKED_CREATORS.has(currentCreator);
    const isBannedId = reelId && BANNED_VIDEO_IDS.has(reelId);
    const shouldBlock = isBannedId || isBlockedDirectly || !!matchedGenre;
    const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : (matchedGenre || 'Filtered'));
    return { matchedGenre, isBlockedDirectly, isBannedId, shouldBlock, reason };
  };

  // --- Debug Dump System ---
  // Collects diagnostic snapshots when creator detection fails, downloadable as a file
  const DEBUG_DUMP_LINES = [];
  let debugDumpCount = 0;

  const collectDebugSnapshot = (activeReel, reelId, trigger) => {
    const lines = [];
    const ts = new Date().toISOString();
    lines.push(`\n=== DEBUG SNAPSHOT [${trigger}] at ${ts} ===`);
    lines.push(`URL: ${win.location.href}`);
    lines.push(`Current Reel ID: ${reelId || '(none)'}`);
    lines.push(`Current Creator: ${getCachedCreator() || '(null)'}`);
    lines.push(`authorRetryCount: ${STATS.authorRetryCount}`);

    // Network map & registry
    const mapEntry = CREATOR_DATA_MAP.get(reelId);
    lines.push(`CREATOR_DATA_MAP[${reelId}]: ${mapEntry || '(none)'}`);
    const regEntry = SESSION_REEL_REGISTRY.get(reelId);
    lines.push(`REGISTRY[${reelId}]: name=${regEntry?.name || '(none)'}, blocked=${regEntry?.isBlocked || false}`);

    // Banned IDs
    lines.push(`BANNED_VIDEO_IDS has reelId: ${BANNED_VIDEO_IDS.has(reelId)}`);
    lines.push(`BLOCKED_CREATORS size: ${BLOCKED_CREATORS.size}`);

    if (activeReel) {
      lines.push(`\n--- Active Reel Container ---`);
      lines.push(`tagName: ${activeReel.tagName}, role: ${activeReel.getAttribute('role') || '(none)'}`);
      lines.push(`data-ncf-creator: ${activeReel.getAttribute('data-ncf-creator') || '(none)'}`);
      lines.push(`data-ncf-id: ${activeReel.getAttribute('data-ncf-id') || '(none)'}`);
      lines.push(`data-video-id: ${activeReel.getAttribute('data-video-id') || '(none)'}`);

      // ARIA labels
      const ariaEls = activeReel.querySelectorAll('[aria-label]');
      lines.push(`\naria-label elements: ${ariaEls.length}`);
      ariaEls.forEach((el, i) => {
        if (i < 12) lines.push(`  [${i}] ${el.tagName}: "${el.getAttribute('aria-label')}"`);
      });

      // Anchors
      const anchors = activeReel.querySelectorAll('a');
      lines.push(`\nanchor elements: ${anchors.length}`);
      anchors.forEach((a, i) => {
        if (i < 12) {
          const href = (a.getAttribute('href') || '').substring(0, 80);
          const text = (a.textContent || '').trim().substring(0, 50);
          const hc = a.hasAttribute('data-hovercard') ? ' [hovercard]' : '';
          lines.push(`  [${i}] href="${href}" text="${text}"${hc}`);
        }
      });

      // Hovercards
      const hovercards = activeReel.querySelectorAll('[data-hovercard]');
      lines.push(`\nhovercard elements: ${hovercards.length}`);

      // Data attributes on container
      const dataAttrs = [];
      for (const attr of activeReel.attributes) {
        if (attr.name.startsWith('data-')) dataAttrs.push(`${attr.name}="${attr.value}"`);
      }
      lines.push(`\ndata-* attributes on container: ${dataAttrs.length}`);
      dataAttrs.forEach((da, i) => { if (i < 10) lines.push(`  ${da}`); });

      // First-level children summary
      const children = activeReel.children;
      lines.push(`\nfirst-level children: ${children.length}`);
      for (let i = 0; i < Math.min(8, children.length); i++) {
        const c = children[i];
        const role = c.getAttribute('role') || '';
        const aria = c.getAttribute('aria-label') || '';
        lines.push(`  [${i}] ${c.tagName}${role ? ' role=' + role : ''}${aria ? ' aria="' + aria.substring(0, 60) + '"' : ''}`);
      }
    } else {
      lines.push(`\n--- No activeReel found ---`);
    }

    // Recent CREATOR_DATA_MAP entries for context
    lines.push(`\n--- Recent CREATOR_DATA_MAP entries (last 5) ---`);
    let count = 0;
    const entries = [...CREATOR_DATA_MAP.entries()].slice(-5);
    entries.forEach(([id, name]) => { lines.push(`  ${id} -> ${name}`); count++; });
    if (count === 0) lines.push(`  (map is empty)`);

    DEBUG_DUMP_LINES.push(lines.join('\n'));
    debugDumpCount++;
    log(`Debug snapshot collected (${debugDumpCount} total): ${trigger}`);
  };

  const downloadDebugDump = () => {
    if (DEBUG_DUMP_LINES.length === 0) {
      flashError('No debug data collected yet!');
      return;
    }
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const header = [
      `Facebook Reel NCF - Debug Dump`,
      `Generated: ${now.toISOString()}`,
      `Script Version: 1.2.1`,
      `Snapshots collected: ${DEBUG_DUMP_LINES.length}`,
      `URL at dump time: ${win.location.href}`,
      `${'='.repeat(60)}`
    ].join('\n');

    const body = header + '\n\n' + DEBUG_DUMP_LINES.join('\n\n' + '='.repeat(60) + '\n\n');
    const blob = new Blob([body], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ReelFilterDump-${dateStr}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    log(`Debug dump downloaded: ReelFilterDump-${dateStr}.txt (${DEBUG_DUMP_LINES.length} snapshots)`);
  };

  /**
   * Logic to check the current Reel and skip if necessary
   */
  let lastKnownUrl = '';
  const checkAndEnforceSkip = () => {
    const activeReel = getActiveReel();
    const reelId = getReelId(activeReel);
    const media = activeReel?.querySelector('video, audio');

    // URL change = different reel. Force full cache invalidation.
    const currentUrl = win.location.href;
    if (currentUrl !== lastKnownUrl) {
      log(`URL changed: ${lastKnownUrl.substring(0, 60)} -> ${currentUrl.substring(0, 60)}`);
      lastKnownUrl = currentUrl;
      cachedCreator = null;
      lastCachedId = null;
      STATS.authorRetryCount = 0;
      STATS.lastMetaContext = null;
      if (STATS.activeMetadataSet) STATS.activeMetadataSet = new Set();
    }

    // --- 0.7.8 Simplified Identity Tracking ---
    const effectiveId = getEffectiveId(activeReel);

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
        const timelineCached = !isTimelineOriginated() ? consumeTimelineCreator(effectiveId) : null;
        if (timelineCached) log(`Timeline cache consumed: ${effectiveId} -> ${timelineCached}`);
        const networkName = isValidCreator(CREATOR_DATA_MAP.get(effectiveId)) ? CREATOR_DATA_MAP.get(effectiveId) : null;
        // Priority: registry (if valid) > network map > timeline cache > searching
        const registryName = (registryEntry?.name && isValidCreator(registryEntry.name)) ? registryEntry.name : null;
        let currentName = registryName
          || networkName
          || timelineCached
          || 'Searching...';

      // Log source of name resolution for debugging
      if (currentName !== 'Searching...') {
        const source = registryName ? 'registry' : networkName ? 'network' : timelineCached ? 'timeline-cache' : 'dom';
        log(`Identity resolved [${source}]: ${effectiveId} -> ${currentName}`);
      }

      // Only trust the DOM for the name if the physical card ID matches our effective identity
      // AND the container has actual reel content (not stale timeline DOM)
      if (currentName === 'Searching...' && getReelId(activeReel) === effectiveId && isReelContainerReady(activeReel)) {
          currentName = getReelAuthor(activeReel) || 'Searching...';
          if (currentName !== 'Searching...') log(`Identity resolved [dom]: ${effectiveId} -> ${currentName}`);
      }

      // Stale name detection: if CURR matches LAST for a different reel ID, it's likely wrong
      const departingName = departingId ? SESSION_REEL_REGISTRY.get(departingId)?.name : null;
      if (currentName !== 'Searching...' && departingName && currentName === departingName && effectiveId !== departingId) {
        log(`Stale name detected: "${currentName}" matches previous reel — forcing rescan`);
        currentName = 'Searching...';
        // Clear sources that returned the stale name
        if (registryName) SESSION_REEL_REGISTRY.delete(effectiveId);
        if (networkName) CREATOR_DATA_MAP.delete(effectiveId);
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
      
      setUIDirty('main');
      updateUI();

      // React Sync: Force follow-up scans to catch delayed DOM updates
      setTimeout(() => { cachedCreator = null; setUIDirty('main'); updateUI(); }, 300);
      setTimeout(() => { cachedCreator = null; setUIDirty('main'); updateUI(); }, 800); 
    } else if (media && media.src && media.src !== STATS.currentVideoSrc) {
      // Backup Detection: Video source changed — new reel even if ID didn't change
      // This handles timeline-originated reels where the URL-based ID stays the same
      log(`Video source changed: ${STATS.currentVideoSrc?.substring(0, 40)} -> ${media.src?.substring(0, 40)}`);
      STATS.currentVideoSrc = media.src;
      cachedCreator = null;
      STATS.authorRetryCount = 0;
      STATS.lastMetaContext = null;
      STATS.activeMetadataSet?.clear?.();
      // Force re-detection on next heartbeat
      setTimeout(() => { cachedCreator = null; setUIDirty('main'); updateUI(); }, 300);
      setTimeout(() => { cachedCreator = null; setUIDirty('main'); updateUI(); }, 800);
      setUIDirty('main');
      updateUI();
    }

    const currentCreator = STATS.isSkipping ? null : getCachedCreator();

    // Stale name check: if CURR matches LAST for different reel IDs, rescan
    if (currentCreator && STATS.previousReelId && STATS.previousReelId !== STATS.currentReelId) {
      const prevName = SESSION_REEL_REGISTRY.get(STATS.previousReelId)?.name;
      if (prevName && currentCreator === prevName) {
        log(`Stale name detected in heartbeat: "${currentCreator}" matches previous reel ${STATS.previousReelId} — rescan`);
        cachedCreator = null;
        lastCachedId = null;
        SESSION_REEL_REGISTRY.delete(STATS.currentReelId);
        CREATOR_DATA_MAP.delete(STATS.currentReelId);
        return; // Skip this heartbeat, next cycle will rescan
      }
    }
    
    // Record current creator in registry for persistent identity
    if (reelId && currentCreator) {
      updateReelRegistry(reelId, currentCreator); 
      logReelState(reelId, currentCreator);
      // Timeline persistence: save creator across ?s=single_unit reload
      if (isValidCreator(currentCreator) && isTimelineOriginated()) {
        saveTimelineCreator(reelId, currentCreator);
      }
      setUIDirty('main');
      updateUI(); // Trigger redraw now that identity is confirmed
    }

    // --- PHASE 3: SKIP ENFORCEMENT (Gated) ---
    // CRITICAL GATE: Don't enforce skip while user is scrolling
    if (!ScrollStateManager.canEvaluateSkip()) {
      return;
    }

    if (win.location.href.includes('reel') && currentCreator) {
      const { matchedGenre, isBlockedDirectly, isBannedId, shouldBlock, reason } = calcBlockInfo(reelId, currentCreator);
      if (!shouldBlock) return;

      // Update registry with block status
      if (reelId) updateReelRegistry(reelId, currentCreator, true);
      setUIDirty('main');
      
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
          setUIDirty('main');
        }
        if (reelId) SESSION_HANDLED_IDS.add(reelId);
        
        addToRecentSkips(reelId);
        skipToNextReel(media, false, reelId);
      }
    } else if (win.location.href.includes('reel') && !currentCreator && media) {
      if (STATS.authorRetryCount < 40) {
        STATS.authorRetryCount++;
      }
      // Collect debug data for file dump when creator not found on /reels/ page
      if (STATS.authorRetryCount === 5 || STATS.authorRetryCount === 25) {
        collectDebugSnapshot(activeReel, reelId, `retry_${STATS.authorRetryCount}`);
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
    setUIDirty('console');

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

    // There is an initial scan then subsequent scans are handled by lazyLoadObserver 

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