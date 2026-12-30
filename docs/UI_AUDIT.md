# UI Audit — GameLog

Date: 2026-12-30
Environment: local test stack (Vite dev server on `127.0.0.1:5174`, API on `127.0.0.1:3101`, `TEST_CATALOG=true`, seeded demo account on the local `gamelog_test` database), automated Chromium (Microsoft Edge channel) via Playwright.

## Method

- Script: `scripts/ui-audit.mjs`. It signs in with the seeded `demo_player` account and visits every implemented page. It measures `document.documentElement.scrollWidth - window.innerWidth` (horizontal overflow), checks every `<img>` for `naturalWidth === 0`, records page errors, and saves a full-page PNG.
- Seed helper: `apps/api/scripts/visual-seed.ts` (refuses any database that is not local and named `*_test`).
- Viewports (6): `375x812`, `390x844`, `768x1024`, `1366x768`, `1440x900`, `1920x1080`.
- Pages (16): Discover (signed out), Join/Login (signed out), Library, Game detail, Journal, Analytics, Recommendations, Collections list, Collection detail, Feed, Notifications, People, Profile (own and peer), Settings, Admin console.
- Captures: **96 full-page screenshots** in `docs/screenshots/` (`<page>-<width>x<height>.png`). Machine-readable run output is written to `.local/ui-audit.json` (git-ignored).

## Findings (first run)

| #   | Page(s)                  | Viewport   | Defect                                                                                                                                                 | Severity |
| --- | ------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| 1   | All signed-in pages (14) | `768x1024` | Horizontal overflow of **322 px**: full desktop nav (8 links) was still rendered above the 720 px breakpoint and pushed the header/actions off-screen. | High     |
| 2   | Discover                 | `375x812`  | Category tabs row clipped "Coming soon" with no way to see the full label.                                                                             | Medium   |
| 3   | Discover                 | `375x812`  | Circular "G/L" hero stamp overlapped the front hero card copy.                                                                                         | Low      |

No console/page errors, no failed captures, and **no broken images** were recorded in either run. Desktop (1366–1920), tablet landscape, and 390 px mobile had no overflow.

## Fixes applied (`apps/web/src/styles.css`)

1. Added a header breakpoint at `max-width: 1100px`: the header becomes two rows, the main nav moves to its own scrollable row (`order: 3`, `overflow-x: auto`), and `.header-user` / `.sign-in` are hidden. The existing 720 px mobile header rules remain as a harmless duplicate.
2. Reduced tab gap to 20 px and tab font size to 13 px below 720 px, so all four catalogue tabs fit at 375 px.
3. Hid `.hero-stamp` below 420 px; the hero stays decorative without covering the card text.

## Verification (second run)

`node scripts/ui-audit.mjs` after the fixes:

```json
{
  "captures": 96,
  "findings": []
}
```

- 0 horizontal overflow findings at all 6 viewports × 16 pages.
- 0 broken images.
- 0 timed-out or failed page visits.

## Screenshots

All 96 captures are committed under `docs/screenshots/`. Representative files used in the README:

- `discover-1440x900.png`, `discover-375x812.png`
- `library-1440x900.png`
- `game-detail-1440x900.png`
- `journal-1440x900.png`
- `analytics-1440x900.png`
- `settings-1440x900.png`, `settings-375x812.png`
- `people-768x1024.png`
- `admin-1440x900.png`

## Visual review notes (manual inspection of captures)

- Dark, lime-accent visual language is consistent across Discover, Library, Journal, Analytics, Settings, Admin, and People.
- At 768 px the signed-in header now wraps to a second nav row and no longer forces a horizontal scrollbar.
- Discover's seeded catalogue uses the synthetic test provider (1 game, placeholder cover art), so the game card intentionally shows the monogram fallback. Recommendations shows its empty state for the same reason: the only catalogued game is already in the demo user's library.
- Settings' active-session user-agent wraps across several lines at 375 px without overflowing. It is readable but tall; no change was made.
- The review form defaults to 4.0/5 even when an existing review has another rating; this is a functional quirk, not a layout defect, and was left out of scope for this visual pass.

## Limits

- This audit used the synthetic test catalogue. Real RAWG cover art, long game titles, and full review lists were not rendered because no live RAWG credentials were used.
- Only Chromium (Edge) was captured. Firefox and Safari are not covered by this run.
- Screenshots are full-page (`fullPage: true`), so sticky behavior and scroll interactions are not evaluated.
