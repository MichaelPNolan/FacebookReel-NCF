# Technical Specification: Metadata Cleaning & HUD Layout Refinement

## 1. Surgical Metadata Cleaning (`addDiscovery` function)
*   **Objective**: Strip status-related keywords without discarding the valuable descriptive context surrounding them.
*   **Implementation**:
    *   Modify the string processing to use Case-Insensitive Regex replacement for the terms `"verified account"` and `"following"`.
    *   **Flag Triggering**: When a match is found, update the corresponding state variables: `STATS.isVerified = true` or `STATS.isFollowing = true`.
    *   **String Preservation**: Trim the resulting string. If the remaining text is longer than a minimal threshold (e.g., 2 characters), proceed with adding it to the discovery set.

## 2. HUD Identity Layout & Symbols (`updateUI` function)
*   **Status Indicators**:
    *   **Verified**: Append a Blue `✓` symbol immediately after the creator's name in the `CURR:` line when `STATS.isVerified` is true.
    *   **Following**: Append a Green `~` symbol immediately after the creator's name (or after the verified check) when `STATS.isFollowing` is true.
*   **Vertical Restructuring**:
    *   Remove the horizontal pipe separator (`|`) between the current and last creator.
    *   Force a line break (`<br>`) after the `CURR:` section so that `LAST:` starts on its own dedicated line.

## 3. State Transition Logic
*   **Cleanup**: Ensure the `isVerified` and `isFollowing` flags are explicitly reset to `false` during the `checkAndEnforceSkip` transition or at the beginning of the `findReelMetaContext` scan to prevent "identity bleed" between reels.

## 4. Visual Constants
*   **Verified Color**: `#2196F3` (Standard Blue).
*   **Following Color**: `#0f4` (Standard Green).
*   **Hover Tooltips**: Add simple `title` attributes to the symbols (e.g., `title="Verified"` and `title="Following"`) for better UX.
