// Keeps sitemap.xml honest: reports missing or stale pages and dates the ones with local changes.
// `--check` only reports.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { listPages, root } from './routes.mjs';

const checkOnly = process.argv.includes('--check');
const file = path.join(root, 'src/public/sitemap.xml');
const site = 'https://zellerindustries.com';
// The error page is not a page to find; the legal texts are left out on purpose.
const unlisted = [/^error\//, /^legal\//, /^referral\/terms/];

const pages = listPages().filter((page) => !unlisted.some((pattern) => pattern.test(page.name)));
const original = await readFile(file, 'utf8');
const listed = [...original.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);

const routes = new Set(pages.map((page) => page.route));
const missing = [...routes].filter((route) => !listed.includes(route));
const gone = listed.filter((route) => !routes.has(route));
if (missing.length) console.log(`Not in the sitemap: ${missing.join(', ')}`);
if (gone.length) console.log(`In the sitemap, but no page: ${gone.join(', ')}`);

const changed = execFileSync(
  'git',
  ['status', '--porcelain', '--untracked-files=all', 'src/pages'],
  {
    cwd: root,
    encoding: 'utf8',
  },
);
const today = new Date().toLocaleDateString('sv-SE');

// A replace keeps the file's CRLF endings and missing final newline.
let next = original;
for (const page of pages.filter(({ name }) => changed.includes(`src/pages/${name}`))) {
  const entry = new RegExp(`(<loc>${site}${page.route}</loc>\\s*<lastmod>)[^<]*`);
  next = next.replace(entry, `$1${today}`);
}

if (next !== original && !checkOnly) await writeFile(file, next);
if (next !== original) console.log(checkOnly ? 'Some dates are old' : 'Dates updated');
if (missing.length || gone.length) process.exitCode = 1;
