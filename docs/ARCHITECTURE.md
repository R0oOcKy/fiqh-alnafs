# Architecture — how the site runs

This page explains the moving parts and where the code for each one lives. For the reasoning behind each decision, see [SPEC.md](../SPEC.md).

## The idea in four sentences

1. **The content is files.** Every section, topic and lecture is one Markdown file with a YAML header, under `content/maps/<map>/pages/`. There is no database.
2. **The public site is static.** At build time Next.js reads those files, validates them, and writes plain HTML, CSS and JavaScript to `out/`. Vercel serves that folder.
3. **The Editor is the same app in development mode.** Run locally with `npm run dev`, it gains write endpoints that change the Markdown files, and a publish button that runs `git commit` and `git push`.
4. **A push to `main` is a deploy.** Vercel watches `main` and rebuilds.

So "the server" for visitors is a file host. The only code that runs on a server in production is one small function for the feedback form.

## One app, two modes

`next.config.ts` switches on `NODE_ENV`:

| | `npm run dev` (Editor) | `npm run build` (public site) |
|---|---|---|
| Next.js output | a normal dev server | `output: "export"` → static files in `out/` |
| `app/api/*` | answers: the Editor's write endpoints | **absent**: `scripts/build.mjs` moves the folder aside while `next build` runs, because a static export cannot contain route handlers |
| `NEXT_PUBLIC_CMM_EDITOR` | `"1"`: the Editor's UI is compiled in | `""`: the Editor's UI is compiled out |
| Service worker | never registered | written to `out/sw.js` with the list of files to keep offline |

Every write function also calls `assertEditor()` (`src/content/write.ts`), which throws when `NODE_ENV` is `production`. The endpoints are missing from the public build and would refuse to run even if they were there.

## From a Markdown file to a circle on the map

```
content/maps/fiqh-nafs/pages/L057.md
        │  gray-matter: split the YAML header from the body
        │  zod (src/content/schema.ts): validate the header
        ▼
src/content/load.ts → loadMap()
        │  src/content/tree.ts: parent + order → a tree, numbering, lecture counts
        │  src/content/markdown.ts: Markdown body → HTML (remark)
        │  src/connections/derive.ts: pages that share a tag → connections
        ▼
MapData (plain JSON)              ← built once, on the server, at build time
        ▼
app/page.tsx, app/maps/[map]/page.tsx  → <MapApp map={…} />
        ▼
src/layout/helix.ts | line.ts | garden.ts   ← pure functions: MapData → x/y of every node
        ▼
src/components/MapCanvas.tsx      ← draws the result as one SVG
```

Three things to notice:

- **The build fails loudly.** A duplicate id, a missing parent, or a lecture without `courseNumber` throws a `ContentError` naming the file. Broken content never reaches the site.
- **Layout is pure.** The three layout modules take data and return coordinates. They never touch the DOM, which is why they have thorough unit tests (`tests/helix.test.ts`, `line.test.ts`, `garden.test.ts`).
- **The whole map is one page.** Opening a topic or lecture does not load a new page; it changes the URL hash (`/#L057`) and shows a card over the map. That is also why the site works offline with a single cached HTML file per map.

### The content format

A page (`content/maps/<map>/pages/<id>.md`):

```yaml
---
id: L057                 # unique in the map; the file is <id>.md and never renamed
title: فقه الألم 07 | سؤال الشر ومشكلته ومعضلته 01
type: lecture            # root | section | topic | subtopic | lecture
parent: N5b              # the tree: id of the page above this one
order: 1                 # position among its siblings = teaching order
courseNumber: 57         # lectures only: position in the whole course
video: https://www.youtube.com/watch?v=…
pdfs:
  notes: https://…/L057.notes.pdf
  slides:
tags: []
---
# The page's text, in Markdown
```

`map.json` holds the map's title, its sections (id, title, colour, order), the layout mode (`helix`, `line` or `garden`) and any positions the owner dragged by hand. Unknown header keys are kept when the Editor saves, so the files can also be edited in Obsidian or any text editor.

## The map (rendering)

