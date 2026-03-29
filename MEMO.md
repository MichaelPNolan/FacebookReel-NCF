# Project: Facebook Reel - Network Content Filter

## Mission Statement
This script is to help people fight against doomscrolling misinformation, distraction, inappropriate content or whatever variation is what the user deems helpful to take back their time. AI can help fight algorithms forced on users when leveraged to generate good software. Code is the architecture of our digital experience; let us build it with intentionality and respect for the human mind.
v0.3.0

## Current Feature Set (v0.1.19)

### Core Filtering Engine
- **Dual-Channel Interception**: Intercepts both `fetch` and `XMLHttpRequest` (XHR) for total coverage of GraphQL traffic (v0.1.14).
- **GraphQL Parsing**: Recursively scans JSON responses for Reel and Video nodes (`__typename: Reel`, `FBShortsReel`, etc.).
- **Zero-Flicker Removal**: Nullifies matching content in the data stream before it reaches the React rendering engine.

### Filter Logic
- **Active Skipping (Brute Force)**: Uses button-clicking, keyboard simulation, and container scrolling to force-skip blocked content (v0.1.14).
- **Creator Blocking**: Block specific users by name.
- **Keyword/Genre Filtering**: Filter Reels based on keywords found in descriptions or overlay text.
- **Genre Categorization**: Group creators into custom genres (e.g., Tech, Comedy).
- **Toggleable Genre Blocks**: Enable or disable blocking for an entire genre at once.
- **Private Persistence**: Switched to `GM_storage` (v0.1.6) to ensure settings survive script updates and site data clears.

### User Interface (HUD)
- **Live Debug Display**: On-screen overlay showing network requests, reels seen, and block counts.
- **Activity Console**: Real-time sub-HUD console showing exactly what was blocked/skipped and why (v0.1.13).
- **Stats Tracking Fix**: The "LAST" blocked creator field now updates immediately when using the manual "Block Current" button (v0.1.9).
- **Instagram Detection**: Added support for detecting creators on Instagram-sourced Reels (v0.1.12).
- **Creator Detection Fix**: Reverted broad aria-label scraping to fix "See Owner Profile" bug (v0.1.11).
- **Visual Feedback**: Improved genre button toggling and blue highlight logic. Added creator counts (n).
- **Robust Persistence**: Added data migration logic from legacy localStorage to secure script storage.
- **Configuration Portability**: Added Export (JSON download) and Import (JSON string prompt) functionality for moving settings between devices (v0.1.15).
- **Interactive Controls**: Buttons to "Block Current" creator, add new genres, and manage keyword filters dynamically.

### Data & Analytics (v0.2.13)
- **Persistent Statistics**: Block counts and usage stats are now saved to `GM_storage` to track long-term filter impact.
- **Live Counters Defined**:
    - **REQS (Requests)**: A diagnostic "heartbeat" showing the number of GraphQL network interceptions. Indicates script health.
    - **SEEN (Seen)**: Increments when a unique video source enters the viewport. Represents the number of reels physically encountered.
    - **BLKD (Blocked)**: Cumulative count of reels removed via network nullification or forced DOM skipping.
- **Custom Options HUD**: A secondary window for managing global settings, genre management, and bulk creator cleanup.
- **Diagnostic Toggles**: Options to hide "Current Creator" and "Last Blocked" fields to save HUD space.

 **Engineering Architecture (v0.3.0)**
- **Network-to-DOM Bridge**: Uses a global `BANNED_VIDEO_IDS` Set. This allows the GraphQL interceptor to "poison" specific content IDs in the data stream, ensuring the DOM navigator skips them instantly upon arrival.
- **State-Driven Logic Gate**: Centralized `evaluateSkipGate` logic. By tracking `currentActiveReelId` vs `lastSkippedId`, the script prevents "spiraling" (infinite skip loops) and ensures a block command only fires once per unique Reel.
- **Intersection Observer API**: Replaced legacy 500ms polling with a native browser API to track the "Active" reel (60% visibility threshold). This significantly reduces CPU overhead and improves navigation responsiveness.
- **Debounced Persistence**: `GM_storage` writes are now throttled (2000ms debounce). This prevents system-level I/O lag and browser freezes during high-frequency filtering events.
 - **UI-Driven Navigation (Next Card)**: To prevent regressions caused by focus loss or React event shadowing, the script prioritizes clicking the actual `aria-label="Next Card"` button in the DOM. This ensures navigation triggers even if the keyboard focus is held by a HUD element.
 - **Manual Override (Force Skip)**: Skip functions now support a `force` parameter. Manual user actions (clicking 'Block' or a Genre button) use this flag to bypass the 1500ms `isSkipping` lock and the `lastSkippedId` check, ensuring immediate responsiveness.
 - **Hybrid Navigation Fallback**: If the "Next Card" button is missing, the script falls back to a complete keyboard sequence (`keydown` -> `keypress` -> `keyup`) followed by a brute-force `scrollBy` on the active container.
- **DRY Versioning**: Optimized code to use `GM_info.script.version` as the single source of truth, preventing "version drift" between the metadata, UI, and exported configuration files.

**Why Maintain This?**
This architecture moves the script from a fragile "scraper" to a robust "filter." By relying on stable IDs and native browser APIs (IntersectionObserver) rather than obfuscated CSS classes, the script requires significantly less maintenance and provides a smoother user experience.