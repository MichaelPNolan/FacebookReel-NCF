# Project: Facebook Reel - Network Content Filter

## Mission Statement
This script is to help people fight against doomscrolling misinformation, distraction, inappropriate content or whatever variation is what the user deems helpful to take back their time. AI can help fight algorithms forced on users when leveraged to generate good software. Code is the architecture of our digital experience; let us build it with intentionality and respect for the human mind.
v0.2.0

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

### Data & Analytics (v0.2.0)
- **Persistent Statistics**: Block counts and usage stats are now saved to `GM_storage` to track long-term filter impact.
- **Live Counters Defined**:
    - **REQS (Requests)**: A diagnostic "heartbeat" showing the number of GraphQL network interceptions. Indicates script health.
    - **SEEN (Seen)**: Increments when a unique video source enters the viewport. Represents the number of reels physically encountered.
    - **BLKD (Blocked)**: Cumulative count of reels removed via network nullification or forced DOM skipping.
- **Custom Options HUD**: A secondary window for managing global settings, genre management, and bulk creator cleanup.
- **Diagnostic Toggles**: Options to hide "Current Creator" and "Last Blocked" fields to save HUD space.