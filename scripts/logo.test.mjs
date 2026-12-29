import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { drawLogos } from './logo.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RES = 'packages/mobile/android/app/src/main/res';
const ICO = 'packages/app/public/bitbutler.ico';
const SMALL = 'packages/app/public/bitbutler-small.png';
const SIDEBAR = 'build/installerSidebar.bmp';
const ANDROID = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].map(
  (density) => `${RES}/mipmap-${density}/ic_launcher_foreground.png`,
);
const FILES = [
  'readme/logo-dark.svg',
  'readme/logo-light.svg',
  'packages/app/public/bitbutler.png',
  SMALL,
  ICO,
  ...ANDROID,
  SIDEBAR,
];

let root;
const draw = (version) => {
  drawLogos({ version, root });
  return Object.fromEntries(FILES.map((file) => [file, fs.readFileSync(path.join(root, file))]));
};
const changed = (a, b) => FILES.filter((file) => !a[file].equals(b[file]));

before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-logo-'));
  for (const file of FILES) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    if (fs.existsSync(path.join(REPO, file))) {
      fs.copyFileSync(path.join(REPO, file), path.join(root, file));
    }
  }
});

after(() => fs.rmSync(root, { recursive: true, force: true }));

test('only a new major version changes the files', () => {
  const two = draw('2.0.6');
  assert.deepEqual(changed(two, draw('2.0.6')), []);
  assert.deepEqual(changed(two, draw('2.1.0')), []);
  assert.deepEqual(
    changed(two, draw('3.0.0')),
    FILES.filter((file) => file !== SMALL),
  );
  assert.deepEqual(changed(two, draw('2.0.6')), []);
});

test('the number is in the drawing once', () => {
  draw('3.0.0');
  const svg = draw('10.0.0')['readme/logo-dark.svg'].toString();
  assert.equal(svg.match(/bb-logo-version/g).length, 1);
});

test('the Windows icon has every size, and no number on the smallest ones', () => {
  const images = (ico) =>
    Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
      const entry = 6 + 16 * i;
      const offset = ico.readUInt32LE(entry + 12);
      return {
        size: ico.readUInt8(entry) || 256,
        data: ico.subarray(offset, offset + ico.readUInt32LE(entry + 8)),
      };
    });
  const two = images(draw('2.0.0')[ICO]);
  const three = images(draw('3.0.0')[ICO]);
  assert.deepEqual(
    two.map(({ size }) => size),
    [16, 24, 32, 48, 64, 128, 256],
  );
  assert.deepEqual(
    two.filter(({ data }, i) => !data.equals(three[i].data)).map(({ size }) => size),
    [32, 48, 64, 128, 256],
  );
});

test('the Android icons keep their sizes', () => {
  const files = draw('3.0.0');
  assert.deepEqual(
    ANDROID.map((file) => files[file].readUInt32BE(16)),
    [108, 162, 216, 324, 432],
  );
});

test('the installer picture keeps its format and the name under the logo', () => {
  const original = fs.readFileSync(path.join(REPO, SIDEBAR));
  const drawn = draw('3.0.0')[SIDEBAR];
  assert.equal(drawn.length, original.length);
  // The rows are stored from the bottom up: these are the header and the lower part.
  const rows = 54 + 100 * 492;
  assert.ok(drawn.subarray(0, rows).equals(original.subarray(0, rows)));
});

test('refuses something that is not a version', () => {
  assert.throws(() => draw('next'), /Not a version/);
});
