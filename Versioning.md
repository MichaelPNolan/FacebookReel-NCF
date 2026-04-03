# Versioning Policy
## Current Status (as of April 3, 2026)

### Latest Release: v0.8.1
- **Release Date**: April 2, 2026
- **Network-Level Filtering**: Core functionality intercepting GraphQL requests
- **Enhanced Creator Filtering**: Block/allow lists with persistent storage
- **Metadata Pattern Detection**: Automated identification of algorithmic content
- **Genre Classification System**: Topic-based categorization and filtering
- **Session Persistence**: User preferences maintained across page reloads
- **Scroll-Back Detection**: Prevents auto-advance during manual scroll review
- **Performance Optimizations**: Debounced updates, caching, bounded data structures
- **User Interface**: Comprehensive HUD with real-time statistics and controls
- **Debug & Analytics Modes**: Optional tools for power users (disabled by default)

### Version History

#### v0.8.0 (April 3, 2026)
- Implemented Multi-Method Reel ID extraction (URL, Meta, DOM fallbacks)
- Introduced session-based reel counter (`statNum`) for debug console
- Improved logging reliability with duplicate guards and identity transition updates
- Fixed NaN counter issues and identity stalls
- Synchronized `SESSION_REEL_REGISTRY` with real-time UI discovery

#### v0.7.1 (April 2, 2026)
- Enhanced scroll-back detection with improved state management
- Fixed race conditions in animation sequencing
- Optimized creator caching system for better performance
- Improved registry management with better fallback chains
- Added additional logging for debugging purposes
- Minor UI refinements and bug fixes

#### v0.7.0 (March 15, 2026)
- Major refactoring of state management systems
- Introduced ScrollStateManager and AnimationSequencer modules
- Implemented ID-aware creator caching system
- Enhanced reel registration with improved fallback chains
- Added session whitelist functionality for manual unblocks
- Improved error handling and logging throughout

#### v0.6.x Series (February 2026)
- v0.6.3: Creator caching system implementation
- v0.6.2: Session reel registry with size limits
- v0.6.1: Enhanced metadata pattern matching
- v0.6.0: Major architecture improvements and performance optimizations

#### v0.5.x Series (January 2026)
- v0.5.9: DOM fallback improvements for creator detection
- v0.5.8: Animation sequencing to prevent UI interruption
- v0.5.7: Enhanced HUD with genre information
- v0.5.6: Debounced storage operations
- v0.5.5: Initial performance optimizations
- v0.5.4: Scroll-back detection implementation
- v0.5.3: Genre management system
- v0.5.2: Metadata tag filtering enhancements
- v0.5.1: Basic UI framework
- v0.5.0: Core filtering functionality

#### v0.4.x Series (December 2025)
- v0.4.2: Added debug mode and analytics toggle
- v0.4.1: Improved settings persistence
- v0.4.0: Initial public release with basic filtering

### Versioning Scheme
We follow semantic versioning (MAJOR.MINOR.PATCH):
- **MAJOR**: Breaking changes or major feature additions
- **MINOR**: New features or significant improvements
- **PATCH**: Bug fixes, minor improvements, and performance optimizations

### Release Process
1. Development occurs in the main branch
2. Versions are tagged upon release
3. Changelog entries are added for each version
4. Performance analysis is updated with each release
5. Documentation is kept current with version changes

### Compatibility
- Compatible with Tampermonkey, Violentmonkey, and similar userscript managers
- Tested on latest versions of Chrome, Firefox, and Edge
- Requires Facebook.com access
- No external dependencies

---
*Last updated: April 2, 2026*

## Rules
- Major/Minor version jumps (e.g., 0.3.x to 0.4.x) are reserved for significant milestones as designated by the project owner.
- Standard feature updates and refactors should increment the patch version only (the third digit).
- After version 0.3.9, the next version is 0.3.10, followed by 0.3.11, etc.
- Do not increment to 0.4.0 until explicitly instructed.