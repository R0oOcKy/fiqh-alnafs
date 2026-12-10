# Contributing

Thank you for looking at this project. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first; it is short and it will save you time.

## The one rule that matters

**`main` is the live site.** Every push to `main` is published to visitors within minutes. Do not push to `main` or `dev`. The owner merges.

## How to propose a change

1. Create your own branch from `dev` (or fork the repository):
   ```bash
   git checkout dev && git pull
   git checkout -b your-name/short-description
   ```
2. Make the change. Keep it small and about one thing.
3. Check it:
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```
   For anything visible, run `npm run dev` and look at it, at a computer width and a phone width.
4. Push your branch and open a pull request **into `dev`**. Say what you changed, why, and how you checked it. Add a screenshot for visual changes.
5. The owner reviews and merges. He stages changes on `dev`, looks at them, and then moves `dev` to `main`.

## What not to touch

- **`content/`** is the course material: the owner's and the lecturer's. Do not edit it in a code change. If you find a mistake in a lecture page, say so in an issue or through the site's «اقتراح» form.
- **Secrets.** Never commit `.env.local` or any key. `.env.example` lists names only.
- **History.** No force-pushes, no rebasing shared branches.

## Rules of the codebase

- **TypeScript, React, plain CSS.** No CSS framework, no state library, no graph library. Please do not add a dependency without asking.
- **No hardcoded colours, fonts or sizes.** They come from `design/tokens.json` as CSS variables.
- **No hardcoded text.** Every string a visitor sees goes in `src/i18n/ar.ts`. The interface is Arabic, right-to-left; numbers shown to visitors use Eastern Arabic digits (`toArabicDigits`), while files keep Western digits.
- **Layout code is pure.** `src/layout/*` takes data and returns coordinates, with no DOM access, and has tests. Keep it that way.
- **Ids are permanent.** A page's id is its filename and its address (`/#L057`). Never rename or renumber.
- **Write endpoints are development only.** Anything under `app/api/` must go through `handle()` (`src/content/api.ts`) so it refuses to run in production.
- **Tests with the change.** Logic gets a vitest test next to the others in `tests/`.
- **Comments say why.** Many comments name the owner's decision behind a behaviour; keep them accurate when you change the behaviour.
- **Commit messages:** English, short, starting with the area: `Glossary: …`, `Line: …`, `Editor: …`.

## Good first things to look at

- Run the site, open the Editor, add a page, and watch which file changes on disk.
- Read `src/layout/line.ts` with `tests/line.test.ts` beside it: the smallest of the three drawings.
- Read one phase report in `reports/` and find the code it describes.
