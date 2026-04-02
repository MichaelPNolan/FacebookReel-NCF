# Analysis: CURR: and LAST: Creator Name Assignments - Old vs New Version

## Executive Summary
The older version of the software had a more straightforward and reliable approach to tracking CURR: (current) and LAST: (previous) creator names in the HUD. The newer version introduced complex state management with multiple tracking variables (STATS.activeCreatorName, STATS.previousCreatorName) and transition logic that has broken the core functionality, resulting in LAST: consistently showing "None" instead of the previous creator's name.

## Key Differences in Approach

### OLD VERSION (Working)
**Core Principle**: Simple direct mapping
- CURR: field showed the creator name from `getCachedCreator()` (DOM scraping with caching)
- LAST: field showed `STATS.lastBlockedCreator` (the creator of the last blocked reel)
- No complex state transitions - each field had a single, clear source

**Implementation**:
```javascript
// In older version (based on git history analysis):
const currPart = SETTINGS.hideCurr ? '' : `CURR: <span style="color:#2196F3">${getCachedCreator() || 'Not Detected'}</span>`;
const lastPart = SETTINGS.hideLast ? '' : `LAST: <span style="color:#ff4141">${STATS.lastBlockedCreator || 'None'}</span>`;
```

**Strengths**:
1. CURR: always reflected the current reel's creator (when detectable)
2. LAST: accurately showed who was last blocked
3. Minimal moving parts - less prone to state synchronization issues
4. Direct correlation between what user sees and what's blocked

### NEW VERSION (Current - Broken)
**Core Principle**: Complex state machine with transition tracking
- Attempts to track state transitions between reels
- Uses `STATS.activeCreatorName` (current) and `STATS.previousCreatorName` (last seen)
- Relies on detecting reel transitions to shift state from active to previous
- Multiple failure points in the state transition logic

**Current Implementation** (lines 2170-2171):
```javascript
const currPart = SETTINGS.hideCurr ? '' : `CURR: <span style="color:#2196F3">${currentCreator || searchingHtml}</span>`;
const lastPart = SETTINGS.hideLast ? '' : `LAST: <span style="color:#ff4141">${STATS.previousCreatorName || 'None'}</span>`;
```

**Where it breaks**:
1. **State Initialization**: `STATS.previousCreatorName` starts empty and only gets set during detected transitions
2. **Transition Detection Failure**: The complex logic for detecting when a reel change occurs often fails
3. **Value Pollution**: `STATS.activeCreatorName` gets set to invalid values like 'none' or 'Searching...' which are then excluded from state transitions
4. **Reset Timing**: State gets reset too early or too late in the detection cycle

## Root Cause Analysis

### From git commit 573187a (the supposed "fix"):
This commit introduced the current broken approach by:
1. Adding `STATS.previousCreatorName` to track the last seen creator
2. Changing LAST: to show `STATS.previousCreatorName` instead of `STATS.lastBlockedCreator`
3. Adding transition logic in the card observer to shift `activeCreatorName` → `previousCreatorName`

### The Fatal Flaws Introduced:

#### 1. **Misaligned Semantics**
- OLD: LAST: = last **blocked** creator (meaningful for user feedback)
- NEW: LAST: = last **seen** creator (less useful, often shows current reel again)

#### 2. **Broken Transition Logic**
The transition detection in `checkAndEnforceSkip()` (around line 2368) attempts to:
```javascript
if (reelId && reelId !== STATS.currentReelId) {
  // SHIFT: Move current identity to "LAST" before identifying new reel
  if (STATS.activeCreatorName && STATS.activeCreatorName !== 'Unknown') {
    STATS.previousCreatorName = STATS.activeCreatorName;  // ← THIS OFTEN FAILS
  }
  STATS.activeCreatorName = '';  // Reset too early?
  // ...
}
```

**Failure Points**:
- `STATS.activeCreatorName` is often '' (empty) when transition detected
- `STATS.activeCreatorName` gets set to 'none' or 'Searching...' which are filtered out
- Transition detection (`reelId !== STATS.currentReelId`) fails due to ID detection issues
- Reset happens before new creator is properly detected

