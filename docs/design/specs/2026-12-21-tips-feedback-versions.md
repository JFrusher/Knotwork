# Opt-in add-ons, Charis tips, feedback prompts, versions

Decided with Jacob 2026-12-21. Keep Knotwork simple; couples add what suits them; Charis points at it at the right time.

## 1. Add-on tips (fixed text, Charis's voice)

- One list, `suite/lib/tips/tips.ts`: `{ id, title, body, href, when(doc) }`. Covers off-by-default tools (Ceremony, Boxes, Bar, Binder) and features (guest link, helper links, supplier links, Stationery).
- `when` reads the wedding by state, never a model: e.g. 20+ guests and nobody seated suggests Seating; somebody seated and no guest link suggests the guest link; a timeline suggests Ceremony.
- Days-to-go is a second trigger, used only to rank among tips that already apply.
- Shown as one card on Overview. Max one tip per visit, at most one per day. "Not for me" mutes that tip for good. Taking the tip adds the tool through the existing `tools` slice.
- Muted and last-shown state live in `localStorage` per wedding, like `GuestLinkNudge`. No contract change; the cost is it does not follow a couple to a new browser.
- Couples already hide tools via the existing tools slice and Overview prefs; no new switch.
- No guest data in tip text. No analytics: Vercel Hobby has no custom events.

## 2. Feedback prompts (pop-up, rare)

- Reuse `FeedbackForm`. Ask at most once per person per 30 days (localStorage).
- Moments: after first export or print; after a save error; after the third return visit; after finishing seating; after a long sign-in (login takes over ~10 s, or a failed or repeated attempt).
- Goal: no unseen errors. A failed save or sign-in prompt pre-selects the topic "Something went wrong" and attaches the page path and build version only.
- Never while a person is mid-edit. Dismiss is one tap and counts as the 30 days.

## 3. Versions and rules

- Suite version: semver `0.x` in `suite/package.json`. Footer already shows it plus the commit.
- Every PR that changes what a couple sees adds one plain-English line to `CHANGELOG.md` under "Unreleased" and bumps the patch (fix) or minor (feature) by hand in that PR.
- Tag `v<version>` on merge to main. A tag marks a release a couple could be told about.
- Contract (`src/`) keeps its own npm version, additive only, bumped only on publish.
- Later: a "What's new" link in the footer reading `CHANGELOG.md`, for those who want it.

## 4. Other couples

Left out for now. When added: labelled example weddings or real aggregate counts only. Never invented activity.

## Build order (one PR each)

1. Versioning rules and `CHANGELOG.md`.
2. Tips list, Overview card, mute/cap.
3. Feedback prompts, with the login and save-error ones first.
4. Footer "What's new".
