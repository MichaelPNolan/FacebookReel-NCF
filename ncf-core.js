/**
 * ncf-core.js
 * Handles identity resolution, network interception, and skip enforcement.
 */

const BANNED_VIDEO_IDS = new Set();
const processedScripts = new WeakSet();
const SESSION_HANDLED_IDS = new Set();
const RECENT_SKIP_IDS = [];
const MAX_RECENT_SKIPS = 10;

const addToRecentSkips = (id) => { if (!id) return; const idx = RECENT_SKIP_IDS.indexOf(id); if (idx > -1) RECENT_SKIP_IDS.splice(idx, 1); RECENT_SKIP_IDS.push(id); if (RECENT_SKIP_IDS.length > MAX_RECENT_SKIPS) RECENT_SKIP_IDS.shift(); };
const isRecentlySkipped = (id) => id && RECENT_SKIP_IDS.includes(id);

const ScrollStateManager = (() => {
  let state = 0; let timeout = null;
  return {
    setState(s) { state = s; clearTimeout(timeout); if (s !== 0) timeout = setTimeout(() => state = 0, 1200); },
    canEvaluateSkip() { return state === 0; },
    getState() { return state === 1 ? 'UP' : (state === 2 ? 'DOWN' : 'NEUTRAL'); }
  };
})();

const AnimationSequencer = (() => {
  let active = false; let queue = null;
  return {
    queueSkipAction(a) { if (active) queue = a; else a(); },
    animationComplete() { active = false; if (queue) { queue(); queue = null; } },
    startAnimation() { active = true; setTimeout(() => this.animationComplete(), 1600); }
  };
})();

const getCachedCreator = () => {
  if (STATS.currentReelId !== STATS.lastCachedId) { STATS.cachedCreator = null; STATS.lastCachedId = STATS.currentReelId; }
  if (!STATS.cachedCreator) STATS.cachedCreator = getCurrentCreatorFromDOM();
  return STATS.cachedCreator;
};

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

  if (!creatorName || ['Unknown', 'Searching...'].includes(creatorName)) return;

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
    SESSION_REEL_REGISTRY.set(reelId, {
      name: creatorName || 'Unknown',
      isBlocked,
      blockReason: blockReason || null,
      timestamp: Date.now(),
      statNum: null // Assigned when first logged
    });
    console.log(`[FR-NCF] Registry: Added ${reelId}: ${creatorName || 'Unknown'}`);
  }
};

// Enhanced logging function with registry association
const logReelState = (reelId, creatorName = 'Unknown', direction = null, status = '') => {
  if (!reelId || reelId === 'searching' || reelId === 'none') return;

  // Ensure registry entry exists before logging
  if (!SESSION_REEL_REGISTRY.has(reelId)) updateReelRegistry(reelId, creatorName);

  const entry = SESSION_REEL_REGISTRY.get(reelId);
  const currentName = creatorName || entry.name || 'Unknown';

  // v0.9.3: Assign or retrieve persistent session number for this specific Reel
  if (!entry.statNum) {
    STATS.statNum++;
    entry.statNum = STATS.statNum;
  } else if (direction === '[BACK]') { console.log(`[FR-NCF] Navigation: Scrolled back to #${entry.statNum} (${reelId})`); }
  const assignedNum = entry.statNum;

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

      // REINSTATED: Clear console feedback for skip events
      console.log(`[FR-NCF] Skip Event: ${updatedLog}`);
      debouncedUpdateUI();
    }
    return;
  }

  // If this is a heartbeat/identity update and we're already logging this reel, just update the name
  if (!direction && !status && isSameReelAsLastLog) {
    // v0.9.5: Stricter update to prevent stale name pollution in the ReelID console
    if (currentName && !['Unknown', 'Searching...'].includes(currentName) &&
      (lastLog.includes('Unknown') || lastLog.includes('Searching...'))) {
      STATS.reelIdLogs[STATS.reelIdLogs.length - 1] = `[#${assignedNum}] ID: ${reelId} | [BY] ${currentName}`;
      debouncedUpdateUI();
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
    const isInBlockedGenre = currentName && Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(currentName));
    const isBlocked = BANNED_VIDEO_IDS.has(reelId) ||
      entry.isBlocked ||
      (!ALLOWED_CREATORS.has(currentName) && (BLOCKED_CREATORS.has(currentName) || isInBlockedGenre));

    let statusTag = isBlocked ? '[BLOCKED] ' : '';
    if (status === 'AUTOSKIP') statusTag = '[BLOCKED] [AUTOSKIP] ';

    const logEntry = `[#${assignedNum}] ${dirTag}${statusTag}ID: ${reelId} | [BY] ${currentName}`;

    if (STATS.reelIdLogs.length > 200) STATS.reelIdLogs.shift();
    STATS.reelIdLogs.push(logEntry);
    console.log(`[FR-NCF] Reel Navigation: ${logEntry}`);
    debouncedUpdateUI();
  }
};

