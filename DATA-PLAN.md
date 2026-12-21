# Data Plan

## Context provenance
- `takes websites that we add in it, by url or anything that is applicable and the system performs whole design and HCI and computer graphics evaluation by showing stats of all heuristic guidelines` (verbatim user request; defines core add + evaluate workflow)
- `cognitive evaluation along with summative evaluation of the website entered` (verbatim user request; requires three evaluation lenses, not just heuristics)
- `it also shows graphs to compare different versions of websites` (verbatim user request; requires compare view with charts)
- `system contains a cute design tutor that suggests possible changes to enhance HCI principles` (verbatim user request; requires persistent tutor character with contextual suggestions)
- `it has options of add a website, compare multiple websites, show their stats. the UI and UX of this system is attractive and fulfills all design principles` (verbatim user request; UI itself must demonstrate good HCI)

## Tested sources
### User-provided website URL (runtime fetch)
**Used by**: `evaluateWebsite` / `addWebsite` server actions
**Test command**: Runtime `fetch()` in server action against the URL the user enters; HTML parsed for lang, viewport, headings, alt text, form labels, button text, link text, semantic tags, image count, contrast proxies.
**Sample output**: For a reachable page: title, meta description presence, h1 count, images with/without alt, form inputs with labels, interactive element count. For unreachable/private URLs: graceful fallback to URL-structure + user-provided notes analysis with a clear 'limited scan' badge — never presented as a full live audit.
**Processing**: Deterministic checks map to scores: e.g. missing alt → lower Recognition & Accessibility-related heuristics; missing labels → Error Prevention; no viewport → Flexibility. Scores stored per heuristic (0-100) + per-check pass/fail + evidence string. Cognitive walkthrough generated from task templates (find info, complete form, recover from error) scored on learnability, memory load, visibility, feedback. Summative score = weighted average + SUS-style estimate + grade A-F.

### Nielsen's 10 Heuristics + Graphics criteria (reference framework)
**Used by**: Evaluation engine constants in server + client display
**Processing**: Fixed framework — 10 Nielsen heuristics, 6 graphics checks (contrast, typography scale, visual hierarchy, layout & spacing, imagery quality, color harmony), 4 cognitive dimensions. No external fetch needed; framework is established HCI knowledge rendered as checklists.

## Web-search sources
None — evaluation framework is standard HCI curriculum, no live web search required at build or runtime beyond the user's own URL.

## Agent-task sources
None.

## Imagery
- Cute design tutor mascot: 1 generated illustration (friendly owl/robot with pencil, sticker style) via `media.generate_image` at build time, stored under `client/src/assets/` and imported. Used in tutor panel, empty states, and success celebrations. No stock photos needed — evaluated websites are represented by favicon/letter avatar + score visuals, not screenshots.

## Long-term data behavior
- **Refresh policy**: No scheduled refresh. Evaluations are snapshots at add/re-evaluate time; user can re-run evaluation on demand to create a new version snapshot for comparison.
- **Growth**: One row per website entry in `websites` table; evaluations JSON stored with the row (heuristics, graphics, cognitive, summative, tutor tips, scan evidence). User can add unlimited entries, delete entries.
- **Ordering**: Websites listed newest first on dashboard; compare view sorts by overall score or by version label as user chooses.
- **Time semantics**: `created_at` / `evaluated_at` are creation instants rendered viewer-local; version labels are user-entered strings (e.g. v1, v2, Redesign) not inferred dates.

## Accounts update (v2)
- Users and sessions tables added; every website/screenshot row has an
  `owner_id`. Guests get their own owner identity tied to a session
  cookie. Pre-account rows are `legacy` and claimed by the
  `ADMIN_EMAIL` account on sign up / sign in. All library, PDF,
  screenshot and chat-context queries are owner-scoped.
