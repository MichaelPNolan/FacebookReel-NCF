# Project: Facebook Reel - Network Content Filter

## Mission Statement
This script is to help people fight against doomscrolling misinformation, distraction, inappropriate content or whatever variation is what the user deems helpful to take back their time. AI can help fight algorithms forced on users when leveraged to generate good software. Code is the architecture of our digital experience; let us build it with intentionality and respect for the human mind.

## Current Feature Set (v0.3.12)

### Core Filtering Engine
- **Dual-Channel Interception**: Intercepts both `fetch` and `XMLHttpRequest` (XHR) for total coverage of GraphQL traffic (v0.1.14).
- **GraphQL Parsing**: Recursively scans JSON responses for Reel and Video nodes (`__typename: Reel`, `FBShortsReel`, etc.).
- **Zero-Flicker Removal**: Nullifies matching content in the data stream before it reaches the React rendering engine.
- **DOM Mutation Guard**: Added `MutationObserver` fallback to remove Reels that bypass network interception via local caching (v0.1.19).
- **AI Context Detection**: Leverages computer-vision accessibility metadata (aria-labels and alt-text) to identify content. Refactored in v0.3.9 for high-speed targeted queries and localized prefix support.
- **Internal Engine Hooking**: Intercepts `fbt._` (Facebook's translation engine) to catch AI strings during construction, bypassing DOM-stripping (v0.3.8).
- **Deep GraphQL Inspection**: Scans for `accessibility_caption` and other hidden metadata fields in the network stream (v0.3.8).
- **Manageable AI Prefixes**: Users can now add or remove trigger phrases (e.g., "May be", "Video of") used by the AI detection engine directly from the Options menu (v0.4.0).
- **Dedicated Prefix HUD**: Moved AI Prefix management to a standalone sub-HUD with scroll-stability fixes (v0.3.12).

### Filter Logic
- **Active Skipping (Brute Force)**: Uses programmatic interaction with the `next-card` GUI element, keyboard simulation, and container scrolling to force-skip blocked content (v0.1.14). This is a working and tested method for reliable bypass.
- **Creator Blocking**: Block specific users by name.
- **Keyword/Genre Filtering**: Filter Reels based on keywords found in descriptions or overlay text.
- **Genre Categorization**: Group creators into custom genres (e.g., Tech, Comedy).
- **Toggleable Genre Blocks**: Enable or disable blocking for an entire genre at once.
- **Private Persistence**: Switched to `GM_storage` (v0.1.6) to ensure settings survive script updates and site data clears.
- **Regex Filtering**: Keywords now support Regular Expressions for advanced pattern matching (v0.1.16).

### User Interface (HUD)
- **Live Debug Display**: On-screen overlay showing network requests, reels seen, and block counts.
- **Activity Console**: Real-time sub-HUD console showing exactly what was blocked/skipped and why (v0.1.13).
- **Draggable Interface**: The HUD and Console can now be repositioned and collapsed to minimize screen footprint (v0.1.17).
- **Session Analytics**: Added "Session Timer" and "Total Time Saved" metrics to the main display (v0.1.18).
- **Stats Tracking Fix**: The "LAST" blocked creator field now updates immediately when using the manual "Block Current" button (v0.1.9).
- **Instagram Detection**: Added support for detecting creators on Instagram-sourced Reels (v0.1.12).
- **Creator Detection Fix**: Reverted broad aria-label scraping to fix "See Owner Profile" bug (v0.1.11).
- **Visual Feedback**: Improved genre button toggling and blue highlight logic. Added creator counts (n).
- **Robust Persistence**: Added data migration logic from legacy localStorage to secure script storage.
- **Configuration Portability**: Added Export (JSON download) and Import (JSON string prompt) functionality for moving settings between devices (v0.1.15).
- **Interactive Controls**: Buttons to "Block Current" creator, add new genres, and manage keyword filters dynamically.
- **Genre Organization HUD**: Added a 3-way alphabetical toggle (Off, A-Z, Z-A) and a Font Density toggle positioned tightly beside the "Genre:" label.
- **Accessibility Font Mode**: Integrated a UI switcher that enlarges button text while removing vertical padding, maintaining the same container footprint while increasing readability.
- **AI Context Visibility**: Discovered AI-generated content descriptions are now displayed in a small white-text area within the HUD for user awareness (v0.3.4).
- **AI Context Persistence**: The HUD now maintains the last found AI description for the active reel, displaying "Searching..." or "None yet" when metadata is pending (v0.3.6).