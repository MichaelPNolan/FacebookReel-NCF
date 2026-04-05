/**
 * ncf-ui.js
 * Handles the HUD, draggable elements, console reporting, and visual placeholders.
 */

let updateUITimeout;
let pendingUIUpdate = false;
const debouncedUpdateUI = () => {
  pendingUIUpdate = true;
  clearTimeout(updateUITimeout);
  updateUITimeout = setTimeout(() => {
    pendingUIUpdate = false;
    updateUI();
  }, 50);
};

let isDraggingConsole = false, dragStartXConsole, dragStartYConsole, initialLeftConsole, initialTopConsole;
let isResizingConsole = false, resizeStartWidthConsole, resizeStartHeightConsole, resizeStartXConsole, resizeStartYConsole;
let isResizingManager = false, resizeStartWidthManager, resizeStartHeightManager, resizeStartXManager, resizeStartYManager;
let isDraggingManager = false, dragStartXManager, dragStartYManager, initialLeftManager, initialTopManager;

let globalUIListenersAttached = false;

const flashGenreButton = (button) => {
  if (!button) return;
  const genreName = button.getAttribute('data-name');
  STATS.animatingGenreName = genreName;
  setTimeout(() => {
    STATS.animatingGenreName = null;
    updateUI();
    AnimationSequencer.animationComplete();
  }, 1500);
};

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
      shieldIcon.style.filter = 'drop-shadow(0 0 20px rgba(255, 65, 65, 0.8))';
      blockedText.style.color = '#ff6565';
    } else {
      shieldIcon.style.filter = originalShieldFilter;
      blockedText.style.color = originalBlockedColor;
    }
    flashCount++;
  }, 250);
};

