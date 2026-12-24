// Cuts Bootstrap Icons down to the glyphs named in bootstrap-icons.css. Run after adding an icon.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import subsetFont from 'subset-font';

const root = path.join(import.meta.dirname, '..');
const stylesheet = path.join(root, 'src/styles/bootstrap-icons.css');
const target = path.join(root, 'src/public/fonts/bootstrap-icons.woff2');
const source = createRequire(import.meta.url).resolve(
  'bootstrap-icons/font/fonts/bootstrap-icons.woff2',
);

const usedGlyphs = (css) =>
  [...css.matchAll(/content:\s*'\\([0-9a-f]{4})'/gi)]
    .map((match) => String.fromCodePoint(Number.parseInt(match[1], 16)))
    .join('');

const glyphs = usedGlyphs(await readFile(stylesheet, 'utf8'));
const subset = await subsetFont(await readFile(source), glyphs, { targetFormat: 'woff2' });
await writeFile(target, subset);
console.log(`${glyphs.length} icons, ${subset.length} bytes`);
