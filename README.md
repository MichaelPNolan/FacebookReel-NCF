# Facebook Reel - Network Content Filter (NCF)
### https://github.com/MichaelPNolan/FacebookReel-NCF

## Overview
A userscript designed to help users take control of their Facebook Reels experience by filtering content at the network level. The script intercepts GraphQL responses before they render, allowing for proactive content filtering rather than reactive hiding.

## From the Author: 
This is me, the human, writing about this. I made this script to help create groups (Genres) and set them to block/skip in Facebook reels mode. I've only tested this with Tampermonkey on Firefox and some variants. It creates a HUD, which can be minimized. It has many options and bits of debug console that might need to be removed to make a lite version. By adding these reelid into a database and getting better at detecting them you can avoid having the same annoying reels or types of reels forced on you. Keep getting the same creator, add them to a blocked group. Make all your own genres if you like - you can see an image of my populated version which I use. I just did an update to fix some annoying bugs today after pausing development for a while to see if Facebook changed to a point where it broke my tool. Please feel free to comment on the git

## Current Version
**v1.1.10** (Updated August 9, 2026)

## Key Features

### Network-Level Filtering
- Intercepts Facebook GraphQL requests for Reels content
- Filters based on creator, metadata patterns, and genre classifications
- Operates at `document-start` for maximum efficiency
- Captures creator data from GraphQL `attachments[0].media.owner.name` for timeline-originated reels

### Smart Content Detection
- **Creator Filtering**: Block or allow specific creators
- **Metadata Analysis**: Detect and filter based on automated caption patterns (e.g., "May be", "Image may contain")
- **Genre Classification**: Automatic categorization of Reels for topic-based filtering
- **Timeline Reel Support**: Detects creators when opening reels from timeline posts, with DOM readiness checks to prevent stale data

### User Experience Enhancements
- **Session Persistence**: Remembers user choices across page reloads
- **Scroll-Back Detection**: Prevents auto-advance when users manually scroll up to review content
- **Visual Feedback**: Clear indicators for blocked content with undo options
- **HUD Display**: Real-time statistics and current reel information, including "Searching..." and "Not Found" states

### Advanced Functionality
- **Genre Management**: Customizable genre categories with sorting and display options
- **Analytics Tracking**: Optional tracking of blocking patterns (disabled by default)
- **Debug Mode**: Tools for discovering new metadata patterns
- **Debug Dump System**: Downloadable diagnostic snapshots when creator detection fails
- **Performance Optimizations**: Debounced UI updates, creator caching, and efficient data structures

## Installation
1. Install a userscript manager (Tampermonkey, Violentmonkey, or similar)
2. Create a new script and paste the contents of `Facebook Reel- Network Content Filter.user.js`
3. Save and enable the script
4. Visit facebook.com to see the filter in action

## Configuration
The script provides an accessible UI panel for:
- Managing blocked/allowed creators
- Adjusting metadata tag filters
- Configuring genre classifications
- Toggling display options (HUD, counters, etc.)
- Viewing statistics and session data

## Data Storage
All user preferences and statistics are stored using:
- **GM_getValue/GM_setValue** (primary storage)
- **localStorage** (migration fallback for legacy data)

## Privacy
- All filtering occurs locally in your browser
- No data is transmitted to external servers
- Optional analytics are stored locally only when explicitly enabled

## Development
This project is maintained with the following principles:
- User autonomy over algorithmic content
- Transparent filtering logic
- Minimal performance impact
- Respect for user attention and time
- Iterative testing: normal reel navigation and timeline-originated reels

## License
MIT License - see the script header for details

## Acknowledgments
- Created by Michael Nolan with assistance from Gemini, Claude, and MiMo AI assistants
- Inspired by the need to combat doomscrolling and algorithmic manipulation
 Mission Statement: This script is to help people fight against doomscrolling misinformation, distraction,    inappropriate content or whatever variation is what the user deems helpful to take back their time.    AI can help fight algorithms forced on users when leveraged to generate good software. 
