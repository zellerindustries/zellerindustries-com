// Fills the blocks a page asks for, with the current-page marks:
//
//   <!-- block: header -->  ...written from scripts/layout/header.html...  <!-- /block -->
//
// A page takes only the blocks it names, a different variant is just another file, and anything
// outside the markers is never touched. `--check` only reports the pages that are out of date.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as prettier from 'prettier';
import { listPages, root } from './routes.mjs';

const checkOnly = process.argv.includes('--check');
const marker = /(<!-- block: ([\w-]+) -->)[\s\S]*?(<!-- \/block -->)/g;

// The page you are on is marked, not linked. In a <nav>, its section is marked and stays a link.
function markCurrent(block, route) {
  const inNav = (offset) => block.lastIndexOf('<nav', offset) > block.lastIndexOf('</nav>', offset);
  return block.replace(/<a\b[^>]*>/g, (tag, offset) => {
    const href = /\shref="([^"]*)"/.exec(tag)?.[1];
    if (href === route) {
      return tag
        .replace(/\s+(href|aria-label)="[^"]*"/g, '')
        .replace('<a', '<a aria-current="page"');
    }
    const inSection = href !== '/' && route.startsWith(`${href}/`) && inNav(offset);
    return inSection ? tag.replace(/\s*>$/, ' aria-current="true">') : tag;
  });
}

const readBlock = async (name) =>
  (await readFile(path.join(root, 'scripts/layout', `${name}.html`), 'utf8')).trim();

async function render(page) {
  const before = await readFile(page.file, 'utf8');
  const names = [...before.matchAll(marker)].map((match) => match[2]);
  if (!names.length) return { before, after: before };

  const blocks = new Map(await Promise.all(names.map(async (n) => [n, await readBlock(n)])));
  const filled = before.replace(
    marker,
    (_, open, name, close) => `${open}\n${markCurrent(blocks.get(name), page.route)}\n${close}`,
  );
  const options = await prettier.resolveConfig(page.file);
  return { before, after: await prettier.format(filled, { ...options, filepath: page.file }) };
}

const stale = [];
for (const page of listPages()) {
  const { before, after } = await render(page);
  if (before === after) continue;
  stale.push(page.name);
  if (!checkOnly) await writeFile(page.file, after);
}

console.log(
  stale.length ? `${checkOnly ? 'Out of date' : 'Updated'}: ${stale.join(', ')}` : 'Layout in sync',
);
if (checkOnly && stale.length) process.exitCode = 1;
