# Development Guidelines - Lockdown Protocol (v1.1.0)

To prevent regressions and ensure the stability of the Facebook Reel Filter, the following rules apply to all AI-assisted code modifications:

### 1. Functional Integrity over "Cleanliness"
*   **No Unsolicited Refactoring**: Do not remove, simplify, or "clean up" code blocks unless specifically directed. Logic that looks redundant may be handling specific browser race conditions or lazy-loading edge cases.
*   **Preserve Signatures**: Never change function signatures (e.g., adding/removing parameters like `nodesToScan`) without explicit confirmation.

### 2. Regression Guard
*   **Ground Truth Adherence**: The version of the code provided in the current turn's context is the absolute source of truth. Do not suggest changes based on older versions of the script.
*   **Incrementalism**: Propose only one small change at a time. This allows the user to verify the real-world result before moving to the next task.

### 3. Protected Domains
*   **Identity Engine**: The `getReelId` and `getFBReelId` functions are highly tuned for Facebook's DOM. Modifications to these must be treated with extreme caution.
*   **Discovery Logic**: The incremental scan logic in `findReelMetaContext` is critical for handling asynchronous React updates. It must not be reverted to full-node scanning.

### 4. Respect Experimental Scaffolding
*   Features like `generatePatternReport` or `interceptXHR` are part of the current operational environment. Do not assume they are "dead code" or candidates for removal unless the user specifies a cleanup task.

### 5. Verification
*   Before providing a diff, mentally execute the change against the current behavior to ensure no existing functionality (like the thumbs-up icon or creator name resolution) is lost.