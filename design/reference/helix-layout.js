// Reference geometry for the helix layout (SPEC §6). Pure functions, no DOM.
// Ported from the approved mockup (screen 11). Port to TypeScript in src/layout/helix.ts
// and keep these unit-testable. All numbers come from design/tokens.json → helix.

/**
 * @typedef {{ id: string, title: string, order: number, color: string, shape?: 'helix'|'cloud', topics: Topic[] }} Section
 * @typedef {{ id: string, title: string, lectures: number, subs?: Topic[], unfolded?: boolean }} Topic
 * @typedef {{ mapWidth: number, amplitude: number, sectionHeight: number, helixTop: number, pad: number,
 *             cloudY: number, cloudRx: number, cloudRy: number, cloudSpacing: number,
 *             subFirstOffset: number, subSpacing: number, subSubFirstOffset: number, subSubSpacing: number,
 *             wrapGap: number, lectureSpacing: number, lectureExtra: number, groundGap: number, sampleStep: number }} HelixTokens
 */

export const DEFAULT_TOKENS = {
  mapWidth: 1160, amplitude: 170, sectionHeight: 600, helixTop: 220, pad: 48,
  cloudY: 130, cloudRx: 230, cloudRy: 62, cloudSpacing: 160,
  subFirstOffset: 150, subSpacing: 96, subSubFirstOffset: 120, subSubSpacing: 78,
  wrapGap: 46, lectureSpacing: 42, lectureExtra: 16, groundGap: 40, sampleStep: 12,
};

