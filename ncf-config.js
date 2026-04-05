/**
 * ncf-config.js
 * Handles storage, persistent settings, and global session state.
 */

const win = (typeof unsafeWindow !== 'undefined') ? unsafeWindow : window;

// Load filters from localStorage or use defaults
const loadSet = (key, defaults) => {
  try {
    let data = typeof GM_getValue !== 'undefined' ? GM_getValue(key) : undefined;
    if (data === undefined) {
      const legacy = localStorage.getItem(key);
      if (legacy) {
        data = JSON.parse(legacy);
        GM_setValue(key, data);
      }
    }
    if (data) return new Set(data);
  } catch (e) {
    console.error(`[FR-NCF-Config] Critical Storage Error:`, e);
  }
  return new Set(defaults);
};

const loadObj = (key, defaults) => {
  try {
    let data = typeof GM_getValue !== 'undefined' ? GM_getValue(key) : undefined;
    if (data === undefined) {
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

// Meta Text Tags Configuration
let loadedMetaTags = loadObj('fr_ncf_meta_tags', {
  '[AI-generated]': true,
  '[Self-Disclosed AI]': true,
  '[Auto-generated]': true,
  '[Gaming]': true,
  '[Live Broadcast]': true
});

if (Array.isArray(loadedMetaTags)) {
  const converted = {};
  loadedMetaTags.forEach(tag => { if (tag) converted[tag] = true; });
  loadedMetaTags = converted;
}
const META_TEXT_TAGS = loadedMetaTags;

const getMatchedMetaTag = (text) => {
  if (!text || typeof text !== 'string') return null;
  const lower = text.toLowerCase();
  for (const [tag, enabled] of Object.entries(META_TEXT_TAGS)) {
    if (enabled && lower.includes(tag.toLowerCase())) return tag;
  }
  return null;
};

const isMetaTagMatch = (text) => !!getMatchedMetaTag(text);

const BLOCKED_CREATORS = loadSet('fr_ncf_creators', ['Suggested for you']);
const ALLOWED_CREATORS = loadSet('fr_ncf_allowed', ['Meta']);
const GENRE_DATA = loadObj('fr_ncf_genres', {});
console.log(`[FR-NCF-Config] Hydrated ${BLOCKED_CREATORS.size} creators and ${Object.keys(GENRE_DATA).length} genres.`);

const CREATOR_DATA_MAP = new Map(); 
const METADATA_MAP = new Map();     
const SESSION_WHITELISTED_IDS = new Set();
const SESSION_REEL_REGISTRY = new Map(); 
const MAX_REGISTRY_SIZE = 100;

const PERSISTENT_STATS = loadObj('fr_ncf_stats_persistent', { requests: 0, total: 0, blocked: 0 });
const SETTINGS = loadObj('fr_ncf_settings', {
  hideCounts: false,
  hideCurr: false,
  hideLast: false,
  genreSortMode: 0,
  genreDenseMode: false,
  dontKillMedia: false,
  debugMode: false,
  analyticsEnabled: false,
  consoleHudLeft: '500px',
  consoleHudTop: '20px',
  consoleHudWidth: '450px',
  consoleHudHeight: '500px',
  consoleHudOpacity: '0.97',
  genreManagerLeft: '',
  genreManagerTop: '',
  genreManagerWidth: '220px',
  genreManagerHeight: '300px'
});

const STATS = {
  total: PERSISTENT_STATS.total || 0,
  blocked: PERSISTENT_STATS.blocked || 0,
  requests: PERSISTENT_STATS.requests || 0,
  error: '',
  lastBlockedCreator: PERSISTENT_STATS.lastBlockedCreator || 'None',
  previousReelId: null,
  lastSkippedCreator: '',
  skipAttemptCount: 0,
  isSkipping: false,
  authorRetryCount: 0,
  statNum: 0,
  lastSkippedVideoSrc: '',
  sessionStartTime: Date.now(),
  lastSkipTime: 0, // v0.9.3: Track last skip to prevent loops
  cachedCreator: null,
  lastCachedId: null,
  lastMetaContext: null,
  currentReelId: null,
  scannedScriptsCount: 0,
  activeCreatorName: null,
  currentVideoSrc: '',
  log: [],
  isOptionsOpen: false,
  isMinimized: false,
  managingGenre: null,
  animatingGenreName: null,
  managingMetaTags: false,
  genreManagerPage: 0,
  isConsoleOpen: false,
  consoleLogs: [], // v0.4.2: Debug console messages
  discoveredTextStream: [],
  reelIdLogs: [],
  consoleMode: 'logs',
  blockMethodStats: {
    network: 0,
    creator: 0,
    genre: 0,
    domCreator: 0,
    domGenre: 0,
    retries: 0
  },
  blockedList: [],
  reelsSinceLastReport: 0,
  patternFrequency: {},
  sourceFrequency: {},
  harvestedTexts: []
};

const saveFilters = () => {
  saveSet('fr_ncf_creators', BLOCKED_CREATORS);
  saveObj('fr_ncf_meta_tags', META_TEXT_TAGS);
  saveObj('fr_ncf_genres', GENRE_DATA);
};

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