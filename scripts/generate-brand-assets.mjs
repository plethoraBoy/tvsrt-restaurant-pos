/**
 * Generates the centralized Skyview POS brand asset library from the supplied
 * official logo. The source SVG is never altered; every variant is derived
 * from its exact vector paths so proportions and identity are preserved.
 *
 * The symbol and print variants are cropped to their alpha bounds. The source
 * wordmark has a very wide transparent canvas, so retaining it would make
 * small app icons and notification glyphs nearly invisible.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const brandRoot = path.resolve("brand");
const svgDir = path.join(brandRoot, "svg");
const pngDir = path.join(brandRoot, "png");
const iconDir = path.join(brandRoot, "icons");
const sourceDir = path.join(brandRoot, "source");

const sourceCandidates = [
  process.env.BRAND_SOURCE_SVG,
  path.join(sourceDir, "logo-white.svg"),
  "C:/Users/Admin/Downloads/logo-white.svg",
].filter(Boolean);

const DARK_INK = "#12333B";
const DARK_ACCENT = "#0E7C86";
const ICON_BG = "#0B2B33";
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const SYMBOL_FILLS = new Set(["#FAFDFD", "#E9F9F8", "#E5F6F5", "#E2F7F5"]);
const CANVAS = { x: 0, y: 0, width: 578, height: 412 };

await Promise.all([svgDir, pngDir, iconDir, sourceDir].map((dir) => mkdir(dir, { recursive: true })));

let sourceFile;
let raw;
for (const candidate of sourceCandidates) {
  try {
    raw = await readFile(candidate, "utf8");
    sourceFile = candidate;
    break;
  } catch {
    // Try the next known location.
  }
}
if (!raw) throw new Error(`Official logo source not found. Tried: ${sourceCandidates.join(", ")}`);
await writeFile(path.join(sourceDir, "logo-white.svg"), raw, "utf8");

const paths = [...raw.matchAll(/<path d="([^"]+)" fill="([^"]+)"\/>/g)];
if (paths.length < 16) throw new Error(`Unexpected logo structure: ${paths.length} paths`);

const fmt = (value) => Number(value.toFixed(1));
const wrap = (body, box = CANVAS) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(box.width)}" height="${fmt(box.height)}" ` +
  `viewBox="${fmt(box.x)} ${fmt(box.y)} ${fmt(box.width)} ${fmt(box.height)}">\n` +
  `${body}\n</svg>\n`;

const recolor = (fill) =>
  fill === "#E9F9F8" || fill === "#E5F6F5" || fill === "#E2F7F5" ? DARK_ACCENT : DARK_INK;

const fullBody = paths.map((m) => `<path d="${m[1]}" fill="${m[2]}"/>`).join("\n");
const fullDarkBody = paths.map((m) => `<path d="${m[1]}" fill="${recolor(m[2])}"/>`).join("\n");
const symbolPaths = paths.filter((m) => SYMBOL_FILLS.has(m[2]));
const symbolBody = symbolPaths.map((m) => `<path d="${m[1]}" fill="${m[2]}"/>`).join("\n");
const symbolDarkBody = symbolPaths.map((m) => `<path d="${m[1]}" fill="${recolor(m[2])}"/>`).join("\n");

/** Find the visible bounds of an SVG at 2x resolution for precise cropping. */
async function alphaBounds(svg) {
  const scale = 2;
  const { data, info } = await sharp(Buffer.from(svg))
    .resize(CANVAS.width * scale, CANVAS.height * scale)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let minX = info.width;
  let minY = info.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const alpha = data[(y * info.width + x) * info.channels + 3];
      if (alpha <= 8) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) throw new Error("Logo source produced no visible pixels");
  return {
    x: minX / scale,
    y: minY / scale,
    width: (maxX - minX + 1) / scale,
    height: (maxY - minY + 1) / scale,
  };
}

function padBox(box, padding) {
  return {
    x: box.x - padding,
    y: box.y - padding,
    width: box.width + padding * 2,
    height: box.height + padding * 2,
  };
}

const fullCanvas = wrap(fullBody);
const symbolBounds = padBox(await alphaBounds(wrap(symbolBody)), 8);
const fullBounds = padBox(await alphaBounds(fullCanvas), 12);

const fullWhite = wrap(fullBody);
const fullDark = wrap(fullDarkBody);
const fullWhiteTrim = wrap(fullBody, fullBounds);
const fullDarkTrim = wrap(fullDarkBody, fullBounds);
const symbolWhite = wrap(symbolBody, symbolBounds);
const symbolDark = wrap(symbolDarkBody, symbolBounds);

const symbolAspectRatio = `${fmt(symbolBounds.width)} / ${fmt(symbolBounds.height)}`;

await Promise.all([
  writeFile(path.join(svgDir, "logo-white.svg"), fullWhite, "utf8"),
  writeFile(path.join(svgDir, "logo-dark.svg"), fullDark, "utf8"),
  writeFile(path.join(svgDir, "logo-white-trim.svg"), fullWhiteTrim, "utf8"),
  writeFile(path.join(svgDir, "logo-dark-trim.svg"), fullDarkTrim, "utf8"),
  writeFile(path.join(svgDir, "logo-symbol-white.svg"), symbolWhite, "utf8"),
  writeFile(path.join(svgDir, "logo-symbol-dark.svg"), symbolDark, "utf8"),
]);

