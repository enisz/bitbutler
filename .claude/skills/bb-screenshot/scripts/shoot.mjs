// One picture: node shoot.mjs <file.png> [options], see SKILL.md.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { launch } from './app.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    view: { type: 'string' },
    details: { type: 'string' },
    click: { type: 'string', multiple: true, default: [] },
    hover: { type: 'string' },
    phone: { type: 'boolean' },
    size: { type: 'string' },
    scale: { type: 'string' },
    lang: { type: 'string' },
    theme: { type: 'string' },
    mode: { type: 'string' },
  },
});
const [file] = positionals;
if (!file) throw new Error('Give the file to write');
const { details, click, hover, size, scale, ...options } = values;
if (size) [options.width, options.height] = size.split('x').map(Number);
if (scale) options.scale = Number(scale);

const app = await launch();
try {
  const page = await app.open(options);
  if (details) await page.details(details);
  for (const selector of click) await page.click(selector);
  if (hover) await page.hover(hover);
  await page.shot(resolve(file));
  const { errors, unknown } = await page.problems();
  console.log(resolve(file));
  if (unknown.length) console.log('Not known by the demo server:', unknown.join(', '));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  await app.close();
}
