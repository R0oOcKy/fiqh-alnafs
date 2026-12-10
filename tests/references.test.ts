import { describe, expect, it } from "vitest";
import { REFERENCES_HEADING, countReferenceEntries, renderSections, splitReferences } from "@/content/markdown";

const refs = `(هذه التحقيق لم يوثق به الدكتور إنما اجتهاد مني)
### أحاديث وسيرة

- عن أبي هريرة: «تَعِسَ عبدُ الدينارِ». صحيح البخاري ٢٨٨٧.
- عن تميم الداري: «الدين النصيحة». صحيح مسلم ٥٥.

### كتب

- الكندي، رسالة في الحيلة لدفع الأحزان.

### دراسات وأبحاث

- Lillard, A. S., & Peterson, J. (2011). Pediatrics, 128(4), 644–649.`;

describe("the references section", () => {
  it("is cut out of the middle of a body", () => {
    const body = `# عنوان\n\nنص.\n\n## ${REFERENCES_HEADING}\n${refs}\n\n## ملاحظاتي\n\nشيء.`;
    const r = splitReferences(body);
    expect(r.before).toBe("# عنوان\n\nنص.\n");
    expect(r.references).toBe(`${refs}\n`);
    expect(r.after).toBe("## ملاحظاتي\n\nشيء.");
  });
  it("runs to the end when nothing follows", () => {
    const r = splitReferences(`نص.\n\n## ${REFERENCES_HEADING}\n${refs}`);
    expect(r.before).toBe("نص.\n");
    expect(r.references).toBe(refs);
    expect(r.after).toBe("");
  });
  it("is absent when the body has no such heading", () => {
    const body = "نص.\n\n## نظرة عامة\n\nشيء.";
    expect(splitReferences(body)).toEqual({ before: body, references: null, after: "" });
  });
  it("needs the exact heading", () => {
    expect(splitReferences(`## المراجع\n${refs}`).references).toBeNull();
    expect(splitReferences(`## المراجع المذكورة في المجلس والكتاب\n${refs}`).references).toBeNull();
    expect(splitReferences(`### ${REFERENCES_HEADING}\n${refs}`).references).toBeNull();
    // spaces around the heading do not matter
    expect(splitReferences(`##   ${REFERENCES_HEADING}   \n${refs}`).references).toBe(refs);
  });
  it("counts the bullets under the ### groups only", () => {
    expect(countReferenceEntries(refs)).toBe(4);
    expect(countReferenceEntries(`- قبل أي مجموعة\n${refs}`)).toBe(4);
    expect(countReferenceEntries("(تنبيه)\n\n### كتب\n")).toBe(0);
    expect(countReferenceEntries(refs + "\n\n### مجموعة رابعة\n\n* واحد\n+ اثنان")).toBe(6);
    // the page lines under an entry are part of it
    expect(countReferenceEntries("### كتب\n\n- كتاب\n  - [ص ٥](https://example.com/a.pdf#page=5) — «…»\n  - [ص ٧](https://example.com/a.pdf#page=7) — «…»\n- كتاب آخر")).toBe(2);
  });
  it("marks the rendered section with its count and leaves the others alone", async () => {
    const sections = await renderSections(`# عنوان\n\nنص.\n\n## ${REFERENCES_HEADING}\n${refs}\n\n## ملاحظاتي\n\nشيء.`);
    expect(sections.map((s) => [s.heading, s.references])).toEqual([
      [null, undefined],
      [REFERENCES_HEADING, 4],
      ["ملاحظاتي", undefined],
    ]);
    expect(sections[1].html).toContain("<h3>أحاديث وسيرة</h3>");
    expect(sections[1].html).toContain("<li>");
    expect(sections[1].html).not.toContain(REFERENCES_HEADING);
  });
});
