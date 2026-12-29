# Owner's guide — running, editing and publishing

This page is for the site's owner, who is not a developer: how to run the Editor on the laptop, edit, publish, and set up the services the site uses. Developers should start at the [README](../README.md) and [ARCHITECTURE](ARCHITECTURE.md).

Paths such as `content/` and commands such as `npm run dev` are relative to the repository's top folder.

## How to run it on your laptop
1. Install [Node.js](https://nodejs.org) (LTS) once.
2. In a terminal, inside this folder: `npm install` (first time only), then `npm run dev`.
3. Open http://localhost:3000 in your browser. Press `Ctrl+C` in the terminal to stop.

A visit opens on the whole helix, from the welcome line down to the ground; that is also as far out as the map zooms on that screen, and the ملاءمة button returns to it. On the first load of a visit the chalk draws itself in (a click skips it); a reload in the same visit keeps where you were. Click a circle to open its page: the card grows out of the circle; a lecture page shows its video, التفريغ and شرائح as tabs, each using the whole card, and the PDFs have a full-screen button. Hover over a topic and its branch hangs in a column out to the side, past the topic names, so it never covers another topic: its subtopics one under the other, and under a hovered subtopic its lectures (the rest of the map dims while you look). A subtopic that only repeats its topic's name is skipped everywhere, so its lectures hang straight from the topic, in the index too. Right-click a circle and choose فتح الفرع to keep a branch open, which makes the section grow to fit. The mouse wheel zooms in and out around the pointer, dragging the board moves it (a sideways trackpad swipe or Shift with the wheel moves it too). Map text never gets smaller than 11 pixels on screen: zoomed far out, the names grow and the numbers inside the circles hide. Zoomed in past 160% every lecture shows. The «الأقسام» button at the top of the map jumps to a section. The «؟» button beside the zoom controls opens the help, which opens by itself once per browser on a computer (never on a phone, where it would cover the map). Keys: Esc closes a page or menu, / goes to the search, and on a lecture page ← is the next lecture and → the previous. The line above the cloud, with its «ابدأ من المجلس الأول» button, comes from `subtitle` in `map.json`. The index on the right only expands and opens pages; it never moves the map. A page's link is the address with `#` and its id (for example `/#N5`, or `/#conn-N5e-T1b2` for a connection page).

**On a phone or tablet.** There is no hover with a finger, so a tap does its job: the first tap on a topic shows its subtopics and brings the map close enough to read them, clear of the topics around it, the first tap on a subtopic shows its lectures, and a second tap on the same circle opens its page (a lecture opens at once). Tapping empty board closes what is open. One finger drags the board, two fingers zoom. The index on the right becomes a drawer that starts closed and closes when a page opens, and the page card fills the screen. The Editor itself is meant for the laptop.

**Connections and tags.** The `الاتصالات` button in the top bar chooses which tags draw their arcs on the map. Each connection is a line in its tag's colour (the order of the tags in `tags.md` picks the colour). A line is all curves, with no straight part: it leaves its topic beside the names, rises gently off its row, sweeps outward and round as half a circle, and comes back in at the other topic the same way (so on each side the curves are nested by length like a rainbow: the longer the connection, the further out its curve; only where two curves would lie on top of one another is one pushed a little further out, slightly off its half circle). The curves begin just past the topic names. They never move when you point at a topic; a topic's own lines pass over its name, so its branch opens clear of them (a line of another topic that happens to pass where the branch opens stays put, faded, behind the names). Two topics that are neighbours across the helix are joined by a short arch between them instead: up from the upper one, over, and down into the lower. Two topics that follow each other on the same strand are joined by a small curve from one circle straight to the next. Lines keep off the topic names; where it can, a line comes out on the side of the helix that has no name on that row. Point at a line and it brightens, the others fade, and a note says which tag it is and which two pages it joins; click it to open the connection's page. Hovering a topic or opening its page shows that topic's lines clearly, each with its diamond, which opens the same page. Click a `#tag` chip on any page to highlight every page with that tag (Esc clears). The `العرض` menu hides whole sections. Your choices are remembered in your browser.

**PDFs.** Add them in the Editor (below). They are stored in a Cloudflare R2 bucket, not in this repository, because together they are several GB; the lecture's page records each file's address in its `pdfs:` lines, and the lecture page shows them with a `التفريغ | شرائح | معًا` switch. Without the R2 settings in `.env.local` the Editor falls back to the old place, `content/maps/fiqh-nafs/pdfs/`, which is only meant for small tests.

**Private notes.** Every page ends with `ملاحظاتي الخاصة`, saved only in your own browser.

**Your place in the course.** The site remembers, in the visitor's own browser, the last lecture they opened; nothing is pressed and nothing is sent anywhere. Coming back, the button above the cloud reads «تابع من المجلس …» with that lecture's title (or the next one, once it is finished), and «من البداية» beside it still opens the first lecture. Under a lecture's video, once that lecture is copied to our cloud, a «يوتيوب / MP4» switch chooses where it plays (YouTube first; if one fails, the other takes over by itself) and «تنزيل الفيديو» saves the whole lecture as an MP4. Under a lecture's video, «أنهيت هذا المجلس» marks it finished; it also ticks itself when the video plays to its end on the site. Whenever someone finishes a lecture with unfinished ones before it (they started in the middle, or skipped some), the page asks whether to tick those too, with «نعم» and «لا». Finished lectures get a gold tick on the map, in the index and on topic pages; a topic's circle gets a gold ring that fills as its lectures are finished; a section's count reads «٣١ من ١٠٠ مجلسًا». The «العرض» menu shows the total and has «علِّم المجالس كلها منتهية» and «مسح تقدّمي» (each asks for a second press). All of this belongs to the visitor, so it shows in «عرض» and on the public site, not while you edit in «تحرير». It stays in one browser: on another phone or laptop the visitor starts fresh.

`npm test` runs the checks; `npm run build` makes the public, read-only site in `out/`.

## The second map: «ألف باء الزواج» (Phase 7)
It lives in `content/maps/alif-ba-zawaj/` and opens from the map switcher at the top, or at `/maps/alif-ba-zawaj/`; `/` stays فقه النفس. Instead of the helix it is a chalk road read from right to left, ending at a small house (`layout.mode: "line"` in its `map.json`). The topics never move. Hover a topic and its subtopics hang straight down under it; hover a subtopic and its lectures open as a list under it, pushing the items below it down. Click a topic or subtopic to keep it open, click it again to open its page; Esc or a click on the empty board closes it. Each topic's colour is the `color:` line on its page. The gold circles are the twelve «أقل القليل» lectures (`core: true` on a lecture's page); a dashed circle is a session that is not one of the numbered مجالس (`aside: true`); `badge:` puts a short text such as «١٢-١٣» in a circle instead of its number. Every lecture page has its video and its references. The Friday update still only adds فقه النفس lectures.