/** Layout every node. Returns positions keyed by id plus decor geometry. */
export function layoutHelix(sections, tokens = DEFAULT_TOKENS, overrides = {}) {
  const T = tokens;
  const cx = T.mapWidth / 2;
  const pos = {};        // id -> { x, y, side, depth, sectionId }
  const rungs = [];      // { y, x1, x2, sectionId }
  const chains = [];     // thin arrows: { x1, y1, x2, y2, sectionId }
  const labels = [];     // section labels: { sectionId, x, y, kind: 'helix'|'cloud' }
  const bands = [];      // { sectionId, top, height, sign }

  const ordered = [...sections].sort((a, b) => a.order - b.order);
  const clouds = ordered.filter((s) => s.shape === 'cloud');
  const helixSecs = ordered.filter((s) => s.shape !== 'cloud');

  // ---- cloud sections (horizontal, inside an ellipse above the helix)
  clouds.forEach((sec) => {
    const k = sec.topics.length;
    const total = (k - 1) * T.cloudSpacing;
    sec.topics.forEach((tp, i) => {
      const x = cx + total / 2 - i * T.cloudSpacing;   // right-to-left
      place(tp, x, T.cloudY, x >= cx ? 1 : -1, 0, sec.id);
      if (i > 0) chains.push({ x1: pos[sec.topics[i - 1].id].x - 17, y1: T.cloudY, x2: x + 17, y2: T.cloudY, sectionId: sec.id });
    });
    labels.push({ sectionId: sec.id, x: cx, y: T.cloudY - T.cloudRy - 10, kind: 'cloud' });
  });

  // ---- helix sections (each a half-wave)
  let top = T.helixTop;
  helixSecs.forEach((sec, s) => {
    const sign = s % 2 === 0 ? 1 : -1;
    const extra = sec.topics.reduce((acc, tp) => acc + (tp.unfolded ? tp.lectures * T.lectureSpacing + T.lectureExtra : 0), 0);
    const H = T.sectionHeight + extra;
    bands.push({ sectionId: sec.id, top, height: H, sign });
    const strand = (y, which) => cx + which * sign * T.amplitude * Math.sin(Math.PI * (y - top) / H);

    const k = sec.topics.length;
    let yCursor = top + T.pad;
    const step = k > 1 ? (T.sectionHeight - 2 * T.pad) / (k - 1) : 0;
    sec.topics.forEach((tp, i) => {
      const y = k > 1 ? yCursor : top + H / 2;
      const which = i % 2 === 0 ? 1 : -1;
      const x = strand(y, which);
      const side = x >= cx ? 1 : -1;
      rungs.push({ y, x1: strand(y, 1), x2: strand(y, -1), sectionId: sec.id });
      place(tp, x, y, side, 0, sec.id);
      layoutSubs(tp, x, y, side, sec.id, 1);
      if (tp.unfolded) {
        // lectures hang below the circle on the outer side; the caller supplies lecture ids as tp.lectureIds
        (tp.lectureIds || []).forEach((lid, j) => {
          pos[lid] = { x: x + side * 20, y: y + 36 + j * T.lectureSpacing, side, depth: 99, sectionId: sec.id, lecture: true };
        });
        yCursor += tp.lectures * T.lectureSpacing + T.lectureExtra;
      }
      yCursor += step;
    });
    labels.push({ sectionId: sec.id, x: cx, y: top + H / 2, kind: 'helix' });
    top += H;
  });

  const helixBottom = top;
  const strandPaths = helixSecs.length ? [samplePath(1), samplePath(-1)] : [];
  const ground = { y: helixBottom + T.groundGap, x1: cx - 140, x2: cx + 440 };
  const height = ground.y + 120;

  return { pos, rungs, chains, labels, bands, strandPaths, ground, cloud: clouds.length ? { cx, cy: T.cloudY, rx: T.cloudRx, ry: T.cloudRy } : null, height, cx };

  function place(node, x, y, side, depth, sectionId) {
    const o = overrides[node.id];
    pos[node.id] = { x: o ? o.x : x, y: o ? o.y : y, side, depth, sectionId };
  }

  function layoutSubs(parent, px, py, side, sectionId, depth) {
    if (!parent.subs || !parent.subs.length) return { lastX: px };
    const first = depth === 1 ? T.subFirstOffset : T.subSubFirstOffset;
    const spacing = depth === 1 ? T.subSpacing : T.subSubSpacing;
    let x = px + side * first;
    let prevX = px + side * 18;
    let y = py;
    parent.subs.forEach((sub) => {
      if (x > T.mapWidth - 24 || x < 24) { y += T.wrapGap; x = px + side * first; prevX = px + side * 18; }
      chains.push({ x1: prevX, y1: y, x2: x - side * 14, y2: y, sectionId });
      place(sub, x, y, side, depth, sectionId);
      const r = layoutSubs(sub, x, y, side, sectionId, depth + 1);
      prevX = (r.lastX || x) + side * 13;
      x = (r.lastX || x) + side * spacing;
    });
    return { lastX: prevX };
  }

  function samplePath(which) {
    let d = '';
    bands.forEach((b, i) => {
      for (let y = b.top; y <= b.top + b.height; y += T.sampleStep) {
        const x = cx + which * b.sign * T.amplitude * Math.sin(Math.PI * (y - b.top) / b.height);
        d += (d ? 'L ' : 'M ') + x.toFixed(1) + ' ' + y + ' ';
      }
    });
    return d;
  }
}

/** Simple chalk stick figures for the ground (replace with the owner's illustration when provided). */
export function groundFigures(groundY, cx) {
  return [[cx - 90, 1], [cx - 40, 0.8], [cx + 40, 1.1], [cx + 100, 0.9], [cx + 180, 1], [cx + 240, 0.7], [cx + 300, 1], [cx + 370, 0.85]].map(([x, s]) => {
    const h = 54 * s, hy = groundY - h, r = 7 * s, sh = hy + r, hip = groundY - h * 0.42;
    return { x, headY: hy, r, path: `M ${x} ${sh} L ${x} ${hip} M ${x} ${hip} L ${x - 9 * s} ${groundY} M ${x} ${hip} L ${x + 9 * s} ${groundY} M ${x} ${sh + 8} L ${x - 12 * s} ${sh + 26 * s} M ${x} ${sh + 8} L ${x + 12 * s} ${sh + 26 * s}` };
  });
}