const triggerNextReel = () => {
  const btn = document.querySelector('div[aria-label="Next Card"][role="button"]') || document.querySelector('div[aria-label="Next"][role="button"]');
  if (btn) { btn.click(); return; }
  
  const main = document.querySelector('div[role="main"]');
  if (main) {
    const scrollContainer = main.querySelector('div[tabindex="0"]') || main;
    const eventParams = { key: 'ArrowDown', keyCode: 40, code: 'ArrowDown', which: 40, bubbles: true, cancelable: true, view: win };
    win.dispatchEvent(new KeyboardEvent('keydown', eventParams));
    if (scrollContainer) {
      scrollContainer.focus();
      scrollContainer.dispatchEvent(new KeyboardEvent('keydown', eventParams));
      const activeReel = getActiveReel();
      if (activeReel?.nextElementSibling) activeReel.nextElementSibling.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }
};

const skipToNextReel = (media, force = false, expectedId = null) => {
  if (Date.now() - STATS.lastSkipTime < 1000 && !force) return;
  if (STATS.isSkipping && !force) return;
  STATS.isSkipping = true; STATS.lastSkipTime = Date.now();
  if (expectedId && getReelId(getActiveReel()) !== expectedId) { STATS.isSkipping = false; return; }
  triggerNextReel();
  setTimeout(() => STATS.isSkipping = false, 1500);
};

const findValDeep = (obj, key, validate = null, depth = 40) => {
  if (!obj || typeof obj !== 'object') return null;
  const stack = [{ n: obj, d: 0 }];
  while (stack.length > 0) {
    const { n, d } = stack.pop();
    if (d > depth || !n || typeof n !== 'object') continue;
    if (n[key] !== undefined && (!validate || validate(n[key]))) return n[key];
    for (const k in n) if (typeof n[k] === 'object' && n[k] !== null) stack.push({ n: n[k], d: d + 1 });
  }
  return null;
};

const findKeyDeep = (obj, key, depth = 50) => findValDeep(obj, key, null, depth);


const extractInitialReelPayload = () => {
  const scripts = document.querySelectorAll('script[type="application/json"][data-sjs]');
  for (const s of scripts) {
    if (processedScripts.has(s)) continue;
    processedScripts.add(s);
    const len = parseInt(s.getAttribute('data-content-len') || '0');
    if (len > 30000 && s.textContent.includes('ScheduledServerJS')) {
      try {
        const payload = JSON.parse(s.textContent);
        const videoData = findKeyDeep(payload, 'video') || findKeyDeep(payload, 'node') || findKeyDeep(payload, 'short_form_video_context');
        if (videoData) {
          processDataNode(videoData);
          return videoData;
        }
      } catch (e) {}
    }
  }
  return null;
};

const scanSJSPayloads = () => {
  const scripts = document.querySelectorAll('script[type="application/json"][data-sjs]');
  scripts.forEach(s => {
    if (processedScripts.has(s)) return;
    processedScripts.add(s);
    if (parseInt(s.getAttribute('data-content-len') || '0') > 10000) {
      try { processDataNode(JSON.parse(s.textContent)); STATS.scannedScriptsCount++; } catch (e) {}
    }
  });
};

const bridgeInitialIdentity = () => {
  let attempts = 0;
  const poll = setInterval(() => {
    attempts++; const data = extractInitialReelPayload();
    if (data || attempts >= 15) {
      clearInterval(poll);
      if (data) { const id = data.id; const c = data.owner?.name; if (id && c) { updateReelRegistry(id, c); STATS.currentReelId = id; debouncedUpdateUI(); } }
    }
  }, 1000);
};

const processDataNode = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  
  const isReel = (
    obj.__typename === 'Reel' || obj.__typename === 'Video' || 
    obj.__typename === 'FBShortsReel' || obj.video_id !== undefined || 
    obj.is_reel === true
  );

  if (isReel) {
    const id = obj.video_id || obj.id;
    const name = (obj.owner?.name || obj.author?.name || obj.video_owner?.name || '').trim();
    const caption = (obj.message?.text || obj.accessibility_caption || '').trim();

    if (id) {
      if (name) CREATOR_DATA_MAP.set(id, name);
      if (caption) METADATA_MAP.set(id, caption);
    }

    if (ALLOWED_CREATORS.has(name)) return obj;

    const matchedTag = isMetaTagMatch(caption);
    const inBlockedGenre = Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(name));
    const shouldBlock = BLOCKED_CREATORS.has(name) || !!matchedTag || inBlockedGenre;

    if (shouldBlock) {
      if (id && !BANNED_VIDEO_IDS.has(id)) {
        BANNED_VIDEO_IDS.add(id);
        STATS.blocked++;
        STATS.timeSaved += 30; // 30s estimated time saved per reel
        saveStats();
        addToLog(name || 'Unknown', matchedTag ? `Meta:${matchedTag}` : (inBlockedGenre ? 'Genre' : 'Network'));
      }
      return null;
    }
  }

  if (Array.isArray(obj)) return obj.map(processDataNode).filter(i => i !== null);
  for (const k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) obj[k] = processDataNode(obj[k]);
  return obj;
};