## The third map: «ألف باء التربية» (Phase 8)
It lives in `content/maps/alif-ba-tarbiya/` and opens from the map switcher, or at `/maps/alif-ba-tarbiya/`. It is read from top to bottom: twelve areas (garden beds), each a framed band in its own colour, and one chalk path winding down through all of them to a garden with a tree, a swing and the family (`layout.mode: "garden"`). Each area is a `section` page (`A01`–`A12`), each branch on the path is a `topic` page under it (`A02a`, `A02b`…), and a lecture that is a branch by itself stands on the path as a small dot, named by its `pathTitle:` line. Hover a branch and its lectures hang beside it; click to keep them open, click again for its page; Esc or a click on the empty board closes it. Only one branch is open at a time. The «كيف أفهم؟ كيف أعقل؟» lectures (`K00`–`K23`) are the last area; their names start with that series name (`labelPrefix:`). Every lecture page has its video and its references.
## The Editor: how you edit (Phase 3)
Everything happens on your laptop, in the same app:

1. `npm run dev` → open http://localhost:3000. The top bar shows **تحرير | عرض**; stay in تحرير.
2. Edit:
   - **Text**: open a page, press **تحرير**, write Markdown on the right and watch the preview on the left. It saves itself every two seconds and when you leave the box. **إنهاء التحرير** closes it.
   - **Tags**: on a page, **+ وسم** adds one (existing tags are suggested; Enter creates a new one); the × on a chip removes it. Shared tags become connections on the map by themselves.
   - **Topics and lectures**: **+ → موضوع جديد** in the top bar, or right-click a circle for إعادة تسمية · إضافة موضوع فرعي · إضافة مجلس · إضافة وسم · نقل تحت · حذف. Right-click a section's name for its colour and name.
   - **Moving things**: drag a circle to place it where you like (saved as a layout override); drop it on another circle to move it under that one (you confirm first). **إعادة الترتيب التلقائي** in the العرض menu removes every manual position.
   - **PDFs**: open a lecture and drop the notes or the slides into the boxes (or **اختر ملفًا**). **+ → استيراد** in the top bar takes many PDFs at once: pick the topic, choose notes or slides, check the proposed file → lecture matches (by `057`, `ونفس 29`, the page id, or the number), then upload.
   - **Another map**: the map switcher has **خريطة جديدة…** and **إعادة تسمية**.
