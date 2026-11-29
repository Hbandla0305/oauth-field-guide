// Geometry for the compositions, in viewBox units. Each layout is drawn on a fixed aspect ratio,
// so blocks are placed in percentages and the connectors are one SVG on the same grid.

export type Box = { x: number; y: number; w: number; h: number };
export type Pt = [number, number];

// A placed block: where it sits, where it flies in from (in units), and its connector to the core.
export type Slot = { box: Box; from: Pt; wire: Pt[] };

export type Layout = {
  w: number;
  h: number;
  // Font size in units, so text scales with the composition.
  fs: number;
  core: Box;
  person?: Slot;
  shipped: Slot[];
  planned: Slot[];
};

// An orthogonal polyline with rounded corners.
export function route(pts: Pt[], r: number): string {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    const inLen = Math.hypot(x - px, y - py);
    const outLen = Math.hypot(nx - x, ny - y);
    const k = Math.min(r, inLen / 2, outLen / 2);
    const ax = x - ((x - px) / inLen) * k;
    const ay = y - ((y - py) / inLen) * k;
    const bx = x + ((nx - x) / outLen) * k;
    const by = y + ((ny - y) / outLen) * k;
    d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return `${d} L${lx} ${ly}`;
}

// Wide: the core in the middle, four tools either side, the planned row along the bottom and you
// above, wired to the core.
function wide(): Layout {
  const W = 1200;
  const core: Box = { x: 470, y: 200, w: 260, h: 180 };
  const tw = 232;
  const th = 76;
  const centers = [122, 234, 346, 458];
  const ports = [242, 274, 306, 338];
  const elbows = [420, 370, 370, 420];
  const left: Slot[] = centers.map((c, i) => ({
    box: { x: 32, y: c - th / 2, w: tw, h: th },
    from: [-70, (c - 290) * 0.25],
    wire: [[470, ports[i]], [elbows[i], ports[i]], [elbows[i], c], [264, c]],
  }));
  const right: Slot[] = centers.map((c, i) => ({
    box: { x: W - 32 - tw, y: c - th / 2, w: tw, h: th },
    from: [70, (c - 290) * 0.25],
    wire: [[730, ports[i]], [W - elbows[i], ports[i]], [W - elbows[i], c], [W - 264, c]],
  }));
  // Pipeline order alternates sides top to bottom: 1 left, 2 right, 3 left…
  const shipped = centers.flatMap((_, i) => [left[i], right[i]]);

  const pw = 208;
  const lefts = [48, 272, 496, 720, 944];
  const pports = [520, 560, 600, 640, 680];
  const pelbows = [520, 552, 0, 552, 520];
  const planned: Slot[] = lefts.map((x, i) => {
    const cx = x + pw / 2;
    return {
      box: { x, y: 600, w: pw, h: th },
      from: [(cx - 600) * 0.15, 60],
      wire: i === 2 ? [[600, 380], [600, 600]] : [[pports[i], 380], [pports[i], pelbows[i]], [cx, pelbows[i]], [cx, 600]],
    };
  });

  return {
    w: W,
    h: 700,
    fs: 15,
    core,
    person: { box: { x: 490, y: 16, w: 220, h: 60 }, from: [0, -50], wire: [[600, 76], [600, 200]] },
    shipped,
    planned,
  };
}

// Narrow: you, then the core, then a spine running down with the tools on either side. The spine
// turns dashed where the planned tools begin.
function narrow(): Layout {
  const W = 360;
  const core: Box = { x: 40, y: 92, w: 280, h: 128 };
  const bw = 156;
  const bh = 72;
  const step = 84;
  const side = (i: number) => (i % 2 === 0 ? 0 : W - bw);
  const slot = (i: number, top: number, centered = false): Slot => {
    const x = centered ? (W - bw) / 2 : side(i);
    const c = top + bh / 2;
    const edge = x === 0 ? bw : W - bw;
    return {
      box: { x, y: top, w: bw, h: bh },
      from: [centered ? 0 : x === 0 ? -40 : 40, 24],
      wire: centered ? [[180, 220], [180, top]] : [[180, 220], [180, c], [edge, c]],
    };
  };
  const shipped = Array.from({ length: 8 }, (_, i) => slot(i, 252 + Math.floor(i / 2) * step));
  const plannedTop = 252 + 4 * step + 28;
  const planned = Array.from({ length: 5 }, (_, i) => slot(i, plannedTop + Math.floor(i / 2) * step, i === 4));
  return {
    w: W,
    h: plannedTop + 2 * step + bh + 6,
    fs: 13.5,
    core,
    person: { box: { x: 100, y: 6, w: 160, h: 50 }, from: [0, -30], wire: [[180, 56], [180, 92]] },
    shipped,
    planned,
  };
}

// Compact: the core and five tools, for the home page.
function compact(): Layout {
  const core: Box = { x: 135, y: 82, w: 130, h: 116 };
  const bw = 112;
  const bh = 54;
  const tops = [36, 160];
  const ports = [124, 156];
  const side = (top: number, i: number, right: boolean): Slot => {
    const c = top + bh / 2;
    const x = right ? 400 - 4 - bw : 4;
    const coreEdge = right ? 265 : 135;
    const elbow = right ? 276 : 124;
    const edge = right ? x : x + bw;
    return { box: { x, y: top, w: bw, h: bh }, from: [right ? 30 : -30, 0], wire: [[coreEdge, ports[i]], [elbow, ports[i]], [elbow, c], [edge, c]] };
  };
  const shipped = [side(tops[0], 0, false), side(tops[0], 0, true), side(tops[1], 1, false), side(tops[1], 1, true), { box: { x: 144, y: 236, w: bw, h: bh }, from: [0, 24] as Pt, wire: [[200, 198], [200, 236]] as Pt[] }];
  return { w: 400, h: 296, fs: 11.5, core, shipped, planned: [] };
}

export const WIDE = wide();
export const NARROW = narrow();
export const COMPACT = compact();