async function rasterize(svg, file, width) {
  await sharp(Buffer.from(svg), { density: 300 }).resize({ width }).png().toFile(path.join(pngDir, file));
}

await Promise.all([
  rasterize(fullWhite, "logo-white-512.png", 512),
  rasterize(fullDark, "logo-dark-512.png", 512),
  rasterize(fullWhiteTrim, "logo-white-print.png", 2408),
  rasterize(fullDarkTrim, "logo-dark-print.png", 2408),
  rasterize(symbolWhite, "logo-symbol-white-512.png", 512),
  rasterize(symbolDark, "logo-symbol-dark-512.png", 512),
]);

async function symbolBuffer(svg, canvasSize, fillRatio) {
  const target = Math.round(canvasSize * fillRatio);
  return sharp(Buffer.from(svg))
    .resize(target, target, { fit: "inside", background: TRANSPARENT })
    .png()
    .toBuffer();
}

async function makeIcon(size, file, { symbolSvg = symbolWhite, background = ICON_BG, fillRatio = 0.76 } = {}) {
  const mark = await symbolBuffer(symbolSvg, size, fillRatio);
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: mark, gravity: "centre" }])
    .png()
    .toFile(path.join(iconDir, file));
}

await Promise.all([
  makeIcon(512, "app-icon-512.png"),
  makeIcon(256, "app-icon-256.png"),
  makeIcon(192, "app-icon-192.png"),
  makeIcon(180, "app-icon-180.png"),
  makeIcon(128, "app-icon-128.png"),
  makeIcon(96, "app-icon-96.png"),
  makeIcon(64, "app-icon-64.png"),
  makeIcon(48, "app-icon-48.png"),
  makeIcon(32, "app-icon-32.png"),
  makeIcon(16, "app-icon-16.png"),
  // Adaptive foreground must be light ink: the OS masks it over a dark background.
  makeIcon(1024, "android-adaptive-foreground.png", {
    symbolSvg: symbolWhite,
    background: TRANSPARENT,
    fillRatio: 0.66,
  }),
  // Notification small icons are monochrome white with enough padding for masking.
  makeIcon(96, "notification-icon-white.png", {
    symbolSvg: symbolWhite,
    background: TRANSPARENT,
    fillRatio: 0.82,
  }),
]);

// Android adaptive backgrounds are full-bleed solid colour with no logo content.
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: ICON_BG } })
  .png()
  .toFile(path.join(iconDir, "android-adaptive-background.png"));

// Windows ICO: PNG-compressed entries are supported by all modern Windows
// versions and keep the exact same pixels as the PNG app icons.
function createIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  let offset = 6 + entries.length * 16;
  const directory = [];
  const images = [];
  for (const { size, data } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    directory.push(entry);
    images.push(data);
    offset += data.length;
  }
  return Buffer.concat([header, ...directory, ...images]);
}

const icoSizes = [16, 32, 48, 64, 128, 256];
const icoEntries = await Promise.all(
  icoSizes.map(async (size) => ({
    size,
    data: await sharp({ create: { width: size, height: size, channels: 4, background: ICON_BG } })
      .composite([{ input: await symbolBuffer(symbolWhite, size, 0.76), gravity: "centre" }])
      .png()
      .toBuffer(),
  })),
);
await writeFile(path.join(iconDir, "app-icon.ico"), createIco(icoEntries));

const config = {
  restaurantName: "Sky View",
  applicationName: "Skyview POS",
  shortName: "Skyview",
  tagline: "Restaurant Management",
  colors: {
    ink: DARK_INK,
    accent: DARK_ACCENT,
    iconBackground: ICON_BG,
  },
  assets: {
    fullWhite: "brand/svg/logo-white.svg",
    fullDark: "brand/svg/logo-dark.svg",
    fullWhiteTrim: "brand/svg/logo-white-trim.svg",
    fullDarkTrim: "brand/svg/logo-dark-trim.svg",
    symbolWhite: "brand/svg/logo-symbol-white.svg",
    symbolDark: "brand/svg/logo-symbol-dark.svg",
    favicon: "brand/icons/app-icon-32.png",
    faviconIco: "brand/icons/app-icon.ico",
    appIcon: "brand/icons/app-icon-512.png",
    androidAdaptiveForeground: "brand/icons/android-adaptive-foreground.png",
    androidAdaptiveBackground: "brand/icons/android-adaptive-background.png",
    notificationIcon: "brand/icons/notification-icon-white.png",
    print: "brand/png/logo-dark-print.png",
  },
  source: {
    file: "brand/source/logo-white.svg",
    width: CANVAS.width,
    height: CANVAS.height,
    aspectRatio: `${CANVAS.width} / ${CANVAS.height}`,
    background: "transparent",
    description: "Official white chef-figure wordmark; all variants are derived from this vector.",
  },
  symbol: {
    width: fmt(symbolBounds.width),
    height: fmt(symbolBounds.height),
    aspectRatio: symbolAspectRatio,
  },
};
await writeFile(path.join(brandRoot, "brand.config.json"), JSON.stringify(config, null, 2) + "\n", "utf8");
console.log(`Brand assets generated in ${brandRoot} from ${sourceFile}`);
