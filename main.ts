// Deny Everything: The Golden Retriever Sofa Cushion Contest
// Original editorial-cartoon renderer: pure Node, zero dependencies.
// A proud golden retriever sits in the wreckage of an exploded sofa
// cushion, fluff everywhere, calmly insisting it was not him.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 4);

type RGB = [number, number, number];
const INK: RGB = [43, 26, 18];
const WHITE: RGB = [255, 253, 248];
const FLUFF_SHADOW: RGB = [206, 219, 226];

// ---------- pixel + shape core (signed-distance, 1px anti-alias) ----------
function blend(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 4;
  const t = Math.min(1, a);
  px[i] = Math.round(px[i] * (1 - t) + c[0] * t);
  px[i + 1] = Math.round(px[i + 1] * (1 - t) + c[1] * t);
  px[i + 2] = Math.round(px[i + 2] * (1 - t) + c[2] * t);
  px[i + 3] = 255;
}

// Fill wherever sdf(x,y) < 0. If outlineW > 0, the band within outlineW
// of the edge is painted INK (or outlineColor) instead of the fill.
function shape(
  x0: number, y0: number, x1: number, y1: number,
  sdf: (x: number, y: number) => number,
  fill: RGB, outlineW = 0, outlineColor: RGB = INK,
): void {
  const bx0 = Math.max(0, Math.floor(x0)), bx1 = Math.min(W - 1, Math.ceil(x1));
  const by0 = Math.max(0, Math.floor(y0)), by1 = Math.min(H - 1, Math.ceil(y1));
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      const d = sdf(x + 0.5, y + 0.5);
      const cover = Math.min(1, Math.max(0, 0.5 - d));
      if (cover <= 0) continue;
      const isOutline = outlineW > 0 && d > -outlineW;
      blend(x, y, isOutline ? outlineColor : fill, cover);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, fill: RGB, ow = 0, rot = 0, oc: RGB = INK): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) + ow + 2;
  shape(cx - R, cy - R, cx + R, cy + R, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cos + dy * sin) / rx;
    const v = (-dx * sin + dy * cos) / ry;
    return (Math.sqrt(u * u + v * v) - 1) * Math.min(rx, ry);
  }, fill, ow, oc);
}

function circle(cx: number, cy: number, r: number, fill: RGB, ow = 0, oc: RGB = INK): void {
  ellipse(cx, cy, r, r, fill, ow, 0, oc);
}

function rrect(cx: number, cy: number, w: number, h: number, r: number, fill: RGB, ow = 0, rot = 0): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.hypot(w, h) / 2 + ow + 2;
  shape(cx - R, cy - R, cx + R, cy + R, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = Math.abs(dx * cos + dy * sin) - (w / 2 - r);
    const v = Math.abs(-dx * sin + dy * cos) - (h / 2 - r);
    const ax = Math.max(u, 0), ay = Math.max(v, 0);
    return Math.hypot(ax, ay) + Math.min(Math.max(u, v), 0) - r;
  }, fill, ow);
}

type Pt = [number, number];
function segDist(x: number, y: number, a: Pt, b: Pt): number {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(x - (a[0] + vx * t), y - (a[1] + vy * t));
}

function polygon(pts: Pt[], fill: RGB, ow = 0): void {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  shape(Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2, (x, y) => {
    let inside = false;
    let d = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      d = Math.min(d, segDist(x, y, pts[j], pts[i]));
    }
    return inside ? -d : d;
  }, fill, ow);
}

// Thick polyline: dark under-stroke, then colour on top (cartoon outline).
function stroke(pts: Pt[], width: number, color: RGB, outline = true): void {
  const passes: Array<[number, RGB]> = outline
    ? [[width + 9, INK], [width, color]]
    : [[width, color]];
  for (const [w, c] of passes) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const pad = w / 2 + 2;
      shape(Math.min(a[0], b[0]) - pad, Math.min(a[1], b[1]) - pad,
        Math.max(a[0], b[0]) + pad, Math.max(a[1], b[1]) + pad,
        (x, y) => segDist(x, y, a, b) - w / 2, c);
    }
    for (const p of pts) circle(p[0], p[1], w / 2, c);
  }
}

function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, color: RGB): void {
  const pts: Pt[] = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  stroke(pts, width, color, false);
}

// Deterministic RNG so the fluff lands the same way every run.
let seed = 20261215;
function rnd(): number {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}

