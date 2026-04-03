# Technical Review: Media Suppression & "Killing" Fragments
**Project:** Facebook Reel - Network Content Filter  
**Target File:** `Facebook Reel- Network Content Filter.user.js`

This document isolates the code fragments responsible for suppressing, stripping, and removing media elements (video/audio) from blocked Reels.

## 1. Identity Migration (Pre-Destruction)
Located within `showBlockedPlaceholder`. This logic ensures that the script's "eyes" (identity tags) are moved from the doomed media element to the stable container before suppression occurs.

```javascript
// v0.8.13 Serious Refactor: Preserve Identity before destruction
const currentId = getReelId(container) || STATS.currentReelId;

if (currentId && /^\d+$/.test(currentId)) {
    container.setAttribute('data-ncf-id', currentId);
    const media = container.querySelector('video, audio');
    if (media && media.hasAttribute('aria-label')) {
        container.setAttribute('data-ncf-label', media.getAttribute('aria-label'));
    }
}
```

## 2. The Debug Bypass (Don't Kill Media)
This conditional check allows developers to verify filter logic without triggering the destructive DOM cleaning.

```javascript
// v0.8.8 Toggle: Skip destruction if debugging
if (SETTINGS.dontKillMedia) return;
```

## 3. Surgical Media Cleanup (The "Kill" Routine)
The primary function responsible for rendering media non-functional and removing it from the DOM.

```javascript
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
```

## 4. The Mutation Guard (Anti-Reinsertion)
A `MutationObserver` attached to the Reel container that watches for Facebook's React engine attempting to re-insert or hydrate new video elements into a blocked area.

```javascript
// v0.5.13: MutationObserver fail-safe to keep media dead if React re-inserts them
if (!container._ncfObserver) {
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        killMediaSurgically(container);
        break;
      }
    }
  });
  observer.observe(container, { childList: true, subtree: true });
  container._ncfObserver = observer;
}
```

## 5. Network-Level Suppression (Data Nullification)
The highest level of "killing" content, which occurs in `processDataNode`. By returning `null` during the GraphQL interception phase, the React engine never receives the data to create the media elements in the first place.

```javascript
if (shouldBlock) {
  // ... logging logic ...
  console.log(`[FR-NCF] Filtered Reel from: ${creatorName}`);
  return null; // Nullifying the entry prevents the UI from rendering it
}
```

---
*Review generated for Project Owner to assist in debugging identity blindness.*

