#!/usr/bin/env node
/**
 * Draws the Android launcher icon and splash screens: a road that runs in from the corner and
 * becomes the vein of a leaf. All sizes come from the one drawing below.
 *
 *   npm run android:icon                      writes android/app/src/main/res
 *   npm run android:icon -- --preview x.png   writes one contact sheet instead
 *
 * Uses the backend's `sharp` (run `npm ci --prefix ../backend` first), so the web app needs no image library.
 */
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const res = join(webRoot, "android", "app", "src", "main", "res");
const sharp = createRequire(join(webRoot, "..", "backend", "package.json"))("sharp");

// Android's adaptive icon canvas is 108 units: launchers show the middle 72 and may crop to a circle
// of 66, so the leaf stays inside that circle. Only the road may run off the edge.
const LEAF = "M34.5,74.5 C24.5,49 40,32 74,30.5 Q77.4,30.4 77.3,33.8 C76.5,67 61,84 34.5,74.5 Z";
const ROAD = [
  [9, 109],
  [43, 91],
  [37, 62],
  [70, 38],
];

const at = (t) =>
  [0, 1].map(
    (i) =>
      (1 - t) ** 3 * ROAD[0][i] +
      3 * (1 - t) ** 2 * t * ROAD[1][i] +
      3 * (1 - t) * t * t * ROAD[2][i] +
      t ** 3 * ROAD[3][i],
  );

/** The road between two points of the curve, narrowing towards the tip; `scale` < 1 gives lane marks. */
function road(from = 0, to = 1, scale = 1) {
  const left = [];
  const right = [];
  for (let i = 0; i <= 48; i++) {
    const t = from + ((to - from) * i) / 48;
    const [x, y] = at(t);
    const [x2, y2] = at(t + 0.001);
    const length = Math.hypot(x2 - x, y2 - y);
    const half = ((21 - 20 * t ** 0.85) / 2) * scale;
    const [nx, ny] = [(-(y2 - y) / length) * half, ((x2 - x) / length) * half];
    left.push(`${(x + nx).toFixed(2)},${(y + ny).toFixed(2)}`);
    right.unshift(`${(x - nx).toFixed(2)},${(y - ny).toFixed(2)}`);
  }
  return `M${[...left, ...right].join("L")}Z`;
}

const DEFS = `<defs>
  <linearGradient id="ground" x1="0" y1="0" x2="1" y2="1"><stop offset=".1" stop-color="#10a36c"/><stop offset=".95" stop-color="#04483a"/></linearGradient>
  <linearGradient id="leaf" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#b9f5cf"/></linearGradient>
  <clipPath id="inLeaf"><path d="${LEAF}"/></clipPath>
</defs>`;
const GROUND = `<rect width="108" height="108" fill="url(#ground)"/>`;
const MARKS = [
  [0.2, 0.28],
  [0.38, 0.45],
  [0.54, 0.6],
  [0.67, 0.725],
  [0.785, 0.83],
]
  .map(([a, b]) => `<path d="${road(a, b, 0.15)}" fill="#ffc53d"/>`)
  .join("");
// Outside the leaf the road is pale on green; inside it flips to dark green on pale.
const mark = (withRoadIn) => `${withRoadIn ? `<path d="${road()}" fill="#ffffff"/>` : ""}
  <path d="${LEAF}" fill="url(#leaf)"/>
  <g clip-path="url(#inLeaf)"><path d="${road()}" fill="#06503c"/></g>${withRoadIn ? MARKS : `<g clip-path="url(#inLeaf)">${MARKS}</g>`}`;
// Android 13 themed icons use only the shape: a leaf with the road cut out.
const MONO = `<mask id="cut"><rect width="108" height="108" fill="#fff"/><path d="${road()}" fill="#000"/></mask><path d="${LEAF}" fill="#fff" mask="url(#cut)"/>`;

const svg = (width, height, viewBox, body) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${DEFS}${body}</svg>`,
  );
const png = (source) => sharp(source).png({ compressionLevel: 9 });
const full = (size) => svg(size, size, "0 0 108 108", mark(true));
const mono = (size) => svg(size, size, "0 0 108 108", MONO);
const legacy = (size, radius) =>
  svg(
    size,
    size,
    "18 18 72 72",
    `<clipPath id="shape"><rect x="18" y="18" width="72" height="72" rx="${radius}"/></clipPath><g clip-path="url(#shape)">${GROUND}${mark(true)}</g>`,
  );
function splash(width, height) {
  const unit = 108 / (Math.min(width, height) * 0.95); // the leaf is about 40% of the short side
  const [w, h] = [width * unit, height * unit];
  const [x, y] = [54 - w / 2, 54 - h / 2];
  return svg(
    width,
    height,
    `${x} ${y} ${w} ${h}`,
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#075c45"/>${mark(false)}`,
  );
}

const preview = process.argv.indexOf("--preview");
if (preview >= 0) {
  const tiles = [
    [legacy(320, 17), 20, 20],
    [legacy(320, 36), 360, 20],
    [legacy(96, 17), 700, 20],
    [legacy(72, 36), 700, 136],
    [legacy(48, 36), 700, 228],
    [legacy(36, 17), 700, 296],
    [splash(180, 320), 820, 20],
  ];
  const themed = svg(
    96,
    96,
    "18 18 72 72",
    `<circle cx="54" cy="54" r="36" fill="#26382f"/>${MONO}`,
  );
  await sharp({ create: { width: 1140, height: 360, channels: 4, background: "#dfe5e8" } })
    .composite([
      ...tiles.map(([input, left, top]) => ({ input, left, top })),
      { input: themed, left: 1020, top: 20 },
    ])
    .png()
    .toFile(resolve(process.argv[preview + 1] ?? "app-icon-preview.png"));
} else {
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [name, scale] of Object.entries(densities)) {
    const dir = join(res, `mipmap-${name}`);
    await png(legacy(48 * scale, 17)).toFile(join(dir, "ic_launcher.png"));
    await png(legacy(48 * scale, 36)).toFile(join(dir, "ic_launcher_round.png"));
    await png(full(108 * scale)).toFile(join(dir, "ic_launcher_foreground.png"));
    await png(mono(108 * scale)).toFile(join(dir, "ic_launcher_monochrome.png"));
  }
  for (const dir of readdirSync(res).filter((d) => d.startsWith("drawable"))) {
    const file = join(res, dir, "splash.png");
    const size = await sharp(file)
      .metadata()
      .catch(() => null); // drawable-v24 has no splash
    if (size) await png(await png(splash(size.width, size.height)).toBuffer()).toFile(file);
  }
  console.log(`[android:icon] icons and splash screens written to ${res}`);
}
