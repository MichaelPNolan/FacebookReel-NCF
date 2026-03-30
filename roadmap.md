# Facebook Reel Filter - NCF Development Roadmap

## Vision Statement
Transform from **creator-based blocking** → **intelligent content intelligence layer** leveraging harvested text, AI detection, and multi-layer filtering strategies.

---

## Phase 1: AI Pattern Discovery (v0.4.2)
**Goal**: Identify real-world Facebook AI description prefixes through data collection

### Tasks:
- Run debug logging on 100+ diverse reels
- Collect samples of discovered text patterns
- Analyze frequency of actual AI prefixes
- Identify false-positive patterns (human content mislabeled)
- Update `AI_PREFIXES` default set with real patterns
- Validate increased detection rate

### Deliverables:
- Enhanced consoleAnalytics with pattern frequency
- Real AI prefix database
- Debug mode toggle for intensive logging
- Pattern collection report

**Success Metric**: AI detection > 50% accuracy on sampled reels

---

## Phase 2: Text-Source Expansion (v0.5.0)
**Goal**: Extend text harvesting to all available sources

### Sources to Add:
1. **Video/Image alt text** ✓ (current)
2. **Captions/Subtitles** (if available in DOM)
3. **Post text descriptions** (text before media)
4. **Video metadata** (description fields from GraphQL)
5. **Overlay text detection** (OCR-lite: visible text on video)
6. **Comments/engagement text** (top comment harvesting)

### Implementation:
- New `harvestedTextSources` array for multi-source tracking
- Source-weighted scoring (trust video alt higher than comments)
- Deduplication logic (same text from multiple sources)
- Export: text corpus for analysis

### Deliverables:
- Multi-source text harvester
- Text normalization (dedupe, clean)
- Source attribution in logs
- Text frequency analytics

**Success Metric**: 5+ sources actively harvesting text

---

## Phase 3: Content-Based Filtering (v0.5.x)
**Goal**: Enable filtering beyond creator identity to content characteristics

### New Filter Types:

#### 3.1 AI Content Flag
- Detect AI-generated content
- Option to: block, flag, or tag
- Toggle in UI
- Integration with Phase 1 patterns

#### 3.2 Keyword Filters
- Regex/phrase-based blocking
- User-defined patterns
- Category templates (clickbait, spam, health claims, etc.)
- Hit rate tracking

#### 3.3 Topic Filters
- Content theme detection
- Categories: fitness, politics, health, finance, entertainment, etc.
- Probability scoring per topic
- Block/allow per topic

#### 3.4 Sentiment Scoring
- Tone analysis (high arousal, clickbait tone, etc.)
- Emotional language detection
- Block certain emotional profiles

#### 3.5 User-Defined Phrases
- Custom regex patterns
- Pattern matching modes (exact, fuzzy, regex)
- A/B testing: see blocked vs allowed content

### Architecture:
```
Text Input → Normalize → Extract Features → Apply Filters → Block/Allow Decision
                                              ↓
                                      Analytics Fingerprint
```

### Deliverables:
- Filter framework (extensible)
- 5 filter type implementations
- UI for pattern management
- Per-filter hit rate analytics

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