const showBlockedPlaceholder = (container, reason, creator, isScrollBack = false) => {
  if (!container) return;
  const existingPlaceholder = container.querySelector('.fr-ncf-placeholder');
  if (existingPlaceholder || container.hasAttribute('data-ncf-blocked')) {
    if (isScrollBack && existingPlaceholder && !existingPlaceholder.querySelector('.fr-ncf-scrollback-indicator')) {
      const indicator = document.createElement('div');
      indicator.className = 'fr-ncf-scrollback-indicator';
      indicator.style.cssText = 'position:absolute; top:10px; right:10px; background:#ff7a00; color:#fff; padding:4px 8px; border-radius:4px; font-size:11px; font-weight:bold;';
      indicator.textContent = '↑ Scrolled Back';
      existingPlaceholder.appendChild(indicator);
    }
    const media = container.querySelectorAll('video, audio');
    media.forEach(m => { try { m.pause(); m.src = ""; m.remove(); } catch(e) {} });
    return;
  }

  const currentId = getReelId(container) || STATS.currentReelId;
  if (currentId && /^\d+$/.test(currentId)) {
    container.setAttribute('data-ncf-id', currentId);
    const m = container.querySelector('video, audio');
    if (m?.hasAttribute('aria-label')) container.setAttribute('data-ncf-label', m.getAttribute('aria-label'));
  }

  if (SETTINGS.dontKillMedia) {
      container.style.opacity = "0.3"; // Dim instead of kill for debug
      return;
  }

  const killMediaSurgically = (root) => {
    const mediaElements = root.querySelectorAll('video, audio');
    mediaElements.forEach(m => {
      const mId = m.getAttribute('data-video-id');
      if (mId && /^\d+$/.test(mId)) container.setAttribute('data-ncf-id', mId);
      try { m.pause(); m.src = ""; m.load(); m.remove(); } catch (e) { m.remove(); }
    });
  };
  killMediaSurgically(container);

  if (currentId) {
    container.setAttribute('data-video-id', currentId);
    container.setAttribute('data-ncf-blocked', 'true');
  }

  const blockingGenreName = creator ? Object.keys(GENRE_DATA).find(gName => GENRE_DATA[gName].blocked && GENRE_DATA[gName].creators.includes(creator)) : null;
  const placeholder = document.createElement('div');
  placeholder.className = 'fr-ncf-placeholder';
  if (currentId) {
    placeholder.setAttribute('data-video-id', currentId);
    placeholder.setAttribute('data-ncf-id', currentId);
    placeholder.setAttribute('aria-label', `Blocked Reel by ${creator || 'Unknown'}`);
  }
  Object.assign(placeholder.style, { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', backgroundColor: '#0a0a0a', color: '#e4e6eb', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', zIndex: '100', fontFamily: 'monospace', textAlign: 'center', padding: '30px', boxSizing: 'border-box', border: '1px solid #333' });
  
  let actionButtonsHtml = `
    <button class="fr-ncf-unblock-temp" style="background:#1877f2; border:none; color:white; padding:8px 20px; border-radius:6px; cursor:pointer; font-weight:bold; margin:5px;">
      Unblock Video/Audio
    </button>`;
  if (blockingGenreName) actionButtonsHtml += `<button class="fr-ncf-untag-genre" style="background:#444; border:1px solid #666; color:#eee; padding:8px 20px; border-radius:6px; cursor:pointer; font-weight:bold; margin:5px;">Remove from ${blockingGenreName}</button>`;
  
  placeholder.innerHTML = `
    <div style="font-size:64px; margin-bottom:20px; filter:drop-shadow(0 0 10px rgba(255,65,65,0.3));">🛡️</div>
    <div style="font-size:24px; font-weight:800; color:#ff4141; margin-bottom:15px; letter-spacing:0.5px;">REEL BLOCKED</div>
    <div style="font-size:14px; color:#b0b3b8; margin-bottom:8px;">Filtered by: <strong style="color:#e4e6eb;">${reason}</strong></div>
    <div style="font-size:14px; color:#b0b3b8; margin-bottom:25px;">Creator: <strong style="color:#e4e6eb;">${creator || 'Unknown'}</strong></div>
    <div style="font-size: 13px; line-height: 1.5; color: #8a8d91; max-width: 320px; background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px;">
      This content was identified as a blocked creator or genre match. 
      Video and Audio elements have been removed to preserve your focus.
    </div>
    <div style="display:flex; flex-wrap:wrap; justify-content:center; margin-top:25px;">${actionButtonsHtml}</div>`;

  placeholder.querySelector('.fr-ncf-unblock-temp').onclick = (e) => { e.stopPropagation(); if (currentId) SESSION_WHITELISTED_IDS.add(currentId); placeholder.innerHTML = '<div style="color:#00ff41; font-weight:bold;">Whitelisted! Scroll away and back.</div>'; setTimeout(() => placeholder.remove(), 2000); };
  if (blockingGenreName) placeholder.querySelector('.fr-ncf-untag-genre').onclick = (e) => { e.stopPropagation(); const index = GENRE_DATA[blockingGenreName].creators.indexOf(creator); if (index > -1) { GENRE_DATA[blockingGenreName].creators.splice(index, 1); saveFilters(); if (currentId) SESSION_WHITELISTED_IDS.add(currentId); placeholder.innerHTML = `<div style="color:#00ff41; font-weight:bold;">Removed! Scroll away and back.</div>`; setTimeout(() => placeholder.remove(), 2000); updateUI(); } };
  container.appendChild(placeholder);
};

const hookConsole = () => {
  if (!win.console._isNCFHooked) {
    const originalLog = win.console.log;
    win.console.log = function(...args) {
      originalLog.apply(console, args);
      const msg = args.map(arg => typeof arg === 'object' ? JSON.stringify(arg) : String(arg)).join(' ');
      if (msg.includes('[FR-NCF]')) {
        STATS.consoleLogs.push(`[${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}] ${msg}`);
        if (STATS.consoleLogs.length > 100) STATS.consoleLogs.shift();
      }
    };
    win.console._isNCFHooked = true;
  }
};

const hookFbt = () => {
  if (win.fbt && win.fbt._ && !win.fbt._isNCFHooked) {
    const original = win.fbt._;
    win.fbt._ = function(string, args, options) {
      const result = original.apply(this, arguments);
      if (typeof result === 'string' && result.length > 5 && isMetaTagMatch(result)) {
        const entry = `[FBT-Intercept] • TAG MATCH: ${result.substring(0, 100)}`;
        if (!STATS.discoveredTextStream.includes(entry)) {
          STATS.discoveredTextStream.push(entry);
          if (STATS.discoveredTextStream.length > 100) STATS.discoveredTextStream.shift();
          if (!STATS.lastMetaContext) { 
            STATS.lastMetaContext = result; 
            // updateUI(); // DEBUG: Silencing translation-hook updates
          }
        }
      }
      return result;
    };
    win.fbt._isNCFHooked = true;
  }
};

const generateAnalyticsReport = () => {
  const blockedByCreator = {};
  STATS.blockedList.forEach(item => {
    if (!blockedByCreator[item.creator]) blockedByCreator[item.creator] = [];
    blockedByCreator[item.creator].push(item.method);
  });
  
  let detailedBlockList = 'DETAILED BLOCKED CONTENT:\n=============================\n';
  Object.entries(blockedByCreator).forEach(([creator, methods]) => {
    const methodCounts = {};
    methods.forEach(m => methodCounts[m] = (methodCounts[m] || 0) + 1);
    detailedBlockList += `${creator}:\n`;
    Object.entries(methodCounts).forEach(([method, count]) => detailedBlockList += `  - ${method}: ${count}x\n`);
  });
  return `
=== FACEBOOK REEL FILTER ANALYTICS REPORT ===
Generated: ${new Date().toLocaleString()}
Reels Analyzed: ${STATS.total}
Total Blocked: ${STATS.blocked}

DETAILED BLOCKED CONTENT:
=============================
${detailedBlockList}

BLOCKING METHOD EFFECTIVENESS:
=============================
Network-Level Blocks: ${STATS.blockMethodStats.network}
Creator Blocks:      ${STATS.blockMethodStats.creator}
Genre Blocks:        ${STATS.blockMethodStats.genre}
DOM Fallback Blocks: ${STATS.blockMethodStats.domCreator + STATS.blockMethodStats.domGenre}
`;
};

const generatePatternReport = () => {
  const sortedPatterns = Object.entries(STATS.patternFrequency).sort((a, b) => b[1] - a[1]).slice(0, 50);
  const sortedSources = Object.entries(STATS.sourceFrequency).sort((a, b) => b[1] - a[1]);
  let patternList = 'TOP TEXT PATTERNS:\n';
  sortedPatterns.forEach(([pattern, count]) => patternList += `${count}x - ${pattern}\n`);
  let sourceList = 'TEXT SOURCE FREQUENCY:\n=============================\n';
  sortedSources.forEach(([source, count]) => sourceList += `${count}x - ${source}\n`);
  
  return `=== FACEBOOK REEL FILTER - META PATTERN REPORT ===\n` +
         `Generated: ${new Date().toLocaleString()}\n\n` +
         `${sourceList}\n` +
         `${patternList}`;
};

const checkAndSaveAnalyticsReport = () => {
  if (!SETTINGS.analyticsEnabled) return;
  STATS.reelsSinceLastReport++;
  if (STATS.reelsSinceLastReport >= 20) {
    const report = generateAnalyticsReport();
    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = win.document.createElement('a');
    a.href = url; a.download = `fb_analytics_${Date.now()}.txt`; a.click();
    URL.revokeObjectURL(url); STATS.reelsSinceLastReport = 0;
  }
};

const updateUI = () => {
  const btnStyle = 'background:#222; color:#0f4; border:1px solid #0f4; cursor:pointer; margin:1px; padding:2px 5px; font-size:10px;';
  const genreBtnBase = SETTINGS.genreDenseMode ? 'cursor:pointer; margin:0; padding:1px 4px; font-size:14px; border:2px solid; font-weight:bold;' : 'cursor:pointer; margin:2px; padding:2px 4px; font-size:9px; border:2px solid; font-weight:bold;';
  const entry = STATS.currentReelId ? SESSION_REEL_REGISTRY.get(STATS.currentReelId) : null;
  
  // v0.9.12: Stable Identity resolution for the HUD - prioritize activeCreatorName
  const resolvedName = STATS.activeCreatorName || ((entry?.name && !['Unknown', 'Searching...', 'none'].includes(entry.name)) ? entry.name : getCachedCreator());
  const currentCreator = (resolvedName && !['Unknown', 'Searching...', 'none', 'none'].includes(resolvedName)) ? resolvedName : null;
  let displayCreator = currentCreator || (STATS.authorRetryCount > 0 || STATS.currentReelId === 'searching' || !STATS.currentReelId ? 'Searching...' : 'Not Detected');
  
  let ui = document.getElementById('fr-ncf-overlay');
  if (!ui) {
    ui = document.createElement('div'); ui.id = 'fr-ncf-overlay';
    Object.assign(ui.style, { position: 'fixed', bottom: '100px', left: '20px', backgroundColor: 'rgba(15, 15, 15, 0.95)', color: '#00ff41', padding: '10px 15px', borderRadius: '6px', fontSize: '11px', zIndex: '2147483647', pointerEvents: 'auto', fontFamily: 'monospace', border: '1px solid #00ff41', maxHeight: 'calc(100vh - 150px)', overflowY: 'auto' });
    const style = document.createElement('style'); style.textContent = `@keyframes fr-ncf-flash-red-blue { 0%, 33%, 66%, 100% { color: #2196F3; border-color: #2196F3; box-shadow: 0 0 20px rgba(33, 150, 243, 0.9); } 16%, 50%, 83% { color: #ff4141; border-color: #ff4141; box-shadow: 0 0 20px rgba(255, 65, 65, 0.9); } } .fr-ncf-flash-blocked { animation: fr-ncf-flash-red-blue 1.5s ease-in-out forwards !important; }`;
    document.head.appendChild(style);

    // Build the persistent HUD shell structure
    ui.innerHTML = `
      <div id="fr-ui-minimized" style="display:none; justify-content:space-between; align-items:center;">
        <strong style="font-size:10px;">R.Filter ${GM_info.script.version}</strong>
        <button id="fr-btn-restore" style="background:none; border:none; color:#0f4; cursor:pointer;">+</button>
      </div>
      <div id="fr-ui-expanded" style="display:flex; flex-direction:column;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
          <strong>R.Filter ${GM_info.script.version}</strong>
          <div>
            <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer;">_</button>
            <button id="fr-btn-console-toggle" style="background:none; border:none; color:#0f4; cursor:pointer;">◆</button>
            <button id="fr-btn-options-toggle" style="background:none; border:none; color:#0f4; cursor:pointer;">☰</button>
          </div>
        </div>
        <div id="fr-stats-container" style="border-bottom:1px solid #222; margin-bottom:4px; padding-bottom:2px;">
          REQS: <span id="fr-val-reqs">0</span> | SEEN: <span id="fr-val-seen">0</span> | BLKD: <span id="fr-val-blkd">0</span>
        </div>
        <div style="margin-bottom:4px;">CURR: <span id="fr-val-curr" style="color:#2196F3">Not Detected</span></div>
        <button id="fr-btn-block-action" style="${btnStyle} width:100%; margin:4px 0;">Block Current Creator</button>
        <div style="font-size:9px; color:#fff; font-style:italic; margin-top:5px; border-top:1px solid #333; padding-top:4px;">
          Meta: <span id="fr-val-meta">None</span>
        </div>
        <div id="fr-genre-list-container" style="margin-top:2px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <strong style="font-size:13px;">GENRES:</strong>
            <button id="fr-btn-sort-action" style="${btnStyle}">SORT</button>
          </div>
          <div id="fr-genre-buttons"></div>
        </div>
        <div style="margin-top:8px; border-top:1px solid #333; padding-top:5px; height:60px; overflow:hidden;">
          <div style="color:#aaa; font-weight:bold; margin-bottom:2px; font-size:9px;">ACTIVITY LOG:</div>
          <div id="fr-activity-log"></div>
        </div>
      </div>`;

    ui.onmousedown = (e) => {
      if (e.button !== 0) return; e.stopPropagation();
      const target = e.target.closest('button'); if (!target) return;
      if (target.id === 'fr-btn-options-toggle') { STATS.isOptionsOpen = !STATS.isOptionsOpen; if (STATS.isOptionsOpen) { STATS.managingGenre = null; STATS.managingMetaTags = false; STATS.isConsoleOpen = false; } debouncedUpdateUI(); }
      else if (target.id === 'fr-btn-minimize') { STATS.isMinimized = true; debouncedUpdateUI(); }
      else if (target.id === 'fr-btn-restore') { STATS.isMinimized = false; debouncedUpdateUI(); }
      else if (target.id === 'fr-btn-console-toggle') { STATS.isConsoleOpen = !STATS.isConsoleOpen; if (STATS.isConsoleOpen) { STATS.managingGenre = null; STATS.managingMetaTags = false; STATS.isOptionsOpen = false; } debouncedUpdateUI(); }
      else if (target.id === 'fr-btn-block-action') {
        const creator = getCurrentCreatorFromDOM();
        if (creator && confirm(`Block: "${creator}"?`)) {
          BLOCKED_CREATORS.add(creator); saveFilters(); if (!SETTINGS.hideCounts) { STATS.blocked++; saveStats(); } STATS.lastBlockedCreator = creator; STATS.isSkipping = false; STATS.cachedCreator = null; debouncedUpdateUI();
          const activeVideo = getActiveMedia(); if (STATS.currentReelId) { BANNED_VIDEO_IDS.add(STATS.currentReelId); evaluateSkipGate(true); } else { skipToNextReel(activeVideo); }
        }
      }
      else if (target.id === 'fr-btn-sort-action') { SETTINGS.genreSortMode = ((SETTINGS.genreSortMode || 0) + 1) % 3; saveSettings(); debouncedUpdateUI(); }
      else if (target.classList.contains('fr-genre-tag')) {
        const creator = getCurrentCreatorFromDOM();
        const gName = target.getAttribute('data-name');
        if (creator) {
          const idx = GENRE_DATA[gName].creators.indexOf(creator);
          if (idx > -1) {
            GENRE_DATA[gName].creators.splice(idx, 1);
          }
          else {
            GENRE_DATA[gName].creators.push(creator);
            if (GENRE_DATA[gName].blocked) {
              STATS.isSkipping = true;
              SESSION_HANDLED_IDS.add(STATS.currentReelId);
              if (STATS.currentReelId) BANNED_VIDEO_IDS.add(STATS.currentReelId);
              addToLog(creator, 'Genre');
              AnimationSequencer.startAnimation();
              flashGenreButton(target);
              if (STATS.currentReelId) addToRecentSkips(STATS.currentReelId);
              AnimationSequencer.queueSkipAction(() => {
                const v = getActiveMedia();
                if (v) skipToNextReel(v, true, STATS.currentReelId);
              });
            }
          }
          saveFilters(); if (!GENRE_DATA[gName]?.blocked) updateUI();
        }
      }
      else if (target.classList.contains('fr-genre-toggle')) { const gName = target.getAttribute('data-name'); GENRE_DATA[gName].blocked = !GENRE_DATA[gName].blocked; saveFilters(); updateUI(); }
    };
    ui.oncontextmenu = (e) => {
      const genreTag = e.target.closest('.fr-genre-tag'); const statsArea = e.target.closest('#fr-stats-container');
      if (!genreTag && !statsArea) return; e.preventDefault();
      const oldMenu = document.getElementById('fr-ctx-menu'); if (oldMenu) oldMenu.remove();
      const menu = document.createElement('div'); menu.id = 'fr-ctx-menu'; Object.assign(menu.style, { position:'fixed', top:`${e.clientY}px`, left:`${e.clientX}px`, backgroundColor:'#111', border:'1px solid #00ff41', zIndex:'2147483647', display:'flex', flexDirection:'column', padding:'2px' });
      const createItem = (text, onClick) => { const item = document.createElement('button'); item.innerText = text; Object.assign(item.style, { background:'none', border:'none', color:'#00ff41', textAlign:'left', padding:'6px 12px', cursor:'pointer', fontSize:'11px' }); item.onclick = () => { onClick(); menu.remove(); }; return item; };
      if (genreTag) {
        const gName = genreTag.getAttribute('data-name');
        menu.appendChild(createItem('Rename Genre', () => {
          const n = prompt(`Rename "${gName}" to:`, gName);
          if (n && n !== gName) {
            if (GENRE_DATA[n]) flashError('Exists!');
            else { GENRE_DATA[n] = GENRE_DATA[gName]; delete GENRE_DATA[gName]; saveFilters(); updateUI(); }
          }
        }));
        menu.appendChild(createItem('Manage Creators', () => {
          STATS.managingGenre = gName;
          STATS.genreManagerPage = 0;
          STATS.isOptionsOpen = false;
          STATS.isConsoleOpen = false;
          updateUI();
        }));
        menu.appendChild(createItem('Delete Genre', () => {
          if (confirm(`Permanently delete "${gName}"?`)) {
            delete GENRE_DATA[gName];
            saveFilters();
            updateUI();
          }
        }));
      }
      if (statsArea) menu.appendChild(createItem('Reset All Stats', () => {
        STATS.requests = 0; STATS.total = 0; STATS.blocked = 0;
        saveStats();
        updateUI();
      }));
      document.body.appendChild(menu);
    };
    (document.body || win.document.documentElement).appendChild(ui);
  }
  const flashError = (msg) => { STATS.error = msg; updateUI(); setTimeout(() => { STATS.error = ''; updateUI(); }, 2000); };
  const mainRect = ui.getBoundingClientRect();

  let manager = document.getElementById('fr-secondary-hud');
  if (STATS.managingGenre || STATS.isOptionsOpen || STATS.managingMetaTags) {
    if (!manager) {
      manager = document.createElement('div'); manager.id = 'fr-secondary-hud';
      Object.assign(manager.style, {
        position: 'fixed',
        left: SETTINGS.genreManagerLeft || (mainRect.right + 20) + 'px',
        top: SETTINGS.genreManagerTop || '100px',
        width: SETTINGS.genreManagerWidth || '220px', height: SETTINGS.genreManagerHeight || '300px',
        backgroundColor: 'rgba(15, 15, 15, 0.98)', color: '#00ff41', padding: '10px',
        borderRadius: '6px', fontSize: '11px', zIndex: '2147483646',
        fontFamily: 'monospace', border: '1px solid #2196F3',
        maxHeight: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column', overflow: 'hidden'
      });
      document.body.appendChild(manager);
      manager.onmousedown = (e) => {
        if (e.button !== 0) return; e.stopPropagation();
        const target = e.target.closest('button') || e.target.closest('input[type="checkbox"]');
        if (!target) return;
        if (target.id === 'fr-manager-close') { STATS.managingGenre = null; STATS.isOptionsOpen = false; STATS.managingMetaTags = false; updateUI(); }
        else if (target.id === 'fr-btn-genre-prev') { STATS.genreManagerPage = Math.max(0, STATS.genreManagerPage - 1); updateUI(); }
        else if (target.id === 'fr-btn-genre-next') { STATS.genreManagerPage++; updateUI(); }
        else if (target.classList.contains('fr-manager-remove')) {
          const n = target.getAttribute('data-name');
          GENRE_DATA[STATS.managingGenre].creators = GENRE_DATA[STATS.managingGenre].creators.filter(c => c !== n);
          saveFilters(); updateUI();
        }
        else if (target.classList.contains('fr-meta-tag-toggle')) { const t = target.getAttribute('data-tag'); META_TEXT_TAGS[t] = !META_TEXT_TAGS[t]; saveFilters(); }
        else if (target.id === 'fr-set-dont-kill-media') { SETTINGS.dontKillMedia = !SETTINGS.dontKillMedia; saveFilters(); updateUI(); }
        else if (target.classList.contains('fr-meta-tag-remove')) { const t = target.getAttribute('data-tag'); delete META_TEXT_TAGS[t]; saveFilters(); updateUI(); }
        else if (target.id === 'fr-btn-add-meta-tag') { const t = prompt('New Tag:'); if (t) { META_TEXT_TAGS[t] = true; saveFilters(); updateUI(); } }
        else if (target.id === 'fr-set-hide-counts') { SETTINGS.hideCounts = !SETTINGS.hideCounts; saveSettings(); }
        else if (target.id === 'fr-set-hide-curr') { SETTINGS.hideCurr = !SETTINGS.hideCurr; saveSettings(); }
        else if (target.id === 'fr-set-hide-last') { SETTINGS.hideLast = !SETTINGS.hideLast; saveSettings(); }
        else if (target.id === 'fr-btn-new-genre') { const n = prompt('New Genre:'); if (n) { GENRE_DATA[n] = { blocked: false, creators: [] }; saveFilters(); updateUI(); } }
        else if (target.id === 'fr-btn-export') {
          const config = {
            creators: [...BLOCKED_CREATORS],
            meta_tags: META_TEXT_TAGS,
            allowed: [...ALLOWED_CREATORS],
            genres: GENRE_DATA,
            version: GM_info.script.version
          };
          const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `fb_ncf_backup_${new Date().toISOString().split('T')[0]}.json`;
          a.click();
          URL.revokeObjectURL(url);
        }
        else if (target.id === 'fr-btn-import') {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.json';
          input.onchange = (ev) => {
            const file = ev.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (readerEvent) => {
              try {
                const data = JSON.parse(readerEvent.target.result);
                if (data.creators) {
                  BLOCKED_CREATORS.clear();
                  data.creators.forEach(c => BLOCKED_CREATORS.add(c));
                }
                if (data.meta_tags) {
                  Object.keys(META_TEXT_TAGS).forEach(k => delete META_TEXT_TAGS[k]);
                  Object.assign(META_TEXT_TAGS, data.meta_tags);
                }
                if (data.allowed) {
                  ALLOWED_CREATORS.clear();
                  data.allowed.forEach(c => ALLOWED_CREATORS.add(c));
                }
                if (data.genres) {
                  Object.keys(GENRE_DATA).forEach(k => delete GENRE_DATA[k]);
                  Object.assign(GENRE_DATA, data.genres);
                }
                saveFilters();
                alert('Configuration imported successfully! Reloading...');
                location.reload();
              } catch (err) {
                alert('Import failed: ' + err.message);
              }
            };
            reader.readAsText(file);
          };
          input.click();
        }
        else if (target.id === 'fr-btn-analytics-report') alert(generateAnalyticsReport());
        else if (target.id === 'fr-btn-pattern-report') alert(generatePatternReport());
        else if (target.id === 'fr-set-analytics-enabled') { SETTINGS.analyticsEnabled = !SETTINGS.analyticsEnabled; saveSettings(); }
      };
      manager.innerHTML = `
        <div id="fr-manager-header" style="flex-shrink:0; display:flex; justify-content:space-between; margin-bottom:8px; border-bottom:1px solid #2196F3; user-select:none; cursor:move;"></div>
        <div id="fr-manager-content" style="flex-grow:1; overflow-y:auto;"></div>
        <div id="fr-manager-footer" style="flex-shrink:0; margin-top:5px; border-top:1px solid #333; padding-top:5px;"></div>
        <div id="fr-manager-resize-handle" style="position:absolute; bottom:0; right:0; width:15px; height:15px; cursor:se-resize; background:linear-gradient(135deg, transparent 50%, #2196F3 50%);"></div>`;

      const mHeaderDrag = manager.querySelector('#fr-manager-header');
      mHeaderDrag.onmousedown = (e) => {
        if (e.target.id === 'fr-manager-close') return;
        isDraggingManager = true;
        dragStartXManager = e.clientX;
        dragStartYManager = e.clientY;
        const rect = manager.getBoundingClientRect();
        initialLeftManager = rect.left;
        initialTopManager = rect.top;
        e.preventDefault();
      };
      const h = manager.querySelector('#fr-manager-resize-handle');
      h.onmousedown = (e) => { isResizingManager = true; resizeStartXManager = e.clientX; resizeStartYManager = e.clientY; const r = manager.getBoundingClientRect(); resizeStartWidthManager = r.width; resizeStartHeightManager = r.height; e.preventDefault(); };
    }

    if (!globalUIListenersAttached) {
      document.addEventListener('mousemove', (e) => {
        if (isDraggingManager && manager) {
          manager.style.left = (initialLeftManager + e.clientX - dragStartXManager) + 'px';
          manager.style.top = (initialTopManager + e.clientY - dragStartYManager) + 'px';
        } else if (isResizingManager && manager) {
          manager.style.width = (resizeStartWidthManager + e.clientX - resizeStartXManager) + 'px';
          manager.style.height = (resizeStartHeightManager + e.clientY - resizeStartYManager) + 'px';
        } else if (isDraggingConsole && consoleHud) {
          consoleHud.style.left = (initialLeftConsole + e.clientX - dragStartXConsole) + 'px';
          consoleHud.style.top = (initialTopConsole + e.clientY - dragStartYConsole) + 'px';
        } else if (isResizingConsole && consoleHud) {
          consoleHud.style.width = (resizeStartWidthConsole + e.clientX - resizeStartXConsole) + 'px';
          consoleHud.style.height = (resizeStartHeightConsole + e.clientY - resizeStartYConsole) + 'px';
        }
      });
      document.addEventListener('mouseup', () => {
        if (isDraggingManager && manager) {
          isDraggingManager = false;
          SETTINGS.genreManagerLeft = manager.style.left;
          SETTINGS.genreManagerTop = manager.style.top;
          saveSettings();
        }
        if (isResizingManager && manager) {
          isResizingManager = false;
          SETTINGS.genreManagerWidth = manager.style.width;
          SETTINGS.genreManagerHeight = manager.style.height;
          saveSettings();
        }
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
      globalUIListenersAttached = true;
    }

    const mHeader = manager.querySelector('#fr-manager-header'), mContent = manager.querySelector('#fr-manager-content'), mFooter = manager.querySelector('#fr-manager-footer');
    if (STATS.managingGenre) {
      const creators = GENRE_DATA[STATS.managingGenre].creators;
      const items = 10;
      const total = Math.ceil(creators.length / items) || 1;
      mHeader.innerHTML = `<strong style="color:#2196F3;">${STATS.managingGenre}</strong> <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">X</button>`;
      mContent.innerHTML = creators.slice(STATS.genreManagerPage * items, (STATS.genreManagerPage + 1) * items).map(c => `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; border-bottom:1px solid #222; padding:2px 0;">
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">${c}</span>
          <button class="fr-manager-remove" data-name="${c}" style="background:none; border:none; color:#ff4141; cursor:pointer; font-size:10px;">[X]</button>
        </div>`).join('');
      mFooter.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; border-top:1px solid #333; padding-top:5px;">
          <button id="fr-btn-genre-prev" style="${btnStyle}">Prev</button>
          <span style="font-size:9px; color:#aaa;">${STATS.genreManagerPage + 1}/${total}</span>
          <button id="fr-btn-genre-next" style="${btnStyle}">Next</button>
        </div>`;
    } else if (STATS.managingMetaTags) {
      mHeader.innerHTML = `<strong style="color:#ffff00;">META TAGS</strong> <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">X</button>`;
      mContent.innerHTML = Object.entries(META_TEXT_TAGS).map(([t, e]) => `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; border-bottom:1px solid #222; padding:2px 0;">
          <input type="checkbox" class="fr-meta-tag-toggle" data-tag="${t}" ${e?'checked':''}> 
          <span style="flex:1; font-size:9px; margin-left:5px;">${t}</span>
          <button class="fr-meta-tag-remove" data-tag="${t}" style="${btnStyle}">DEL</button>
        </div>`).join('');
      mFooter.innerHTML = `<button id="fr-btn-add-meta-tag">+ Tag</button>`;
    } else if (STATS.isOptionsOpen) {
      mHeader.innerHTML = `<strong style="color:#ffff00;">OPTIONS</strong> <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">X</button>`;
      mContent.innerHTML = `
        <div id="fr-set-hide-counts" style="margin-bottom:3px;"><input type="checkbox" ${SETTINGS.hideCounts?'checked':''}> Hide Counts</div>
        <div id="fr-set-hide-curr" style="margin-bottom:3px;"><input type="checkbox" ${SETTINGS.hideCurr?'checked':''}> Hide Current</div>
        <div id="fr-set-dont-kill-media" style="margin-bottom:8px;"><input type="checkbox" id="fr-chk-dont-kill-media" ${SETTINGS.dontKillMedia?'checked':''}> <label for="fr-chk-dont-kill-media" style="color:#ff7a00;">🛠️ Don't Kill Media</label></div>
        <div id="fr-set-analytics-enabled" style="margin-bottom:8px;"><input type="checkbox" id="fr-chk-analytics-enabled" ${SETTINGS.analyticsEnabled?'checked':''}> <label for="fr-chk-analytics-enabled">📊 Analytics</label></div>`;
      mFooter.innerHTML = `
        <button id="fr-btn-new-genre" style="${btnStyle} width:98%; margin-bottom:4px;">+ New Genre</button>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:2px; margin-top:4px;">
          <button id="fr-btn-export" style="${btnStyle}">Export JSON</button>
          <button id="fr-btn-import" style="${btnStyle}">Import JSON</button>
        </div>
        <button id="fr-btn-analytics-report" style="${btnStyle} width:98%;">📊 Analytics</button>
        <button id="fr-btn-pattern-report" style="${btnStyle} width:98%;">🧬 Patterns</button>`;
    }
  } else if (manager) {
    manager.remove();
  }

  let consoleHud = document.getElementById('fr-console-hud');
  if (STATS.isConsoleOpen) {
    if (!consoleHud) {
      consoleHud = document.createElement('div'); consoleHud.id = 'fr-console-hud';
      Object.assign(consoleHud.style, {
        position:'fixed', width:'450px',
        backgroundColor:'rgba(10,10,10,0.97)', color:'#00ff41', padding:'10px',
        borderRadius:'6px', fontSize:'10px', zIndex:'2147483645',
        fontFamily:'monospace', border:'1px solid #00ff41',
        display:'flex', flexDirection:'column', overflow:'hidden'
      });
      document.body.appendChild(consoleHud);
    }

    consoleHud.onmousedown = (e) => {
      const target = e.target.closest('button');
      if (target) {
        if (target.id === 'fr-console-close') { STATS.isConsoleOpen = false; updateUI(); }
        else if (target.id === 'fr-console-clear') { if (STATS.consoleMode === 'text') STATS.discoveredTextStream = []; else STATS.consoleLogs = []; updateUI(); }
        else if (target.id === 'fr-console-mode-toggle') { STATS.consoleMode = (STATS.consoleMode === 'logs' ? 'text' : 'logs'); updateUI(); }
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

    // v0.9.9: Fixed over-constrained height logic to prevent "off-screen" rendering
    if (SETTINGS.consoleHudLeft) {
      consoleHud.style.left = SETTINGS.consoleHudLeft;
      consoleHud.style.top = SETTINGS.consoleHudTop || '20px';
    } else {
      consoleHud.style.left = (mainRect.right + 20) + 'px';
      consoleHud.style.top = '20px';
    }
    
    consoleHud.style.width = SETTINGS.consoleHudWidth || '450px';
    consoleHud.style.height = SETTINGS.consoleHudHeight || '500px';
    consoleHud.style.opacity = SETTINGS.consoleHudOpacity || '0.97';

    consoleHud.innerHTML = `
      <div id="fr-console-header-ui" style="display:flex; justify-content:space-between; margin-bottom:8px; border-bottom:2px solid #00ff41; padding-bottom:4px; cursor:move; user-select:none;">
        <strong>🔬 Console</strong>
        <div style="display:flex; gap:4px;">
          <button id="fr-console-mode-toggle" style="${btnStyle}">MODE</button>
          <button id="fr-console-clear" style="${btnStyle}">CLR</button>
          <button id="fr-console-close" style="${btnStyle}">X</button>
        </div>
      </div>
      <div id="fr-console-scroll" style="flex:1; overflow-y:auto; background:rgba(0,5,0,0.5); padding:5px;"></div>
      <div id="fr-console-resize-handle" style="position:absolute; bottom:0; right:0; width:15px; height:15px; cursor:se-resize; background:linear-gradient(135deg, transparent 50%, #00ff41 50%)"></div>`;

    const scrollArea = consoleHud.querySelector('#fr-console-scroll');
    const logs = STATS.consoleMode === 'text' ? STATS.discoveredTextStream : STATS.consoleLogs;
    scrollArea.innerHTML = logs.slice(-60).map(l => `<div style="border-bottom:1px solid #003300; margin-bottom:2px; padding-bottom:2px;">${l}</div>`).join('');
    scrollArea.scrollTop = scrollArea.scrollHeight;
  } else if (consoleHud) consoleHud.remove();

  // SURGICAL UPDATES: Only update the values, don't recreate the DOM
  Object.assign(ui.style, {
    bottom: STATS.isMinimized ? '20px' : '100px',
    width: STATS.isMinimized ? '180px' : 'auto',
    maxHeight: STATS.isMinimized ? 'none' : 'calc(100vh - 150px)',
    overflowY: STATS.isMinimized ? 'hidden' : 'auto'
  });

  const expanded = ui.querySelector('#fr-ui-expanded');
  const minimized = ui.querySelector('#fr-ui-minimized');
  
  if (STATS.isMinimized) {
    expanded.style.display = 'none';
    minimized.style.display = 'flex';
    return; // Stop here if minimized
  } else {
    expanded.style.display = 'flex';
    minimized.style.display = 'none';
  }

  // Update Stats surgically
  ui.querySelector('#fr-val-reqs').textContent = STATS.requests;
  ui.querySelector('#fr-val-seen').textContent = STATS.total;
  ui.querySelector('#fr-val-blkd').textContent = STATS.blocked;
  ui.querySelector('#fr-val-curr').textContent = displayCreator;
  ui.querySelector('#fr-val-meta').textContent = STATS.lastMetaContext || 'None';

  // Genre List is dynamic, we rebuild only this sub-container
  const genreButtonsContainer = ui.querySelector('#fr-genre-buttons');
  if (genreButtonsContainer) {
    const genreKeys = Object.keys(GENRE_DATA);
    if (SETTINGS.genreSortMode === 1) genreKeys.sort();
    else if (SETTINGS.genreSortMode === 2) genreKeys.sort().reverse();

    const newGenreHtml = genreKeys.map(n => {
        const isMatch = currentCreator && GENRE_DATA[n].creators.includes(currentCreator);
        return `<div style="display:flex; align-items:center; margin-top:2px;">
          <button class="fr-genre-tag ${n === STATS.animatingGenreName ? 'fr-ncf-flash-blocked' : ''}" data-name="${n}" style="${genreBtnBase} background:#111; flex:1; color:${isMatch?'#2196F3':'#0f4'}; border-color:${isMatch?'#2196F3':'#0f4'}">
            ${n} (${GENRE_DATA[n].creators.length})
          </button>
          <button class="fr-genre-toggle" data-name="${n}" style="${genreBtnBase} background:${GENRE_DATA[n].blocked?'#411':'#111'}; color:${GENRE_DATA[n].blocked?'#ff4141':'#aaa'}; border-color:${GENRE_DATA[n].blocked?'#ff4141':'#444'}">
            ${GENRE_DATA[n].blocked?'BLOCKED':'BLOCK'}
          </button>
        </div>`;
    }).join('');
    
    // Only update innerHTML if it has actually changed to prevent flicker
    if (genreButtonsContainer.innerHTML !== newGenreHtml) genreButtonsContainer.innerHTML = newGenreHtml;
  }

  const activityLogContainer = ui.querySelector('#fr-activity-log');
  if (activityLogContainer) {
    const newLogHtml = STATS.log.map(l => `<div style="font-size:8px; color:#ffff00; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${l}</div>`).join('');
    if (activityLogContainer.innerHTML !== newLogHtml) activityLogContainer.innerHTML = newLogHtml;
  }

  ui.style.display = (win.location.href.includes('reel') ? 'block' : 'none');
};