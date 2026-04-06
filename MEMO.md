# Project: Facebook Reel - Network Content Filter
## Current Status: v1.0.5 (Stable)

A high-performance userscript designed to provide user autonomy over the Facebook Reels algorithm. The system operates primarily at the network level, intercepting data before it is rendered by the browser.

---

## Core Pillars

### 1. Network-Level Interception
- **GraphQL Filtering**: Intercepts `fetch` and `XHR` calls to strip blocked content from the JSON stream before the Facebook UI can render it.
- **Zero-Flicker removal**: Proactively nullifies data nodes, preventing the "flash" of blocked content.

### 2. Intelligent Content Detection
- **Creator Registry**: Blocks specific creators via name matching.
- **Genre System**: Categorizes creators into user-defined groups (e.g., Tech, Comedy) for bulk toggle control.
- **Metadata Engine**: Scans accessibility labels, captions, and AI-generated descriptive text for trigger patterns (e.g., "[AI-generated]").
- **Identity Sync**: Maintains a high-speed registry of reel IDs and authors to ensure identity persistence even during high-speed scrolling or when media elements are removed.

### 3. User Experience & Interface
- **Draggable HUD**: Real-time stats, current creator identity, and genre controls in a persistent, customizable overlay.
- **Activity Console**: Secondary HUD for deep inspection of metadata discovery and blocking logs.
- **Scroll-Back Safety**: Detects upward scrolling to pause auto-skipping, allowing users to review previously seen content without interference.
- **Surgical Cleanup**: When blocking, the script removes video/audio elements to prevent background playback while leaving the container context for transparency.

---

## Technical Architecture

The project is modularized into three primary logic files:
- `ncf-config.js`: Manages `GM_storage`, persistent user settings, and session state.
- `ncf-core.js`: Contains the filtering engine, network interception logic, and identity resolution.
- `ncf-ui.js`: Handles the HUD, draggable event listeners, and visual placeholder injection.

**Performance Focus:**
- TTL-based creator caching (500ms) to reduce DOM queries.
- Throttled MutationObservers and debounced UI updates (50ms) to keep CPU overhead under 10%.
- RequestAnimationFrame sync for identity tracking.

---

## Mission Statement
This script empowers individuals to reclaim their attention from "doomscrolling" algorithms. By leveraging AI to build intentional software, we can filter misinformation, distractions, and inappropriate content at the source. Code is the architecture of our digital experience; we build it with respect for the human mind.

## Feature Summary

### Filtering Logic
- **Creator Blocking**: Permanent exclusion of specific users.
- **Genre Groups**: Topic-based filtering with one-click block/unblock for entire categories.
- **Meta Pattern Discovery**: Real-time analysis of aria-labels and descriptions for AI tags.

### Identity Guard
- **Persistent Stamping**: Tags DOM containers with IDs to prevent identity loss when content is removed.
- **Registry Tracking**: Remembers metadata and creator names to facilitate smooth scroll-back behavior.

### UI & Debugging
- **Unified HUD**: Live stats (REQS, SEEN, BLKD) and active content metadata.
- **Surgical Placeholders**: Replaces blocked videos with a minimalist UI for transparency.
- **JSON Portability**: Full Export/Import support for transferring configurations between devices.

### Recent Improvements (v1.0.x series):
- **Feature Enrichment (v1.0.5)**: Restored "Allowed Creator" (Whitelist) management UI. Added manual "SKIP" and "ALLOW" buttons to the main HUD. Re-implemented session timer and "Time Saved" metrics for better user feedback.
- **Functional Restoration (v1.0.4)**: Restored access to the Meta Tags manager from the Options menu. Fixed broken checkbox listeners for HUD settings. Resolved a bug where the "Allowed Creators" list wasn't persisting to storage.
- **UI Resilience (v1.0.3)**: Fixed version resolution in HUD by bridging `GM_info` to global state. Added null-guards to surgical UI updates to prevent genre list disappearing on state changes. Broadened URL detection for HUD visibility.
- **HUD Stability Fix (v1.0.2)**: Resolved a critical TypeError where console styling was applied to null elements. Cleaned up orphaned references to `SESSION_WHITELISTED_IDS`.
- **Codebase Hardening (v1.0.1)**: Excised "dead" code including unused DOM scraping functions, non-functional whitelisting UI, and legacy state variables. Created `dead_code.js` for historical reference.