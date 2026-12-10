/**
 * The glossary's data shape and its search order (owner, 2026-11-25): the word itself first —
 * the terms whose name fits the typed letters, alphabetically — then the terms related to them
 * (other names of a term, «انظر أيضًا» of the matches, the letters inside a name), alphabetically.
 * Pure functions, tested in tests/glossary.test.ts.
 */
export type GlossaryExample = { text: string; note?: string };
export type GlossaryTerm = {
  id: string;
  term: string;
  variants: string[];
  def: string;
  diff: string;
  examples: GlossaryExample[];
  /** ids of related terms */
  see: string[];
  /** ids of the topics whose lectures the definition comes from */
  topics: string[];
  /** the day the owner edited the texts in the Editor (src/glossary/write.ts); a rebuild keeps them */
  edited?: string;
};
export type GlossaryTopic = { id: string; map: string; section: string; title: string };
export type GlossaryData = { version: number; maps: { id: string; title: string }[]; topics: GlossaryTopic[]; terms: GlossaryTerm[] };

const MARKS = /[ً-ْٓ-ٰٟـ]/g;

/** letters only, the hamza seats and ة/ى folded, so «الإبانة» and «الابانه» meet */
export function fold(s: string): string {
  return s
    .replace(MARKS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[«»()\[\]"'؟?!،,:=/\\\-–—.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** a word without its «ال», as an Arabic index files it */
function bare(word: string): string {
  return word.length > 3 && word.startsWith("ال") ? word.slice(2) : word;
}

/** the key a term is filed and matched under: its words without «ال» */
export function sortKey(term: string): string {
  return fold(term).split(" ").map(bare).join(" ");
}

/** the letter a term is listed under in the index */
export function letterOf(term: string): string {
  const k = sortKey(term);
  const c = k.charAt(0);
  return /[ء-ي]/.test(c) ? c : "#";
}

const collator = new Intl.Collator("ar");
export function byAlphabet(a: GlossaryTerm, b: GlossaryTerm): number {
  return collator.compare(sortKey(a.term), sortKey(b.term));
}

export type SearchResult = { direct: GlossaryTerm[]; related: GlossaryTerm[] };

export function searchGlossary(terms: GlossaryTerm[], query: string): SearchResult {
  const q = sortKey(query);
  if (!q) return { direct: [], related: [] };
  const exact: GlossaryTerm[] = [];
  const starts: GlossaryTerm[] = [];
  const word: GlossaryTerm[] = [];
  const rest: GlossaryTerm[] = [];
  for (const t of terms) {
    const k = sortKey(t.term);
    if (k === q) exact.push(t);
    else if (k.startsWith(q)) starts.push(t);
    else if (k.split(" ").some((w) => w.startsWith(q))) word.push(t);
    else rest.push(t);
  }
  const direct = [...exact.sort(byAlphabet), ...starts.sort(byAlphabet), ...word.sort(byAlphabet)];
  const taken = new Set(direct.map((t) => t.id));
  const byId = new Map(terms.map((t) => [t.id, t]));
  const related = new Map<string, GlossaryTerm>();
  // another name of the term fits the letters, or the letters sit inside its name
  for (const t of rest) {
    const names = t.variants.map(sortKey);
    if (names.some((n) => n === q || n.startsWith(q) || n.split(" ").some((w) => w.startsWith(q))) || sortKey(t.term).includes(q)) related.set(t.id, t);
  }
  // what the matched terms point to
  for (const t of direct) {
    for (const id of t.see) {
      const r = byId.get(id);
      if (r && !taken.has(id)) related.set(id, r);
    }
  }
  return { direct, related: [...related.values()].sort(byAlphabet) };
}

/** the index: every term under its letter, letters and terms in alphabetical order */
export function indexByLetter(terms: GlossaryTerm[]): { letter: string; terms: GlossaryTerm[] }[] {
  const groups = new Map<string, GlossaryTerm[]>();
  for (const t of [...terms].sort(byAlphabet)) {
    const l = letterOf(t.term);
    if (!groups.has(l)) groups.set(l, []);
    groups.get(l)!.push(t);
  }
  return [...groups.entries()].sort((a, b) => (a[0] === "#" ? 1 : b[0] === "#" ? -1 : collator.compare(a[0], b[0]))).map(([letter, list]) => ({ letter, terms: list }));
}

/** the topics view: each topic with its terms (a term under several topics is repeated) */
export function termsByTopic(data: GlossaryData): { topic: GlossaryTopic; terms: GlossaryTerm[] }[] {
  const lists = new Map<string, GlossaryTerm[]>();
  for (const t of data.terms) for (const id of t.topics) (lists.get(id) ?? lists.set(id, []).get(id)!).push(t);
  return data.topics.filter((tp) => lists.has(tp.id)).map((topic) => ({ topic, terms: lists.get(topic.id)!.sort(byAlphabet) }));
}