const filterRawResponse = (text) => {
  try {
    const start = text.indexOf('{'); if (start === -1) return text;
    const prefix = text.substring(0, start); const chunks = text.substring(start).split('\n').filter(l => l.trim());
    const filtered = chunks.map(c => { try { const d = processDataNode(JSON.parse(c)); return d ? JSON.stringify(d) : null; } catch (e) { return c; } }).filter(c => c !== null);
    return prefix + filtered.join('\n');
  } catch (e) { return text; }
};

const getReelIdFromURL = () => {
    const match = win.location.pathname.match(/\/reels?\/(\d+)\/?/);
    return match ? match[1] : null;
};

const getReelId = (n) => {
  if (!n) return null;
  
  // Check for our persistent internal stamp
  let id = n.getAttribute('data-ncf-id');
  if (id && /^\d+$/.test(id)) return id;

  // Strategy B: The DOM Attribute (The "React Fingerprint")
  const video = n.querySelector('video');
  id = video?.getAttribute('data-video-id') || n.id;
  
  // Strategy C: The "Context" Scan (Regex match in aria-label for 15-19 digits)
  if (!id || !/^\d+$/.test(id)) {
    const label = n.querySelector('[aria-label*="Reel"]')?.getAttribute('aria-label');
    const match = label?.match(/\d{15,19}/);
    id = match ? match[0] : null;
  }

  // Fallback: Extraction from links within the container
  if (!id || !/^\d+$/.test(id)) { const rLink = n.querySelector('a[href*="/reels/"]'); const match = rLink?.getAttribute('href')?.match(/\/reels\/(\d+)/); if (match) id = match[1]; }
  
  if (id && /^\d+$/.test(id)) { n.setAttribute('data-ncf-id', id); return id; }
  return null;
};

const getReelAuthor = (n) => {
  if (!n) return null;
  // Priority 1: Accessibility labels (most accurate)
  const aria = n.querySelector('[aria-label^="Reel by"], [aria-label*="Video by"]');
  if (aria) return aria.getAttribute('aria-label').replace(/^(Reel|Video) by\s+/i, '').split('•')[0].trim();
  // Priority 2: Header links (fallback for newer UI)
  const link = n.querySelector('h2 a[role="link"], span > a[role="link"][href*="/reels/"]');
  if (link && link.textContent && !link.textContent.includes('·')) return link.textContent.trim();
  // Priority 3: Deep search for author text near follow buttons
  const followBtn = Array.from(n.querySelectorAll('div[role="button"]')).find(b => b.innerText?.includes('Follow'));
  if (followBtn) { const parent = followBtn.parentElement; if (parent) return parent.innerText.split('\n')[0].trim(); }
  return null;
};

const getActiveReel = () => {
  const centerX = win.innerWidth / 2; const centerY = win.innerHeight / 2;
  const el = document.elementFromPoint(centerX, centerY);
  return el?.closest('div[role="article"], div[data-testid="reel_container"]');
};

