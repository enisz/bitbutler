// The four pictures of the README: node readme.mjs [folder], by default into readme/.
import { join, resolve } from 'node:path';
import { launch, root } from './app.mjs';

const folder = resolve(process.argv[2] ?? join(root, 'readme'));
const PICTURES = {
  'torrent-list': {},
  'torrent-details': { details: 'ubuntu-26.10' },
  overview: { view: 'overview' },
  phone: { phone: true },
};

const app = await launch();
try {
  for (const [name, { details, ...options }] of Object.entries(PICTURES)) {
    const page = await app.open(options);
    if (details) await page.details(details);
    const { errors } = await page.problems();
    if (errors.length) throw new Error(`${name}: ${errors.join('\n')}`);
    await page.shot(join(folder, `${name}.png`));
    console.log(join(folder, `${name}.png`));
  }
} finally {
  await app.close();
}
