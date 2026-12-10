# Curriculum Mind Map — Build Spec

**Status:** v1.1, approved for build. **Change in v1.1:** the map layout is the *helix* (§6), replacing the earlier path-with-bands layout. Screen 11 of the mockup is the visual reference for the map. Owner: Bakhit. Planner: Claude (chat). Executor: Claude Code.
**Design reference:** the mockup canvas "Curriculum Mind Map" (claude.ai Design artifact). Screens **11** (map), 9 (topic page) and 10 (connection page) are the visual reference (Fiqh al-Nafs, Makany look). Screen 8 is the superseded path layout; use it only for top-bar/sidebar details not visible on 11. Screens 1–6 are the *behavior* reference for things not shown on 8–10 (right-click menu, PDF pages, tag chooser, Editor/Viewer, Publish). Where 1–6 and 8–10 disagree on looks, 8–10 win.

---

## 1. What it is

A website that holds one or more **mind maps**, each for a curriculum. A mind map is a **vertical double helix** (chalk strands on a chalkboard, after the professor's own illustration). The **sections** are the stretches of the helix between two crossings of the strands, in order from top to bottom; the **topics** are the rungs of the helix in the order they were taught, read top to bottom. An introductory section can be drawn as a **cloud** above the helix (the inputs that pour into it), and a ground line with chalk figures closes the helix at the bottom. Each topic can have **subtopics** (smaller circles under it, always visible) to any depth, and **lectures** (leaves, hidden until the user zooms in or clicks). Every node is a **page**: an Obsidian-style blank page or a PDF page (lecture notes and/or slides). Pages carry **tags**; two pages that share a tag are **connected**, and every connection has its own **connection page** where the author writes how the two relate.

Two modes: **Editor** (the owner, on his laptop; writes files) and **Viewer** (everyone on the public site; read-only, with private per-browser notes).

The first and only curriculum for now is **فقه النفس** (Fiqh al-Nafs), 184 lectures. Its content tree is already written in `content/maps/fiqh-nafs/`.

Interface language: **Arabic only**, right-to-left. Theme: **dark only**, matching makany.co.

---

## 2. Decisions already made (do not reopen)

| Area | Decision |
|---|---|
| Platform | Desktop web only. No phone layout required (must not break, but no phone design). |
| Hosting | GitHub repo → Vercel. Public site shows the Viewer. |
| Editor | Runs locally (`npm run dev`), writes to the content files. No login, no password. |
| Publish | The Publish button commits + pushes content to GitHub (`git add content && git commit && git push`); Vercel deploys. |
| Storage | One Markdown file per page with YAML frontmatter. PDFs as files next to them. Nothing in a database. |
| Layout | Auto **helix** layout from `order` (see §6). Vertical; the page scrolls down through the sections. Editor may drag nodes; drags are saved as overrides in `map.json`. The earlier "path with bands" layout is dropped. |
| Connections | Derived from shared tags, exact match. Hidden by default; shown via the "الاتصالات" chooser. Each pair gets a connection page. |
| Tags | Free text, no tag pages. Suggestions while typing. |
| Subtopics | **Always visible** on the map as their own smaller circles directly under their parent topic's circle, chained in order, to any depth (subtopic → sub-subtopic → …). They are never folded into the parent. |
| Lectures | Hidden on the map until zoom ≥ `lecturesVisibleAtZoom` or the parent's count badge is clicked. Lectures are the only level that folds. |
| Progress / locks | **None.** No completion, no unlocking. Chronology is shown by order + arrows only. |
| Video | Embedded YouTube player on lecture pages, with fullscreen. |
| Visitor notes | Yes. A private "ملاحظاتي" box per page, saved in the visitor's browser (localStorage). |
| Theme | Dark only. Tokens in `design/tokens.json`. |
| Textbook view / timeline strip / path-with-bands layout | Dropped. |
| Light mode | Dropped. |

---

## 3. Repository layout

```
/
├── CLAUDE.md                 ← Claude Code reads this first
├── SPEC.md                   ← this file
├── design/
│   ├── tokens.json           ← all colors, fonts, sizes (single source of truth)
│   └── mockup.md             ← link to the design canvas + screen index
├── content/
│   ├── inbox/                ← drop folder for bulk PDFs (see §9)
│   └── maps/
│       └── fiqh-nafs/
│           ├── map.json      ← map metadata, sections, layout overrides
│           ├── tags.md       ← human description of each tag
│           ├── pages/        ← one .md per node (root, sections, topics, subtopics, lectures)
│           ├── connections/  ← one .md per connection (pair of pages sharing a tag)
│           └── pdfs/         ← PDFs, named <pageId>.notes.pdf / <pageId>.slides.pdf
└── (app code — Claude Code creates it)
```

---

## 4. Content format

### 4.1 Page file (`content/maps/<map>/pages/<id>.md`)

```yaml
---
id: N5                   # unique within the map. Sections: M,Q,N,T. Topics: N5. Subtopics: N5a, T1b1. Lectures: L057.
title: فقه الألم
type: subtopic           # root | section | topic | subtopic | lecture
section: N               # (topic/subtopic only) the section id
parent: N                # id of the parent node; "root" for sections
order: 5                 # position among siblings — THIS is the chronology
tags: [الألم, الاضطرابات النفسية]
lectures: 26             # (topic/subtopic) informational; recompute from children, don't trust it
# lecture-only:
courseNumber: 57         # 1..184, position in the whole playlist
series: ونفس             # إقرأ | ونفس | لتعارفوا | المدخل
seriesNumber: 29         # number inside the series ("ونفس 29")
video: https://www.youtube.com/watch?v=...
pdfs:
  notes: N5b.notes.pdf   # file in pdfs/, or empty
  slides:                # file in pdfs/, or empty
# section-only:
color: "#5BBBA9"
---
# فقه الألم

## نظرة عامة
...
## في علم النفس الغربي
...
## ملاحظاتي
...
```

Rules:
- `type` decides rendering (§6). `parent` + `order` decide the tree and the path.
- Markdown body is rendered as the page content (headings, bold, lists, links). The Editor edits the body in a plain textarea with live preview — no WYSIWYG needed in v1.
- A page with `pdfs.notes` and/or `pdfs.slides` set is a **PDF page** (§7.4). Both may be set.
- `## ملاحظاتي` is the *author's* notes section, part of the file. Visitor notes are separate (localStorage), never written to files.
- Files are Obsidian-compatible: the owner may edit them in Obsidian; the app must tolerate extra frontmatter keys and keep them on save.
- IDs are stable. Renaming a title never changes the id or filename.

### 4.2 Connection file (`content/maps/<map>/connections/conn-<a>-<b>.md`)

```yaml
---
id: conn-N5e-T1b2
type: connection
tag: الصبر
between: [N5e, T1b2]
---
# تدريبات الألم والصبر ↔ الصبر
عبر الوسم #الصبر
## كيف تتصلان
...
## مجالس يُذكر فيها الاتصال
- ...
```

- Connections are **derived** from tags: for every tag, every pair of non-lecture pages sharing it is a connection, **except** pairs where one page is an ancestor of the other (a topic and its own subtopic are not "connected"). The app computes the set at load time.
- The connection file is **optional content** for that pair. When a pair exists but has no file, the app shows an empty connection page (Editor can "اكتب" and it creates the file). When a file exists for a pair that no longer shares a tag, keep the file, show it in the Editor under "اتصالات يتيمة", do not draw the line.
- Lecture pages can carry tags too, but their connections are listed on the lecture page, not drawn on the map (the map draws connections between visible nodes only; a lecture's tags roll up to its parent's line while folded).

### 4.3 `map.json`

```json
{
  "id": "fiqh-nafs",
  "title": "فقه النفس",
  "language": "ar", "direction": "rtl",
  "playlist": "https://www.youtube.com/playlist?list=...",
  "sections": [{ "id": "M", "title": "المدخل", "color": "#A89DD8", "order": 1 }, ...],
  "settings": { "showConnectionsByDefault": false, "lecturesVisibleAtZoom": 1.6 },
  "layout": { "mode": "path", "overrides": { "N5": { "x": 673, "y": 360 } } }
}
```

Multiple maps = multiple folders under `content/maps/`. The map switcher lists them.

---

## 5. Screens and behavior

### 5.1 Top bar (RTL, right to left)
1. Sidebar toggle (icon button).
2. App title "خريطة المنهج" (gold).
3. **Map switcher**: current map name with ▾. Menu lists maps with page counts; Editor-only items: "خريطة جديدة…", "إعادة تسمية".
4. **Mode switch** "تحرير | عرض" in a dotted pill. Hidden on the public site (visitors are always in عرض).
5. Search field (pill): searches page titles and tags; results jump to the node and open it.
6. **"الاتصالات"** button (dotted pill, muted): opens the tag chooser (§5.5).
7. **"العرض"** button: menu with checkboxes — "خطوط المسار", "الاتصالات", per-tag toggles, per-section toggles.
8. Editor-only: "استيراد" (bulk PDF import, §9), "موضوع جديد" (gold dotted pill), **"نشر"** (solid gold; orange dot when there are unpublished changes).
9. In Viewer preview (owner switched to عرض): a pill "تعرض الموقع كما يراه الزوار · العودة للتحرير".

### 5.2 Contents sidebar (right side, 280px, collapsible)
- Numbered tree in path order: `1 المدخل` → `1.1 المدخل`, `1.2 الحيل والمخادعات`; `2 إقرأ` → `2.1 تاريخ النفس` … Subtopics nest: `4.1 فقه الأخلاق` → `4.1.1 سورة الحجرات`, `4.1.2 أصول الأخلاق` → `4.1.2.1 الصدق`…
- Lectures appear under their parent when it is expanded, labeled with the **series number** (e.g. `٢٩`) and showing the course number on hover.
- Each row: ▸/▾ arrow (if it has children), a colored dot in the section color (filled for sections, ring for others, dashed ring for nodes with 0 lectures), number, title, and a count ("٢٥") for nodes with lectures.
- Clicking a row with children expands/collapses it **and** pans the map to it. Clicking a leaf (or the page icon at the end of a row) opens its page.
- Expand all / collapse all buttons at the top.
- Editor-only: "موضوع جديد" button at the bottom.

### 5.3 The map (§6 for layout)
- The map is taller than the screen. Mouse wheel scrolls it vertically; hold left mouse on empty space and drag to pan in any direction; Ctrl+wheel and the ± buttons zoom; "fit" fits the helix width to the screen and scrolls to the top. Cursor grab/grabbing.
- 2026-11-25 (owner): the wheel scrolls again on every map (helix, road, garden), replacing the earlier wheel-zooms choice: wheel and two-finger swipe move the board, Shift+wheel sideways, Ctrl/⌘+wheel and a trackpad pinch zoom around the pointer; a wheel move stops at the map's edges; on the road, when the map fits the height but not the width, a vertical wheel moves along the road.
- Click a node → open its page (§7) over the blurred map. Esc or ✕ or clicking the scrim closes.
- Click the **count badge** on a node → unfold its lectures (badge turns "−"); click again to fold.
- Zoom ≥ `lecturesVisibleAtZoom` → all lectures of visible nodes are shown; below it they fold (unless manually unfolded).
- Editor-only right-click menu on a node: فتح الصفحة · إعادة تسمية · إضافة موضوع فرعي · إرفاق PDF… · إضافة وسم… · طيّ الفرع · نقل تحت… · تغيير اللون (sections only) · حذف (confirm).
- Editor-only: drag a node to move it (saved as a layout override). Drag a node onto another node → "نقل تحت" with confirmation.
- Section chips (top-right, sticky while scrolling): one pill per section with its color and lecture count; click to **scroll to** that section. Long-press/right-click hides it. "إظهار الكل" appears when any are hidden.
- Hint strip bottom-right (small, muted). Zoom control bottom-left.

### 5.4 Nodes
- **Topic** (a rung): a chalk **rung bar** (10px, section color at 55%, round caps) drawn across the helix at the topic's y, and a 36px filled circle in the section color sitting on one of the two strands (alternating strands down the section), dark text, the lecture count inside. The label sits **beside** the circle on the outer side (118px wide, wraps to 2 lines, chalk-white, bold), never over the helix.
- **Subtopic**: 26px ring (2px) in section color, count inside in the section color, placed **outward** from its topic along the same y, chained with thin arrows. Sub-subtopic: 22px ring, continuing the same chain further out. Labels beside the circle (86px / 60px).
- **Lecture** (when shown): 22px filled circle at 85% alpha with the series number inside, title to the side in muted text. Arranged in a vertical mini-chain directly below the parent's circle, on the outer side, in order; the section grows to make room (§6 step 7).
- **Empty node** (0 lectures, e.g. فقه الفراسة): dashed muted ring, "—" inside, 70% opacity. Still clickable (its page exists).
- Hover: label brightens; selected: 4px glow ring in section color at 35% alpha.

### 5.5 Connections (tags)
- Hidden by default. The "الاتصالات" chooser lists all tags with counts; checkboxes; "الكل" / "لا شيء". Chosen tags persist per browser.
- A shown connection is a **dashed chalk line** between the two nodes with a **diamond chip** at the midpoint carrying the tag name (or names, if the pair shares several). If one endpoint is folded (a lecture inside a topic), the line goes to the visible ancestor.
- Clicking the chip opens the **connection page** (§7.3).
- "Highlight a tag": clicking a tag chip on any page highlights all pages with that tag on the map (others dim to 30%) and shows a "صفحات بوسم #… · مسح" bar at the top. Esc clears.
- Overcrowding rule: if a tag is on more than 8 visible nodes, draw its lines only while that tag is the highlighted one.

### 5.6 Editor vs Viewer
Viewer (public site) removes: mode switch, استيراد, موضوع جديد, نشر, right-click menu, node dragging, إرفاق PDF, add/remove tag, body editing, rename, delete, "خريطة جديدة". Viewer keeps: everything else, including per-page private notes (§7.5), connection pages (read-only), PDF reading/download.

### 5.7 Publish
- "نشر" runs `git add content design && git commit -m "نشر: <date>" && git push`. Shows a toast "تم النشر · الزوار يرون الآن هذه النسخة" with "نسخ الرابط" and "عرض كزائر".
- The dot on the button = `git status` has changes under `content/` or `design/`. Poll on focus; no watchers needed.
- If push fails (no network, conflict), show the error verbatim in a dialog with a "فتح الطرفية" hint. Never `--force`.


### 5.8 v1.2 (Phase 5) — what changed in §5
- **Top bar**, right to left: title + map switcher · mode switch · search · «الاتصالات» · «العرض» · «+» (menu: موضوع جديد, استيراد) · «نشر», the only filled gold button. «+» and «نشر» exist only in the Editor. «العرض» keeps the section toggles and «إعادة الترتيب التلقائي»; tags live only in «الاتصالات». The index has no «موضوع جديد» at its foot any more.
- **Index (§5.2)**: a subtopic that is its parent's only subtopic and repeats the parent's name (`isTransparent`: trim, collapse spaces, fold ا/أ/إ/آ, drop tatweel) has no row; its lectures sit under the parent. The file stays and the Editor's dialogs still list it. The page card shows those lectures without a group header.
- **First view (§5.3)**: a new visit opens on the whole helix, welcome line to ground, fitted to the map area and centred on the helix's axis. That zoom is the smallest the map allows on this screen. A reload in the same visit keeps the view, if the window size is unchanged (sessionStorage, replacing the per-map localStorage view). `?at=` and `#id` work as before. «ملاءمة» returns to this view.
- **Map text (§5.3, §5.4)**: labels have no box, only chalk text with a dark halo (`label.haloWidth`, `label.haloOpacity`). The box returns on hover or focus. Untaught topics use `color.untaught`. No map text renders below `map.minLabelPx` (11) on screen: below 100% a label grows from its circle's side, and a column label keeps to one line. The numbers in circles, and a section's count, hide below `map.numbersHideBelow` (0.6). Topic numbers are Tajawal 700 at `font.size.badge`.
- **Texture (§5.3)**: a desaturated fractal-noise layer at `texture.noiseOpacity` sits under the map in its own layer. A chalk displacement filter (`texture.chalkFrequency`, `texture.chalkScale`) is applied to the strands and the ground line only, never to text.
- **Connections (§5.5, v1.3: owner, 2026-12-05)** are lines that keep clear of the topic names, drawn as an arc diagram beside the helix, so that each one can be pointed at and clicked even with every tag shown. On each side there is an edge: a vertical `arc.laneOffset` beyond the topic names. A line has no straight part to see (owner, 2026-12-05: «all curves»). Each of its two ends comes out beside the names: an end whose name is on the other side crosses behind the helix along its topic's bar and comes out at the far strand, where that row is empty; an end whose name is on that side curves round into the free channel over or under its name. From there the line leaves its row as a gentle curve, `arc.liftOff` off it toward its bow by the time it reaches the edge (a sixth of the height between its two ends at most), and without a break sweeps outward, round and back in as half a circle to the other end (owner, 2026-12-05: «perfectly curvy, no sharp bends and stuff, except when you see overlap make it less so»). Nothing that appears only while a topic is under the pointer moves a line (owner: they must not move aside): a branch that is only open on hover does not take a line's end (the line stays on the topic), is not among the names a line avoids, and a line's side comes from the topics' rows alone. A topic's branch opens under its name, so a line passing its own name prefers to pass over it: a line between the two strands bows on the lower topic's side, and no line of the hovered topic lies where its branch opens. A line of another topic that happens to pass where a hovered branch opens stays where it is, behind the names (it is faded then). Where a line must pass under the name of a topic that has subtopics, it runs in the first gap between two rows of its branch that is clear of the name. Lecture names are longer and may run over the lines while a subtopic's lectures are shown. Two topics on opposite strands whose rows are no further apart than `arc.archRows` (neighbours) are not sent to the edge: their line is a short arch inside the helix, straight up from the upper topic, over, and straight down into the lower one, rising `arc.archLift` of the distance between the two rows (owner, 2026-12-05). Every bow is a half circle: as deep as half its own height, measured between the two heights at which it leaves the names, so the bows on one side are nested by length, like a rainbow, and the longer line is always the further out (owner, 2026-12-05: «the lines that connect the topics the furthest should go out more, followed by the lines that go a little less out, and so on»). A bow gives up some of that roundness only where it would lie on another: lowest first, a bow that shares a stretch with one nearly as deep goes `arc.laneStep` (never less than `arc.laneGap`, which is widened in map units when zoomed out so that lines stay `arc.laneGapPx` apart on screen, up to `arc.laneGapMax`) beyond the deepest inside it. No bow is shallower than `arc.minDepth`, and one taller than twice `arc.depthMax` is flattened to that depth (none is, on this map). Two topics next to each other on one strand (rows no further apart than `arc.hopRows`, nothing between them on that side) are not sent to the edge either: their line is a curve from one circle to the other that bulges `arc.hopBulge` of the distance outward, between their two names (owner: «why not just curve to the topic?»). A second line between the same two near topics lies one gap outside the first. A topic's name is on its outer side, so a line prefers the other side; only a line between the two strands must pass one of its own names. The side is the one where the line meets less (passing over its own name counts 1, under it 2, a name it would strike through 3), then the one with fewer lines over that stretch, a tie going right. Lines are 2px on screen with no dash, coloured `color.tagPalette[index in tags.md mod 8]`, drawn under the strands, bars, circles and names. Opacity is `arc.opacityQuiet` normally, `arc.opacityHi` when either end is hovered or open, the tag is highlighted, or the pointer is on the line, and `arc.opacityOther` for the rest meanwhile. Each line has an unseen strip one gap wide for the pointer: on it the line thickens (`arc.widthHover`), a note beside the pointer gives its tags and the two pages it joins, and a click (or a tap) opens the connection's page; a press that moves still pans the board. The diamond chip appears on highlighted lines: on the line near its middle, moved along it off circles, names and other chips; a line with no free place along it (a short curve between two near topics, in among their names) carries its chip beside it, at the nearest free place, so that no chip covers a name or another chip (owner, 2026-12-05). The overcrowding rule stays. (v1.2 drew each connection as one cubic Bézier bowing through the names; replaced.)
- **Help**: shown once per browser, marked seen when it opens; never by itself on a phone-sized screen (under 700px), where it would cover the map (owner). Any touch of the map dismisses it; «؟» brings it back. It lists the keyboard shortcuts.
- **Touch**: the first tap on a topic opens its branch and glides the map (`anim.fly`) close enough that names stay clear of the column, framing the topic with its whole branch (`branchView` in `src/layout/touch.ts`); a phone's first view is too far out for the branch to clear the names, and too narrow to push it further out. A tap on a subtopic leaves the view where it is.
- **Keyboard**: Esc closes the page or menu; «/» focuses the search; on a lecture page ← is the next lecture and → the previous.
- **Pager (§7.4)**: gold pills with an arrow and the lecture's short title. «المجلس التالي» is filled, «السابق» outlined, and both are disabled at the ends.
- **Motion** (only with `prefers-reduced-motion: no-preference`; durations in `anim.*`):
  - Draw-in: on a visit's first load (sessionStorage `cmm:drawn`) the strands draw over `anim.drawIn`. Rungs fade in by height, circles and labels after their rung, the cloud last and then the ground line. A click ends it.
  - Hover focus: the hovered circle swells to `anim.focusScale` and its rung brightens. The rest dims to `anim.dimOpacity`, and whatever lies under an open column fades further. Column rows arrive `anim.stagger` apart, sliding `anim.slide` px down, and leave by fading in `anim.hoverOut`.
  - Cards grow out of the clicked circle (or the map's centre when opened from the index, search or a link) and shrink back.
  - Arcs draw along their length in `anim.arcDraw`; their chips follow; a turned-off arc fades in `anim.arcOut`.
  - The «ابدأ من المجلس الأول» button pulses three times after the draw-in.

---

## 6. Layout algorithm ("helix")

Reference implementation of the geometry: `design/reference/helix-layout.js` (pure functions, ported from the mockup; port it to TypeScript and unit-test it). Numbers are in `design/tokens.json` → `helix`.

Input: the tree from files. Output: x/y for every node plus the decor geometry (strand paths, rungs, cloud, ground). Coordinates are map units; the map is RTL but geometry is computed in plain left-to-right x.

1. **Axis.** The helix runs down the vertical axis `cx` = half the map width (`mapWidth`, default 1160). Amplitude `A` (170): the strands swing between `cx − A` and `cx + A`.
2. **Sections.** Sections are taken in `order`. A section with `"shape": "cloud"` in `map.json` is drawn as a dotted ellipse **above** the helix, not on it. Every other section is one **half-wave** of the helix: the two strands cross at the section's top edge and again at its bottom edge, and are widest apart at its middle. Section `s` occupies `[top_s, top_s + H_s]` where `H_s` = `sectionHeight` (600) plus any extra from unfolded lectures (step 7). `top_0` = `helixTop` (220, below the cloud); each next section starts where the previous ends.
3. **Strands.** Inside section `s`, the strand phase is `φ(y) = π · (y − top_s) / H_s`. Strand A: `x = cx + sgn_s · A · sin φ`; strand B: `x = cx − sgn_s · A · sin φ`, where `sgn_s` alternates +1, −1, +1… per section so the crossings continue smoothly. Draw each strand as a polyline sampled every 12 units, chalk color, 7px with a soft 16px glow underneath (see mockup).
4. **Topics (rungs).** The `k` topics of a section are spread evenly between `top_s + pad` and `top_s + H_s − pad` (`pad` = 48): `y_i = top_s + pad + i · (H_s − 2·pad)/(k − 1)` (k = 1 → the middle). Topic `i` sits on strand A when `i` is even, strand B when odd, at `x_i = strand(y_i)`. Its **outer side** is `+1` if `x_i ≥ cx` else `−1`; the label goes on that side. A **rung** (horizontal bar between the two strands at `y_i`, section color) is drawn behind it.
5. **Subtopics.** Chained outward on the topic's y: first at `x_i + side·150`, then every 96 units; a deeper level continues after the last sibling at +120, then every 78 units. Thin arrows join consecutive items (parent → first child, child → next child). If the chain would pass `mapWidth − 24` (or `24`), wrap: continue on a second line 46 units below, starting again at the first offset.
6. **Cloud section.** Its topics are laid out horizontally inside a dotted ellipse centered at (`cx`, `cloudY` = 130), rx 230, ry 62, chained right-to-left, spaced 160; the section's name in a gold dotted pill above the ellipse. A short chalk stroke links the ellipse's bottom to the helix top.
7. **Lectures.** When a topic is unfolded (badge click or zoom ≥ threshold), its lectures form a vertical mini-chain below its circle on the outer side, spacing 42. The section's `H_s` grows by `n·42 + 16` for every unfolded topic in it, so everything below shifts down and the strands stretch with it (recompute the layout; animate y changes over 200 ms).
8. **Section labels.** At the section's middle (`top_s + H_s/2`), centered on `cx` between the strands: the section name in the chalk display font (`font.display`, Reem Kufi), 54px, chalk color with a soft glow; a small gold dotted pill under it with the lecture count. For the cloud section the pill sits above the ellipse.
9. **Ground.** Below the last section: a chalk ground line (slight curve) at `helixBottom + 40` and a row of simple chalk stick figures (drawn by the app, see the reference file) centered under the helix, with the caption "الآخرون · لتعارفوا" (or the last section's name). If `design/watermark.*` exists, it replaces the figures.
10. **Arrows along the path.** No arrows between consecutive topics on the helix (the rung order *is* the sequence); the strands carry the eye. Across the cloud→helix seam, one short chalk stroke.
11. **Overrides.** If `map.json.layout.overrides[id]` exists, use it for that node *after* step 5 (children still lay out relative to the overridden parent). The Editor writes an override when the user drags. "إعادة الترتيب التلقائي" clears overrides.

Map height = `top_last + H_last + ground (120)`. Fit-to-width on load, scrolled to the top; remember scroll/zoom per map in localStorage.

**v1.2 (Phase 5) — what changed in §6.** Steps 2, 4, 5, 7, 8 and 9 are replaced by these rules; the numbers are in `design/tokens.json` → `helix`.
- **Height (step 2).** `H_base = max(sectionHeight, perTopic·k + sectionBase)` for a section with k topics (600 at least; ونفس 1160, لتعارفوا 840, إقرأ 600). Growth from unfolding is added on top.
- **Topics (step 4).** Topics sit only in the middle band `[top + (1−bandFraction)/2·H, top + (1+bandFraction)/2·H]`, which is divided into k + 1 equal slots. The slot whose centre is nearest `top + H/2` (the first of two equally near) is the **lettering slot**: the section's name sits there, with its count as plain text `countOffset` under it and no pill. The other slots take the topics in order, alternating strands as before. The cloud is unchanged and keeps its name pill.
- **Branches (steps 5 and 7).** A topic's branch hangs in an outer column on the topic's side, past the widest topic name: `x = cx ± (amplitude + topicDiameter/2 + 8 + topicLabelWidth + columnGap)`. The owner's rule is that a branch, a hover preview included, never drops over another topic's circle or name; the brief's `amplitude + 48` put it over them. The first child sits on the topic's own row, joined to the topic by a straight link, and the rest are stacked downward depth first, one row per node, `chainStep` apart: a subtopic, then its lectures where they are shown, then its own subtopics, then the next subtopic. Depth shows by circle size. Labels sit on the outer side, up to `node.columnLabelWidth` wide and wrapping to two lines, never cut. The hover box is `node.subLabelWidth` wide, and the link and the column line count as part of the branch for the hover. Zoomed far out, a topic's name grows only up to its column.
- **Same-named subtopics.** A subtopic that only repeats its parent's name (§5.8) is skipped: its lectures hang from the parent.
- **Growth.** A grown (unfolded) branch pushes everything after its topic down, the lettering slot included, until the branch ends half a step before the next topic's slot, or before the section's end for the last topic. A grown branch of the cloud pushes the whole helix down so it ends before the first topic's slot. Hover previews never grow anything.
- **Ground (step 9).** Eight equal figures, `ground.figureHeight` tall and `ground.figureSpacing` apart, stroke `ground.figureStroke`, centred under the helix.
- The first view is the whole helix (§5.8), not fit-to-width.

## 7. Pages

All pages open as a **card over the blurred map** (`blurBehindPage`), centered, `pageCardWidth` (PDF pages `pdfCardWidth`), card style from tokens (translucent dark, radius 40, white ring, deep shadow). Scroll inside the card. Esc/✕/scrim click closes. Opening a link to another page swaps the card content without closing.

### 7.1 Common header
- Breadcrumb: `فقه النفس / ٣ ونفس / ٣.٥ فقه الألم` (clickable), with a section-colored dot.
- Editor-only: "إرفاق PDF" (dotted pill) on non-PDF pages; ✕ close.
- Title in a gold dotted pill.
- Meta line: type + counts ("موضوع فرعي · ٢٥ مجلسًا"). For lectures: "المجلس ٠٥٧ من ١٨٤ · ونفس ٢٩".
- Tags row: chips `#الألم` (click = highlight on map). Editor: × on each chip, "+ وسم" with suggestions dropdown (existing tags with counts, exact match; typing a new name creates it; Enter commits, Esc cancels).

### 7.2 Topic / subtopic / section page
- Body: the Markdown body (sections `نظرة عامة`, `في علم النفس الغربي` as a boxed blue-grey dotted panel, `ملاحظاتي`).
- Then **"المجالس"**: the node's lectures grouped by child subtopic (collapsible groups, first open), each row: series number, course number chip (`#051`), title, "يوتيوب" chip (opens the lecture page at the player), PDF status chip ("ملاحظات + شرائح" / "أضف PDF" in Editor).
- Then "الاتصالات": list of this page's connections (tag + other page), each opening the connection page.
- Editor: "تحرير" toggles the body into a textarea with live preview; autosaves to the file on blur / every 2s when changed.

### 7.3 Connection page
- Header: diamond icon, "اتصال / #الصبر". Title in a gold dotted pill: "كيف يتّصل X بـ Y؟" (default: `X ↔ Y`).
- Two cards side by side (the two pages, each with section-colored dotted border, their section + number + lecture count), a ↔ between.
- Body: `## كيف تتصلان` (Markdown, editable in Editor), `## مجالس يُذكر فيها الاتصال` (list of links to lecture pages).
- "اتصالات أخرى لهذين الموضوعين": chips for the other connections of either page.

### 7.4 Lecture page
- Header as above with series/course numbers.
- **Embedded YouTube player** (`youtube-nocookie.com/embed/<id>`, allow fullscreen) at the top, 16:9, lazy-loaded. "فتح على يوتيوب" link beside it.
- If `pdfs.notes` / `pdfs.slides` exist: PDF viewer below the video with a switch "ملاحظات | شرائح | معًا" (both side by side when "معًا"), page controls, zoom, download, open-in-new-tab. Use the browser's native PDF rendering via `<iframe>` first; switch to PDF.js only if native proves unreliable. Editor: "استبدال", and drop zots for the missing one ("أضف الشرائح").
- Editor, no PDFs yet: two drop zones "ملاحظات المحاضرة" / "الشرائح", "اختر ملفًا", or "إبقِ الصفحة فارغة".
- Then the Markdown body (usually just `ملاحظاتي`).
- Previous / next lecture buttons in **course order** (courseNumber ±1), crossing topic boundaries.

### 7.5 Visitor notes (all pages, Viewer)
- A "ملاحظاتي الخاصة" textarea at the bottom, saved to localStorage keyed by map+page id. Wrapped in try/catch; if storage is unavailable show "لا يمكن حفظ الملاحظات في هذا المتصفح". Never sent anywhere.
- In Editor mode this box is hidden (the author's notes are in the file).

### 7.6 Visitor progress (v1.3, owner's request)
- Saved like the notes: localStorage `cmm:progress:<map>` = `{ last, done[] }`, behind try/catch; anything not a lecture of the map is dropped on load. Never sent anywhere. Logic in `src/progress/progress.ts` (pure, tested).
- **Last lecture.** Opening a lecture page records it. The welcome button above the cloud becomes «تابع من المجلس ٠٥٧ · <short title>»: the last lecture while it is unfinished, else the first unfinished one after it in course order (wrapping to the start). «من البداية» beside it opens L001. With nothing opened or marked, or everything finished, the button stays «ابدأ من المجلس الأول».
- **Finished.** «أنهيت هذا المجلس» under the lecture's video or files toggles it. The embedded player is asked for its state (`enablejsapi=1`, postMessage); when it ends, or passes 97% of its length, the lecture is marked once.
- **Earlier lectures.** Whenever a lecture is finished with unfinished lectures before it, the page asks «هل أنهيت المجالس التي قبله أيضًا؟» with the count; «نعم، علِّمها كلها» marks every lecture up to it, «لا» leaves them (owner: asked every time, not only once).
- **Shown.** A gold tick on a finished lecture's circle, in the index and in a topic page's list; a gold ring around a topic or subtopic circle that fills clockwise with its share of finished lectures (thicker when zoomed out so it stays 2px on screen); a section's count «٣١ من ١٠٠ مجلسًا» («✓ ٣ مجالس» when complete); the index's counts «٣١/١٠٠».
- **«العرض» → «تقدّمي».** The total finished, «علِّم المجالس كلها منتهية» and «مسح تقدّمي», each needing a second press within 4 s.
- Hidden in the Editor's «تحرير» mode, like the notes. Numbers in `design/tokens.json` → `progress`.

---

## 8. Editor data flow

- Dev server (Next.js or Vite + a tiny Node API, Claude Code's choice) reads `content/` at startup and on change, and exposes write endpoints used only in Editor mode:
  `PUT /api/page/:map/:id` (frontmatter + body), `POST /api/page` (create), `DELETE /api/page/:id` (confirm in UI), `PUT /api/map/:map` (map.json), `POST /api/pdf/:map/:id` (multipart; writes `pdfs/<id>.<kind>.pdf`), `POST /api/publish` (git).
- Write endpoints must refuse when `NODE_ENV=production` (they do not exist on Vercel).
- The public site is a **static build** of `content/` (no server writes). Build fails loudly if any page has a missing parent, duplicate id, or a lecture without `courseNumber`.
- Saves preserve unknown frontmatter keys and the body verbatim except the edited section.

---

## 9. PDF handling

- Files live in `content/maps/<map>/pdfs/<pageId>.notes.pdf` / `.slides.pdf`.
- **Bulk import** ("استيراد" in the top bar): pick many PDFs; a dialog lets the user choose the target topic and whether the files are notes or slides; the app matches files to lectures by the number in the filename (`057`, `ونفس 29`, `29`) and shows the proposed mapping for confirmation before writing.
- **Inbox**: `content/inbox/` is a drop folder for the planner (Claude in chat) to organize. The app ignores it. `content/inbox/README.md` explains naming.
- Size: GitHub refuses files > 100 MB and slows past ~1 GB per repo. The app must read PDF paths through one function (`pdfUrl(map, id, kind)`) so storage can later move to Vercel Blob without touching pages. Add a build warning when `pdfs/` exceeds 800 MB.

---

## 10. Visual style (from makany.co; values in `design/tokens.json`)

- Chalkboard background (radial gradient center→edge), no grid. Optional watermark image if provided later (`design/watermark.*`), bottom-right, 8% opacity.
- Font Tajawal everywhere. Text `#F3F4F5`, muted `#B9BEC4`, chalk `#E9E5DA`.
- Gold `#C6A676` for titles, the app name, band labels, primary buttons. Blue-grey `#80A7B6` for links, YouTube chips, the "في علم النفس الغربي" box.
- Buttons are transparent pills, 2px dotted `#E9EBEC`, radius 57, bold. Primary = solid gold with dark text.
- Cards: `rgba(27,31,35,0.86–0.9)`, radius 40, 1px white ring at 10%, shadow `0 20px 60px rgba(0,0,0,.9)`.
- Section colors: المدخل `#A89DD8`, إقرأ `#5FA6BC`, ونفس `#5BBBA9`, لتعارفوا `#D9B55C` (desaturated to sit on the board). All in `map.json`, editable.
- Focus states visible (2px gold outline). Touch targets ≥ 40px. Contrast ≥ 4.5:1 for body text.

---

## 11. Build phases

**Phase 1 — Map + pages (read-only core)**
1. Project scaffold, tokens loaded into CSS variables, Tajawal, RTL, dark board.
2. Content loader: parse `content/maps/*`, build the tree, validate.
3. Helix layout (§6, port `design/reference/helix-layout.js`) + rendering of strands, rungs, cloud, ground figures, section labels, topics, subtopics, labels. Vertical scroll, pan, zoom, fit.
4. Contents sidebar with numbering, expand/collapse, pan-to.
5. Page card over blurred map for root/section/topic/subtopic pages (Markdown render, lectures list, tags row read-only).
6. Lecture page with embedded video, prev/next in course order.
7. Lecture folding (badge click, zoom threshold).
8. Search.
Done when: Fiqh al-Nafs renders like screen 11 (map) and 9 (page), all 227 pages open, nothing editable yet.

**Phase 2 — Tags, connections, PDFs, visitor notes**
1. Connection derivation, chooser, lines + diamond chips, highlight mode, overcrowding rule.
2. Connection pages.
3. PDF pages (notes/slides/both), native viewer, download.
4. Visitor notes (localStorage).
5. Section chips and the "العرض" menu.
Done when: screens 10 and 5 work on the real content.

**Phase 3 — Editor + publish + deploy**
1. Editor mode: body editing with autosave, tags add/remove with suggestions, rename, add topic/subtopic, delete with confirm, move-under, right-click menu, node drag with overrides, "إعادة الترتيب التلقائي".
2. PDF attach/replace per page; bulk import with filename matching.
3. Map switcher: new map / rename.
4. Publish button (git), unpublished-changes dot, toast.
5. Production build (static), Vercel config, README with the 5-step workflow for the owner.
Done when: the owner can run `npm run dev`, edit, attach PDFs, press نشر, and see it live.

**Phase 8 — Third map and the `garden` layout, see §16**
1. Content folder `content/maps/alif-ba-tarbiya/` from the owner's 12-topic table.
2. `src/layout/garden.ts` + tests; tokens blocks `garden` and `color.topics.garden`.
3. `MapCanvas` draws `garden` maps with the helix's node/branch/hover code; the garden scene and its draw-in.
4. Switcher, index, deep links, phone view; smoke test; report.
Done when: §16.4 holds.

**Phase 7 — Second map and the `line` layout, see §15**
1. Schema: `core`, `badge`, `aside`, topic `color` honoured by `line`.
2. `src/layout/line.ts` + tests; tokens block `line`.
3. `MapCanvas` draws `line` maps with the helix's node/chain/hover code; growth, deep links, prev/next across topics.
4. House and figures; map switcher; smoke test for the second map; report.
Done when: §15's "done when" holds.

**Phase 6 — Installable app (PWA), see §14**
1. Manifest, icons, Apple meta, safe areas.
2. Self-hosted fonts.
3. Service worker: precached shell, network-first pages, PDF cache, update toast, offline banner.
4. Install affordance (Chrome prompt, iOS instruction).
Done when: Chrome reports the site installable, and the map and the pages open with the network off.

Each phase ends with a short written report: what was built, what deviates from this spec and why, and screenshots of screens 8/9/10 equivalents.

---

## 12. Open design decisions (tweakable later, do not block)

- Exact section colors and the watermark.
- Helix amplitude, section height and strand thickness (tokens), and whether the strands should get a hand-drawn jitter.
- Label wrapping width for very long Arabic titles.
- Whether to show the course number (`#051`) on the map lecture circles instead of the series number.
- PDF viewer: native vs PDF.js.

---

## 13. Out of scope (v1)

Accounts/logins, comments, progress shared across devices (progress in one browser is §7.6), mobile layout, light theme, textbook/scroll view, exporting a PDF book, multiple editors, content in English.

---

## 14. Installable app (v1.4, owner's request)

The public site installs as an app, **محاضرات فقه النفس** (short name **فقه النفس**), with the helix as its icon (`design/icon/icon.svg` → `public/icons/*.png` by `npm run icons`). Theme and background colour `color.board.edge`. Nothing here runs under `next dev`.

- **Manifest** `app/manifest.ts` → `/manifest.webmanifest`: standalone, `start_url` and `scope` `/`, `lang: ar`, `dir: rtl`, icons 192/512 (`any`) and a 512 maskable. `app/layout.tsx` adds the Apple meta (`black-translucent` status bar), the touch icon and `viewport-fit: cover`; the top bar and the bottom controls keep clear of the notch with `env(safe-area-inset-*)`.
- **Fonts** ship with the site (`@fontsource/tajawal` 400/500/700/800, `@fontsource/reem-kufi` 700) so offline reads the same; Google Fonts is no longer loaded.
- **Service worker** `public/sw.js`, registered after `load` from `src/components/pwa/Pwa.tsx` on the public build only. `scripts/build.mjs` writes `out/sw.js` with the precache list (every exported `.html`, `.js`, `.css`, `.woff2`, `.png`, `.svg`, `.webmanifest` in `out/`, not `out/content/**` and nothing over `pwa.precacheMaxBytes`) and a cache version = commit + build minute. Pages: network first, `pwa.navTimeoutMs`, then the precached page, then `/`. Shell files: cache first. PDFs (any host): network first, kept in a `pdfs` cache of `pwa.pdfCacheMax` entries, least recently used out first; never prefetched. YouTube and Google are never intercepted. On activate the old shell caches go.
- **Updates.** A new worker waits; the page shows «يوجد تحديث · إعادة التحميل»; the button posts `SKIP_WAITING` and the page reloads once on `controllerchange`. Never a reload mid-use.
- **Offline.** A one-line banner under the top bar «أنت غير متصل · الخريطة والصفحات تعمل، الفيديو لا» while `navigator.onLine` is false; the lecture page shows «الفيديو يحتاج اتصالًا بالإنترنت» in the player's place with «فتح على يوتيوب» still there. Visitor notes and progress already live in localStorage.
- **Install.** Chrome's `beforeinstallprompt` is kept: «ثبّت التطبيق» in the «؟» help, and once as a toast on visit `pwa.installOfferVisit` (visits counted once per browser session in `cmm:visits`). iOS Safari gets the share-sheet instruction in the help. Nothing shows once installed. In the installed app the «ابدأ» pulse plays on the first run only.
- Tests: the precache list and version (`tests/precache.test.ts`), and `public/sw.js` itself run against a fake worker scope (`tests/sw.test.ts`: LRU of 30, offline fallbacks, pass-through hosts).

---

## 15. Second map: «ألف باء الزواج» and the `line` layout (v1.5, owner's request)

A second map, `content/maps/alif-ba-zawaj/` (80 lectures today, ~110 when the series ends), on the same site, in the map switcher. Its `map.json` has `layout.mode: "line"`. Mockup: `design/reference/line-mockup.png` (the owner's choice; the row view `design/reference/line-row.png` shows the same data flat, for reference only).

### 15.1 Content (already written; three new frontmatter keys)
- One section `Z` holding eight topics `Z1`–`Z8` in `order`; subtopics `Z2a`…; lectures `L001`–`L077` plus `L012b` (the plan video) and `L029b`/`L029c` (the two «طلع الزين» sessions). `Z8` has no lectures yet.
- `core: true` (lecture) — one of the twelve «أقل القليل». Draw the lecture gold (`color.gold`), and a topic whose lectures are all core gold too (`Z1`, `Z2`). Add it to the schema and to the node type; default false.
- `badge: "١٢-١٣"` (lecture, optional) — text for the circle instead of the number. The three irregular lectures use it; everything else keeps `seriesNumber`/`courseNumber` as today.
- `aside: true` (lecture, optional) — a session that belongs to the sequence but is not one of the numbered مجالس: dashed ring, 75% opacity, and its title is shown as today. Nothing else changes (prev/next still pass through it in `courseNumber` order; `courseNumber` may be fractional: 12.5, 29.1, 29.2).
- `color` on a topic page is honoured by the line layout (the helix keeps the section colour). The eight topics use the "journey" palette, cool to warm along the road, set in the content: Z1 `#D9B55C`, Z2 `#D9B55C` (gold — core), Z3 `#A89DD8`, Z4 `#6FA8C9`, Z5 `#5BBBA9`, Z6 `#7FBF8E`, Z7 `#CDB170`, Z8 `#C6A676`. Add the two new values (`#6FA8C9`, `#7FBF8E`, `#CDB170`) to `design/tokens.json` → `color.topics` so nothing is hardcoded; the subtopic ring, lecture fill, arrows and count text under a topic all take the topic's colour, as in the mockup.
- Smoke test for this map: 111 pages, 1 section, 8 topics, 21 subtopics, 80 lectures, 0 connections, 12 core lectures.

### 15.2 Layout `line` (pure module `src/layout/line.ts`, tests like the helix's) — v1.5.1, corrected after the owner saw the first build

**Nothing on this map ever moves or leaves the screen.** The topics are fixed on the road; expanding one hangs its outline straight down under it, the way a helix branch column hangs. No growth, no sliding, no chain running sideways over the next topic. Mockup: `design/reference/line-mockup.png`.

Same components, same look as the helix: the same node, label, halo, chain-arrow, hover and fold code and CSS classes `MapCanvas` already uses (`.topic-name`, `.lecture-title`, the `paint-order` halo from tokens, the chalk filter). **Tajawal everywhere on this map**: topic names are the helix's topic labels (Tajawal 700, the same halo), not section lettering — Reem Kufi is not used on this map at all. If something on this map needs a style the helix doesn't have, it is a token, not a new CSS rule.

1. **The road.** One chalk road, right to left, at `y = lineY` (250): two edges `roadWidth` (58) apart, drawn as chalk lines with a slight wobble (the mockup's edges: points every ~40 units, ±3 units, through the chalk displacement filter) and a dashed centre line (`14 12`, 50% opacity). It runs from the right edge to `trailStart` (60 units past the last topic), where the two edges narrow into a dotted trail that ends at the **house** (`design/reference/line-house.svg`, ~110 units wide, no caption) with two stick figures beside it. Reference for the road's feel: `design/reference/road-mockup.png` (the earlier road drawing, stones and all — only the road itself is wanted from it).
2. **Topics** sit on the road's centre line, right to left: the first at `x = mapWidth − margin` (margin 120), then every `topicSpacing` (176). Circle `node.topicDiameter`, filled with the topic's `color`; the count inside (Eastern Arabic); the name above the road (two lines at ~16 characters, Tajawal 700 with the halo); the count in words under the road («١١ مجلسًا» / «٩ مجالس»). A topic with no lectures (Z8) is the Editor's empty style (dashed ring, «—») with «قريبًا» under it. No «ابدأ» pill.
3. **Expanding a topic** (hover = preview, tap/click = unfold, the helix's `preview`/`unfolded` semantics; one topic unfolded at a time, Esc or a tap elsewhere closes it). Its children hang **vertically under the topic, on the topic's own x**: first at `y = lineY + columnFirst` (96), then every `subStep` (54), thin arrows between consecutive items as in §6 step 5. A subtopic is a `node.subtopicDiameter` circle with its lecture count inside and its name to the **left** of the circle (Tajawal 700 15px, halo). A lecture that is a direct child of the topic (L012b, L043) sits in the column as a lecture circle with its title to the left. The neighbouring topics do not move; the column may run below the screen, which is just vertical pan as on the helix.
4. **Lectures of a subtopic** in the column unfold **in place, as a list under their subtopic** (an accordion inside the column): hover = preview, tap/click = unfold, folded by default except that a deep link or التالي/السابق unfolds the one it lands in. Lecture circles `node.lectureDiameter` at every `lectureStep` (40), number badge (or `badge`), title to the left (`lecture-title`, up to `node.columnLabelWidth`, two lines). The items after it shift down by the list's height (200 ms, the helix's growth animation). `core` lectures are gold, `aside` lectures dashed and 75%.
5. **Deep link / search / prev-next.** Opening a lecture unfolds its topic, then its subtopic's list, then centres on it; crossing a topic boundary with التالي closes the old topic's column and opens the next.
6. **Overrides** (`layout.overrides`) and the Editor's drag move topics along the road only (x); «موضوع جديد» appends a topic at the left end, before the trail.
7. First view: the whole road fitted to the width, the road in the upper third so a column has room; remember pan/zoom per map as today. On phones the road is wider than the screen; the first view fits the first four topics and the rest pans.
8. Numbers above are the defaults for `design/tokens.json` → `line` (`lineY`, `roadWidth`, `margin`, `topicSpacing`, `columnFirst`, `subStep`, `lectureStep`, `trailStart`); no magic numbers in components.

### 15.3 Elsewhere
- Map switcher lists both maps with counts; the public site's `/` stays فقه النفس; the second map is `/maps/alif-ba-zawaj` as today's routing already provides.
- The Friday sync (`scripts/sync-playlist.mjs`) stays on فقه النفس for now. A later task will teach it the second playlist (`map.json.playlist` is already set).
- The PWA icon, name and manifest are unchanged.
- Strings («قريبًا», «مجلسًا») in `src/i18n/ar.ts`.

Done when: both maps render, the second like the mockup, the helix is pixel-unchanged (its layout tests pass untouched), `npm test` and `npm run build` are green, and `reports/phase-7.md` has screenshots of the line collapsed, one topic unfolded with a subtopic's lectures hanging, and a lecture page of the second map.

---

## 16. Third map: «ألف باء التربية» and the `garden` layout (v1.6, owner's request)

From: the owner (via the planner). Branch `phase-8-garden`, pull request, owner merges. Read this whole sheet first; the mockup `design/reference/garden-mockup.jpg` (close-ups: `garden-mockup-top.jpg`, `garden-mockup-garden.jpg`) is the target; the garden drawing is `design/reference/garden-scene.svg`. One mockup-only glitch: the label containing «ADHD» is drawn in the wrong order there; the site's labels are fine. The helix and the road must come out pixel-unchanged.

### 16.0 The idea in one paragraph
A third map, read top to bottom like the helix. The course's **12 topics are areas** («أحواض», garden beds): framed bands stacked down the board, each with its name in the section lettering, like إقرأ / ونفس / لتعارفوا on the helix but smaller. One chalk **garden path** winds down through all of them. Each **subtopic is a node on the path**; its lectures unfold beside it, the helix way. The path ends in a **garden**: a tree with a swing and a child on it, and the father and mother standing by.

### 16.1 Content — `content/maps/alif-ba-tarbiya/`
The owner authorises creating this folder (CLAUDE.md's "never edit content/" does not apply to creating this map; do not touch the other two maps).

- Source of truth: the 12-topic table you already produced for the owner (132 lectures: `T001`–`T108` from the ألف باء التربية playlist, `K00`–`K23` from «كيف أفهم؟ كيف أعقل؟»), with its lecture → subtopic assignment. Use it exactly as it is: same 12 topics, same order, المشكلات التربوية kept as **one** area holding T047–T062 and T080–T085 (owner's decision). If you no longer have the full assignment, stop and ask; do not rebuild it from titles.
- Model, using the existing page types so the index, search, pages and prev/next work unchanged:
  - `root` page; `map.json` with `layout.mode: "garden"`, the two playlist URLs, 12 `sections`.
  - each **topic = a `section` page** (ids `A01`–`A12`, `order` 1–12, `color` from the palette below, a short «نظرة عامة»);
  - each **subtopic = a `topic` page** under its section (ids `A02a`, `A02b`…), in taught order;
  - each **lecture = a `lecture` page** under its subtopic, id as in the table (`T005`, `K03`), `courseNumber` = its position 1–132 in taught order, `video`, title from the playlist after the series prefix, `badge` for the lecturer's own number where it differs (e.g. T005 is «ألف باء التربية 04», so `badge: "٠٤"`), `aside: true` for the videos that are not numbered مجالس (التربية القرآنية، المحاضن التربوية، the four حوار مع جيل الألفية, T092 «الموهِنات», نصائح رمضان).
- A subtopic with **one** lecture: keep the subtopic page out; the lecture's parent is the section itself and it sits on the path as a lecture node (allow a lecture as a direct child of a section in this layout and in the schema).
- A topic with **no subtopics** (البيت والمُدخَلات): one `topic` page with the same title; drawn as one node (the helix's same-named sole subtopic rule).
- Smoke test `tests/tarbiya.test.ts`: 132 lectures, 12 sections, the subtopic count and page count you generate (state them in the report), 0 connections, every lecture reachable by التالي from T001 to K23 in `courseNumber` order.
- Palette, `design/tokens.json` → `color.topics.garden`: **one colour walk down the path** (owner's request: the colours transition from one area to the next, go well together, and each area is still clearly different from the one above and below). The hue moves steadily round the wheel, violet → blue → sky → teal → mint → green → yellow → amber → orange → coral → rose → orchid, and the lightness alternates a little between neighbours so adjacent areas never blur together. Use these values as they are, in order:
  `#C3A5F9 #7C9AEF #76CCFE #39BCC3 #73E0B4 #89C470 #E2D86D #E3AD4B #E8894A #FF9F95 #E07394 #EBA1E0`

### 16.2 Layout `garden` — pure module `src/layout/garden.ts`, tests like `line.test.ts`
Output in the helix's layout types (add optional fields as `line.ts` did for `road`), so `MapCanvas` draws it with the same node, label, halo, branch, hover, fold and draw-in code. All numbers from a new tokens block `garden`; defaults in brackets.

1. **Areas.** Full-width bands (side margin [40]), stacked top to bottom. Each: rounded frame [radius 26], dotted chalk border in the area's colour, a 9% tint of it inside; the area's name top-right in the section lettering (`font.display`, [23px], white with the glow, i.e. the helix's section name at a smaller size); top-left «٢ · ٩ مجالس» (order and lecture count, Tajawal 700 13px in the area's colour). Header strip [42] high, then its nodes. Gap between areas [12]. **Keep it compact** (owner's request): the whole map, collapsed, is about 3.6 screens tall at 1100 wide, not more.
2. **The path.** One garden path from above the first area to the garden: two chalk edges [24] apart with a faint dashed centre line, through the chalk filter. It swings side to side: node *i* (counted over the whole map) sits at `centreX ± amplitude` [125], alternating sides, one node every `step` [60] down; consecutive nodes are joined by an S-curve with vertical tangents at the nodes (as in the mockup). The path passes through the area frames.
3. **Nodes, coloured like the helix's topics** (owner's request): a subtopic is a circle **filled with the area's colour** ([36] across), the lecture count inside in the dark board colour (Tajawal 800), name on the outer side (Tajawal 700 16px, the helix's label and halo). Not a dark circle with a coloured ring. A direct lecture is a smaller filled circle ([24]) in the same colour with a dark dot, title on the outer side. Unfolded lecture circles are filled with the area's colour at 80% with dark numbers.
4. **Unfolding** (hover = preview, click/tap = keep open; first click opens, second click on a subtopic opens its page; a lecture opens at once; Esc or a click on the board closes; **one subtopic open at a time**). The lectures hang **down, on the outer side under the subtopic's name**: first at `+40`, then every `lectureStep` [34], circle `node.lectureDiameter` at `x = node ± 48`, title outward. Everything below shifts **down** by the list's height with the helix's growth animation; nothing ever moves sideways or leaves the width. `core`/`aside`/`badge` drawn as on the road.
5. **The garden** (after the last area, [350] high), drawn in chalk as at the bottom of the mockup: the path curves out to one side and meets the ground at a gate post in a picket fence. A tree with a flared trunk, bark strokes, a scalloped canopy with leaf arcs and a few fruit in the warm palette colours, and one long branch ending in a leafy twig; a swing hanging from the branch, caught mid-swing, with a child stick figure seated on it and two motion strokes behind; the father standing by the swing with an arm out toward it and the mother beside him, the same stick figure about 18% smaller, waving; grass tufts along the ground line, flowers whose heads use the palette colours, a ball, three birds and a butterfly. No caption. The shapes are in `design/reference/garden-scene.svg`; regroup them one group per object so the draw-in can order them, and reuse `.ground__figure` for the people.
6. **First view and phone.** Fit the map's width; start at the top with the title, the helix's welcome and the start buttons («ابدأ من المجلس الأول» / «تابع من المجلس …»). On a phone: `amplitude` shrinks so both label columns fit ([80] under 500px wide), labels wrap to two lines, lecture titles to `node.columnLabelWidth`. Vertical pan only matters; the wheel scrolls the board, as on every map (§5.3, 2026-11-25).
7. **Deep links, search, التالي/السابق.** Open the lecture's subtopic, then centre on it; crossing into another subtopic closes the old list and opens the next.
8. **Draw-in** (when the map is opened or switched to, as on the road): the path draws from the top down, each area's frame and name fade in as the path reaches it, nodes fade in on the path, then the ground, the tree, the swing and child, the father, the mother.

### 16.3 Same website
- Tajawal for everything except the area names, which use the section lettering exactly as the helix's section names do. No new CSS rules where a helix class exists; new sizes and strokes are tokens.
- Map switcher lists three maps with counts; `/` stays فقه النفس; this map at `/maps/alif-ba-tarbiya`; its tab is named after it.
- Index (الفهرس): the 12 areas numbered in their colours, subtopics and lectures under them.
- Editor: areas, subtopics and lectures editable as on the other maps; «موضوع جديد» inside an area appends a node at its end. Dragging is off on this layout.
- PWA precache picks up the new map. The Friday sync is not part of this phase.
- Strings in `src/i18n/ar.ts`.

### 16.4 Done when
`npm test` and `npm run build` green; `tests/helix.test.ts` and `tests/line.test.ts` untouched and passing; the three maps render. `reports/phase-8.md` with: the page/subtopic counts; anything in the table you could not place; screenshots of the top of the map, one subtopic unfolded, the garden, a phone view, and a lecture page. Then stop.