const getActiveMedia = () => {
  return Array.from(document.querySelectorAll('div[role="main"] video, div[role="main"] audio')).find(m => {
    const r = m.getBoundingClientRect(); return r.top >= -100 && r.top < (win.innerHeight / 2);
  });
};

const getCurrentCreatorFromDOM = () => {
  const r = getActiveReel(); if (!r) return null;
  const id = getReelId(r); let name = getReelAuthor(r);
  
  if (id && name && name !== 'Searching...') updateReelRegistry(id, name);
  
  if ((!name || name === 'Searching...') && id && SESSION_REEL_REGISTRY.has(id)) name = SESSION_REEL_REGISTRY.get(id).name;
  return (name && name !== 'none') ? name : null;
};

const addToLog = (name, reason) => {
  const msg = `BLOCKED: ${name} (${reason})`; if (STATS.log[0] === msg) return;
  STATS.log.unshift(msg); if (STATS.log.length > 5) STATS.log.pop();
  STATS.lastBlockedCreator = name;
  debouncedUpdateUI();
};

const interceptFetch = () => {
  const oldFetch = win.fetch;
  win.fetch = async (...args) => {
    let url = args[0] instanceof Request ? args[0].url : args[0];
    if (!String(url).includes('/api/graphql/')) return oldFetch(...args);
    STATS.requests++; // debouncedUpdateUI(); // DEBUG: Silencing network-triggered updates
    const res = await oldFetch(...args);
    const clone = res.clone();
    return clone.text().then(t => {
      const body = filterRawResponse(t);
      if (body.length !== t.length) return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
      return res;
    }).catch(() => res);
  };
};

const evaluateSkipGate = (force = false) => {
  if (!ScrollStateManager.canEvaluateSkip() && !force) return;
  if (!STATS.currentReelId || (STATS.isSkipping && !force)) return;
  const creator = getCachedCreator();
  const blocked = BANNED_VIDEO_IDS.has(STATS.currentReelId) || BLOCKED_CREATORS.has(creator) || Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(creator));
  if (blocked && !SESSION_HANDLED_IDS.has(STATS.currentReelId)) {
    SESSION_HANDLED_IDS.add(STATS.currentReelId); addToLog(creator || 'Unknown', 'Manual');
    const media = getActiveMedia(); if (media) skipToNextReel(media, force);
  }
};

const syncReelIdentity = () => {
  const reel = getActiveReel(); const id = getReelId(reel);
  const urlId = getReelIdFromURL();
  const effectiveId = id || urlId || (reel ? 'searching' : 'none');

  // v0.9.11: Sticky Identity Logic. 
  // Do NOT clear HUD data if we are merely "searching" during a transition.
  // Only perform a full state swap if we have found a NEW stable ID.
  if (effectiveId !== 'none' && effectiveId !== 'searching' && effectiveId !== STATS.currentReelId) {
    const departing = STATS.currentReelId; STATS.currentReelId = effectiveId;

    STATS.lastMetaContext = null; 

    scanSJSPayloads();
    const name = getCurrentCreatorFromDOM(); if (name !== 'Searching...') updateReelRegistry(effectiveId, name);
    STATS.activeCreatorName = name;
    logReelState(effectiveId, name || 'Unknown', (ScrollStateManager.getState() === 'UP' ? '[BACK]' : '[NEXT]'));
    STATS.total++; saveStats();
  }

  // Late discovery: If we are on a reel but name is missing, keep trying to resolve it
  if (STATS.currentReelId && (!STATS.activeCreatorName || STATS.activeCreatorName === 'Searching...')) {
    const lateName = getCurrentCreatorFromDOM();
    if (lateName && lateName !== 'Searching...') {
      STATS.activeCreatorName = lateName;
      updateReelRegistry(STATS.currentReelId, lateName);
      debouncedUpdateUI();
    }
  }
};

const enforceBlocking = () => {
  const reel = getActiveReel(); const id = getReelId(reel);
  if (!id || id !== STATS.currentReelId) return;
  if (!ScrollStateManager.canEvaluateSkip() || isRecentlySkipped(id)) return;
  const creator = getCachedCreator();
  const blocked = BANNED_VIDEO_IDS.has(id) || BLOCKED_CREATORS.has(creator) || Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(creator));
  if (blocked && !SESSION_HANDLED_IDS.has(id)) {
    showBlockedPlaceholder(reel, 'Block', creator); addToLog(creator, 'Auto');
    const media = reel.querySelector('video, audio'); skipToNextReel(media, false, id);
  }
};