// A puff of cushion stuffing: merged white lobes with a soft grey rim.
function fluff(cx: number, cy: number, s: number): void {
  const lobes: Array<[number, number, number]> = [
    [0, 0, 1], [-0.85, 0.25, 0.72], [0.85, 0.22, 0.75],
    [-0.4, -0.5, 0.68], [0.45, -0.48, 0.7], [0.05, 0.45, 0.66],
  ];
  for (const [ox, oy, r] of lobes) circle(cx + ox * s, cy + oy * s, r * s + 3.5, FLUFF_SHADOW);
  for (const [ox, oy, r] of lobes) circle(cx + ox * s, cy + oy * s, r * s, WHITE);
  circle(cx - s * 0.25, cy + s * 0.35, s * 0.4, [238, 244, 247]);
}

// ---------- palette ----------
const WALL: RGB = [127, 196, 183];
const WALL_DARK: RGB = [104, 172, 160];
const FLOOR: RGB = [178, 98, 64];
const FLOOR_LINE: RGB = [146, 76, 48];
const RUG: RGB = [240, 178, 84];
const SOFA: RGB = [23, 97, 107];
const SOFA_LIGHT: RGB = [35, 124, 133];
const SOFA_DARK: RGB = [16, 74, 84];
const CORAL: RGB = [238, 99, 82];
const CORAL_DARK: RGB = [205, 72, 60];
const MUSTARD: RGB = [244, 183, 49];
const GOLD: RGB = [232, 163, 61];
const GOLD_LIGHT: RGB = [246, 190, 92];
const GOLD_DARK: RGB = [196, 120, 36];
const CREAM: RGB = [255, 236, 199];

// ---------- room ----------
shape(0, 0, W, H, () => -1, WALL);
for (let i = 0; i < 5; i++) rrect(90 + i * 215, 120, 130, 240, 8, WALL_DARK); // wall panels
rrect(512, 712, W + 40, 26, 4, WALL_DARK); // skirting line
shape(0, 724, W, H, (x, y) => 724 - y, FLOOR);
for (let i = 0; i < 6; i++) stroke([[0, 766 + i * 46], [W, 766 + i * 46]], 5, FLOOR_LINE, false);
for (let i = 0; i < 8; i++) stroke([[60 + i * 140, 726], [10 + i * 140, H]], 5, FLOOR_LINE, false);
ellipse(512, 930, 430, 78, RUG, 7);
ellipse(512, 930, 330, 54, [247, 197, 110]);

// Crooked picture frame: even the wall art got shaken by the "accident".
rrect(150, 185, 190, 150, 10, MUSTARD, 8, -0.09);
rrect(150, 185, 150, 112, 6, [250, 243, 222], 0, -0.09);
circle(118, 158, 26, CORAL);
polygon([[78, 232], [140, 178], [178, 214], [205, 190], [228, 232]], SOFA_LIGHT);

// ---------- sofa ----------
ellipse(512, 866, 390, 26, [150, 88, 56]); // ground shadow
rrect(512, 528, 796, 380, 78, SOFA, 9); // backrest
rrect(512, 512, 716, 300, 64, SOFA_LIGHT);
for (const x of [300, 512, 724]) stroke([[x, 392], [x, 648]], 6, SOFA_DARK, false); // back seams
rrect(512, 772, 760, 150, 44, SOFA_DARK, 9); // seat base
rrect(512, 742, 700, 96, 40, SOFA_LIGHT); // seat deck
rrect(128, 660, 176, 316, 72, SOFA, 9); // left arm
rrect(896, 660, 176, 316, 72, SOFA, 9); // right arm
ellipse(128, 522, 84, 46, SOFA_LIGHT, 8);
ellipse(896, 522, 84, 46, SOFA_LIGHT, 8);
for (const x of [205, 819]) polygon([[x - 26, 838], [x + 26, 838], [x + 16, 892], [x - 16, 892]], INK); // legs

// Surviving side cushions (smug witnesses).
rrect(238, 572, 168, 168, 40, [146, 84, 150], 8, -0.13);
circle(238, 572, 12, [110, 58, 116], 5);
rrect(786, 572, 168, 168, 40, MUSTARD, 8, 0.13);
circle(786, 572, 12, [214, 151, 30], 5);

