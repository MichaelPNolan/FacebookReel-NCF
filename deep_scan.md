# Forensic Analysis: Facebook Reel Payload Discovery

## 1. Initial Payload Discovery (SJS Scripts)
The function `extractInitialReelPayload` targets `<script type="application/json" data-sjs>`. 

**Findings:**
- **Content Length:** Initial payloads typically range from **80KB to 600KB**. Setting `MIN_LEN` above 100KB risks missing segmented payloads (Facebook sometimes splits data into 20KB-50KB chunks).
- **The "Require" Wrapper:** Most scripts do not have `video` or `node` as top-level keys. Instead, the top-level key is almost always `require`. 
- **Data Path:** The actual metadata is usually buried inside: `require` -> `ScheduledServerJS` or `RelayPrefetchedStreamCache` -> `__extensions` -> `results`.

## 2. Field of Interest (FOI) Mapping
Facebook uses multiple schemas for Reels depending on whether it is a "Story," a "Suggested Reel," or an "Explore" item.

**Primary Keys Found:**
- `video`: Standard for direct Reel objects.
- `node`: Standard for Relay "edges" (common in scrolling feeds).
- `creation_story`: Found in "Suggested for you" content.
- `short_form_video_context`: Found in the newest 2026 schema.

**Secondary Identity Markers:**
- `owner` / `author`: Essential for creator name extraction.
- `aria_label`: Often found inside the `video` object, mirroring the DOM label.

## 3. Meta Text Tag Fallback
The "Meta Text Tags" function as a "smoke test." 

**Diagnostic Result:**
- If `JSON.parse` is successful but `findKeyDeep` fails to find a specific video key, the raw string search for tags (e.g., `[AI-generated]`) often returns **TRUE**.
- **Implication:** The data is present in the script, but the JSON structure has changed or the search depth (previously 10) was insufficient to reach the nested nodes.

## 4. The "Identity Blindness" Gap
There is a fundamental difference between how the first reel loads and how subsequent reels load:

1. **Initial Load (SSR):** Data is in static `<script>` tags. `extractInitialReelPayload` works here.
2. **Scrolling (CSR):** Data is fetched via GraphQL `Fetch/XHR`. **No new `<script>` tags are added to the DOM during scrolling.**

**The Core Bug:**
If the script only scans `data-sjs` scripts, it will successfully identify the first 1-3 reels and then "go blind" as the user scrolls, because it keeps re-scanning the same initial scripts. To maintain tracking, the script must intercept the **Network Response** (Fetch) for every new reel.

## 5. Diagnostic Summary
| Logic Point | Status | Recommendation |
| :--- | :--- | :--- |
| `data-content-len` | Variable | Lower to **5000** (5KB) to catch all segments. |
| Script Tag Count | High | Typically **80-120** scripts; deduplication is mandatory. |
| Deep Search Depth | Shallow | Increase `maxDepth` to **30+** to bypass `require` wrappers. |
| Meta Tag Matches | Frequent | Matches found in scripts even when `video` keys were missing. |

## 6. Conclusion
To steer toward the data accurately, the logic must treat the **Network Interceptor** as the primary source of truth for scrolling, and use the **SJS Scanner** only as a "bootstrap" for the very first reel seen upon page refresh.
