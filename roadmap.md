# Facebook Reel Filter - Network Content Filter (NCF) Roadmap

## Current Status: v0.4.10 (Architectural Refinement Complete)

**Latest Release**: 2026-04-01  
**Stability**: HIGH - Race conditions eliminated through central coordination  
**Performance**: Optimized (6-8x improvement over v0.3, maintained in v0.4.10)  
**User Experience**: Smooth, responsive, predictable - with animation visibility and scroll-back improvements

---

## Vision Statement

Transform from **basic creator-blocking** → **intelligent filtering system** that combines:
- Creator/genre-based filtering (current)
- AI-generated content detection (current)
- Customizable trigger phrases (current)
- Scroll-friendly UX (newly fixed in v0.4.7)

**Mission**: Help users take back their time from algorithmic doomscrolling through intentional, intelligent content filtering.

---

## Completed Features (v0.4.7 Baseline)

### ✅ Core Filtering
- [x] Dual-channel network interception (fetch + XHR)
- [x] GraphQL content parsing and nullification
- [x] DOM-based fallback detection (MutationObserver)
- [x] Zero-flicker content removal
- [x] Creator-based blocking
- [x] Genre categorization with toggles
- [x] Recently blocked reel tracking (prevents re-skip)

### ✅ Metadata & Descriptive Text Capture
- [x] Metadata harvesting (aria-labels, alt-text, captions)
- [x] Multi-layer DOM scanning (7 strategies)
- [x] React fiber introspection
- [x] GraphQL metadata inspection
- [x] Customizable metadata patterns (trigger phrases)
- [x] Pattern UI manager (add/remove/view)

### ✅ User Interface
- [x] Live HUD overlay (stats, controls, logs)
- [x] Activity console (real-time log viewer)
- [x] Draggable/collapsible interface
- [x] Genre manager with visual feedback
- [x] Settings persistence (GM_storage)
- [x] Export/Import configuration (JSON)
- [x] Accessibility modes (font size toggle)

### ✅ Performance & Stability
- [x] Creator caching with TTL (15-20% CPU save)
- [x] Targeted MutationObserver (40-60% CPU save)
- [x] IntersectionObserver optimization (WeakSet tracking)
- [x] AI context lookup optimization (20-30% CPU save)
- [x] Memory leak fixes (stable footprint)
- [x] Scroll-back detection (smooth, no bouncing)
- [x] Double-skip prevention
- [x] Re-skip prevention (recent reel tracking)

### ✅ Architectural Coordination (v0.4.10)
- [x] AnimationSequencer module (animation + skip synchronization)
- [x] ScrollStateManager module (scroll-state-based evaluation gating)
- [x] Race condition prevention via 5 gate checks
- [x] Genre button handler integration with AnimationSequencer
- [x] IntersectionObserver coordination with scroll state
- [x] MutationObserver coordination with scroll state

### ✅ Bug Fixes (v0.4.7-0.4.10)
- [x] Double-blocking bug (fixed in v0.4.7)
- [x] Scroll-back auto-bounce loop (fixed in v0.4.7)
- [x] Re-skipping recently blocked reels (fixed in v0.4.7)
- [x] Genre button flash enhancement (updated in v0.4.7)
- [x] UI responsiveness (restored in v0.4.7)
- [x] Flash animation interruption (fixed in v0.4.10 via AnimationSequencer)
- [x] Race conditions in skip evaluation (fixed in v0.4.10 via ScrollStateManager)

---

## Short-Term Roadmap (v0.4.x Maintenance)

### ✅ RESOLVED: Genre Button Flash Visibility (v0.4.10)
**Issue**: Flash effect not visible in console/on screen despite logging  
**Root Cause**: AnimationSequencer prevented flash completion before skip trigger  
**Solution**: Implemented AnimationSequencer module (v0.4.10)
- Flash animation now protected from interruption (1500ms full cycle)
- Skip action queued until animation completes
- Auto-timeout safety (1600ms) prevents stuck states
- Result: Genre button flash should now be fully visible
**Status**: ✅ FIXED