// ---------- the exploded centre cushion: two torn halves ----------
const tornL: Pt[] = [[238, 664], [356, 548], [402, 612], [362, 650], [410, 690], [366, 730], [408, 772], [322, 824], [246, 796]];
const tornR: Pt[] = [[786, 664], [668, 548], [622, 612], [662, 650], [614, 690], [658, 730], [616, 772], [702, 824], [778, 796]];
polygon(tornL, CORAL, 9);
polygon(tornR, CORAL, 9);
// Dark hollow interior showing along each torn edge.
polygon([[356, 548], [402, 612], [362, 650], [410, 690], [366, 730], [408, 772], [352, 792], [330, 680]], CORAL_DARK);
polygon([[668, 548], [622, 612], [662, 650], [614, 690], [658, 730], [616, 772], [672, 792], [694, 680]], CORAL_DARK);
for (let i = 0; i < 4; i++) { // stitch dashes marching down each torn half
  stroke([[306 + i * 6, 640 + i * 44], [326 + i * 6, 654 + i * 44]], 7, WHITE, false);
  stroke([[718 - i * 6, 640 + i * 44], [698 - i * 6, 654 + i * 44]], 7, WHITE, false);
}
// White piping along the surviving outer seams.
stroke([[252, 680], [330, 580]], 7, WHITE, false);
stroke([[772, 680], [694, 580]], 7, WHITE, false);
// Loose seam thread curling off each torn edge, with stitch dashes.
arc(398, 664, 36, 56, -1.2, 2.4, 5, WHITE);
arc(626, 664, 36, 56, Math.PI - 2.4, Math.PI + 1.2, 5, WHITE);
for (let i = 0; i < 5; i++) {
  stroke([[380 - i * 2, 592 + i * 42], [400 - i * 2, 606 + i * 42]], 7, INK, false);
  stroke([[644 + i * 2, 592 + i * 42], [624 + i * 2, 606 + i * 42]], 7, INK, false);
}
// Stuffing mound heaped along the seat where the cushion used to be.
for (const [x, y, s] of [[356, 756, 34], [430, 778, 40], [512, 786, 44], [594, 778, 40], [668, 756, 34]] as const) fluff(x, y, s);

// ---------- the defendant: golden retriever, sitting proud ----------
stroke([[618, 806], [716, 830], [796, 812], [836, 764]], 54, GOLD); // tail swept along the seat
circle(828, 772, 24, CREAM); // pale tail tip
ellipse(402, 752, 80, 100, GOLD, 8, 0.25); // haunches
ellipse(622, 752, 80, 100, GOLD, 8, -0.25);
ellipse(512, 648, 140, 186, GOLD, 9); // body, chest out
ellipse(512, 676, 98, 142, CREAM); // cream chest
polygon([[452, 560], [484, 606], [512, 566], [540, 606], [572, 560], [560, 640], [512, 664], [464, 640]], CREAM); // chest ruff
rrect(460, 758, 70, 142, 32, GOLD_LIGHT, 8); // front legs, placed neatly
rrect(564, 758, 70, 142, 32, GOLD_LIGHT, 8);
ellipse(458, 834, 52, 30, CREAM, 8); // front paws
ellipse(566, 834, 52, 30, CREAM, 8);
ellipse(366, 846, 62, 30, GOLD_LIGHT, 8); // hind paws
ellipse(658, 846, 62, 30, GOLD_LIGHT, 8);
for (const x of [366, 458, 566, 658]) {
  stroke([[x - 18, 824], [x - 18, 846]], 6, INK, false);
  stroke([[x + 18, 824], [x + 18, 846]], 6, INK, false);
}

// Head: chin up, ears floppy, expression pure denial.
ellipse(384, 452, 58, 122, GOLD_DARK, 8, 0.32); // ears
ellipse(640, 452, 58, 122, GOLD_DARK, 8, -0.32);
ellipse(396, 470, 30, 88, GOLD, 0, 0.32);
ellipse(628, 470, 30, 88, GOLD, 0, -0.32);
ellipse(512, 428, 150, 130, GOLD_LIGHT, 9); // skull
ellipse(512, 372, 104, 62, [250, 205, 124]); // forehead sheen
ellipse(512, 500, 88, 62, CREAM, 7); // muzzle
ellipse(512, 468, 36, 26, [58, 36, 30], 6); // nose
ellipse(498, 458, 12, 7, [150, 110, 96]); // nose shine
stroke([[512, 492], [512, 516]], 7, INK, false); // philtrum
arc(492, 512, 26, 18, 0.15, Math.PI * 0.95, 7, INK); // mouth, left
arc(536, 510, 30, 20, 0.05, Math.PI * 0.9, 7, INK); // smirk lifts higher on the right
ellipse(408, 486, 30, 18, [244, 160, 110]); // cheek warmth
ellipse(616, 486, 30, 18, [244, 160, 110]);
// Eyes: half-lidded, pupils slid sideways — looking at anything but you.
for (const ex of [452, 572]) {
  ellipse(ex, 416, 30, 22, WHITE, 6);
  circle(ex + 13, 410, 12, INK);
  circle(ex + 17, 405, 4, WHITE);
  polygon([[ex - 32, 400], [ex + 32, 396], [ex + 30, 410], [ex - 30, 414]], GOLD_LIGHT); // smug lid
  stroke([[ex - 30, 402], [ex + 30, 398]], 7, INK, false);
}
// Brows raised high: who, me?
arc(452, 384, 36, 20, Math.PI * 1.08, Math.PI * 1.92, 9, GOLD_DARK);
arc(572, 380, 36, 20, Math.PI * 1.08, Math.PI * 1.92, 9, GOLD_DARK);

