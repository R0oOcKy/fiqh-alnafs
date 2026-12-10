# CLAUDE.md — Curriculum Mind Map

You are the **executor**. The planner (Claude in the owner's chat) wrote `SPEC.md` and the content under `content/`. Build what the spec says, phase by phase, and report back. Do not redesign.

## Read first, every session
1. `SPEC.md` — the full spec. §2 lists decisions that are closed. §11 is the phase plan.
2. `design/tokens.json` — every color, font and size. Never hardcode a color or font in a component; read from tokens (expose them as CSS variables at startup).
3. `design/mockup.md` — link to the design canvas and which screen shows what. Screen 11 (the helix) is the map.
4. `design/reference/helix-layout.js` — the map geometry, ported from the mockup. Port it to `src/layout/helix.ts` with tests; do not invent a different layout.
5. `content/maps/fiqh-nafs/` — the real content. Build against it, not against fake data.

## Working rules
- **One phase at a time.** Start with the phase the owner names (default: the first unfinished one). Finish it, write the phase report (below), stop. Do not start the next phase unasked.
- **Ask before deleting** any file, and never delete anything under `content/`. Never run `git push --force`, `git reset --hard`, or anything that rewrites history.
- **Never edit `content/`** except through the Editor's own write endpoints or when the owner explicitly asks you to fix a specific file. The content is the owner's and the planner's; the planner edits it via pull requests.
- **Stop after 3 failed attempts** at the same thing and report what you tried instead of retrying.
- Don't propose a path unless you are confident it works. Say "I don't know" rather than guess.
- Commit often on a branch per phase (`phase-1-map`, `phase-2-tags`, `phase-3-editor`). The owner merges. Commit messages in English, short.
- Keep `docs/OWNER-GUIDE.md` current with how to run the Editor and how to publish, written for the owner, who is not a developer. `README.md` is the front page for developers; `docs/ARCHITECTURE.md` explains how the site runs. Update them when the structure changes.

## Stack (fixed)
- **Next.js (App Router) + TypeScript + React**, deployed to Vercel as a static export for the public site. The Editor is the same app run locally with `npm run dev`; write endpoints (`app/api/*`) must throw in production.
- Map rendering: **plain SVG + React** (no React Flow / D3 force). Pan and zoom via a transform on one `<g>`; nodes are `<g>` elements with `<circle>` + `<foreignObject>` for Arabic labels (Tajawal, RTL). Keep the layout algorithm (SPEC §6, helix) in a pure, unit-tested module with no DOM. The strands, rungs, cloud and ground figures are SVG drawn by the app from the layout output.
- Content parsing: `gray-matter` for frontmatter, `remark` + `remark-gfm` for Markdown → HTML, `zod` for validating frontmatter. Build must fail loudly on validation errors (SPEC §8).
- No database, no auth, no CSS framework. CSS Modules or plain CSS with the token variables. `direction: rtl` on `<html lang="ar">`.
- Fonts: Tajawal and Reem Kufi ship with the site (`@fontsource/*`, imported in the root layout) so the installed app reads offline (SPEC §14, owner's decision); `tokens.font.googleFontsUrl` only records which weights. Reem Kufi is only for the big section names on the helix.
- Tests: vitest for the layout module, the content loader, and the connection derivation. A smoke test that builds the Fiqh al-Nafs map and asserts 184 lectures, 4 sections, 227 pages, 25 connections.

## Conventions
- Node ids are stable; filenames are `<id>.md`. Never rename or renumber on save.
- Arabic numerals in the UI are Eastern Arabic (٠١٢) for display; files keep Western digits.
- All user-facing strings are Arabic and live in one file `src/i18n/ar.ts` so they can be reviewed in one place.
- `pdfUrl(map, id, kind)` is the only place that knows where PDFs live.
- Save every write with the original frontmatter keys preserved (unknown keys included) and only the changed section of the body touched.

## Phase report (end of every phase)
Write `reports/phase-N.md` with: what was built (mapped to SPEC §11 items), what deviates from the spec and why, known bugs, how to run it, and screenshots (`reports/phase-N-*.png`) of the map, a topic page, and a lecture page using the real content. Then stop and wait.

## If the spec is silent or contradicts itself
Pick the simplest reading that matches screens 8–10 of the mockup, note it in the phase report under "Assumptions", and continue. Do not stop to ask unless the choice is expensive to undo.
