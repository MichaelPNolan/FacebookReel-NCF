// ==UserScript==
// @name        Facebook Reel: Network Content Filter
// @namespace   UserScript
// @match       https://www.facebook.com/*
// @version     0.1.23
// @version     0.1.24
// @license     MIT
// @author      Michael Nolan & Gemini Code Assist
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

  const BLOCKED_CREATORS = loadSet('fr_ncf_creators', ['Suggested for you']);
  const BLOCKED_KEYWORDS = loadSet('fr_ncf_keywords', ['spam', 'advertisement', 'promoted']);
  const ALLOWED_CREATORS = loadSet('fr_ncf_allowed', ['Meta']);
  const GENRE_DATA = loadObj('fr_ncf_genres', {});
  
  // Persistent stats and settings
  const PERSISTENT_STATS = loadObj('fr_ncf_stats_persistent', { requests: 0, total: 0, blocked: 0 });
  const SETTINGS = loadObj('fr_ncf_settings', { hideCounts: false });

  const saveFilters = () => {
    saveSet('fr_ncf_creators', BLOCKED_CREATORS);
    saveSet('fr_ncf_keywords', BLOCKED_KEYWORDS);
    saveObj('fr_ncf_genres', GENRE_DATA);
    console.log('[FR-NCF] Filters saved to script storage.');
  };

  const saveStats = () => saveObj('fr_ncf_stats_persistent', { requests: STATS.requests, total: STATS.total, blocked: STATS.blocked });
  const saveSettings = () => saveObj('fr_ncf_settings', SETTINGS);

  console.log('[FR-NCF] Script Loading...');

  /**
   * Simulates an ArrowDown key press to move to the next Reel.
   */
  const skipToNextReel = (targetVideo) => {
    if (STATS.isSkipping) return;
    STATS.isSkipping = true;
    // Cooldown to allow the skip animation to finish before allowing another check
    setTimeout(() => { STATS.isSkipping = false; }, 1200);

    const main = document.querySelector('div[role="main"]');
    const scrollContainer = main?.querySelector('div[tabindex="0"]') || 
                            main?.querySelector('div[style*="overflow-y: scroll"]') ||
                            main;
    
    // 1. Surgical Media Kill: Only target the specific video being skipped
    if (targetVideo) {
      targetVideo.muted = true;
      targetVideo.volume = 0;
      targetVideo.pause();
      // Hide the matched reel immediately so the user doesn't see it while skipping
      targetVideo.style.setProperty('opacity', '0', 'important');
      targetVideo.style.setProperty('pointer-events', 'none', 'important');
    }

    // 2. Strategy Alternation: Use button on first try, skip to force-methods on retries
    const nextBtn = document.querySelector('div[aria-label*="Next"], div[aria-label*="next"], [data-testid*="next_video"], [aria-label="Next video"]');
    if (STATS.skipAttemptCount === 0 && nextBtn) {
      nextBtn.click();
      console.log('[FR-NCF] Attempting skip via Next Button');
      return; // Stop here if button click worked to avoid double-skip
    }

    const evObj = {
      key: 'ArrowDown',
      keyCode: 40,
      code: 'ArrowDown',
      which: 40,
      bubbles: true,
      cancelable: true,
      view: win
    };

    // 3. Dispatch keyboard event specifically to the target container.
    // If we're retrying (skipAttemptCount > 0), we use both keyboard and scroll.
    if (scrollContainer) scrollContainer.focus();
    const target = scrollContainer || win.document.activeElement || win.document.body;
    target.dispatchEvent(new KeyboardEvent('keydown', evObj));
    
    // 4. Forceful Fallback: Scroll the container directly if keyboard fails or on retry
    if (scrollContainer && (STATS.skipAttemptCount > 0 || !nextBtn)) {
      console.log(`[FR-NCF] Forcing skip (Attempt: ${STATS.skipAttemptCount})`);
      // Increase scroll distance slightly on retries to ensure we trigger the next snap point
      const distance = (win.innerHeight || 900) * (STATS.skipAttemptCount > 0 ? 1.1 : 1);
      scrollContainer.scrollBy({ top: distance, behavior: 'instant' });
    }
  };

  // Debug stats tracker for the UI overlay
  const STATS = {
    total: 0,
    blocked: 0,
    total: PERSISTENT_STATS.total || 0,
    blocked: PERSISTENT_STATS.blocked || 0,
    requests: PERSISTENT_STATS.requests || 0,
    error: '',
    requests: 0,
    lastBlockedCreator: 'None',
    lastSkippedCreator: '', // Prevent skip loops
    skipAttemptCount: 0, // Track consecutive failures to skip same content
    isSkipping: false, // State lock to prevent double-skips
    lastSkipTime: 0, // Track when we last attempted a skip
    currentVideoSrc: '', // Track unique video identity
    log: [], // Store recent block/skip events
    isMenuOpen: false, // Toggle state for the hamburger menu
    isSettingsOpen: false, // Toggle state for the settings HUD
    isMinimized: false, // Toggle state for HUD minimization
    managingGenre: null // Name of the genre currently being managed
  };

  const addToLog = (name, reason) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    STATS.log.unshift(`[${timestamp}] ${name} (${reason})`);
    if (STATS.log.length > 5) STATS.log.pop();
    updateUI();
  };

  /**
   * Scrapes the DOM to find the creator name of the currently visible Reel.
   */
  const getCurrentCreatorFromDOM = () => {
    const main = document.querySelector('div[role="main"]');
    // Identify the video element most central to the viewport
    const videos = Array.from(document.querySelectorAll('div[role="main"] video'));
    const activeVideo = videos.find(v => {
      const rect = v.getBoundingClientRect();
      return rect.top >= -100 && rect.top < (win.innerHeight / 2);
    });
    
    const activeReel = activeVideo?.closest('div[role="main"] > div > div') || main;
    
    if (!activeReel) return null;

    if (activeReel.innerText.includes('Suggested for you')) return 'Suggested for you';

    const links = activeReel.querySelectorAll('a[role="link"][href*="/reels/"], a[role="link"][href*="/profile.php"], a[role="link"][href*="instagram.com"]');
    for (const link of links) {
      const text = (link.innerText || link.textContent || '').trim();
      const isGeneric = ['See Owner Profile', 'Profile picture', 'Follow', 'Suggested', 'Sponsored'].some(s => text.includes(s));
      if (text && text.length > 2 && !isGeneric) {
        const cleaned = text.split('·').pop().trim();
        if (cleaned && cleaned !== 'Follow' && cleaned.length < 60) return cleaned;
      }
    }
    return null;
  };

  // Create/Update the on-screen debug indicator
  const updateUI = () => {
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
        const target = e.target.closest('button');
        if (!target) return;
        
        const currentCreator = getCurrentCreatorFromDOM();

        if (target.id === 'fr-btn-menu-toggle') {
          STATS.isMenuOpen = !STATS.isMenuOpen;
          STATS.isSettingsOpen = !STATS.isSettingsOpen;
          if (STATS.isSettingsOpen) STATS.managingGenre = null;
          updateUI();
        } else if (target.id === 'fr-btn-minimize') {
          STATS.isMinimized = !STATS.isMinimized;
          updateUI();
        } else if (target.id === 'fr-btn-block-user') {
          if (currentCreator && confirm(`Block creator: "${currentCreator}"?`)) {
            BLOCKED_CREATORS.add(currentCreator);
            saveFilters();
            STATS.blocked++;
            if (!SETTINGS.hideCounts) {
              STATS.blocked++;
              saveStats();
            }
            STATS.lastBlockedCreator = currentCreator;
            updateUI();
            
            // Find the active video to pass to the skip function
            const activeVideo = Array.from(document.querySelectorAll('div[role="main"] video')).find(v => {
              const rect = v.getBoundingClientRect();
              return rect.top >= -100 && rect.top < (win.innerHeight / 2);
            });
            skipToNextReel(activeVideo);
          } else if (!currentCreator) {
            flashError('No creator detected!');
          }
        } else if (target.id === 'fr-btn-new-genre') {
          const name = prompt('New Genre Name (e.g. Comedy, Tech):');
          if (name && !GENRE_DATA[name]) {
            GENRE_DATA[name] = { blocked: false, creators: [] };
            saveFilters();
            updateUI();
          }
        } else if (target.id === 'fr-btn-add-kw') {
          const kw = prompt('Add keyword to block:');
          if (kw) {
            BLOCKED_KEYWORDS.add(kw.toLowerCase());
            saveFilters();
          }
        } else if (target.classList.contains('fr-genre-tag')) {
          // Toggle Logic: Add if missing, remove if present
          const gName = target.getAttribute('data-name');
          if (currentCreator) {
            const index = GENRE_DATA[gName].creators.indexOf(currentCreator);
            // Color Toggling: If exists, remove. If not, add.
            if (index > -1) {
              GENRE_DATA[gName].creators.splice(index, 1);
            } else {
              GENRE_DATA[gName].creators.push(currentCreator);
            }
            saveFilters();
            updateUI(); // Immediate visual feedback
          } else if (!currentCreator) {
            flashError('No creator detected!');
          }
        } else if (target.classList.contains('fr-kw-remove')) {
          const kw = target.getAttribute('data-kw');
          BLOCKED_KEYWORDS.delete(kw);
          saveFilters();
          updateUI();
        } else if (target.classList.contains('fr-genre-toggle')) {
          const gName = target.getAttribute('data-name');
          GENRE_DATA[gName].blocked = !GENRE_DATA[gName].blocked;
          saveFilters();
          updateUI();
        } else if (target.id === 'fr-btn-export') {
          const config = {
            creators: [...BLOCKED_CREATORS],
            keywords: [...BLOCKED_KEYWORDS],
            allowed: [...ALLOWED_CREATORS],
            genres: GENRE_DATA,
            version: '0.1.19'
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
          fileInput.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (readerEvent) => {
              try {
                const data = JSON.parse(readerEvent.target.result);
                if (data.creators) saveSet('fr_ncf_creators', new Set(data.creators));
                if (data.keywords) saveSet('fr_ncf_keywords', new Set(data.keywords));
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
        }
      };

      ui.oncontextmenu = (e) => {
        const target = e.target.closest('.fr-genre-tag');
        if (!target) return;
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

        const gName = target.getAttribute('data-name');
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

        menu.appendChild(createItem('Rename Genre', () => {
          const newName = prompt(`Rename genre "${gName}" to:`, gName);
          if (newName && newName !== gName) {
            if (GENRE_DATA[newName]) {
              flashError('Name already exists!');
            } else {
              GENRE_DATA[newName] = GENRE_DATA[gName];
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
            STATS.isSettingsOpen = false;
            updateUI();
          }));

          menu.appendChild(createItem('Delete Genre', () => {
            if (confirm(`Permanently delete genre "${gName}" and all associated creator tags?`)) {
              delete GENRE_DATA[gName];
              saveFilters();
              updateUI();
            }
          }
        }));
          }));
        }

        menu.appendChild(createItem('Manage Creators', () => {
          STATS.managingGenre = gName;
          updateUI();
        }));

        menu.appendChild(createItem('Delete Genre', () => {
          if (confirm(`Permanently delete genre "${gName}" and all associated creator tags?`)) {
            delete GENRE_DATA[gName];
            saveFilters();
        if (statsArea) {
          menu.appendChild(createItem('Reset All Stats', () => {
            STATS.requests = 0; STATS.total = 0; STATS.blocked = 0;
            saveStats();
            updateUI();
          }
        }));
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

    // Secondary HUD: Genre Manager
    let manager = document.getElementById('fr-genre-manager');
    if (STATS.managingGenre) {
    // Secondary HUD: Genre Manager or Settings
    let manager = document.getElementById('fr-secondary-hud');
    if (STATS.managingGenre || STATS.isSettingsOpen) {
      if (!manager) {
        manager = document.createElement('div');
        manager.id = 'fr-genre-manager';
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
          const btn = e.target.closest('button');
          if (!btn) return;
          if (btn.id === 'fr-manager-close') {
            STATS.managingGenre = null;
            STATS.managingGenre = null; STATS.isSettingsOpen = false;
          } else if (btn.classList.contains('fr-manager-remove')) {
            const nameToRemove = btn.getAttribute('data-name');
            GENRE_DATA[STATS.managingGenre].creators = GENRE_DATA[STATS.managingGenre].creators.filter(c => c !== nameToRemove);
            saveFilters();
          } else if (btn.id === 'fr-set-hide-counts') {
            SETTINGS.hideCounts = !SETTINGS.hideCounts;
            saveSettings();
          }
          updateUI();
        };
      }

      // Update position dynamically in case main HUD width changed (e.g. minimize toggle)
      manager.style.left = (mainRect.right + 20) + 'px';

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
      } else if (STATS.isSettingsOpen) {
        manager.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #ffff00; padding-bottom:4px;">
            <strong style="color:#ffff00;">SETTINGS</strong>
            <button id="fr-manager-close" style="background:none; border:none; color:#aaa; cursor:pointer;">CLOSE</button>
          </div>
          <div style="display:flex; align-items:center; margin-bottom:10px; cursor:pointer;" id="fr-set-hide-counts">
            <input type="checkbox" ${SETTINGS.hideCounts ? 'checked' : ''} style="pointer-events:none; margin-right:8px;">
            <span>?hide counts</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; border-top:1px solid #333; pt:8px;">
             <button id="fr-btn-new-genre" style="${btnStyle} width:100%;">+ New Genre</button>
             <button id="fr-btn-add-kw" style="${btnStyle} width:100%;">+ Add Keyword</button>
             <button id="fr-btn-export" style="${btnStyle} width:100%;">Export JSON</button>
             <button id="fr-btn-import" style="${btnStyle} width:100%;">Import JSON</button>
          </div>
        `;
      }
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

    const btnStyle = 'background:#222; color:#0f4; border:1px solid #0f4; cursor:pointer; margin:2px; padding:2px 5px; font-size:10px;';
    const genreBtnBase = 'cursor:pointer; margin:2px; padding:2px 4px; font-size:9px; border:2px solid; font-weight:bold;';

    const currentCreator = getCurrentCreatorFromDOM();

    if (STATS.isMinimized) {
      ui.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="font-size:10px;">[FR-NCF ACTIVE]</strong>
          <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:14px; padding:0 5px;" title="Restore">□</button>
        </div>
        <div style="font-size:9px; color:#aaa; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
          BLKD: ${STATS.blocked} | CURR: ${currentCreator || 'None'}
        </div>`;
        ${SETTINGS.hideCounts ? '' : `
          <div style="font-size:9px; color:#aaa; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            BLKD: ${STATS.blocked} | CURR: ${currentCreator || 'None'}
          </div>
        `}`;
    } else {
    let genreHtml = '<div style="margin-top:8px; border-top:1px solid #333; padding-top:5px;"><strong>GENRES:</strong></div>';
    for (const name in GENRE_DATA) {
      const g = GENRE_DATA[name];
      const isManaging = name === STATS.managingGenre;
      const isMatch = currentCreator && g.creators.includes(currentCreator);
      const color = isManaging ? '#ffff00' : (isMatch ? '#2196F3' : (g.blocked ? '#ff4141' : '#00ff41'));
      const glow = isManaging ? 'box-shadow: 0 0 10px rgba(255, 255, 0, 0.4); z-index: 1;' : '';
      const count = g.creators ? g.creators.length : 0;

      genreHtml += `
        <div style="display:flex; align-items:center; margin-top:2px;">
          <button class="fr-genre-tag" data-name="${name}" title="Left-click: Tag creator | Right-click: Options" style="${genreBtnBase} ${glow} background:#111; color:${color}; border-color:${color}; flex-grow:1;">+ ${name} (${count})</button>
          <button class="fr-genre-toggle" data-name="${name}" style="${genreBtnBase} ${isManaging ? 'border-color:#ffff00;' : ''} background:${g.blocked ? '#411' : '#111'}; color:${color}; border-color:${color};">${g.blocked ? 'BLOCKED' : 'BLOCK'}</button>
        </div>
      `;
    }

    let kwHtml = '<div style="margin-top:8px; border-top:1px solid #333; padding-top:5px;"><strong>KEYWORDS:</strong></div>';
    BLOCKED_KEYWORDS.forEach(kw => {
      kwHtml += `
        <div style="display:flex; align-items:center; margin-top:2px;">
          <span style="flex-grow:1; font-size:9px; color:#ff4141; padding:2px; overflow:hidden; text-overflow:ellipsis;">${kw}</span>
          <button class="fr-kw-remove" data-kw="${kw}" style="${btnStyle} color:#ff4141; border-color:#411;">DEL</button>
        </div>
      `;
    });

    let logHtml = '<div style="margin-top:8px; border-top:1px solid #333; padding-top:5px; color:#aaa;"><strong>ACTIVITY LOG:</strong></div>';
    STATS.log.forEach(entry => {
      logHtml += `<div style="font-size:9px; color:#ff4141; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${entry}</div>`;
    });
    
    const statsDisplay = SETTINGS.hideCounts ? '' : `
      <div id="fr-stats-container" style="cursor:context-menu; border-bottom:1px solid #222; margin-bottom:4px; padding-bottom:2px;" title="Right-click to reset counters">
        REQS: ${STATS.requests} | SEEN: ${STATS.total} | BLKD: ${STATS.blocked}
      </div>
    `;

    ui.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
        <strong>[FR-NCF ACTIVE]</strong>
        <div>
          <button id="fr-btn-minimize" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:16px; padding:0 5px; line-height:1;" title="Minimize">_</button>
          <button id="fr-btn-menu-toggle" style="background:none; border:none; color:#0f4; cursor:pointer; font-size:16px; padding:0 5px; line-height:1;">☰</button>
          <button id="fr-btn-menu-toggle" style="background:none; border:none; color:${STATS.isSettingsOpen ? '#ffff00' : '#0f4'}; cursor:pointer; font-size:16px; padding:0 5px; line-height:1;" title="Settings">☰</button>
        </div>
      </div>

      <div id="fr-menu-dropdown" style="display:${STATS.isMenuOpen ? 'flex' : 'none'}; flex-direction:column; gap:2px; margin-bottom:8px; padding:5px; border:1px border-style:solid none; border-color:#333;">
        <button id="fr-btn-new-genre" style="${btnStyle}">+ New Genre</button>
        <button id="fr-btn-add-kw" style="${btnStyle}">+ Add Keyword</button>
        <div style="display:flex; gap:2px;">
          <button id="fr-btn-export" style="${btnStyle} flex:1;" title="Download configuration">Export JSON</button>
          <button id="fr-btn-import" style="${btnStyle} flex:1;" title="Paste configuration JSON">Import JSON</button>
        </div>
      </div>

      REQS: ${STATS.requests} | SEEN: ${STATS.total} | BLKD: ${STATS.blocked} 
      ${statsDisplay}
      <span style="color:yellow; margin-left:5px;">${STATS.error}</span><br>
      CURR: <span style="color:#2196F3">${currentCreator || '<span style="color:gray">Not Detected</span>'}</span> | LAST: <span style="color:#ff4141">${STATS.lastBlockedCreator}</span><br>
      <button id="fr-btn-block-user" style="${btnStyle}">Block Current</button>
      ${genreHtml}
      ${kwHtml}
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
      obj.video_id !== undefined ||
      obj.is_reel === true
    );
    
    if (isReel) {
      STATS.total++; // Increment count of processed reel data nodes
      if (!SETTINGS.hideCounts) {
        STATS.total++;
        saveStats();
      }
      // Try several common GraphQL paths for creator names
      const creatorName = (
        obj.owner?.name || obj.author?.name || obj.video_owner?.name || 
        obj.owner?.display_name || obj.user?.name || obj.owner?.id || 
        obj.persona?.name || ''
      ).trim();
      const description = (obj.exploration_description || obj.overlay_text || obj.message?.text || '').toLowerCase();
      
      if (ALLOWED_CREATORS.has(creatorName)) return obj;

      // Check if creator is in a blocked genre
      const isInBlockedGenre = Object.values(GENRE_DATA).some(g => g.blocked && g.creators.includes(creatorName));

      // Check against blocklists
      const shouldBlock = BLOCKED_CREATORS.has(creatorName) || 
                         isInBlockedGenre ||
                         [...BLOCKED_KEYWORDS].some(keyword => description.includes(keyword.toLowerCase()));

      if (shouldBlock) {
        STATS.blocked++;
        if (!SETTINGS.hideCounts) {
          STATS.blocked++;
          saveStats();
        }
        STATS.lastBlockedCreator = creatorName || 'Unknown';
        const reason = BLOCKED_CREATORS.has(creatorName) ? 'Creator' : 
                       isInBlockedGenre ? 'Genre' : 'Keyword';
        addToLog(creatorName || 'Unknown', `NET:${reason}`);
        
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
          updateUI(); // Update UI whenever data is processed
          return filteredData ? JSON.stringify(filteredData) : null;
        } catch (e) {
          return chunk;
        }
      }).filter(c => c !== null);

      return prefix + filteredChunks.join('\n');
    } catch (err) {
      return text;
    }
  };

  /**
   * Intercepts XMLHttpRequest (XHR)
   */
  const interceptXHR = () => {
    const send = win.XMLHttpRequest.prototype.send;
    const open = win.XMLHttpRequest.prototype.open;

    win.XMLHttpRequest.prototype.open = function(method, url) {
      this._url = url;
      return open.apply(this, arguments);
    };

    win.XMLHttpRequest.prototype.send = function() {
      // XHR modification is extremely limited in modern browsers for responseText.
      // We rely primarily on Fetch, but monitor XHR for debug.
      return send.apply(this, arguments);
    };
  };

  /**
   * Intercepts the fetch API
   */
  const interceptFetch = () => {
    const originalFetch = win.fetch;
    win.fetch = async (...args) => {
      const url = typeof args[0] === 'string' ? args[0] : args[0].url;

      if (!url || !url.includes('/api/graphql/')) {
        return originalFetch(...args);
      }

      STATS.requests++;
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

  // Startup Audit
  console.log(`[FR-NCF] Persistence Audit: ${BLOCKED_CREATORS.size} blocked creators, ${BLOCKED_KEYWORDS.size} keywords, ${Object.keys(GENRE_DATA).length} genres loaded.`);
  console.log(`[FR-NCF] Audit: ${BLOCKED_CREATORS.size} creators, ${BLOCKED_KEYWORDS.size} keywords, ${Object.keys(GENRE_DATA).length} genres. HideStats: ${SETTINGS.hideCounts}`);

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
      
      // Check keywords ONLY within the active reel to avoid false positives from preloaded reels
      const description = (activeReel?.innerText || '').toLowerCase();
      const isKeywordMatch = [...BLOCKED_KEYWORDS].some(kw => description.includes(kw.toLowerCase()));

      if (isBlockedDirectly || isInBlockedGenre || isKeywordMatch) {
        const now = Date.now();
        const isSameCreator = currentCreator === STATS.lastSkippedCreator;

        // Allow retry if skip failed (stuck on same creator for > 2 seconds)
        if (!isSameCreator || (now - STATS.lastSkipTime > 2000)) {
          if (isSameCreator) STATS.skipAttemptCount++;
          
          STATS.lastSkippedCreator = currentCreator;
          STATS.lastSkipTime = now;
          STATS.blocked++;
          if (!SETTINGS.hideCounts) {
            STATS.blocked++;
            saveStats();
          }
          STATS.lastBlockedCreator = currentCreator;
          const reason = isBlockedDirectly ? 'Creator' : 
                         isInBlockedGenre ? 'Genre' : 'Keyword';
          addToLog(currentCreator, isSameCreator ? `RETRY:${STATS.skipAttemptCount}` : `DOM:${reason}`);
          
          skipToNextReel(activeVideo);
        }
      }
    }
  };

  // Use MutationObserver for near-instant detection when the DOM changes
  const observer = new MutationObserver(checkAndEnforceSkip);
  observer.observe(document, { subtree: true, childList: true });

  // UI update loop (logic checks are now handled primarily by MutationObserver)
  setInterval(() => {
    updateUI();
  }, 500);

  console.log('[FR-NCF] Initialized.');
})();