// ---------- fluff everywhere (the evidence) ----------
const airborne: Array<[number, number, number]> = [
  [250, 380, 26], [330, 300, 20], [700, 320, 24], [790, 420, 28],
  [190, 500, 22], [850, 540, 20], [420, 230, 18], [620, 210, 16],
];
for (const [x, y, s] of airborne) fluff(x, y, s);
for (let i = 0; i < 26; i++) { // scattered small bits, seeded
  const x = 90 + rnd() * 844;
  const y = 250 + rnd() * 640;
  if (Math.abs(x - 512) < 170 && y > 300 && y < 580) continue; // keep the face clear
  fluff(x, y, 9 + rnd() * 13);
}
for (const [x, y, s] of [[180, 880, 30], [330, 912, 36], [700, 906, 34], [856, 876, 28], [512, 918, 30]] as const) fluff(x, y, s); // floor
for (const [x, y, r] of [[388, 600, 23], [398, 672, 26], [390, 748, 24], [636, 600, 23], [626, 672, 26], [634, 748, 24]] as const) fluff(x, y, r); // spilling from torn edges, in front
fluff(150, 548, 24); fluff(880, 552, 22); // on the sofa arms
fluff(438, 308, 26); // perched on his head
fluff(648, 392, 20); // stuck to one ear
fluff(458, 548, 13); // a tell-tale bit on his chin, smirk still visible
fluff(462, 700, 18); fluff(578, 664, 16); // on his chest, naturally

// ---------- speech bubble: the official statement ----------
polygon([[742, 238], [664, 330], [806, 252]], WHITE, 7);
ellipse(792, 160, 196, 92, WHITE, 8);
// Tiny stroke font for the denial.
const GLYPHS: Record<string, Pt[][]> = {
  W: [[[0, 0], [0.22, 1], [0.5, 0.25], [0.78, 1], [1, 0]]],
  A: [[[0, 1], [0.5, 0], [1, 1]], [[0.24, 0.62], [0.76, 0.62]]],
  S: [[[0.9, 0.18], [0.55, 0], [0.18, 0.14], [0.2, 0.42], [0.8, 0.58], [0.82, 0.86], [0.45, 1], [0.1, 0.84]]],
  N: [[[0, 1], [0, 0], [1, 1], [1, 0]]],
  "'": [[[0.5, 0], [0.38, 0.3]]],
  T: [[[0, 0], [1, 0]], [[0.5, 0], [0.5, 1]]],
  M: [[[0, 1], [0, 0], [0.5, 0.55], [1, 0], [1, 1]]],
  E: [[[0.9, 0], [0, 0], [0, 1], [0.9, 1]], [[0, 0.5], [0.72, 0.5]]],
  ".": [[[0.5, 0.94], [0.52, 0.96]]],
  " ": [],
};
function text(str: string, cx: number, cy: number, size: number): void {
  const adv = size * 0.78;
  let x = cx - (str.length * adv) / 2;
  for (const ch of str) {
    for (const line of GLYPHS[ch] ?? []) {
      stroke(line.map(([u, v]) => [x + u * size * 0.66, cy - size / 2 + v * size] as Pt), size * 0.16, INK, false);
    }
    x += adv;
  }
}
text("WASN'T", 792, 128, 56);
text("ME.", 792, 196, 56);

// ---------- PNG encoder (zlib + CRC32, no dependencies) ----------
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const row = y * (1 + W * 3);
    raw[row] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      const src = (y * W + x) * 4;
      const dst = row + 1 + x * 3;
      raw[dst] = px[src]; raw[dst + 1] = px[src + 1]; raw[dst + 2] = px[src + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, encodePng());
const bytes = statSync(outPath).size;
console.log(`wrote ${outPath}: ${bytes} bytes, ${W}x${H} PNG`);
if (bytes > 1048576) {
  console.error(`FAIL: ${bytes} bytes exceeds the 1 MiB (1048576) gate`);
  process.exit(1);
}
console.log("gate OK: PNG <= 1048576 bytes");