- **Plain SVG and React.** No graph library. Pan and zoom are one `transform` on one `<g>`; a node is a `<g>` with a `<circle>` and a `<foreignObject>` for its right-to-left Arabic label.
- `src/components/MapApp.tsx` owns the state (which page is open, zoom, what is unfolded, Editor mode) and hands a controller object to the other components.
- `src/layout/hover.ts`, `touch.ts` and `wheel.ts` hold the interaction rules (what a hover, a tap or a wheel turn does) as testable functions.
- **Design tokens.** Every colour, font and size is in `design/tokens.json`. `src/design/tokens.ts` turns them into CSS variables at startup; components never hardcode a colour.
- **Strings.** Everything a visitor reads is in `src/i18n/ar.ts`.

## The Editor (development only)

The browser calls small endpoints under `app/api/`; each one calls a function in `src/content/write.ts` that edits a file on disk:

| Endpoint | Does |
|---|---|
| `PUT /api/page/:map/:id` | change a page's header or body; move it under another parent |
| `POST /api/page`, `DELETE /api/page/:map/:id` | create or delete a page |
| `PUT /api/map/:map` | title, section colours, dragged positions in `map.json` |
| `POST /api/pdf/:map/:id` | upload a PDF (to Cloudflare R2 when configured) and record its address in the page |
| `PUT /api/connection/:map/:id` | write the text of a connection between two pages |
| `PUT /api/glossary` | save one glossary term's texts into `public/glossary.json` (`src/glossary/write.ts`) |
| `POST /api/downloads` | rebuild the «تحميل الكل» ZIPs that are out of date, without publishing (`src/content/downloads.ts`) |
| `GET/POST /api/publish` | `git status` for the orange dot; rebuild the out-of-date ZIPs, then `git add content design public/glossary.json && git commit && git push` (`src/lib/git.ts`) |

A save keeps the file's other header keys and touches only the edited section of the body. There is no login because the Editor only exists on the owner's machine.

## The glossary

One glossary serves the three maps: the words the lecturer uses in a sense of his own, each with his definition and examples from the lectures.

