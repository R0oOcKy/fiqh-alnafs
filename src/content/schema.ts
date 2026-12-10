import { z } from "zod";

const nullableNumber = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.coerce.number().nullable(),
);
const nullableString = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.string().nullable(),
);

/** Frontmatter of a page file. Unknown keys are kept (Obsidian compatibility). */
export const pageFrontmatterSchema = z
  .looseObject({
    id: z.string().min(1),
    title: z.string().min(1),
    type: z.enum(["root", "section", "topic", "subtopic", "lecture"]),
    parent: nullableString,
    order: z.coerce.number().default(0),
    tags: z.preprocess((v) => (v == null ? [] : v), z.array(z.string()).default([])),
    section: nullableString.optional(),
    color: nullableString.optional(),
    lectures: nullableNumber.optional(),
    courseNumber: nullableNumber.optional(),
    series: nullableString.optional(),
    seriesNumber: nullableNumber.optional(),
    video: nullableString.optional(),
    /** false: a lecture without references does not show the «ساعد صاحب الموقع…» box (owner, in the Editor) */
    askReferences: z.boolean().optional(),
    /** one of the twelve «أقل القليل» lectures: drawn gold on the line layout (SPEC §15.1) */
    core: z.boolean().optional(),
    /** text for a lecture's circle instead of its number, e.g. «١٢-١٣» (SPEC §15.1) */
    badge: nullableString.optional(),
    /** a session in the sequence that is not one of the numbered مجالس: dashed ring (SPEC §15.1) */
    aside: z.boolean().optional(),
    /** the series name in front of a lecture's label instead of the map's title (SPEC §16.1, «كيف أفهم؟ كيف أعقل؟») */
    labelPrefix: nullableString.optional(),
    /** a direct lecture's short name on the garden's path (SPEC §16.1) */
    pathTitle: nullableString.optional(),
    pdfs: z
      .preprocess(
        (v) => (v == null ? null : v),
        z.object({ notes: nullableString.optional(), slides: nullableString.optional() }).nullable(),
      )
      .optional(),
  })
  .superRefine((p, ctx) => {
    if (p.type === "lecture" && (p.courseNumber == null || Number.isNaN(p.courseNumber))) {
      ctx.addIssue({ code: "custom", path: ["courseNumber"], message: "lecture without courseNumber" });
    }
    if (p.type !== "root" && !p.parent) {
      ctx.addIssue({ code: "custom", path: ["parent"], message: "missing parent" });
    }
  });

export type PageFrontmatter = z.infer<typeof pageFrontmatterSchema>;

export const connectionFrontmatterSchema = z.looseObject({
  id: z.string().min(1),
  type: z.literal("connection"),
  tag: z.string().min(1),
  between: z.tuple([z.string(), z.string()]),
});

export type ConnectionFrontmatter = z.infer<typeof connectionFrontmatterSchema>;

export const mapJsonSchema = z.looseObject({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: nullableString.optional(),
  language: z.string().default("ar"),
  direction: z.enum(["rtl", "ltr"]).default("rtl"),
  playlist: nullableString.optional(),
  sections: z.array(
    z.object({ id: z.string(), title: z.string(), color: z.string(), order: z.coerce.number(), shape: z.enum(["helix", "cloud"]).optional() }),
  ),
  settings: z
    .object({
      showConnectionsByDefault: z.boolean().default(false),
      lecturesVisibleAtZoom: z.number().default(1.6),
    })
    .default({ showConnectionsByDefault: false, lecturesVisibleAtZoom: 1.6 }),
  layout: z
    .object({
      mode: z.string().default("helix"),
      overrides: z.record(z.string(), z.object({ x: z.number(), y: z.number() })).default({}),
    })
    .default({ mode: "helix", overrides: {} }),
});

export type MapJson = z.infer<typeof mapJsonSchema>;

const downloadAllSchema = z.object({ url: z.string().regex(/^https:\/\//), bytes: z.number().int().positive(), files: z.number().int().positive(), print: z.string().min(1) });

/** content/maps/<map>/downloads.json: the ready-made ZIPs, written by «نشر» (never by hand) */
export const downloadsJsonSchema = z.object({ notes: downloadAllSchema.optional(), slides: downloadAllSchema.optional() });