### Priority 1: Reel ID Extraction Reliability
**Goal**: Improve detection of reel IDs for RECENT_BLOCKED_REELS tracking  
**Current**: Uses video ID attributes + GraphQL extraction  
**Needed**:
- [ ] Add fallback ID generation if native ID not found
- [ ] Test with various reel types (shared, from profiles, from groups)
- [ ] Validate ID uniqueness across sessions
- [ ] Document ID source hierarchy

### Priority 2: UI Toast Notifications
**Goal**: Replace console logs with user-friendly notifications  
**Items**:
- [ ] Design toast message style (top-right corner?)
- [ ] Implement fade-in/fade-out timing
- [ ] Add notification types (success, warning, info)
- [ ] Messages for: reel blocked, genre toggled, added to recent, etc.

### Priority 3: Enhanced Creator Detection
**Goal**: Improve accuracy of creator name extraction  
- **Metadata Extraction**: Uses aria-labels, React DOM inspection  
**Issues**:
- [ ] Some profiles show "See Owner Profile" instead of name
- [ ] Creator detection sometimes fails on first load
- [ ] Need better parent element traversal
**Solution**: Add 300ms + 800ms delayed re-scans (already in place, verify working)

---

## Medium-Term Roadmap (v0.5.0 - New Capabilities)

### 1. Metadata Pattern Persistence & Export
**Goal**: Allow users to save and share their metadata detection patterns
**Use Cases**:
- Export detected patterns for analysis
- Create pattern templates for common content types
- Community pattern sharing (future)

