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

const updateReelRegistry = (id, name, blocked = false, reason = null) => {
  if (!id || ['searching', 'none'].includes(id)) return;
  if (CREATOR_DATA_MAP.has(id)) name = CREATOR_DATA_MAP.get(id);
  if (!name || name === 'Unknown') { const r = getActiveReel(); if (getReelId(r) === id) name = getReelAuthor(r); }
  if (!name || ['Unknown', 'Searching...'].includes(name)) return;
  if (SESSION_REEL_REGISTRY.has(id)) { const e = SESSION_REEL_REGISTRY.get(id); if (name !== 'Unknown') e.name = name; if (blocked) e.isBlocked = true; e.timestamp = Date.now(); }
  else {
    if (SESSION_REEL_REGISTRY.size >= MAX_REGISTRY_SIZE) SESSION_REEL_REGISTRY.delete(SESSION_REEL_REGISTRY.keys().next().value);
    SESSION_REEL_REGISTRY.set(id, {
      name,
      isBlocked: blocked,
      blockReason: reason,
      timestamp: Date.now(),
      statNum: ++STATS.statNum
    });
  }
};

const logReelState = (id, name = 'Unknown', dir = null, status = '') => {
  if (!id || ['searching', 'none'].includes(id)) return;
  if (!SESSION_REEL_REGISTRY.has(id)) updateReelRegistry(id, name);
  const entry = SESSION_REEL_REGISTRY.get(id); const curName = name !== 'Unknown' ? name : entry.name;
  const lastLog = STATS.reelIdLogs[STATS.reelIdLogs.length - 1];
  if (status && lastLog?.includes(id)) { STATS.reelIdLogs[STATS.reelIdLogs.length-1] += ` [${status}]`; return; }
  if (dir || status) {
    STATS.reelIdLogs.push(`[#${entry.statNum}] ${dir||''} ${status} ID: ${id} | BY: ${curName}`);
    if (STATS.reelIdLogs.length > 200) STATS.reelIdLogs.shift();
    // debouncedUpdateUI(); // DEBUG: Silencing log-triggered updates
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

const findReelMetaContext = (reelNode) => {
  if (!reelNode) return null;
  const nodeId = getReelId(reelNode);
  
  // Return cached result for same node
  if (nodeId && METADATA_MAP.has(nodeId)) return METADATA_MAP.get(nodeId);

  const discoveredTexts = [];
  const seenTexts = new Set();

  const addDiscovery = (source, text, isTagMatch) => {
    if (!text || text.length < 3) return false;
    const cleanedText = text.replace(/\s+/g, ' ').trim();
    
    // Exclusion for script-injected placeholder text
    if (cleanedText.includes("preserve your focus") || cleanedText.includes("REEL BLOCKED")) return false;
    if (seenTexts.has(cleanedText)) return false;

    seenTexts.add(cleanedText);
    discoveredTexts.push({ source, text: cleanedText, isTagMatch });
    
    // Stream to HUD Console if it matches a tag
    if (isTagMatch && SETTINGS.debugMode) {
        const entry = `[${source}] • TAG MATCH: ${cleanedText.substring(0, 80)}`;
        if (!STATS.discoveredTextStream.includes(entry)) STATS.discoveredTextStream.push(entry);
    }
    return true;
  };

  // SOURCE 1-2: Media element attributes
  const media = reelNode.querySelector('video, audio');
  if (media) {
    const label = media.getAttribute('aria-label');
    const title = media.getAttribute('title');
    if (label) addDiscovery('media-aria', label, isMetaTagMatch(label));
    if (title) addDiscovery('media-title', title, isMetaTagMatch(title));
  }

  // SOURCE 3-4: Accessibility Descriptions
  reelNode.querySelectorAll('[aria-label], [aria-description]').forEach(el => {
    if (el === media) return;
    const label = el.getAttribute('aria-label');
    if (label) addDiscovery('aria-label', label, isMetaTagMatch(label));
  });

  // SOURCE 5: Dynamic Overlays
  const dynamicText = reelNode.querySelectorAll('div[class*="subtitle"], div[class*="caption"], div[class*="overlay"], div[class*="text"]');
  dynamicText.forEach(el => {
    if (el.querySelector('button, a')) return;
    const txt = el.textContent?.trim();
    if (txt) addDiscovery('overlay', txt, isMetaTagMatch(txt));
  });

  // SOURCE 6: Hidden Metadata (FB Internal)
  reelNode.querySelectorAll('div[style*="display:none"], [data-desc], [data-text]').forEach(el => {
    const txt = (el.textContent || el.getAttribute('data-desc') || el.getAttribute('data-text'))?.trim();
    if (txt && txt.length > 10) addDiscovery('hidden-meta', txt, isMetaTagMatch(txt));
  });

  // SOURCE 7: Nearby Human Descriptions
  const parent = reelNode.parentElement;
  if (parent) {
      parent.querySelectorAll('div, span, p').forEach(el => {
          if (el.contains(reelNode) || el.querySelector('button, a')) return;
          const txt = el.textContent?.trim();
          if (txt && txt.length > 8 && txt.length < 500) addDiscovery('nearby', txt, isMetaTagMatch(txt));
      });
  }

  const metaSummary = discoveredTexts
    .sort((a, b) => b.text.length - a.text.length)
    .slice(0, 3)
    .map(d => d.text)
    .join(' | ');

  if (nodeId && metaSummary) METADATA_MAP.set(nodeId, metaSummary);
  return metaSummary || null;
};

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

const getReelId = (n) => {
  if (!n) return null;
  const persistentId = n.getAttribute('data-ncf-id') || n.getAttribute('data-video-id');
  if (persistentId && /^\d+$/.test(persistentId)) return persistentId;
  const internalRef = n.querySelector('[data-ncf-id], .fr-ncf-placeholder, .fr-ncf-unblock-temp');
  let id = internalRef?.getAttribute('data-ncf-id') || internalRef?.getAttribute('data-video-id');
  if (!id || !/^\d+$/.test(id)) { id = n.getAttribute('data-id') || n.dataset?.videoid; }
  if (!id || !/^\d+$/.test(id)) { const rLink = n.querySelector('a[href*="/reels/"]'); const match = rLink?.getAttribute('href')?.match(/\/reels\/(\d+)/); if (match) id = match[1]; }
  if (id && /^\d+$/.test(id)) { n.setAttribute('data-ncf-id', id); return id; }
  return null;
};

const getReelAuthor = (n) => {
  if (!n) return null;
  const a = n.querySelector('[aria-label^="Reel by"], [aria-label*="Video by"]');
  if (a) return a.getAttribute('aria-label').replace(/^(Reel|Video) by\s+/i, '').split('•')[0].trim();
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
  STATS.lastBlockedCreator = name; STATS.blockedList.unshift({ creator: name, method: reason, time: new Date().toLocaleTimeString() });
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
  const urlId = win.location.href.match(/\/reels\/(\d+)/)?.[1];
  const effectiveId = id || urlId || (reel ? 'searching' : 'none');

  // v0.9.11: Sticky Identity Logic. 
  // Do NOT clear HUD data if we are merely "searching" during a transition.
  // Only perform a full state swap if we have found a NEW stable ID.
  if (effectiveId !== 'none' && effectiveId !== 'searching' && effectiveId !== STATS.currentReelId) {
    const departing = STATS.currentReelId; STATS.currentReelId = effectiveId;

    // Identity Swap: Clear metadata context only on confirmed movement
    STATS.lastMetaContext = null; 
    STATS.activeCreatorName = null;

    scanSJSPayloads();
    const name = getCurrentCreatorFromDOM(); if (name !== 'Searching...') updateReelRegistry(effectiveId, name);
    logReelState(effectiveId, name, (ScrollStateManager.getState() === 'UP' ? '[BACK]' : '[NEXT]'));
    STATS.total++; saveStats(); // debouncedUpdateUI(); // DEBUG: Silencing identity-sync updates
  }
};

const enforceBlocking = () => {
  const reel = getActiveReel(); const id = getReelId(reel);
  if (!id || id !== STATS.currentReelId) return;
  const creator = getCachedCreator(); checkAndSaveAnalyticsReport();
  if (!ScrollStateManager.canEvaluateSkip()) return;
  const blocked = BANNED_VIDEO_IDS.has(id) || BLOCKED_CREATORS.has(creator) || Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(creator));
  if (blocked && !SESSION_HANDLED_IDS.has(id) && !isRecentlySkipped(id)) {
    showBlockedPlaceholder(reel, 'Block', creator); addToLog(creator, 'Auto');
    const media = reel.querySelector('video, audio'); skipToNextReel(media, false, id);
  }
};