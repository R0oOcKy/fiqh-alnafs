# Contributing

Thank you for looking at this project. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first; it is short and it will save you time.

## This is a public copy

This repository is a copy of the site's code and content, published so it can be read and studied. The site itself is developed in a private repository, and this copy is refreshed from it from time to time. Only the owner changes it, so **pull requests here are not merged**.

- **A mistake in a lecture page?** Use the «اقتراح» button on [the site](https://fiqhnafs.com); it reaches the owner directly.
- **Want to build on it?** The code is under the [MIT License](LICENSE); the course material is not (see the «Reuse» note in the [README](README.md)). [docs/BUILD-YOUR-OWN.md](docs/BUILD-YOUR-OWN.md) shows how to put another course on a map.

## Checking your own copy

If you run or change the code in your own copy, these are the checks the project uses:

```bash
npm test
npm run typecheck
npm run build
```

For anything visible, run `npm run dev` and look at it, at a computer width and a phone width.

## What to leave alone

- **`content/`** is the course material: the owner's and the lecturer's. It is not part of the code. If you find a mistake in a lecture page, say so through the site's «اقتراح» form.
- **Secrets.** Never commit `.env.local` or any key. `.env.example` lists names only.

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
- Read one phase of the plan in `SPEC.md` (§11) and find the code it describes.