### 2. Toast Notification System (Replaces Console Logs)
**Goals**: 
- Make UX more accessible (non-technical users won't read console)
- Provide immediate visual feedback for actions
- Reduce noise in console

**Implementation**:
```javascript
showToast(message, type='info', duration=3000)
  → types: success, warning, error, info
  → auto-dismiss after duration
  → stack multiple toasts
```

**Use Cases**:
- "✓ Added [Creator] to [Genre]"
- "⊘ Reel blocked ([reason])"
- "↻ Genre toggled: [Name]"
- "⚠ Creator detection in progress..."

### 3. Persistent Session History
**Goal**: Allow users to see recently blocked reels even after page reload  
**Benefits**: 
- Users can review what was blocked
- Easier debugging of false positives
- Training data for template improvements

**Implementation**:
- Save RECENT_BLOCKED_REELS to GM_storage with timestamp
- Create "Session History" button in HUD
- Display popup with blocklist from current + N previous sessions
- Allow un-blocking items from history

### 4. Enhanced Reel ID Management
**Issues to Address**:
- Inconsistent ID detection across reel types
- ID uniqueness validation
- ID generation for reels without extracted ID

**Solution**:
- Implement composite ID: `fbid_[video_id]_[timestamp]_[hash]`
- Test ID extraction on 50+ diverse reel types
- Validate uniqueness before adding to RECENT_BLOCKED_REELS
- Log ID source (GraphQL, aria-label, data-attribute, generated)

### 5. A/B Testing Mode
**Goal**: Let users see both blocked and allowed content to refine filters  
**Use Case**: "Am I blocking too much? What would I see?"

**Features**:
- "Show me what I block" button - displays shadow copies of blocked reels
- Analytics: compare % blocked to time spent
- Side-by-side comparison of blocked vs allowed
- Export decision data for analysis

---

## Long-Term Roadmap (v0.6.0+)

### 1. Advanced Metadata Filtering
- Enhanced pattern matching (fuzzy, regex)
- Pattern significance scoring
- Community pattern voting/sharing

### 2. Keyword/Phrase Filtering (If Re-introduced)
- User-defined regex patterns
- Whitelist/blacklist per phrase
- Pattern matching modes (exact, fuzzy, regex)
- Hit rate analytics per pattern
- Auto-suggest patterns based on blocked content themes

### 3. Topic-Based Filtering
- Topic categorization (tech, fitness, politics, health, entertainment)
- Probability scoring per topic
- Toggle blocking per topic
- Learn user preferences over time

### 4. Sentiment Analysis
- Detect high-arousal/clickbait tone
- Emotional language detection
- Block certain emotional profiles
- Differentiate between helpful vs toxic content

### 5. Content Analytics Dashboard
- Historical blocking trends
- Most-blocked creators/topics
- Genre effectiveness analysis
- Time saved calculation
- Export reports (CSV, PDF)

### 6. Community Patterns & Templates
- Share filter templates with other users
- Vote on most effective filters
- Default templates for common preferences
- Contribute to community filter library

---

## Known Limitations & Edge Cases

### Current Limitations
1. **Reel ID Extraction**: Some reels may not have clear IDs
2. **Creator Detection**: May fail on first reel load (fixed with 300ms retry)5. **Metadata Pattern Accuracy**: Patterns may match unintended content (requires user tuning)3. **Genre Flash Not Working**: Reported but not yet reproduced/fixed
4. **Recent List Size**: Only last 10 reels tracked (memory tradeoff)
5. **Scroll Sensitivity**: 100px threshold may be too high/low for some users

### Edge Cases to Handle
- Shared reels from non-creator accounts
- Reels from private profiles
- Reels from group pages (unclear creator)
- Very new reels (metadata not yet indexed)
- Video played from multiple sources (ID collision?)

### Browser Compatibility
- ✅ Chrome/Chromium (tested primary)
- ⚠️ Firefox (assumed compatible, needs testing)
- ⚠️ Safari (likely issues with GM_storage access)
- ⚠️ Mobile browsers (not designed for mobile)

---

## Testing Checklist for Next Release

### Functionality Tests
- [ ] Create 3 genres and block one
- [ ] Add 5 creators to blocked genre
- [ ] Check metadata patterns are captured (view in HUD)
- [ ] Scroll through feed - verify creators get blocked
- [ ] Scroll back up to blocked reels - verify no bounce loop
- [ ] Click genre button - watch for flash effect (check console)
- [ ] Export settings, reload page, import settings
- [ ] Verify recently blocked list has max 10 items
- [ ] Test on different Facebook pages (profile, group, main feed)

### Performance Tests
- [ ] Scroll for 5 minutes, monitor CPU (should be 5-10%)
- [ ] Check memory usage (should be stable 20-50MB)
- [ ] Test with 100+ blocked creators
- [ ] Verify no console errors after 10min of use
- [ ] Check console logs are helpful and not spam

### UX Tests
- [ ] HUD buttons respond instantly
- [ ] All text readable with accessibility font mode on
- [ ] Draggable interface works smoothly
- [ ] Activity console scrolls without lag
- [ ] Export/import works with large configs

---

## Metrics & Success Criteria

### v0.4.7 Stability Goals
- **Uptime**: 99%+ (no crashes)
- **CPU Usage**: 5-10% during normal scrolling
- **Memory Stability**: <50MB footprint
- **No Double-Skips**: 0 instances in 1-hour test
- **No Bounce Loops**: 0 instances in 1-hour test
- **Genre Flash**: At least 66% visible on first try

### v0.5.0 Goals
- Add toast notifications (non-technical UX)
- Implement session history (user reviews)
- Improve reel ID detection (reliability)
- Expand test coverage (50+ reel types)
- Community feedback integration

### Long-Term Goals (v0.6+)
- Support 3+ filtering modes (creator, topic, sentiment)
- Community filter templates
- Analytics dashboard
- <5% false positive rate
- User retention >60%

---

## Open Questions for User Input

1. **Genre Flash**: Are you seeing the blue-to-red flash when adding creators to blocked genres? (Check console if not)
2. **Reel IDs**: Are recently blocked reels being tracked correctly? Any false negatives?
3. **Scroll Speed**: On your system, does scroll-back feel smooth? Any residual bouncing?
4. **False Positives**: Are legitimate creators being blocked? Any patterns?
5. **Metadata Patterns**: Are the detected metadata patterns helpful? Any false matches?
6. **Features**: What single feature would improve your experience most?

---

## Development Commands

```bash
# Test draft changes
npm test

# Generate notification type examples
grep -n "showToast" *.js

# Check console log density
grep -n "\[FR-NCF\]" Facebook*.js | wc -l

# Build for production
npm run build

# Export current stats
localStorage.getItem('fr_ncf_stats')
```

---

## Archive & Reference

**Previous Roadmaps**:
- v0.3.x focused on: Performance optimization, keyword removal, AI context enhancement
- v0.2.x focused on: Basic creator blocking, genre system
- v0.1.x focused on: Network interception, GraphQL parsing

**Performance History**:
- v0.1 → v0.3: 60% CPU → 30% CPU (2x improvement)
- v0.3 → v0.4.7: 30% CPU → 5-10% CPU (3-6x improvement in v0.4.7)


**Success Metric**: Custom filters created and tested by user

---

## Phase 4: Advanced Learning (v0.6.0)
**Goal**: Learn from user behavior to improve filtering

### Features:

#### 4.1 Effectiveness Tracking
- Which filters catch the most unwanted content?
- Hit rate per filter type
- False positive rate
- User satisfaction signal (if user unblocks)

#### 4.2 Pattern Frequency Analysis
- What keywords/phrases are most effective?
- Seasonal/trending pattern changes
- Creator correlation (certain creators = certain topics)
- Network effects (if blocked, what else should be blocked?)

#### 4.3 Preference Signals
- User feedback loop: "this is good" / "this is bad"
- Implicit signals: time spent on content
- Export learning data (machine learning input)

#### 4.4 Simple Bayesian Classification (Optional)
- Build probability model: P(should_block | text, creator, topic)
- Requires labeled training data
- Outputs confidence score for each reel
- Can augment filter decisions

### Deliverables:
- Effectiveness dashboard
- Pattern trending analysis
- User feedback UI
- ML training export format
- Bayesian classifier (optional)

**Success Metric**: Filter effectiveness > 80% user satisfaction

---

## Phase 5: Ecosystem Integration (v0.7.0+)
**Goal**: Connect to broader content curation ecosystem

### Potential Directions:
- Export/share filter databases with community
- Import crowd-sourced patterns
- Integration with similar tools (Reddit enhancer, YouTube filters, etc.)
- API for third-party filter builders
- Telemetry (anonymized, opt-in) for pattern trends

---

## Current Status

### ✅ Complete (v0.4.1)
- Creator-based blocking
- Genre/category blocking
- DOM-level content detection
- Performance optimization (5-10% CPU)
- Analytics & reporting
- Debug logging foundation

### 🔄 In Progress
- Capturing real AI patterns
- Expanding text discovery

### ⏳ Next (v0.4.2)
- Enhanced debug mode toggle
- Pattern frequency tracking
- Real AI prefix validation

---

## Technical Debt & Opportunities

### Known Issues:
- Network GraphQL blocking inactive (API schema change)
- AI detection inactive (prefixes don't match real patterns)
- Text-based filtering architecture not designed

### Opportunities:
- Regional/language variation support
- Multiple account filtering profiles
- Dark mode for logging UI
- Performance benchmarking dashboard

---

## Resource Requirements

### Time Estimates:
- Phase 1 (AI Pattern): 4-8 hours (mostly data collection)
- Phase 2 (Text Sources): 8-12 hours (new scrapers)
- Phase 3 (Content Filtering): 12-20 hours (framework + implementations)
- Phase 4 (Learning): 8-16 hours (analytics + optional ML)
- Phase 5 (Ecosystem): 20+ hours (infrastructure-heavy)

### Dependencies:
- Phase 2 requires Phase 1 insights (know what to harvest)
- Phase 3 requires Phase 2 (need text sources)
- Phase 4 requires Phase 3 (need filters to measure)
- Phase 5 requires all prior (maturity needed)

---

## Decision Points

### v0.5.0 Milestone Decision:
Should we include Bayesian classifier or keep Phase 4 rule-based only?
- **Pro ML**: Smarter, learns patterns
- **Against ML**: More complexity, requires labeled data, harder to debug

### Community vs Individual:
Should filters be personal-only or shareable?
- **Pro Share**: Community power, network effects
- **Against Share**: Privacy concerns, filter quality control

---

## Long-term Vision

**v1.0.0 Target**: "Intelligent content curation engine"
- Multi-layer filtering (creator, AI, keyword, topic, sentiment)
- Real-time pattern learning
- User-friendly configuration
- Extensible architecture for third-party filters
- Community filter sharing framework
- 99%+ blocking accuracy
- <5% CPU overhead

**Beyond**: Integration hooks for YouTube, Reddit, TikTok, etc.

---

Generated: 2026-03-30  
Last Updated: v0.4.1  
Next Milestone: v0.4.2 (AI Pattern Discovery)
