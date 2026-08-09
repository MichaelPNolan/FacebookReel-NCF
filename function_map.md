# Function Map - Facebook Reel: Network Content Filter

## PROTECTED FUNCTIONS (DO NOT MODIFY WITHOUT APPROVAL)
| Function | Description |
| :--- | :--- |
| `AnimationSequencer.queueSkipAction` | Delays navigation actions until UI animations (like button flashes) are complete. |
| `AnimationSequencer.animationComplete` | Resolves the animation lock and executes any pending skip actions. |
| `AnimationSequencer.startAnimation` | Initiates an animation lock state with an automatic safety timeout. |
| `getCurrentCreatorFromDOM` | High-level wrapper that finds the current creator via DOM scraping, registry, or network maps. |
| `getFBReelId` | Extracts a reel ID from global state, URL patterns, or page metadata. |
| `getReelId` | Extracts a unique ID from a specific DOM node using multiple attribute fallbacks. |
| `processDataNode` | Recursively parses GraphQL nodes to identify and nullify blocked content before it reaches the UI. |
| `filterRawResponse` | Deconstructs raw GraphQL response strings to apply filtering logic to the payload. |
| `extractReelInfo` | Extracts creator name and metadata from a GraphQL node. Supports `ShortFormVideoContext`, `FBShortsReel`, `Reel`, and `Video` (timeline-originated) typenames. Populates `CREATOR_DATA_MAP` and `METADATA_MAP`. |

## GENERAL FUNCTIONS
| Function | Description |
| :--- | :--- |
| `loadSet` | Loads a Set from storage with migration logic for legacy localStorage keys. |
| `loadObj` | Loads an Object from storage with migration logic for legacy localStorage keys. |
| `saveSet` | Persists a Set to script storage by converting it to an array. |
| `saveObj` | Persists an Object to script storage. |
| `isMetaTagMatch` | Checks if a given string contains any of the configured metadata keywords. |
| `updateReelRegistry` | Manages the session-based registry of reel IDs and their associated creator names. |
| `logReelState` | Logs reel navigation events and blocking status transitions to the console HUD. |
| `addToRecentSkips` | Adds a reel ID to a circular buffer to prevent infinite skipping loops. |
| `isRecentlySkipped` | Checks if a reel was recently skipped to avoid redundant navigation actions. |
| `initScrollBackDetection` | Initializes scroll listeners to detect when a user is manually reviewing previous content. |
| `saveFilters` | Saves creator blocklists, metadata tags, and genre data to persistent storage. |
| `saveStats` | Performs a debounced save of session statistics to persistent storage. |
| `saveSettings` | Performs a debounced save of user configuration to persistent storage. |
| `ScrollStateManager.setState` | Updates the global scroll direction state with an automatic reset timer. |
| `ScrollStateManager.canEvaluateSkip` | Prevents skip logic from firing while the user is actively scrolling. |
| `ScrollStateManager.getState` | Returns the current scroll state as a descriptive string for debugging. |
| `getCachedCreator` | Retrieves the current creator name using an ID-aware cache to minimize DOM scraping. (Calls protected `getCurrentCreatorFromDOM`) |
| `triggerNextReel` | Simulates user input or button clicks to navigate to the next reel in the feed. |
| `showBlockedPlaceholder` | Surgical UI injection into the video stage; performs one-shot aggressive media cleanup and stamps containers with identity data. |
| `findReelMetaContext` | Scrapes descriptive text from various DOM sources for metadata pattern discovery. |
| `hookConsole` | Redirects script-specific console output to the internal debug console HUD. |
| `hookFbt` | Intercepts Facebook's internal translation engine to capture metadata before rendering. |
| `evaluateSkipGate` | The primary conditional logic gate for deciding whether content should be blocked. |
| `initReelStateTracker` | Configures an IntersectionObserver to monitor which reel cards are currently visible. |
| `skipToNextReel` | Orchestrates the technical and visual process of skipping a blocked piece of content. |
| `addToLog` | Appends a blocking event to the activity log and updates effectiveness metrics. |
| `getActiveMedia` | Identifies the video or audio element currently centered in the user's viewport. |
| `getActiveReel` | Locates the reel container element currently centered in the user's viewport. |
| `isReelContainerReady` | Checks whether a reel container has actual reel-page content (video/audio + reel-specific elements). Prevents stale timeline DOM from being scraped during timeline→reel transitions. |
| `getReelAuthor` | Scrapes the creator's name from a reel container via ARIA labels and links. |
| `updateUI` | The main rendering engine for the HUD, including context menus, genre management, and mobile console HUD logic. |
| `interceptFetch` | Hooks the Fetch API to intercept and filter GraphQL-based reel content. |
| `checkAndEnforceSkip` | The primary heartbeat function syncing identity and enforcing block rules. |
| `attachObservers` | Sets up MutationObservers on the main feed to detect structural and attribute changes. |
| `generatePatternReport` | Generates a detailed text pattern discovery and frequency analysis report for metadata research. |
| `performCheck` | The requestAnimationFrame loop driver that keeps script logic synchronized with the browser. |
| `collectDebugSnapshot` | Captures a diagnostic snapshot of the current reel state (DOM, registry, maps) when creator detection fails. |
| `downloadDebugDump` | Packages collected debug snapshots into a downloadable text file for offline analysis. |
