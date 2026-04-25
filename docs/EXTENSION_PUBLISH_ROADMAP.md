# Extension Publish Roadmap

This is a practical path to ship Claude Token Auditor for real users.

## Phase 1 — Prepare for release (1-2 days)

- Freeze a version in `wxt.config.ts` (e.g. `1.0.1`).
- Confirm branding: name, description, icons, screenshots.
- Final QA on:
  - latest Chrome stable
  - one Chromium variant (Edge/Brave)
  - Firefox (optional first release, recommended next)
- Run:
  - `npm run build`
  - test load from `.output/chrome-mv3/`
- Verify no console errors on `https://claude.ai/*`.

## Phase 2 — Store assets (half day)

Prepare these files once:

- 128x128 icon
- 440x280 tile image (Chrome listing)
- 1-5 screenshots showing:
  - header token + cache line
  - usage bars
  - auditor panel with per-turn table
- short promo text and full description
- privacy policy URL (can be a simple GitHub Pages doc)

## Phase 3 — Chrome Web Store publish (1 day)

1. Create a developer account in [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. Build zip:
   - `npm run zip`
   - output zip from WXT
3. Upload package, fill listing fields, add screenshots.
4. Complete Privacy section:
   - no remote code
   - no sale of data
   - host permissions limited to `https://claude.ai/*`
5. Submit for review.

## Phase 4 — Firefox Add-ons (optional but recommended)

1. Build Firefox target with WXT.
2. Create listing in [addons.mozilla.org](https://addons.mozilla.org/developers/).
3. Upload package, screenshots, and privacy policy.
4. Submit for review.

## Phase 5 — Post-release operations

- Tag every release in git (`v1.0.x`).
- Keep a short changelog.
- Add issue templates:
  - bug report
  - feature request
- Add telemetry only if users explicitly opt in (off by default).

## Suggested release cadence

- Patch releases: weekly (`1.0.x`) for bug fixes.
- Minor releases: every 3-4 weeks (`1.x.0`) for new features.
- Keep one stable branch and one dev branch.

## Minimum compliance checklist

- [ ] Clear privacy policy
- [ ] Accurate permissions
- [ ] No broken UI on empty/new chat pages
- [ ] No dependency with known critical vulnerabilities
- [ ] Version bump before every submission