## Advice Post Review
Based on my review of the Media Suppression Review and the Facebook Reel Network Content Filter code, here are my
  thoughts on techniques to improve the goals of replacing blocked media with informative placeholders while preventing
  data waste:

  Current Implementation Analysis

  The code already implements several strong techniques:
  1. Identity Migration - Preserves reel ID and creator name (aria-label) before media destruction
  2. Surgical Media Cleanup - Removes video/audio elements while attempting to preserve ID one last time
  3. Mutation Observer Guard - Prevents Facebook from re-inserting media after suppression
  4. Network-Level Suppression - Highest-level approach that prevents data loading entirely via GraphQL interception

  Improvement Recommendations

  1. Enhanced Early Detection

  Current limitation: Media suppression happens after elements are inserted into DOM
  Improvement: Strengthen network-level interception to block requests earlier:
  - Expand GraphQL interception to catch more media-related queries
  - Implement request blocking at the fetch/XMLHttpRequest level for known blocked creators
  - Use webRequest API (if applicable) to abort requests before they start downloading

  2. More Robust Identity Preservation

  Current limitation: Reliance on aria-label which may not always be present
  Improvements:
  - Add multiple fallback methods for creator name extraction:
  // Extract creator from multiple possible locations
  const extractCreatorName = (container) => {
    // Try aria-label on media first (current approach)
    const media = container.querySelector('video, audio');
    if (media?.ariaLabel) return media.ariaLabel;

    // Try heading elements within container
    const heading = container.querySelector('h1, h2, h3, [role="heading"]');
    if (heading?.textContent.trim()) return heading.textContent.trim();

    // Try span/div with specific classes or attributes
    const creatorSpan = container.querySelector('[data-testid="creator-name"], [dir="auto"] span');
    if (creatorSpan?.textContent.trim()) return creatorSpan.textContent.trim();

    // Fallback to URL-based extraction if available
    const link = container.querySelector('a[href*="/"]');
    if (link) {
      const username = link.getAttribute('href').match(/^\/([^\/]+)/)?.[1];
      if (username) return `@${username}`;
    }

    return 'Unknown Creator';
  };
  - Store multiple identity markers:
  // Store both numeric ID and potential username/slug
  container.setAttribute('data-ncf-id', currentId);
  container.setAttribute('data-ncf-creator', creatorName);
  container.setAttribute('data-ncf-creator-slug', extractCreatorSlug(container));

  3. Enhanced Placeholder with Recovery Data

  Current limitation: Placeholder shows basic info but could be more functional
  Improvements:
  - Make placeholder itself a recovery target:
  // In showBlockedPlaceholder, enhance placeholder to carry recovery data
  placeholder.dataset.recoveryData = JSON.stringify({
    id: currentId,
    creator: creatorName,
    reason: reason,
    timestamp: Date.now(),
    originalUrl: window.location.href
  });

  // Add click-to-recover functionality (carefully implemented)
  placeholder.addEventListener('click', (e) => {
    // Only recover on specific user action (e.g., Ctrl+Click or long press)
    if (e.ctrlKey || e.shiftKey) {
      const data = JSON.parse(placeholder.dataset.recoveryData);
      // Trigger recovery through normal scroll-away/back mechanism
      SESSION_WHITELISTED_IDS.add(data.id);
      placeholder.remove(); // Will be recovered on next scroll cycle
    }
  });

  4. Improved getReelId Resilience

  Current limitation: Multiple fallback methods but could be more systematic
  Improvement: Implement a scoring/confidence system:
  const getReelId = (node) => {
    const candidates = [];

    // Method 1: Our persistent stamp (highest confidence)
    const persistentId = node.getAttribute('data-ncf-id');
    if (persistentId && /^\d+$/.test(persistentId)) {
      candidates.push({id: persistentId, confidence: 1.0, source: 'ncf-stamp'});
    }

    // Method 2: Video data attribute
    const videoId = node.querySelector('video')?.getAttribute('data-video-id');
    if (videoId && /^\d+$/.test(videoId)) {
      candidates.push({id: videoId, confidence: 0.9, source: 'video-data'});
    }

    // Method 3: URL extraction
    const reelLink = node.querySelector('a[href*="/reels/"]');
    if (reelLink) {
      const match = reelLink.getAttribute('href').match(/\/reels\/(\d+)/);
      if (match) {
        candidates.push({id: match[1], confidence: 0.8, source: 'url-pattern'});
      }
    }

    // Return highest confidence candidate
    if (candidates.length > 0) {
      const best = candidates.reduce((a, b) =>
        a.confidence > b.confidence ? a : b
      );
      // Stamp the container with our ID for future reference
      node.setAttribute('data-ncf-id', best.id);
      return best.id;
    }

    return null;
  };

  5. Proactive Data Conservation

  Goal: Prevent wasting data on blocked reels before they start loading
  Techniques:
  - Intercept and abort fetch requests for known blocked creators
  - Block image/video preload requests in addition to main media
  - Cancel media element creation at the document.createElement level (if feasible)
  - Implement a "shadow DOM" approach where blocked content is replaced before network activity begins

  6. Creator-Based Prediction

  Advanced technique: Use creator information to predict and block related content
  - If creator A is blocked, also block known alternate accounts or repost channels
  - Use genre data to block similar content proactively
  - Implement a reputation system that tracks effectiveness of different blocking strategies

  Implementation Priority

  Based on the analysis, I'd recommend focusing on:

  1. First: Enhance network-level interception to block earlier (maximum data savings)
  2. Second: Improve identity extraction robustness (more reliable creator preservation)
  3. Third: Enhance placeholder with better recovery mechanisms
  4. Fourth: Implement scoring system for ID extraction (more resilient to Facebook changes)
  5. Fifth: Add predictive blocking based on creator/genre relationships

  The current foundation is strong, particularly the identity migration approach and multiple fallback methods in
  getReelId. The key improvements would focus on moving the blocking earlier in the pipeline and making the identity
  preservation more robust against Facebook's frequent DOM changes.