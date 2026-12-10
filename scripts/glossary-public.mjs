/**
 * What the public site gets of the glossary (owner's decisions, 2026-12-03): every term with its
 * definition, its difference from the common use, its other names, its links and its topics, but
 * without the شواهد (examples), and without the terms the owner is holding back for now.
 *
 * public/glossary.json keeps everything: the Editor on the owner's computer shows and edits the
 * examples and the held-back terms. scripts/build.mjs takes them out of the copy in out/ after
 * `next build`, before the service worker is written, so they are never part of what visitors
 * can load.
 *
 * To publish the examples too, set PUBLISH_EXAMPLES to true (only on the owner's word).
 * To publish a held-back term again, take its id out of HELD_BACK (only on the owner's word).
 * Pure functions, tested in tests/glossary-public.test.ts.
 */
export const PUBLISH_EXAMPLES = false;

/**
 * Ids of the terms that stay off the public site for now. Empty: every term is published.
 * («الإعاقة الروحية» was held back on 2026-12-03 and put back on the owner's word on 2026-12-04.)
 */
export const HELD_BACK = [];

/**
 * The glossary's data as the public site serves it: the held-back terms are left out (with the
 * links to them, and a topic that only they had), and the examples are emptied. Nothing else changes.
 */
export function publicGlossary(data, withExamples = PUBLISH_EXAMPLES, heldBack = HELD_BACK) {
  const held = new Set(heldBack);
  const gone = data.terms.filter((t) => held.has(t.id));
  let out = data;
  if (gone.length > 0) {
    const terms = data.terms
      .filter((t) => !held.has(t.id))
      .map((t) => (Array.isArray(t.see) && t.see.some((id) => held.has(id)) ? { ...t, see: t.see.filter((id) => !held.has(id)) } : t));
    out = { ...data, terms };
    if (Array.isArray(data.topics)) {
      const used = new Set(terms.flatMap((t) => (Array.isArray(t.topics) ? t.topics : [])));
      const theirs = new Set(gone.flatMap((t) => (Array.isArray(t.topics) ? t.topics : [])));
      out.topics = data.topics.filter((topic) => used.has(topic.id) || !theirs.has(topic.id));
    }
  }
  if (withExamples) return out;
  return { ...out, terms: out.terms.map((t) => ({ ...t, examples: [] })) };
}

/** How many examples the data holds (0 on the public site while PUBLISH_EXAMPLES is false). */
export function countExamples(data) {
  return data.terms.reduce((n, t) => n + (Array.isArray(t.examples) ? t.examples.length : 0), 0);
}
