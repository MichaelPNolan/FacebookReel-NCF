# Function Map - Facebook Reel: Network Content Filter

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
| `flashGenreButton` | Triggers a visual flash animation on a genre button to indicate an assignment or block. |
| `flashBlockedPlaceholder` | Executes a pulse animation on a blocked card to draw the user's attention. |
| `AnimationSequencer.queueSkipAction` | Delays navigation actions until UI animations (like button flashes) are complete. |
| `AnimationSequencer.animationComplete` | Resolves the animation lock and executes any pending skip actions. |
| `AnimationSequencer.startAnimation` | Initiates an animation lock state with an automatic safety timeout. |
| `ScrollStateManager.setState` | Updates the global scroll direction state with an automatic reset timer. |
| `ScrollStateManager.canEvaluateSkip` | Prevents skip logic from firing while the user is actively scrolling. |
| `ScrollStateManager.getState` | Returns the current scroll state as a descriptive string for debugging. |
| `getCachedCreator` | Retrieves the current creator name using an ID-aware cache to minimize DOM scraping. |
| `triggerNextReel` | Simulates user input or button clicks to navigate to the next reel in the feed. |
| `showBlockedPlaceholder` | Injects the "REEL BLOCKED" UI and aggressively cleans up media elements in a container. |
| `findReelMetaContext` | Scrapes descriptive text from various DOM sources for metadata pattern discovery. |
| `hookConsole` | Redirects script-specific console output to the internal debug console HUD. |
| `hookFbt` | Intercepts Facebook's internal translation engine to capture metadata before rendering. |
| `evaluateSkipGate` | The primary conditional logic gate for deciding whether content should be blocked. |
| `initReelStateTracker` | Configures an IntersectionObserver to monitor which reel cards are currently visible. |
| `skipToNextReel` | Orchestrates the technical and visual process of skipping a blocked piece of content. |
| `addToLog` | Appends a blocking event to the activity log and updates effectiveness metrics. |
| `generateAnalyticsReport` | Compiles a text-based report summarizing blocking efficiency and method statistics. |
| `generatePatternReport` | Compiles a detailed analysis of discovered metadata and text patterns for filtering. |
| `checkAndSaveAnalyticsReport` | Automatically triggers a report download at fixed intervals if the setting is enabled. |
| `getActiveMedia` | Identifies the video or audio element currently centered in the user's viewport. |
| `getFBReelId` | Extracts a reel ID from global state, URL patterns, or page metadata. |
| `getReelId` | Extracts a unique ID from a specific DOM node using multiple attribute fallbacks. |
| `getActiveReel` | Locates the reel container element currently centered in the user's viewport. |
| `getReelAuthor` | Scrapes the creator's name from a reel container via ARIA labels and links. |
| `getCurrentCreatorFromDOM` | High-level wrapper that finds the current creator via DOM scraping, registry, or network maps. |
| `updateUI` | The main rendering engine for the HUD, menus, and dynamic activity logs. |
| `processDataNode` | Recursively parses GraphQL nodes to identify and nullify blocked content before it reaches the UI. |
| `filterRawResponse` | Deconstructs raw GraphQL response strings to apply filtering logic to the payload. |
| `interceptXHR` | Hooks the XMLHttpRequest prototype to monitor network traffic. |
| `interceptFetch` | Hooks the Fetch API to intercept and filter GraphQL-based reel content. |
| `checkAndEnforceSkip` | The primary heartbeat function syncing identity and enforcing block rules. |
| `attachObservers` | Sets up MutationObservers on the main feed to detect structural and attribute changes. |
| `performCheck` | The requestAnimationFrame loop driver that keeps script logic synchronized with the browser. |
