// Draws the logo with the major version into every image file: npm run logo
// The release workflow runs it after it raised the version. In the app `BbLogo` draws the number.
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DISC_FILL,
  MARK,
  RING_RADIUS,
  logoShape,
} from '../packages/app/src/app/components/bb-logo/logo-drawing.ts';
import {
  NUMBER_FILL,
  NUMBER_OUTLINE,
  PLATE_CENTER,
  SHADOW_TOP,
  SMALLEST_WITH_NUMBER,
  majorOf,
  versionNumber,
} from '../packages/app/src/app/components/bb-logo/version-number.ts';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = 'packages/app/public';
const ANDROID = 'packages/mobile/android/app/src/main/res';

const ACCENT = '#c7a57a';
const README = { 'readme/logo-dark.svg': '#e3bd87', 'readme/logo-light.svg': ACCENT };

/** The width of the drawing in its own units, and of the circle in it. */
const LOGO = 512;
const CIRCLE = 2 * RING_RADIUS;
/** Small, because the system shrinks it without smoothing it much. */
const TRAY = 64;
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
const ANDROID_SIZES = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
/** Android cuts the edges of an icon off: the circle takes up the middle 66 of the 108 units. */
const ANDROID_CIRCLE = 66 / 108;
/** The circle in the picture of the Windows installer, in pixels. */
const SIDEBAR = { left: 10, top: 65, size: 145, circle: 142 };

/** @param {{ version: string, root?: string }} options */
export function drawLogos({ version, root = REPO }) {
  const major = majorOf(version);
  if (major === null) throw new Error(`Not a version: ${version}`);

  const read = (file) => fs.readFileSync(path.join(root, file));
  const write = (file, data) => fs.writeFileSync(path.join(root, file), data);

  for (const [file, accent] of Object.entries(README))
    write(file, drawing(logoShape(LOGO), accent, major));

  const numbered = drawing(logoShape(LOGO), ACCENT, major);

  write(`${PUBLIC}/bitbutler.png`, render(numbered, 512).asPng());
  write(`${PUBLIC}/bitbutler-small.png`, render(drawing(MARK, ACCENT), TRAY).asPng());
  write(
    `${PUBLIC}/bitbutler.ico`,
    ico(
      ICO_SIZES.map((size) =>
        render(size < SMALLEST_WITH_NUMBER ? drawing(logoShape(size), ACCENT) : numbered, size),
      ),
    ),
  );
  for (const [density, size] of Object.entries(ANDROID_SIZES)) {
    write(
      `${ANDROID}/mipmap-${density}/ic_launcher_foreground.png`,
      render(inTheMiddle(numbered, ANDROID_CIRCLE), size).asPng(),
    );
  }
  const sidebar = 'build/installerSidebar.bmp';
  write(sidebar, drawSidebar(read(sidebar), numbered));
}

/** The same as the template of `BbLogo`. */
function drawing({ discRadius, clip, transform, layers }, accent, major = null) {
  const paths = layers
    .map(({ fill, d }) => `      <path fill-rule="evenodd" fill="${fill ?? accent}" d="${d}" />\n`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${LOGO}" height="${LOGO}" viewBox="0 0 ${LOGO} ${LOGO}">
  <circle cx="256" cy="256" r="${RING_RADIUS}" fill="${accent}" />
  <circle cx="256" cy="256" r="${discRadius}" fill="${DISC_FILL}" />
${clip ? `  <defs><clipPath id="clip"><path d="${clip}" /></clipPath></defs>\n` : ''}  <g${clip ? ' clip-path="url(#clip)"' : ''}>
    <g${transform ? ` transform="${transform}"` : ''}>
${paths}    </g>
  </g>
${major === null ? '' : number(major)}</svg>
`;
}

function number(major) {
  const { d, strokeWidth, shadow } = versionNumber(major);
  return `  <g id="bb-logo-version">
    <ellipse cx="${PLATE_CENTER}" cy="${SHADOW_TOP}" rx="${shadow}" ry="9" fill="#000" opacity="0.22" />
    <path
      d="${d}"
      fill="${NUMBER_FILL}"
      stroke="${NUMBER_OUTLINE}"
      stroke-width="${strokeWidth}"
      stroke-linejoin="round"
      paint-order="stroke"
    />
  </g>
`;
}

/** With room around it: the circle takes up this part of the width. */
function inTheMiddle(svg, part) {
  const width = CIRCLE / part;
  const edge = (LOGO - width) / 2;
  return svg.replace(/viewBox="[^"]*"/, `viewBox="${edge} ${edge} ${width} ${width}"`);
}

function render(svg, size, background) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size }, background }).render();
}

/** Uncompressed images: the Windows installer cannot read compressed ones of every size. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  const bitmaps = images.map((image, i) => {
    const size = image.width;
    const bitmap = icoBitmap(image);
    const entry = 6 + 16 * i;
    // 256 is written as 0.
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(bitmap.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += bitmap.length;
    return bitmap;
  });
  return Buffer.concat([header, ...bitmaps]);
}

function icoBitmap(image) {
  const size = image.width;
  const pixels = image.pixels;
  const maskRow = Math.ceil(size / 32) * 4;
  const bitmap = Buffer.alloc(40 + size * size * 4 + maskRow * size);
  bitmap.writeUInt32LE(40, 0);
  bitmap.writeInt32LE(size, 4);
  // The colours and the mask together.
  bitmap.writeInt32LE(size * 2, 8);
  bitmap.writeUInt16LE(1, 12);
  bitmap.writeUInt16LE(32, 14);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = 40 + ((size - 1 - y) * size + x) * 4;
      const alpha = pixels[from + 3];
      // The pixels come multiplied by their opacity, an icon needs them without it.
      const colour = (channel) =>
        alpha ? Math.min(255, Math.round((pixels[from + channel] * 255) / alpha)) : 0;
      bitmap[to] = colour(2);
      bitmap[to + 1] = colour(1);
      bitmap[to + 2] = colour(0);
      bitmap[to + 3] = alpha;
      if (alpha === 0) {
        const row = 40 + size * size * 4 + (size - 1 - y) * maskRow;
        bitmap[row + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return bitmap;
}

/** Only the square of the logo is drawn again; the name under it stays. */
function drawSidebar(file, svg) {
  const bmp = Buffer.from(file);
  const data = bmp.readUInt32LE(10);
  const width = bmp.readInt32LE(18);
  const height = bmp.readInt32LE(22);
  if (bmp.readUInt16LE(28) !== 24 || height < 0) throw new Error('Unexpected installer picture');
  const row = Math.ceil((width * 3) / 4) * 4;
  const at = (x, y) => data + (height - 1 - y) * row + x * 3;

  const corner = at(0, 0);
  const background = `rgb(${bmp[corner + 2]},${bmp[corner + 1]},${bmp[corner]})`;
  const { left, top, size, circle } = SIDEBAR;
  const { pixels } = render(inTheMiddle(svg, circle / size), size, background);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (y * size + x) * 4;
      const to = at(left + x, top + y);
      bmp[to] = pixels[from + 2];
      bmp[to + 1] = pixels[from + 1];
      bmp[to + 2] = pixels[from];
    }
  }
  return bmp;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { version } = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
  drawLogos({ version });
  console.log(`The logos show version ${majorOf(version)}.`);
}