3. Press **نشر**. It commits `content/`, `design/` and the glossary's file (`public/glossary.json`) and pushes to GitHub; Vercel rebuilds the public site in a minute or two. An orange dot on نشر means there are changes visitors have not seen yet. If the push fails (no network, a conflict), the error is shown as is: open a terminal in this folder and run `git push` to see more.
   - **«تحميل الكل»**: each course's own page (press the course's name at the top of the side list) has a **تحميل الكل** block with two buttons, **كل التفريغات** and **كل الشرائح**. Each is one ZIP file holding every PDF of that kind, named by lecture number and title. You never build these yourself: when you press نشر after adding, replacing or removing a PDF (or renaming a lecture that has one), the ZIP for that course is rebuilt and uploaded first, and the toast adds «حُدّثت ملفات تحميل الكل». That publish takes longer than usual (about a minute on a good connection, more on a slow one) because the whole ZIP is uploaded again; keep the page open until the toast appears. If the rebuild fails (no network, say) the publish still goes through, the toast says why, the old ZIP stays, and the next نشر tries again.
4. **عرض** in the top bar shows the site as visitors see it; **العودة للتحرير** brings the tools back.
5. To let the planner reorganize content: publish first, then tell Claude in chat what you want; it opens a pull request you review and merge, then `git pull` on your laptop.

The Editor only exists on your laptop (`npm run dev`). The public site is a static copy: nothing on it can be edited, and the write endpoints are not even built into it.

## مسرد المصطلحات: fixing a definition

The glossary opens from **المصطلحات** in the top bar (or from any page). In the Editor (mode **تحرير**) it has a fourth tab, **تحرير**:

1. The tab lists every term. Type in the search box to find one, or press **الباقي** to see only the terms you have not gone through yet.
2. Press a term. A form opens with its name, other names, definition, «الفرق عن الاستعمال الشائع», and each شاهد with its explanation. You can add, remove and reorder the شواهد.
3. Press **حفظ** (or ⌘S). The glossary shows the new text at once. If the term needs no change, tick **راجعتُه، لا يحتاج تعديلًا** so it leaves the «الباقي» list. **التالي** moves to the next term.
4. Press **نشر** when you want visitors to see it.

What you type and have not saved is kept as a draft in this browser, marked «مسودة غير محفوظة» in the list, so closing the panel loses nothing. A term you saved is marked «عُدّل», and its text is yours: when the glossary is rebuilt from the glossary project, an edited term keeps your wording.

**Sorting the terms (which stay, which go).** At the top of each term's form, **يبقى في المسرد أم يُحذف؟** has three buttons, **يبقى**, **يُحذف** and **لست متأكدًا** (press the lit one again to clear it), and a box **ملاحظة لـ Claude** for anything else: merge it with another term, the definition is off, a شاهد is out of place. Both save themselves, into `reports/glossary-review.json`, which is never part of the site and is not sent by **نشر**. Nothing is removed from the glossary until you ask Claude to act on that file. In the list, **لم يُقرَّر** shows the terms not sorted yet (and **التالي** then walks through them one by one), **للحذف**, **غير متأكد** and **عليها ملاحظة** show the others, and each row carries its mark.