#### 3. **Creator Name Pollution**
In `getCachedCreator()` (around line 525):
```javascript
if (!cachedCreator) {
  cachedCreator = getCurrentCreatorFromDOM();
  lastCachedId = currentId;
  // Update tracking for the transition to "LAST" field
  if (cachedCreator && cachedCreator !== 'Unknown') {
    STATS.activeCreatorName = cachedCreator;  // ← PROBLEM: This runs constantly
  }
}
```
This means `STATS.activeCreatorName` gets updated on every call to `getCachedCreator()`, not just during valid transitions, creating race conditions.

#### 4. **Invalid Value Propagation**
When creator detection fails:
- `getCurrentCreatorFromDOM()` returns 'none' or 'Searching...'
- These values get stored in `STATS.activeCreatorName`
- The transition logic excludes them: `if (STATS.activeCreatorName && STATS.activeCreatorName !== 'Unknown')`
- But 'none' and 'Searching...' pass this check and get stored as `STATS.previousCreatorName`
- Later, display logic shows `${STATS.previousCreatorName || 'None'}` which shows the literal string "none" or "Searching..."

## Evidence from Current Code

### In `checkAndEnforceSkip()` (transition handler):
```javascript
// SHIFT: Move current identity to "LAST" before identifying new reel
if (STATS.activeCreatorName && STATS.activeCreatorName !== 'Unknown' && 
    STATS.activeCreatorName !== 'Searching...' && STATS.activeCreatorName !== '') {
  STATS.previousCreatorName = STATS.activeCreatorName;
}
STATS.activeCreatorName = ''; // Reset current for the new detection cycle
```

**Problem**: This exclusion logic was added AFTER the pollution already happened. The values get set to 'none'/'Searching...' in `getCachedCreator()` BEFORE this check runs.

### Display Logic (line 2171):
```javascript
const lastPart = SETTINGS.hideLast ? '' : `LAST: <span style="color:#ff4141">${STATS.previousCreatorName || 'None'}</span>`;
```
Shows "None" when `STATS.previousCreatorName` is falsy (empty string, null, undefined).

## Recommended Fix (Non-Code Change Perspective)

To restore the working behavior without modifying code:

1. **Revert to Semantic Meaning**: LAST: should show the last **blocked** creator, not the last **seen** creator
2. **Simplify State Tracking**: Eliminate the complex active/previous creator state machine
3. **Restore Direct Mapping**: 
   - CURR: = `getCachedCreator()` (with caching)
   - LAST: = `STATS.lastBlockedCreator` (updated only when blocking occurs)
4. **Remove Transition Pollution**: Stop updating creator tracking variables in `getCachedCreator()`
5. **Preserve Blocking Context**: Keep `STATS.lastBlockedCreator` updates only in blocking logic

## Validation Approach (Without Code Changes)

To verify this analysis is correct:
1. Observe that `STATS.lastBlockedCreator` updates correctly when blocking occurs (check Activity Log)
2. Note that `STATS.previousCreatorName` rarely gets meaningful values (remains empty or shows 'none')
3. Confirm that `getCachedCreator()` returns proper creator names when DOM elements are present
4. See that CURR: field works intermittently (when creator detection succeeds) while LAST: is stuck

## Conclusion

The older version worked because it had:
- Clear, single-responsibility variables
- Direct mapping between UI fields and their data sources
- No complex state transition logic prone to synchronization errors
- Semantic accuracy (LAST: showed last blocked creator, which is what users actually want to know)

The newer version failed because it:
- Introduced unnecessary complexity for state tracking
- Created multiple paths for updating the same conceptual values
- Mixed the concepts of "current creator" and "last blocked creator"
- Added fragile transition detection logic that doesn't reliably fire
- Allowed invalid state values to propagate through the system

The fix is to return to the simpler, semantically correct approach that worked previously.