- **Data:** `public/glossary.json`, a static file fetched when the panel is first opened and kept for offline use. It is produced outside this repository, by a separate project that reads the lecture transcripts; this repository only stores the result. One term per line, so a change is a one-line diff.
- **What is published:** the public site serves the glossary without the examples (owner's decision, 2026-12-03). `public/glossary.json` keeps them for the Editor; `scripts/build.mjs` empties every term's `examples` in `out/glossary.json` after `next build` and before the service worker is written (`scripts/glossary-public.mjs`, one switch: `PUBLISH_EXAMPLES`). The panel shows no «شواهد» heading for a term without examples, and its guide mentions the examples only when the data has them. The same step leaves out the terms listed in `HELD_BACK` (terms the owner keeps off the public site for now), together with the links to them and any topic only they had; they stay in `public/glossary.json` for the Editor.
- **Panel:** `src/components/GlossaryPanel.tsx`, opened from the top bar or from any page. Search order (the word itself first, then related terms) is a pure, tested module: `src/glossary/search.ts`.
- **Editing:** in the Editor the panel has a «تحرير» tab (`src/components/editor/GlossaryEdit.tsx`). A save marks the term `edited`, and the outside project keeps an edited term's wording when it rebuilds the file.

## Deployment (Vercel)

`vercel.json` tells Vercel: no framework preset, run `npm run build`, serve `out/`. Because the framework is "none", Vercel also deploys the top-level `api/` folder as serverless functions. There is exactly one: `api/feedback.ts`.

`npm run build` is `scripts/build.mjs`: it sets `app/api` aside, runs `next build`, puts `app/api` back (also on failure), then writes the service worker.

## The services around it

| Part | What | Code | Needs a key? |
|---|---|---|---|
| **Videos** | YouTube embeds on lecture pages. A lecture with its own copy in our cloud (R2, `src/content/hostedVideos.json`, copied by `scripts/host-videos.mjs`) also shows a «يوتيوب / MP4» switch: YouTube plays first, the visitor's choice is kept on the device, and when the chosen player errors or has not started after 15 s the other takes over at the same place. «تنزيل الفيديو» saves the whole MP4; each file in the cloud carries its download name as its Content-Disposition (`scripts/video-download-name.mjs`; `scripts/mark-video-downloads.mjs` sets it on files already there). | `src/lib/youtube.ts`, `src/components/PageCard.tsx` | no |
| **PDFs** | Several GB of transcripts and slides, too big for git. Stored in a Cloudflare R2 bucket; each page records the file's public address. | `src/content/pdfStore.ts`, `src/lib/pdfUrl.ts` (the only two files that know where PDFs live) | only to upload (Editor) |
| **«تحميل الكل»** | One ZIP of every التفريغ and one of every الشرائح per map, in the same R2 bucket under one fixed key each (`<map>/all.notes.zip`, `<map>/all.slides.zip`), replaced in place. `content/maps/<map>/downloads.json` records each ZIP's address, size, file count and a fingerprint of the list it was built from; «نشر» rebuilds a ZIP only when the fingerprint no longer matches, and the course's root page shows the buttons from that file. The ZIP is written by a small in-house writer (no ZIP64: under 4 GB). The service worker leaves `.zip` links alone. | `src/content/downloads.ts`, `src/content/zip.ts`, `DownloadAll` in `src/components/PageCard.tsx` | only to rebuild (Editor) |
| **Feedback form** | A visitor's suggestion becomes a row in a Notion database. The browser posts to `/api/feedback`; the function holds the Notion key, so it never reaches the browser. | `src/feedback/core.ts` (validation, which sites may post), `src/feedback/notion.ts`, `api/feedback.ts` | `NOTION_TOKEN`, set in Vercel |
| **Weekly sync** | Every Friday a scheduled AI agent session runs `npm run sync-playlist`: it reads the YouTube playlist with `yt-dlp`, creates a page for each new video under the topic its title names, runs the tests, and pushes to `main`. If any video cannot be placed with confidence it adds none and reports to the owner. | `src/sync/` (`title.ts` parses titles, `resolve.ts` finds the topic, `sync.ts` is all-or-nothing), `scripts/sync-playlist.mjs` | no |
| **Analytics** | Vercel Web Analytics: page views without cookies. The map is one page, so the app sends its own page views: one per lecture opened (`/lecture/L057`), and one each for its video started, its التفريغ or الشرائح shown and its video downloaded (`/lecture/L057/video`, `/notes`, `/slides`, `/download`), once per opening; a click on a «تحميل الكل» button is `/download/<map>/notes` or `/slides`. Each opening of the glossary panel is `/glossary`. Sends nothing from localhost or from the Editor. | `app/layout.tsx`, `src/lib/analytics.ts` | no |

Secrets live in `.env.local` on the owner's laptop (ignored by git) and in Vercel's environment variables. [.env.example](../.env.example) lists the names. None is needed to run the site locally.

## Offline and installable (PWA)

- `app/manifest.ts` makes the site installable.
- `public/sw.js` is a template. The build fills in a version and the list of files to precache (`scripts/precache.mjs`), so after one visit the map and every page open without a connection.
- PDFs are cached as they are opened (the last 30). Videos always need a connection.
- A new deploy changes the version; the installed app offers «يوجد تحديث» on its next open.

## What lives in the visitor's browser

There are no accounts. Private notes, which lectures are finished, where a video was stopped, and view preferences are kept in `localStorage` on the visitor's own device (`src/lib/storage.ts`, `src/progress/`). Nothing about a visitor is stored on a server.

## Tests

`npm test` runs vitest. The tests cover the layouts, the content loader and its failure cases (`tests/fixtures/`), the Editor's writes, the playlist sync, the feedback handler and the service worker's precache list. Several run against the real content, so a content mistake fails the suite too. `npm run typecheck` runs TypeScript.

## Branches

In the private repository where the site is developed (this public copy has only `main`):

- `main` — the live site. Every push deploys.
- `dev` — where changes are staged and looked at before they go to `main`.
- Feature branches (`phase-8-garden`, …) are merged into `dev` by the owner.
