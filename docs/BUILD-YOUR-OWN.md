# Build your own map

The app does not know anything about فقه النفس. It draws whatever is under `content/maps/`. To put another course on a map you write Markdown files; you do not need to change the code.

The code is under the MIT License, so you may reuse it freely; the course material under `content/` is not. Read the «Reuse» note in the [README](../README.md), and replace the content with your own course.

## 1. Get it running

```bash
git clone https://github.com/R0oOcKy/fiqh-alnafs.git
cd fiqh-alnafs
npm install
npm run dev
```

Open http://localhost:3000. You are in the Editor: the top bar shows «تحرير | عرض».

## 2. Create a map

**In the Editor:** open the map switcher in the top bar → «خريطة جديدة…». It creates this folder:

```
content/maps/<your-map-id>/
├── map.json          title, sections, layout mode
├── pages/root.md     the root page
├── connections/
└── pdfs/
```

**Or by hand:** copy that structure. A minimal `map.json`:

```json
{
  "id": "my-course",
  "title": "My course",
  "language": "ar",
  "direction": "rtl",
  "playlist": null,
  "sections": [
    { "id": "A", "title": "Part one", "color": "#5BBBA9", "order": 1 }
  ],
  "settings": { "showConnectionsByDefault": false, "lecturesVisibleAtZoom": 1.6 },
  "layout": { "mode": "helix", "overrides": {} }
}
```

The map opens at `/maps/my-course/`. The map shown at `/` is named by `HOME_MAP` in `src/content/load.ts`.

## 3. Add pages

Each page is `pages/<id>.md`. The tree comes from two header lines: `parent` (the page above) and `order` (position among siblings).

```
root
└── section  A            (type: section, parent: root)
    └── topic  A1         (type: topic, parent: A, section: A)
        ├── subtopic A1a  (type: subtopic, parent: A1, section: A)   ← optional level
        └── lecture  L001 (type: lecture, parent: A1 or A1a)
```

A section:

```yaml
---
id: A
title: Part one
type: section
parent: root
order: 1
color: "#5BBBA9"
tags: []
---
# Part one
```

A topic:

```yaml
---
id: A1
title: First topic
type: topic
section: A
parent: A
order: 1
tags: [patience]
---
# First topic

## Overview
…
```

A lecture (`courseNumber` is required, the build fails without it):

```yaml
---
id: L001
title: Lecture one
type: lecture
parent: A1
order: 1
courseNumber: 1
video: https://www.youtube.com/watch?v=…
tags: []
---
# Lecture one
```

You can also add all of these from the Editor: «+ → موضوع جديد», or right-click a circle. The full list of header keys is in `src/content/schema.ts`; the full format is in [SPEC.md §4](../SPEC.md).

Two pages that share a tag (and are not parent and child) become a **connection**, drawn as an arc when the visitor turns that tag on. Nothing else is needed.

## 4. Choose a drawing

`layout.mode` in `map.json`:

| Mode | Shape | Best for | Code |
|---|---|---|---|
| `helix` | a double helix, top to bottom, sections between the crossings | a course with a few big sections | `src/layout/helix.ts` |
| `line` | a road from right to left with topics along it | one flat sequence of topics | `src/layout/line.ts` |
| `garden` | framed bands with one path winding down through them | many small areas | `src/layout/garden.ts` |

To invent a fourth, write a pure function from the map's data to coordinates (see how `MapApp.tsx` picks a layout by mode), draw its decoration in SVG, and test it the way `tests/line.test.ts` does. Keep it free of DOM access so it stays testable.

## 5. Check it

```bash
npm test          # some tests assert facts about the three existing maps
npm run build     # fails loudly on a duplicate id, a missing parent, a lecture without courseNumber
```

If you remove the existing maps, the tests that count their lectures (`tests/smoke.test.ts`, `zawaj.test.ts`, `tarbiya.test.ts` and others) will fail; delete or rewrite those for your content.

## 6. Change the look and the words

- Colours, fonts, sizes: `design/tokens.json`.
- Every visible string: `src/i18n/ar.ts`. The interface is Arabic and right-to-left; `direction` in `map.json` accepts `ltr`, but the interface strings and some spacing assume Arabic, so an English version means translating that file and checking the layout.

## 7. Deploy your copy

1. Push your repository to GitHub.
2. On [Vercel](https://vercel.com): **Add New → Project → Import**. `vercel.json` already sets the build command and the `out/` folder. Deploy.
3. Every push to your `main` deploys again.

Optional parts, each independent (details in the [owner's guide](OWNER-GUIDE.md)):

| Want | Then |
|---|---|
| PDFs larger than git should hold | a Cloudflare R2 bucket and five `R2_*` lines in `.env.local` |
| The feedback form | a Notion database and `NOTION_TOKEN` in Vercel; also change the allowed site addresses in `src/feedback/core.ts` |
| New videos added by themselves | `npm run sync-playlist` on a schedule; it expects lecture titles shaped like this course's (`src/sync/title.ts`), so adapt the parser |

Without any of them you still have the map, the pages, the Editor, offline reading and private notes.
