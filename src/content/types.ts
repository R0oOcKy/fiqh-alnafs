export type NodeType = "root" | "section" | "topic" | "subtopic" | "lecture";

export interface Section {
  id: string;
  title: string;
  color: string;
  order: number;
  /** "cloud": drawn as a dotted ellipse above the helix (SPEC §6.2); default "helix" */
  shape?: "helix" | "cloud";
}

/** One ready-made ZIP of every التفريغ (or الشرائح) file of a map (owner, 2026-11-29). */
export interface DownloadAll {
  /** public URL of the ZIP in the PDF store */
  url: string;
  bytes: number;
  /** how many PDFs it holds */
  files: number;
  /** fingerprint of the list it was built from: «نشر» rebuilds the ZIP when the list no longer matches */
  print: string;
}

export type MapDownloads = Partial<Record<"notes" | "slides", DownloadAll>>;

export interface MapMeta {
  id: string;
  title: string;
  /** one line shown above the map for first-time visitors (owner, review of the UI) */
  subtitle?: string | null;
  language: string;
  direction: "rtl" | "ltr";
  playlist?: string | null;
  /** from content/maps/<map>/downloads.json, which «نشر» writes; absent when no ZIP was built */
  downloads?: MapDownloads;
  sections: Section[];
  settings: { showConnectionsByDefault: boolean; lecturesVisibleAtZoom: number };
  layout: { mode: string; overrides: Record<string, { x: number; y: number }> };
}

/** One rendered Markdown section of a page body, split on `##` headings. */
export interface BodySection {
  heading: string | null;
  html: string;
  /** set on the references section (`## المراجع المذكورة في المجلس`): how many entries it lists; it renders as a collapsible panel */
  references?: number;
}

export interface PageNode {
  id: string;
  title: string;
  type: NodeType;
  parent: string | null;
  order: number;
  tags: string[];
  /** Section id (topic/subtopic). Sections carry their own id here; lectures inherit from ancestors. */
  section: string | null;
  color?: string | null;
  courseNumber?: number | null;
  series?: string | null;
  seriesNumber?: number | null;
  video?: string | null;
  pdfs?: { notes?: string | null; slides?: string | null } | null;
  /** false: no «ساعد صاحب الموقع…» box on this lecture when it has no references (the Editor's إخفاء button) */
  askReferences?: boolean;
  /** one of the twelve «أقل القليل» lectures (SPEC §15.1) */
  core?: boolean;
  /** text shown in the lecture's circle instead of its number (SPEC §15.1) */
  badge?: string | null;
  /** not one of the numbered مجالس: dashed ring, 75% opacity (SPEC §15.1) */
  aside?: boolean;
  /** Rendered body, split by H2. */
  sections: BodySection[];
  /** Raw Markdown body as in the file (after the frontmatter), for the Editor. */
  body: string;
  /** Every frontmatter key as read (unknown keys included), for round-tripping on save. */
  frontmatter: Record<string, unknown>;
  // --- derived by buildTree ---
  children: string[];
  /** 0 root, 1 section, 2 topic, 3+ subtopic levels; lectures = parent depth + 1 */
  depth: number;
  /**
   * What the app shows as the page's name. Lectures carry their place in the
   * whole course in front of the title, "فقه النفس 47 | المسخّرات والنعم 03"
   * (owner's request); every other page shows its title. The file's title is
   * unchanged (the Editor renames `title`).
   */
  label: string;
  /** Dotted numbering "4.1.2.1" (empty for root and lectures). */
  number: string;
  /** Recomputed count of lecture descendants. */
  lectureCount: number;
  /** Ancestor ids from the root down to (excluding) this node. */
  ancestors: string[];
}

export interface Connection {
  /** conn-<a>-<b> */
  id: string;
  a: string;
  b: string;
  tags: string[];
  /** true when a content file exists for the pair */
  hasFile: boolean;
  sections: BodySection[];
  title: string | null;
  /** Raw Markdown body of the file (Editor), empty when there is no file. */
  body: string;
}

export interface MapData extends MapMeta {
  nodes: Record<string, PageNode>;
  rootId: string;
  /** Topic ids in chronological (path) order. */
  path: string[];
  /** Lecture ids sorted by courseNumber. */
  courseOrder: string[];
  /** Every page id in depth-first path order (sections, topics, subtopics, lectures). */
  dfsOrder: string[];
  connections: Connection[];
  /** Connection files whose pair no longer shares a tag (Editor: "اتصالات يتيمة"). */
  orphans: Connection[];
  tagCounts: Record<string, number>;
  /** tags in tags.md order, then the unlisted ones (arc colours) */
  tagOrder: string[];
  pageCount: number;
  lectureTotal: number;
}

export interface MapSummary {
  id: string;
  title: string;
  pageCount: number;
}