**The شواهد are not on the public site (your decision, 2026-12-03).** Visitors see each term's definition, «الفرق عن الاستعمال الشائع», other names, linked terms and topics, but no شواهد. Nothing is deleted: in the Editor on your laptop you still see and edit them, and they stay in the glossary's file. (This public copy is the exception: its `public/glossary.json` is the visitors' version, without the شواهد, which are kept only in the private repository.) When the site is built for visitors, the شواهد are left out of the copy that is published. To publish them later, tell Claude; it is one switch (`PUBLISH_EXAMPLES` in `scripts/glossary-public.mjs`).

**A term can be held back from the public site.** It stays in the glossary's file and in the Editor on your laptop, where you can keep fixing it, but visitors do not get it: not in the list, not in search, not as a linked term. Held back now: none («الإعاقة الروحية» was held back on 2026-12-03 and put back on 2026-12-04). To hold back another term, or to put one back, tell Claude; it is one list (`HELD_BACK` in `scripts/glossary-public.mjs`).

## Deploying to Vercel (once)
1. Create a free account at https://vercel.com and import this GitHub repository (**Add New → Project → Import**). The defaults are right: `vercel.json` already says the output is the `out/` folder and that there is no framework preset (the site is a static export; the Next.js preset would look for a server build and fail with "routes-manifest.json couldn't be found").
2. Press **Deploy**. Every push to `main` deploys again by itself.
3. Copy the site address Vercel gives you (something like `https://fiqhnafs.vercel.app`) and put it in a file named `.env.local` in this folder as `CMM_SITE_URL=https://…` (see `.env.example`). The نشر toast then offers **نسخ الرابط** and **عرض كزائر**.
4. Optional: add your own domain in the Vercel project settings.
5. Visitor counts: in the Vercel project open the **Analytics** tab and press **Enable** (the free Web Analytics tier is enough). The site already carries the small script it needs; it counts page views, countries and devices without cookies, and sends nothing while you run it on your laptop. Each lecture a visitor opens also counts as a page, named `/lecture/L057` and so on, so the **Pages** list shows which lectures are opened most (topics are not counted, to stay well inside the free 50,000 a month). Inside a lecture three more things are counted, each once per opening: pressing play on the video (`/lecture/L057/video`), and showing التفريغ (`/lecture/L057/notes`) or الشرائح (`/lecture/L057/slides`). Compare them with the lecture's own number to see how many who opened it went on to watch or read; the **Routes** list gives the totals for all lectures (`/lecture/[id]/video` and so on). A click on **كل التفريغات** or **كل الشرائح** is counted too, as `/download/fiqh-nafs/notes`, `/download/alif-ba-tarbiya/slides` and so on; it says the download was asked for, not that it finished. Each time a visitor opens **المصطلحات** is counted as `/glossary`; what they search for or read inside it is not counted. These counts are included in the Page Views total, so read that total as "things opened", not "pages visited".

**PDF storage (Cloudflare R2, once).** The Editor uploads PDFs to an R2 bucket when these five lines are in `.env.local` on your laptop (see `.env.example`): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`. Replacing a file deletes the old one from the bucket; removing it deletes it too. Vercel does not need these settings: the public site only reads the addresses already written in the pages. Each file must stay under 5 GB (an R2 limit for a single upload); the free R2 tier covers about 10 GB, with no charge for downloads. Only `src/lib/pdfUrl.ts` and `src/content/pdfStore.ts` know where PDFs live.

## التطبيق على الهاتف (the app on a phone)
The public site can be installed like an app, on a phone or a computer, and then it opens from the home screen without the browser's bars. **iPhone and iPad:** open the site in Safari, press the share button (the square with an arrow) and choose «إضافة إلى الشاشة الرئيسية». **Android and Chrome on a computer:** the browser offers to install it; the offer also sits in the «؟» help box, and once as a small message at the bottom on the third visit. The icon is the helix, the name is «محاضرات فقه النفس» («فقه النفس» under the icon).

Once installed, or after one visit in a browser, the map and every page keep working without a connection: the site saves its own files on the device when it is first opened, and keeps the last 30 PDFs the person opened. The videos need a connection; offline, a lecture page says so and still shows «فتح على يوتيوب». A thin line under the top bar says «أنت غير متصل» while there is none.

When you press نشر, the installed app picks the new version up on its next open: it shows «يوجد تحديث · إعادة التحميل» at the bottom, and the reload brings the new version in. Nothing changes under the person's feet while they read.

If the icon ever changes, put the new artwork in `design/icon/icon.svg` and run `npm run icons` once; it writes the PNGs under `public/icons/`, which are committed.

## الاقتراحات (the feedback form)
Visitors can send you a correction, a suggestion, a missing reference or a technical problem: the «اقتراح» button in the top bar, or «اقتراح على هذه الصفحة» at the bottom of every page. «مرجع ناقص» is offered only from a lecture, and a lecture without references shows «ساعد صاحب الموقع بذكر المراجع التي ذُكرت في هذا الدرس» with a «مرجع ناقص» button where its references would be. Each send becomes a row in your Notion database «اقتراحات موقع فقه النفس», with the page it came from and a link back to it. Email is optional (there is no name field, so the Name column stays empty); nothing else about the visitor is collected. Mark **Status** in Notion as you handle each row.

Set it up once:
1. Go to https://www.notion.so/my-integrations → **New integration**. Name it «fiqhnafs feedback», type **Internal**, and under **Capabilities** tick **Insert content** only (untick Read content and Update content). Save, then copy the **Internal Integration Secret**. Keep it to yourself: it is the key to that database.
2. Open the database «اقتراحات موقع فقه النفس» in Notion → **•••** (top right) → **Connections** → add «fiqhnafs feedback». Without this the site is not allowed to add rows.
3. Vercel → the `fiqhnafs` project → **Settings → Environment Variables** → **Add**: name `NOTION_TOKEN`, value the secret, environments **Production** and **Preview** → Save. Then **Deployments** → the latest one → **•••** → **Redeploy**, so the site picks the secret up.
4. Test: open the site, press «اقتراح», write a few words and send. You should see «شكرًا، وصل اقتراحك.» and, a moment later, the row in Notion. Delete the test row if you like.

To try the form on your laptop too, put the same `NOTION_TOKEN=…` line in `.env.local` (it is never committed) and restart `npm run dev`. Without it the form still opens, and sending says «تعذّر الإرسال، حاول لاحقًا.».

If sending fails on the live site: in Vercel open **Logs** and search for `[feedback]`. `not_configured` means step 3 is missing (or there was no redeploy); `object_not_found` or `restricted_resource` means step 2 is missing; `unauthorized` means the secret was mistyped. The logs never contain what the visitor wrote.

## التحديث الأسبوعي (weekly update)
Every Friday at 6:40 am New York time a scheduled Claude session adds the week's new lectures by itself. It pulls `main`, runs `npm run sync-playlist`, runs `npm test`, and then commits and **pushes the new lecture pages straight to `main`** (no pull request), so Vercel publishes them a few minutes later. Each new lecture gets the next number, its video, its section and the title from YouTube, and goes under the topic or subtopic its title names. A title that only repeats the last lecture's title with the next number goes where the last lecture went.

It never guesses. If even one new video cannot be placed with confidence, it adds **none** of them and sends you a «needs owner» message that lists each video, why it stopped, and the possible places:
- `ambiguous`: the title names more than one place (for example فقه الرحمة is both T1b3 and T9).
- `no-match`: the title names no topic on the map, usually the first lecture of something new.
- `out-of-order`: the video's number is not the next one, so a video was inserted or moved in the playlist.
- `bad-title`: the title is not of the form «مجالس فقه النفس 185 | …».

To place a refused lecture yourself, run this in a terminal in this folder with the video id, the title exactly as YouTube shows it, and the id of the topic or subtopic it belongs under, then press **نشر**:

```
npm run add-lecture -- --video <id> --title "<raw title>" --parent <topicId>
```

Do them in playlist order: each one must be the next number. The next Friday run then adds the rest. Running `npm run sync-playlist` on your laptop needs `yt-dlp` (`pip install yt-dlp`); add `-- --dry-run` to see what it would do without writing anything.

## Status
(The report for each phase is kept in the private repository; the weekly sync's is in `reports/auto-sync.md`.)
- [x] Phase 1 — map + pages
- [x] Phase 2 — tags, connections, PDFs, visitor notes
- [x] Phase 3 — editor, publish, deploy
- [x] Phase 4 — helix layout, review 1 fixes
- [x] Auto-sync — weekly playlist update (`../reports/auto-sync.md`)
- [x] Phase 5 — polish: helix rhythm, columns, arcs, motion
- [x] Phase 6 — installable app, offline
- [x] Feedback form → Notion
- [x] Phase 7 — second map «ألف باء الزواج» on a road
- [x] Phase 8 — third map «ألف باء التربية» on a garden path
