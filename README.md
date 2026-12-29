# خريطة المنهج — Curriculum Mind Map

A website that turns a long lecture course into a map you can walk through. Each course is drawn as a chalk figure on a blackboard, its topics in teaching order; every topic and lecture has a page with the video, the transcript and slides as PDFs, and the references the lecturer mentions.

Live site: **https://fiqhnafs.com**

> **This is a public copy.** The site is developed in a private repository; this copy of its code and content is refreshed from time to time and is not edited here, so pull requests are not merged. To report a mistake in a page, use the «اقتراح» button on the site.

It holds three courses by Dr. عبد الرحمن ذاكر الهاشمي, each with its own drawing:

| Course | Lectures | Drawn as |
|---|---|---|
| فقه النفس | 189, and one is added most weeks | a double helix, read top to bottom |
| ألف باء الزواج | 83 | a road, read right to left, ending at a house |
| ألف باء التربية | 134 | a garden path through twelve beds |

![The فقه النفس map: a chalk double helix whose rungs are the topics](docs/images/map-helix.png)

![A lecture page: the video, then the references mentioned in it](docs/images/lecture-page.png)

## How it runs, in one picture

There is no database and no login. The whole site is **Markdown files in this repository**, turned into static HTML at build time.

```mermaid
flowchart LR
  subgraph Laptop["Owner's laptop"]
    Editor["Editor<br/>(npm run dev)"]
  end
  subgraph Repo["This repository"]
    Content["content/<br/>one Markdown file per page"]
    Code["app/ + src/<br/>Next.js, React, SVG"]
  end
  subgraph Vercel
    Build["npm run build<br/>static export to out/"]
    Site["Public site<br/>static files"]
    Fn["api/feedback.ts<br/>one serverless function"]
  end
  Editor -- "writes files, then git push" --> Content
  Sync["Weekly job<br/>reads the YouTube playlist"] -- "adds new lecture pages" --> Content
  Content --> Build
  Code --> Build
  Build --> Site
  Site -- "feedback form" --> Fn --> Notion[("Notion database")]
  Site -- "PDF links" --> R2[("Cloudflare R2<br/>PDF files")]
  Site -- "video embeds" --> YT[("YouTube")]
```

- **Visitors** get plain static files from Vercel. The pages work offline after the first visit (it is an installable PWA).
- **The owner** runs the same app on his laptop with `npm run dev`. In that mode it has an Editor: it writes the Markdown files, and a «نشر» (publish) button commits and pushes them. The Editor's write endpoints are removed from the public build.
- **A push to `main` is a deploy.** Vercel rebuilds the site from whatever is on `main`.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains each part and where its code is.

## Run it yourself

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev        # the site with the Editor, at http://localhost:3000
npm test           # the test suite (vitest)
npm run typecheck  # TypeScript
npm run build      # the public, read-only site, written to out/
```

Nothing else is required. Without the optional settings in `.env.local` (see [.env.example](.env.example)) the map, the pages and the Editor all work; only PDF uploads to the cloud bucket and the feedback form need keys.

## What is where

| Path | What it holds |
|---|---|
| `content/maps/<map>/` | **The data.** `pages/*.md` (one file per section, topic and lecture), `map.json`, `tags.md`, `connections/`. The app only reads it; the Editor writes it. |
| `app/` | Next.js routes: `page.tsx` (the first map), `maps/[map]/` (the others), `api/` (the Editor's write endpoints, development only), `globals.css`. |
| `src/content/` | Reading and validating the content (`load.ts`, `schema.ts`, `tree.ts`) and writing it back (`write.ts`). |
| `src/layout/` | The three drawings as pure functions with no DOM: `helix.ts`, `line.ts`, `garden.ts`. |
| `src/components/` | The React UI: the map (SVG), the page card, the index, search, and `editor/`. |
| `src/connections/`, `src/sync/`, `src/feedback/`, `src/pwa/`, `src/lib/` | Tag connections, the weekly playlist sync, the feedback form, the installable app, small helpers. |
| `src/glossary/`, `public/glossary.json` | The glossary of the lecturer's special terms: its search, the Editor's saves, and its data. |
| `src/i18n/ar.ts` | Every string a visitor sees, in one file. |
| `design/tokens.json` | Every colour, font and size. Components read these as CSS variables. |
| `api/feedback.ts` | The one serverless function on Vercel (feedback form → Notion). |
| `scripts/` | The build wrapper, the service-worker precache list, the playlist sync, icon generation. |
| `tests/` | Vitest tests for the layouts, the loader, the sync, the Editor's writes and more. They run against the real content. |
| `SPEC.md` | The full specification the site was built from. |
| `reports/auto-sync.md` | How the weekly playlist sync places new lectures. (The other build reports are kept in the private repository.) |
| `docs/` | Guides: architecture, the owner's guide, building your own map; `docs/images/` holds the screenshots above. |
| `CLAUDE.md` | Instructions for the AI coding agent that wrote the code (see below). |

## Read next

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the site runs, part by part.
- [docs/BUILD-YOUR-OWN.md](docs/BUILD-YOUR-OWN.md) — put your own course on a map.
- [CONTRIBUTING.md](CONTRIBUTING.md) — how to propose a change, and the rules of the codebase.
- [docs/OWNER-GUIDE.md](docs/OWNER-GUIDE.md) — the owner's manual: editing, publishing, setting up Vercel, R2 and Notion.
- [SPEC.md](SPEC.md) — every decision, in order.

## How it was built

The owner is not a developer. He described what he wanted to an AI planner (Claude, in chat), which wrote [SPEC.md](SPEC.md); an AI coding agent (Claude Code) then built the site phase by phase following [CLAUDE.md](CLAUDE.md). Both files are here as they were used, so they mention phase reports in `reports/`; those reports stay in the private repository. If you are studying how a specification becomes software, read the spec's phase plan (§11), then the code each phase added.

## Reuse

The **code** is under the [MIT License](LICENSE): you may use, change and share it freely, keeping the copyright notice. The **course material** is not: everything under `content/`, the glossary in `public/glossary.json`, the PDF in `public/files/` and the screenshots in `docs/images/` belong to their authors, with all rights reserved. Ask the owner before reusing any of it.
