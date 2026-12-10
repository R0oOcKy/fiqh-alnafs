import type { JSX } from "react";
import { tokens } from "@/design/tokens";

/**
 * The chalk garden at the bottom of the garden layout (SPEC §16.2 items 5 and 8), from
 * design/reference/garden-scene.svg: the ground with a gate post and a picket fence, a tree
 * with a long branch, a swing with a child, the father and the mother, and the small things
 * (grass, flowers, ball, birds, butterfly). Authored in a 1100 × 400 frame whose ground line
 * is at y=340; scaled to the map's width with the strokes kept at their weight. One group per
 * object, in draw-in order; every timing is a token in `gardenScene`.
 */

const GS = tokens.gardenScene;
const H = tokens.helix;

/** the reference's frame width and its main chalk weight */
const FRAME_W = 1100;
const REF_STROKE = 2.3;
const GROUND_Y = 340;

/** where the garden path must end, in the scene's LOCAL authored coordinates (1100×400 frame, y from the top of the garden): the gate post's ground point */
export const GARDEN_GATE: { x: number; y: number } = { x: 790, y: GROUND_Y };

/*
 * The draw-in timeline, in ms after the scene starts.
 * Palette indices below are chosen so that with the garden palette (color.topics.garden)
 * the colours match the reference; any other list is cycled through.
 */
const GRASS = [70, 118, 196, 352, 412, 470, 690, 742, 880, 1010];
const PICKETS = Array.from({ length: 10 }, (_, k) => 820 + 22 * k);
/** [x, stem height, palette index] */
const FLOWERS: [number, number, number][] = [
  [92, 30, 10],
  [140, 40, 7],
  [170, 26, 4],
  [668, 34, 8],
  [706, 24, 9],
  [906, 36, 11],
  [944, 26, 2],
  [984, 40, 9],
];
/** [x, y, half height] of the bark strokes */
const BARK: [number, number, number][] = [
  [256, 310, 11],
  [266, 278, 9],
  [254, 242, 10],
  [268, 220, 6],
  [260, 200, 7],
];
/** the canopy's small leaf arcs, by their left end */
const LEAF_ARCS: [number, number][] = [
  [158, 96],
  [242, 56],
  [302, 78],
  [358, 90],
  [184, 140],
  [270, 134],
  [336, 150],
];
/** [x, y, palette index] */
const FRUIT: [number, number, number][] = [
  [202, 108, 8],
  [256, 78, 7],
  [292, 100, 7],
  [360, 118, 8],
  [158, 126, 8],
];
/** the twig's leaves: [cx, cy, rotation] */
const TWIG_LEAVES: [number, number, number][] = [
  [508, 188, -70],
  [520, 182, -40],
  [524, 206, 30],
];
const BIRDS: [number, number][] = [
  [717, 58],
  [791, 68],
  [751, 90],
];
const LEAF_COLOR = 5;
const BALL_COLOR = 2;
const BUTTERFLY_COLOR = 0;

const T_FENCE_RAILS = GS.fenceAt + PICKETS.length * GS.fenceStagger;
const T_TREE = GS.treeAt;
const T_BARK = T_TREE + GS.trunkDraw;
const T_CANOPY = T_TREE + GS.canopyAt;
const T_CANOPY_DETAIL = T_CANOPY + GS.canopyDraw / 2;
const T_FRUIT = T_CANOPY + GS.canopyDraw;
const T_BRANCH = T_TREE + GS.branchAt;
const T_TWIG = T_BRANCH + GS.branchDraw;
const T_SWING = GS.swingAt;
const T_CHILD = GS.childAt;
const T_FATHER = GS.fatherAt;
const T_MOTHER = GS.motherAt;
/** a figure draws head, then body and legs, then arms */
const FIGURE_END = 2 * GS.figureStagger + GS.figureDraw;

/** total length of the scene's draw-in after `at` (ms), so the caller can time what follows */
export const GARDEN_DRAW_MS: number = Math.max(
  GS.groundDraw,
  T_FENCE_RAILS + GS.fenceDraw,
  GS.grassAt + GS.fade,
  GS.flowersAt + GS.fade,
  T_BARK + (BARK.length + 1) * GS.detailStagger + GS.detailDraw,
  T_CANOPY_DETAIL + (LEAF_ARCS.length + 1) * GS.detailStagger + GS.detailDraw,
  T_FRUIT + FRUIT.length * GS.detailStagger + GS.detailDraw,
  T_TWIG + TWIG_LEAVES.length * GS.detailStagger + GS.detailDraw,
  GS.smallAt + GS.fade,
  T_SWING + 2 * GS.detailStagger + GS.swingDraw,
  T_CHILD + 3 * GS.figureStagger + GS.figureDraw,
  T_FATHER + FIGURE_END,
  T_MOTHER + FIGURE_END,
);

