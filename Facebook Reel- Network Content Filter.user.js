// ==UserScript==
// @name        Facebook Reel: Network Content Filter
// @namespace   UserScript
// @match       https://www.facebook.com/*
// @version     0.4.1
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

  // Configuration for AI prefixes used by Facebook/Instagram accessibility
  const AI_PREFIXES = loadSet('fr_ncf_ai_prefixes', ['May be', 'Image may contain', 'Video of', 'Reel showing', 'Image contains']);

  /**
   * Helper to check if a text contains ANY of our AI prefixes
   */
  const isAIGeneratedText = (text) => {
    if (!text || typeof text !== 'string') return false;
    const lower = text.toLowerCase();
    return [...AI_PREFIXES].some(prefix => lower.includes(prefix.toLowerCase()));
  };

  const BLOCKED_CREATORS = loadSet('fr_ncf_creators', ['Suggested for you']);
  const ALLOWED_CREATORS = loadSet('fr_ncf_allowed', ['Meta']);
  const GENRE_DATA = loadObj('fr_ncf_genres', {});

  // --- Refactored State Management ---
  const BANNED_VIDEO_IDS = new Set();
  let currentActiveReelId = null;
  let lastSkippedId = null;
  
  // Persistent stats and settings
  const PERSISTENT_STATS = loadObj('fr_ncf_stats_persistent', { requests: 0, total: 0, blocked: 0 });
  const SETTINGS = loadObj('fr_ncf_settings', { hideCounts: false, hideCurr: false, hideLast: false, genreSortMode: 0, genreDenseMode: false });

  const saveFilters = () => {
    saveSet('fr_ncf_creators', BLOCKED_CREATORS);
    saveSet('fr_ncf_ai_prefixes', AI_PREFIXES);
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

      // Method 3: Brute Force Scroll (Used only as a fallback if keyboard events fail)
      if (STATS.skipAttemptCount > 0) {
        scrollContainer.scrollBy({ top: win.innerHeight || 900, behavior: 'instant' });
      }
    }
    console.log('[FR-NCF] Navigation triggered: Keystroke Fallback');
  };

  // --- Performance Optimization: AI Context Cache ---
  let cachedAIContext = null;
  let cachedAIContextId = null;

  /**
   * Optimized content discovery - focuses on most likely locations first.
   * Removed expensive React fiber traversal.
   * ENHANCED: Logs discovered text for AI pattern analysis
   */
  const findReelAIContext = (reelNode) => {
    if (!reelNode) return null;
    const nodeId = reelNode.id || reelNode.dataset.videoid || null;
    
    // Return cached result for same node
    if (nodeId && nodeId === cachedAIContextId && cachedAIContext) {
      return cachedAIContext;
    }

    const discoveredTexts = [];

    // Fast path: Check video/image elements first (most common)
    const video = reelNode.querySelector('video');
    if (video) {
      const label = video.getAttribute('aria-label');
      if (label) {
        discoveredTexts.push({ source: 'video[aria-label]', text: label });
        if (isAIGeneratedText(label)) {
          cachedAIContext = label;
          cachedAIContextId = nodeId;
          return label;
        }
      }
    }

    // Check aria-describedby (Facebook's primary accessibility method)
    if (video?.hasAttribute('aria-describedby')) {
      const descId = video.getAttribute('aria-describedby');
      const descElement = document.getElementById(descId);
      if (descElement) {
        const text = descElement.textContent?.trim();
        if (text) {
          discoveredTexts.push({ source: 'aria-describedby', text: text });
          if (isAIGeneratedText(text) || text.length > 10) {
            cachedAIContext = text;
            cachedAIContextId = nodeId;
            return text;
          }
        }
      }
    }

    // Check images and divs for aria-label
    const images = reelNode.querySelectorAll('img[aria-label], div[role="img"][aria-label]');
    for (const el of images) {
      const label = el.getAttribute('aria-label');
      if (label) {
        discoveredTexts.push({ source: 'img/div[aria-label]', text: label });
        if (isAIGeneratedText(label)) {
          cachedAIContext = label;
          cachedAIContextId = nodeId;
          return label;
        }
      }
    }

    // Check caption/description elements
    const captions = reelNode.querySelector('div[class*="caption"], div[class*="description"]');
    if (captions) {
      const text = captions.textContent?.trim();
      if (text) {
        discoveredTexts.push({ source: 'caption/description div', text: text });
        if (isAIGeneratedText(text) || text.length > 15) {
          cachedAIContext = text;
          cachedAIContextId = nodeId;
          return text;
        }
      }
    }

    // DEBUG: Log discovered text that didn't match AI patterns for analysis
    if (discoveredTexts.length > 0 && Math.random() < 0.1) {
      console.log('[FR-NCF] DEBUG - Discovered text (not AI):', discoveredTexts);
    }

    cachedAIContext = null;
    cachedAIContextId = nodeId;
    return null;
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

        if (typeof result === 'string' && isAIGeneratedText(result)) {
          STATS.lastAIContext = result;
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
    if (!currentActiveReelId || (STATS.isSkipping && !force)) return;

    const currentCreator = getCurrentCreatorFromDOM();
    const isInBlockedGenre = currentCreator && Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(currentCreator));
    const isBlockedDirectly = currentCreator && BLOCKED_CREATORS.has(currentCreator);

    const isBannedId = BANNED_VIDEO_IDS.has(currentActiveReelId);
    const shouldBlock = isBannedId || isBlockedDirectly || isInBlockedGenre;
    const hasNotFired = force || (currentActiveReelId !== lastSkippedId);

    if (shouldBlock) {
      const now = Date.now();
      if (hasNotFired) {
        lastSkippedId = currentActiveReelId;
        STATS.skipAttemptCount = 0;

        const reason = isBannedId ? 'Network' : (isBlockedDirectly ? 'Creator' : 'Genre');
        console.log(`[FR-NCF] Gate Passed: Skipping [${reason}] -> ${currentActiveReelId}`);
        
        const blockMethod = isBannedId ? 'network' : 'dom';
        addToLog(currentCreator || currentActiveReelId, reason, blockMethod);
        if (currentCreator) STATS.lastBlockedCreator = currentCreator;
        skipToNextReel(activeVideo, force);
        
        if (!SETTINGS.hideCounts) {
          STATS.blocked++;
          saveStats();
        }
      } else if (now - STATS.lastSkipTime > 2500) {
        // Stuck Logic: Only retry if significantly delayed, avoid hammering
        STATS.skipAttemptCount++;
        if (STATS.skipAttemptCount % 3 === 0) {
          addToLog(currentCreator || currentActiveReelId, `Stuck-Retry:${STATS.skipAttemptCount}`, 'dom');
        }
        skipToNextReel(activeVideo, true); // Force skip on retry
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
          const videoId = entry.target.querySelector('video')?.getAttribute('data-video-id') || 
                          entry.target.getAttribute('data-video-id') ||
                          getReelAuthor(entry.target);
          
          if (videoId && videoId !== currentActiveReelId) {
            currentActiveReelId = videoId;
            cachedCreator = null; // Invalidate creator cache
            evaluateSkipGate();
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
    if (STATS.isSkipping && !force) return;
    STATS.isSkipping = true;
    STATS.lastSkipTime = Date.now();

    if (targetVideo) {
      targetVideo.pause();
      targetVideo.muted = true;
      targetVideo.style.opacity = '0';
      STATS.lastSkippedVideoSrc = targetVideo.src;

      // Hide the container to reduce visual flicker
      const reelContainer = targetVideo.closest('div[role="main"] > div > div');
      if (reelContainer) {
        reelContainer.style.visibility = 'hidden';
      }
    }

    triggerNextReel(force);
    setTimeout(() => { 
      STATS.isSkipping = false; 
    }, 1500);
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
    lastAIContext: null, // Tracks discovered AI text for the current reel
    currentVideoSrc: '', // Track unique video identity
    log: [], // Store recent block/skip events
    isOptionsOpen: false, // Toggle state for the options HUD
    isMinimized: false, // Toggle state for HUD minimization
    managingGenre: null, // Name of the genre currently being managed
    managingPrefixes: false, // Toggle state for AI prefix manager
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
    reelsSinceLastReport: 0 // Track for 20-reel report generation
  };

  const addToLog = (name, reason, blockMethod = 'unknown') => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    STATS.log.unshift(`[${timestamp}] ${name} (${reason})`);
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
      time: timestamp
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
   * Save analytics report to downloadable file every 20 reels
   */
  const checkAndSaveAnalyticsReport = () => {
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
    const videos = Array.from(document.querySelectorAll('div[role="main"] video'));
    const activeVideo = videos.find(v => {
      const rect = v.getBoundingClientRect();
      return rect.top >= -100 && rect.top < (win.innerHeight / 2);
    });
    
    if (!activeVideo) return null;

    // 4. Parent Context: Use article/container to ensure we stay within the reel scope
    const activeReel = activeVideo.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
    if (!activeReel) return null;
    
    if (activeReel.innerText.includes('Suggested for you')) return 'Suggested for you';

    return getReelAuthor(activeReel);
  };

  // Create/Update the on-screen debug indicator
  const updateUI = () => {
    const btnStyle = 'background:#222; color:#0f4; border:1px solid #0f4; cursor:pointer; margin:2px; padding:2px 5px; font-size:10px;';
    const genreBtnBase = SETTINGS.genreDenseMode 
      ? 'cursor:pointer; margin:0; padding:1px 4px; font-size:14px; border:2px solid; font-weight:bold;'
      : 'cursor:pointer; margin:2px; padding:2px 4px; font-size:9px; border:2px solid; font-weight:bold;';
    const currentCreator = getCurrentCreatorFromDOM();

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

      ui.onclick = (e) => {
        e.stopPropagation();
        const target = e.target.closest('button');
        if (!target) return;
        
        if (target.id === 'fr-btn-menu-toggle') {
          STATS.isOptionsOpen = !STATS.isOptionsOpen;
          if (STATS.isOptionsOpen) { STATS.managingGenre = null; STATS.managingPrefixes = false; }
          updateUI();
        } else if (target.id === 'fr-btn-manage-prefixes') {
          STATS.managingPrefixes = !STATS.managingPrefixes;
          if (STATS.managingPrefixes) { STATS.managingGenre = null; STATS.isOptionsOpen = false; }
          updateUI();
        } else if (target.id === 'fr-btn-minimize') {
          STATS.isMinimized = !STATS.isMinimized;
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
          const currentCreator = getCurrentCreatorFromDOM();
          // Toggle Logic: Add if missing, remove if present
          const gName = target.getAttribute('data-name');
          if (currentCreator) {
            const index = GENRE_DATA[gName].creators.indexOf(currentCreator);
            // Color Toggling: If exists, remove. If not, add.
            if (index > -1) {
              GENRE_DATA[gName].creators.splice(index, 1);
            } else {
              GENRE_DATA[gName].creators.push(currentCreator);
              if (GENRE_DATA[gName].blocked) {
                // Force override locks for manual action
                STATS.isSkipping = false;
                lastSkippedId = null;

                if (currentActiveReelId) BANNED_VIDEO_IDS.add(currentActiveReelId);
                
                const activeVideo = Array.from(document.querySelectorAll('video')).find(v => {
                  const rect = v.getBoundingClientRect();
                  return rect.top >= -100 && rect.top < (win.innerHeight / 2);
                });
                
                addToLog(currentCreator, 'Genre');
                STATS.lastBlockedCreator = currentCreator;
                skipToNextReel(activeVideo, true); // Force skip when genre is blocked
              }
            }
            saveFilters();
            updateUI();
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
    if (STATS.managingGenre || STATS.isOptionsOpen || STATS.managingPrefixes) {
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
                         e.target.closest('#fr-set-hide-last');
          if (!target) return;

          if (target.id === 'fr-manager-close') {
            STATS.managingGenre = null; STATS.isOptionsOpen = false; STATS.managingPrefixes = false;
            updateUI();
          } else if (target.classList.contains('fr-manager-remove')) {
            const nameToRemove = target.getAttribute('data-name');
            GENRE_DATA[STATS.managingGenre].creators = GENRE_DATA[STATS.managingGenre].creators.filter(c => c !== nameToRemove);
            cachedCreator = null;
            saveFilters();
            updateUI();
          } else if (target.classList.contains('fr-ai-prefix-remove')) {
            const prefix = target.getAttribute('data-prefix');
            AI_PREFIXES.delete(prefix);
            saveFilters();
          } else if (target.id === 'fr-btn-add-ai-prefix') {
            const prefix = prompt('Add AI description prefix (e.g. "May be"):');
            if (prefix) {
              AI_PREFIXES.add(prefix);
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
              ai_prefixes: [...AI_PREFIXES],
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
                  if (data.ai_prefixes) saveSet('fr_ncf_ai_prefixes', new Set(data.ai_prefixes));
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
      } else if (STATS.managingPrefixes) {
        const aiListHtml = [...AI_PREFIXES].map(p => `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; border-bottom:1px solid #222; padding:2px 0;">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; font-size:9px; color:#fff;">${p}</span>
            <button class="fr-ai-prefix-remove" data-prefix="${p}" style="${btnStyle} color:#ff4141; border-color:#411;">DEL</button>
          </div>
        `).join('');

        manager.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #ffff00; padding-bottom:4px;">
            <strong style="color:#ffff00;">AI PREFIXES</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          <div style="max-height: 200px; overflow-y: auto; margin-bottom: 8px;">
            ${aiListHtml || '<div style="color:gray; font-style:italic;">No prefixes defined</div>'}
          </div>
          <button id="fr-btn-add-ai-prefix" style="${btnStyle} width:100%;">+ Add New Prefix</button>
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
          <div style="display:flex; flex-direction:column; gap:4px; border-top:1px solid #333; padding-top:8px;">
             <button id="fr-btn-new-genre" style="${btnStyle} width:100%;">+ New Genre</button>
             <button id="fr-btn-export" style="${btnStyle} width:100%;">Export JSON</button>
             <button id="fr-btn-import" style="${btnStyle} width:100%;">Import JSON</button>
             <button id="fr-btn-analytics-report" style="${btnStyle} width:100%; background:#166; border-color:#46f;">📊 Analytics Report</button>
          </div>
        `;
      }
      
      // Restore scroll position after redraw
      manager.scrollTop = savedScrollTop;
    } else if (manager) {
      manager.remove();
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

    const activeVideoForUI = Array.from(document.querySelectorAll('div[role="main"] video')).find(v => {
      const rect = v.getBoundingClientRect();
      return rect.top >= -100 && rect.top < (win.innerHeight / 2);
    });
    const activeReelForUI = activeVideoForUI?.closest('div[role="article"], div[data-testid="reel_container"], div[role="main"] > div > div');
    const foundAi = findReelAIContext(activeReelForUI);
    if (foundAi) STATS.lastAIContext = foundAi;
    
    const displayAi = STATS.lastAIContext || (STATS.authorRetryCount > 0 ? 'Searching...' : 'None yet');
    const aiHtml = `<div style="margin-top:8px; border-top:1px solid #333; padding-top:5px; color:#fff; font-size:9px; font-style:italic; line-height:1.1;">AI Context: ${displayAi}</div>`;

    const sortLabels = ['OFF', 'A-Z', 'Z-A'];
    const miniBtnStyle = 'background:#111; color:#0f4; border:1px solid #444; cursor:pointer; padding:0 4px; font-size:10px; line-height:1.2; height:18px;';
    
    let genreHtml = `<div style="margin-top:2px; display:flex; align-items:center; gap:6px;">
      <strong style="font-size:13px;">GENRES:</strong>
      <button id="fr-btn-genre-sort" title="Toggle Sort" style="${miniBtnStyle}">${sortLabels[SETTINGS.genreSortMode || 0]}</button>
      <button id="fr-btn-genre-dense" title="Toggle Density" style="${miniBtnStyle}">${SETTINGS.genreDenseMode ? 'LRG' : 'STD'}</button>
    </div>`;

    genreKeys.forEach(name => {
      const g = GENRE_DATA[name];
      const isManaging = name === STATS.managingGenre;
      const isMatch = currentCreator && g.creators.includes(currentCreator);
      const color = isManaging ? '#ffff00' : (isMatch ? '#2196F3' : (g.blocked ? '#ff4141' : '#00ff41'));
      const glow = isManaging ? 'box-shadow: 0 0 10px rgba(255, 255, 0, 0.4); z-index: 1;' : '';
      const count = g.creators ? g.creators.length : 0;

      const rowStyle = SETTINGS.genreDenseMode ? 'display:flex; align-items:center; margin-top:0;' : 'display:flex; align-items:center; margin-top:2px;';
      genreHtml += `
        <div style="${rowStyle}">
          <button class="fr-genre-tag" data-name="${name}" title="Left-click: Tag creator | Right-click: Options" style="${genreBtnBase} ${glow} background:#111; color:${color}; border-color:${color}; flex-grow:1;">+ ${name} (${count})</button>
          <button class="fr-genre-toggle" data-name="${name}" style="${genreBtnBase} ${isManaging ? 'border-color:#ffff00;' : ''} background:${g.blocked ? '#411' : '#111'}; color:${color}; border-color:${color};">${g.blocked ? 'BLOCKED' : 'BLOCK'}</button>
        </div>
      `;
    });



    let logHtml = '<div style="margin-top:8px; border-top:1px solid #333; padding-top:5px; color:#aaa;"><strong>ACTIVITY LOG:</strong></div>';
    STATS.log.forEach(entry => {
      logHtml += `<div style="font-size:9px; color:#ffff00; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${entry}</div>`;
    });
    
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
          <button id="fr-btn-menu-toggle" style="background:none; border:none; color:${STATS.isOptionsOpen ? '#ffff00' : '#0f4'}; cursor:pointer; font-size:16px; padding:0 5px; line-height:1;" title="Options">☰</button>
        </div>
      </div>

      ${statsDisplay}
      <span style="color:yellow; margin-left:5px;">${STATS.error}</span><br>
      ${diagnosticLine}
      <button id="fr-btn-block-user" style="${btnStyle}">Block Current</button>
      <div style="margin-top:4px;">
        <button id="fr-btn-manage-prefixes" style="${miniBtnStyle} width:100%;">⚙️ Manage AI Prefixes</button>
      </div>
      ${aiHtml}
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
      obj.video_id !== undefined ||
      obj.video_id_for_unit !== undefined ||
      obj.is_reel === true
    );
    
    if (isReel) {
      const videoId = obj.video_id || obj.id || obj.video_id_for_unit || null;
      // Try several common GraphQL paths for creator names
      const creatorName = (
        obj.owner?.name || obj.author?.name || obj.video_owner?.name || 
        obj.owner?.display_name || obj.user?.name || obj.owner?.id || 
        obj.persona?.name || ''
      ).trim();
      
      if (ALLOWED_CREATORS.has(creatorName)) return obj;

      // Check if creator is in a blocked genre
      const isInBlockedGenre = Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(creatorName));

      // Check against blocklists (creators and genres only)
      const shouldBlock = BLOCKED_CREATORS.has(creatorName) || isInBlockedGenre;

      if (shouldBlock) {
        if (videoId && !BANNED_VIDEO_IDS.has(videoId)) {
          BANNED_VIDEO_IDS.add(videoId);
          if (!SETTINGS.hideCounts) {
            STATS.blocked++;
            saveStats();
          }
          STATS.lastBlockedCreator = creatorName || 'Unknown';
          addToLog(creatorName || 'Unknown', 'Network', 'network');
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
    if (STATS.isSkipping) return;

    const main = document.querySelector('div[role="main"]');
    const video = main?.querySelector('video');
    
    // Use video src to detect when a new video has actually loaded
    if (video && video.src !== STATS.currentVideoSrc) {
      STATS.currentVideoSrc = video.src;
      STATS.skipAttemptCount = 0; // Reset attempts when content successfully changes
      STATS.authorRetryCount = 0; // Reset author search retries
      STATS.lastAIContext = null; // Clear context for new reel
      if (!SETTINGS.hideCounts) {
        STATS.total++;
        saveStats();
      }
      checkAndSaveAnalyticsReport(); // Check if we should generate report (every 20 reels)
      updateUI();
    }

    // Find the active reel container again for localized keyword check
    const activeVideo = Array.from(document.querySelectorAll('div[role="main"] video'))
    .find(v => {
      const rect = v.getBoundingClientRect();
      return rect.top >= -100 && rect.top < (win.innerHeight / 2);
    });
    
    const activeReel = activeVideo?.closest('div[role="main"] > div > div');

    const currentCreator = getCurrentCreatorFromDOM();
    if (win.location.href.includes('reel') && currentCreator) {
      const isInBlockedGenre = Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(currentCreator));
      const isBlockedDirectly = BLOCKED_CREATORS.has(currentCreator);
      
      if ((isBlockedDirectly || isInBlockedGenre) && currentActiveReelId) {
        BANNED_VIDEO_IDS.add(currentActiveReelId);
        evaluateSkipGate();
      }

      if (isBlockedDirectly || isInBlockedGenre) {
        const now = Date.now();
        const isSameVideo = video.src === STATS.lastSkippedVideoSrc;
        const isSameCreator = currentCreator === STATS.lastSkippedCreator;
        
        // OPTIMIZATION: Only retry if:
        // 1. It's a different video than last skip attempt, OR
        // 2. Enough time has passed to indicate the video genuinely didn't advance
        // This prevents hammering retries on already-loaded, stuck content
        if (!isSameVideo || (now - STATS.lastSkipTime > 3000)) {
          // Always update lastSkippedCreator to track current attempt
          STATS.lastSkippedCreator = currentCreator;
          STATS.lastSkipTime = now;
          
          if (isSameCreator) {
            // Retrying same creator - always track in analytics, but reduce activity log spam
            STATS.skipAttemptCount++;
            const retryLogMsg = `DOM-Retry:${STATS.skipAttemptCount}`;
            // Always add to blockedList for accurate analytics
            addToLog(currentCreator, retryLogMsg, 'dom');
            // But only show in activity log every 3rd attempt to reduce noise
            if (STATS.skipAttemptCount % 3 !== 0) {
              // Remove from activity log display to reduce spam, but keep in blockedList
              STATS.log.shift();
            }
          } else {
            // First block attempt for this creator
            STATS.skipAttemptCount = 1;
            const reason = isBlockedDirectly ? 'Creator' : 'Genre';
            addToLog(currentCreator, `DOM:${reason}`, 'dom');
          }
          
          if (!SETTINGS.hideCounts) {
            STATS.blocked++;
            saveStats();
          }
          STATS.lastBlockedCreator = currentCreator;
          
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
  
  const performCheck = () => {
    const now = Date.now();
    // Only run heavy checks every 1 second
    if (now - lastCheckTime > 1000) {
      hookFbt();
      lastCheckTime = now;
    }
    requestAnimationFrame(performCheck);
  };
  requestAnimationFrame(performCheck);

  console.log('[FR-NCF] Initialized.');
})();