/** a circle as a path (so it can draw itself in like the road's heads) */
const ring = (cx: number, cy: number, r: number) => `M${cx - r},${cy} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0`;
const oval = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx},${cy} a${rx},${ry} 0 1 0 ${2 * rx},0 a${rx},${ry} 0 1 0 ${-2 * rx},0`;

export interface GardenSceneProps {
  /** top of the garden band in map units; the scene's local y=0 maps here */
  y: number;
  /** map width in map units (the drawing is authored for 1100; scale = width / 1100, applied with a transform, stroke widths divided by the scale so they stay constant) */
  width: number;
  /** ms when the scene's draw-in starts */
  at: number;
  /** palette colours for fruit, flower heads, ball, butterfly (cycle through them) */
  colors: string[];
}

export function GardenScene(p: GardenSceneProps): JSX.Element {
  const s = p.width / FRAME_W;
  const chalk = { fill: "none", stroke: "var(--color-chalk)", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const base = H.ground.figureStroke * GS.strokeScale;
  /** the reference's stroke width `w`, at the scene's weight and undoing the scale */
  const px = (w: number, k = 1) => (w / REF_STROKE) * (base / s / k);
  const color = (i: number) => (p.colors.length ? p.colors[i % p.colors.length] : "var(--color-chalk)");
  const tint = (i: number) => ({ ...chalk, stroke: color(i) });
  /** a stroke that draws itself in during the draw-in (the helix's strand animation, with its own start and length) */
  const drawn = (at: number, ms: number) => ({ className: "strand", pathLength: 1, style: { animationDelay: `${p.at + at}ms`, animationDuration: `${ms}ms` } });
  /** a group that fades in during the draw-in */
  const faded = (name: string, at: number, ms: number) => ({ className: `${name} ground`, style: { ["--d" as string]: `${p.at + at}ms`, animationDuration: `${ms}ms` } });
  const figure = (at: number) => [drawn(at, GS.figureDraw), drawn(at + GS.figureStagger, GS.figureDraw), drawn(at + 2 * GS.figureStagger, GS.figureDraw)] as const;

  const father = figure(T_FATHER);
  const mother = figure(T_MOTHER);
  const child = figure(T_CHILD);

  return (
    <g className="chalk" filter="url(#chalk)" aria-hidden="true">
      <g transform={`translate(0 ${p.y}) scale(${s})`}>
        {/* the ground line */}
        <g className="garden__ground">
          <path
            d="M40,340 L80,340.6 L116,341.2 L152,341.5 L188,342.2 L224,341.2 L260,342.1 L296,337.6 L332,339.8 L368,342.2 L404,340.7 L440,342 L476,338.1 L512,339.8 L548,338.7 L584,340.2 L620,340.4 L656,337.6 L692,338.6 L728,338.9 L764,342.1 L800,341.3 L836,338.3 L872,341.5 L908,338.2 L944,340.6 L980,338.1 L1016,337.5 L1052,341.9 L1060,340"
            {...chalk}
            strokeWidth={px(2.3)}
            strokeOpacity={0.92}
            {...drawn(0, GS.groundDraw)}
          />
        </g>

        {/* the gate post where the path ends, the pickets, then the rails */}
        <g className="garden__fence" {...chalk}>
          <path d={`M${GARDEN_GATE.x},${GROUND_Y} l0,-46 M786,294 q4,-6 8,0`} strokeWidth={px(2.2)} strokeOpacity={0.85} {...drawn(GS.fenceAt, GS.fenceDraw)} />
          {PICKETS.map((x, k) => (
            <path key={x} d={`M${x},${GROUND_Y} l0,-34 l6,-8 l6,8 l0,34`} strokeWidth={px(1.8)} strokeOpacity={0.75} {...drawn(GS.fenceAt + (k + 1) * GS.fenceStagger, GS.fenceDraw)} />
          ))}
          <path d="M814,314 L1048,314 M814,328 L1048,328" strokeWidth={px(1.6)} strokeOpacity={0.6} {...drawn(T_FENCE_RAILS, GS.fenceDraw)} />
        </g>

        {/* grass tufts, fading in with the ground */}
        <g {...faded("garden__grass", GS.grassAt, GS.fade)}>
          {GRASS.map((x) => (
            <path key={x} d={`M${x},${GROUND_Y} l-4,-9 M${x + 3},${GROUND_Y} l0,-12 M${x + 6},${GROUND_Y} l5,-8`} {...chalk} strokeWidth={px(1.6)} strokeOpacity={0.6} />
          ))}
        </g>

        {/* the flowers, after the family */}
        <g {...faded("garden__flowers", GS.flowersAt, GS.fade)}>
          {FLOWERS.map(([x, h, ci]) => {
            const c = GROUND_Y - h - 4;
            const petals: [number, number][] = [
              [0, -6],
              [5.7, -1.8],
              [3.5, 4.9],
              [-3.5, 4.9],
              [-5.7, -1.9],
            ];
            return (
              <g key={x}>
                <path d={`M${x},${GROUND_Y} q-3,${-h / 2} 0,${-h} M${x},${GROUND_Y - 0.45 * h} q-9,-2 -11,-10 M${x},${GROUND_Y - 0.3 * h} q9,-2 11,-9`} {...chalk} strokeWidth={px(1.7)} strokeOpacity={0.85} />
                <path d={petals.map(([dx, dy]) => ring(x + dx, c + dy, 4)).join(" ")} {...tint(ci)} strokeWidth={px(1.7)} />
                <circle cx={x} cy={c} r={2.2} fill="var(--color-chalk)" />
              </g>
            );
          })}
        </g>

        {/* the tree: trunk, bark, canopy with its leaf arcs and fruit, then the long branch and its leafy twig */}
        <g className="garden__tree" {...chalk}>
          <path d="M222,340 C240,334 242,300 245,250 C247,215 246,190 240,168" strokeWidth={px(2.3)} strokeOpacity={0.92} {...drawn(T_TREE, GS.trunkDraw)} />
          <path d="M300,340 C284,334 282,300 280,256 C279,236 280,226 286,216" strokeWidth={px(2.3)} strokeOpacity={0.92} {...drawn(T_TREE, GS.trunkDraw)} />
          <path d="M204,340 q10,-7 20,-2 M296,338 q12,-6 24,2" strokeWidth={px(1.8)} strokeOpacity={0.8} {...drawn(T_BARK, GS.detailDraw)} />
          {BARK.map(([x, y, a], k) => (
            <path key={k} d={`M${x},${y} q3,${-a} -1,${-2 * a}`} strokeWidth={px(1.5)} strokeOpacity={0.55} {...drawn(T_BARK + (k + 1) * GS.detailStagger, GS.detailDraw)} />
          ))}
          <path d="M264,262 q-7,-8 0,-16 q7,8 0,16" strokeWidth={px(1.5)} strokeOpacity={0.6} {...drawn(T_BARK + GS.detailStagger, GS.detailDraw)} />
          <path
            d="M411.3,132.2 Q421.6,158.5 374.3,165.9 Q361.1,191.8 312.9,186.2 Q280.1,213.4 241.3,188.7 Q189.9,203.4 175.7,172.7 Q126,169.1 131.3,141.8 Q78.4,127.2 118.3,103.2 Q91.1,78.1 139.5,65.7 Q135,35.6 190.1,37.9 Q214.3,14.5 258.6,26.2 Q302.3,4.5 329.3,33.2 Q383.6,27 385.9,57.3 Q443.7,64.5 415.5,93.1 Q459.3,114.1 411.3,132.2"
            strokeWidth={px(2.5)}
            strokeOpacity={0.95}
            {...drawn(T_CANOPY, GS.canopyDraw)}
          />
          <path d="M170.8,88.6 Q170.9,70.7 201.5,64.4 Q226.8,50.5 255.2,62.5 Q288.8,65.6 291.4,84.3 Q307.7,100.6 282.9,113.4" strokeWidth={px(1.7)} strokeOpacity={0.5} {...drawn(T_CANOPY_DETAIL, GS.detailDraw * 2)} />
          <path d="M272,108.7 Q279.1,92.3 311.6,92.7 Q341.3,84.5 360.6,98.7 Q387.4,106.6 382,122.3 Q392.5,139.5 359.7,145.6" strokeWidth={px(1.7)} strokeOpacity={0.5} {...drawn(T_CANOPY_DETAIL + GS.detailStagger, GS.detailDraw * 2)} />
          {LEAF_ARCS.map(([x, y], k) => (
            <path key={k} d={`M${x},${y} q9,-11 18,0 q9,-11 18,0`} strokeWidth={px(1.5)} strokeOpacity={0.45} {...drawn(T_CANOPY_DETAIL + (k + 2) * GS.detailStagger, GS.detailDraw)} />
          ))}
          {FRUIT.map(([x, y, ci], k) => (
            <g key={k}>
              <path d={ring(x, y, 4.5)} {...tint(ci)} strokeWidth={px(1.8)} {...drawn(T_FRUIT + k * GS.detailStagger, GS.detailDraw)} />
              <path d={`M${x},${y - 4.5} q2,-5 5,-6`} strokeWidth={px(1.2)} strokeOpacity={0.6} {...drawn(T_FRUIT + k * GS.detailStagger, GS.detailDraw)} />
            </g>
          ))}
          <path d="M286,216 C342,200 412,194 494,200" strokeWidth={px(2.3)} strokeOpacity={0.92} {...drawn(T_BRANCH, GS.branchDraw)} />
          <path d="M282,190 C342,182 412,184 494,200" strokeWidth={px(2.3)} strokeOpacity={0.92} {...drawn(T_BRANCH, GS.branchDraw)} />
          <path d="M494,200 q16,-4 26,-16 M508,194 q10,2 14,10" strokeWidth={px(1.8)} strokeOpacity={0.9} {...drawn(T_TWIG, GS.detailDraw)} />
          {TWIG_LEAVES.map(([cx, cy, rot], k) => (
            <path key={k} d={oval(cx, cy, 7, 3.2)} transform={`rotate(${rot} ${cx} ${cy})`} {...tint(LEAF_COLOR)} strokeWidth={px(1.6)} strokeOpacity={0.9} {...drawn(T_TWIG + (k + 1) * GS.detailStagger, GS.detailDraw)} />
          ))}
        </g>

        {/* three birds */}
        <g {...faded("garden__birds", GS.smallAt, GS.fade)}>
          {BIRDS.map(([x, y]) => (
            <path key={x} d={`M${x},${y} q5,-7 9,0 q4,-7 9,0`} {...chalk} strokeWidth={px(1.7)} strokeOpacity={0.7} />
          ))}
        </g>

        {/* the butterfly */}
        <g {...faded("garden__butterfly", GS.smallAt, GS.fade)}>
          <path d="M705,274 q-9,-10 -3,-14 q6,2 3,14 q9,-10 3,-14 q-6,2 -3,14" {...tint(BUTTERFLY_COLOR)} strokeWidth={px(1.4)} strokeOpacity={0.7} />
        </g>

        {/* the ball */}
        <g {...faded("garden__ball", GS.smallAt, GS.fade)}>
          <path d={ring(462, 329, 10.5)} {...tint(BALL_COLOR)} strokeWidth={px(2)} />
          <path d="M453,325 q9,7 19,1" {...tint(BALL_COLOR)} strokeWidth={px(1.5)} />
        </g>

        {/* the swing hanging from the branch, caught mid-swing, its motion strokes, and the child on it */}
        <g className="garden__swing" {...chalk}>
          <path d="M417,194 L437,294 M443,195 L463,294" strokeWidth={px(1.8)} strokeOpacity={0.9} {...drawn(T_SWING, GS.swingDraw)} />
          <path d="M430,294 L470,291 L470,296 L430,299 Z" strokeWidth={px(2.3)} strokeOpacity={0.92} {...drawn(T_SWING + GS.detailStagger, GS.swingDraw)} />
          <path d="M396,296 q-10,-14 -4,-32 M384,300 q-9,-12 -5,-26" strokeWidth={px(1.5)} strokeOpacity={0.4} {...drawn(T_SWING + 2 * GS.detailStagger, GS.swingDraw)} />
          <g className="ground__figure" {...chalk} strokeWidth={px(2.2)}>
            <path d={ring(446, 254, 7.5)} {...child[0]} />
            <path d="M447,262 L450,290 M450,290 L467,288 L475,302 M450,290 L464,293 L470,307" {...child[1]} />
            <path d="M448,269 L441,258 M448,269 L466,256" {...child[2]} />
            <path d="M441,248 q-6,2 -9,8 M443,247 q-7,-1 -12,3" strokeWidth={px(1.5)} strokeOpacity={0.7} {...drawn(T_CHILD + 3 * GS.figureStagger, GS.figureDraw)} />
          </g>
        </g>

        {/* the father, by the swing with an arm out toward it */}
        <g className="garden__father" transform="translate(560 340) scale(1.22)">
          <g className="ground__figure" {...chalk} strokeWidth={px(REF_STROKE, 1.22)}>
            <path d={ring(0, -64, 9)} {...father[0]} />
            <path d="M0,-55 L0,-24 M0,-24 L-10,0 M0,-24 L10,0" {...father[1]} />
            <path d="M0,-46 L-22,-52 M0,-46 L17,-32" {...father[2]} />
          </g>
        </g>

        {/* the mother beside him, the same figure about 18% smaller, waving */}
        <g className="garden__mother" transform="translate(612 340)">
          <g className="ground__figure" {...chalk} strokeWidth={px(REF_STROKE)}>
            <path d={ring(0, -64, 9)} {...mother[0]} />
            <path d="M0,-55 L0,-24 M0,-24 L-10,0 M0,-24 L10,0" {...mother[1]} />
            <path d="M0,-46 L-17,-36 M0,-46 L15,-68" {...mother[2]} />
          </g>
        </g>
      </g>
    </g>
  );
}
