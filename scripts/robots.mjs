// Search engine visibility of the built site. Production and staging share one build, so each deploy
// workflow runs its mode after it, and stops if the result is wrong:
//   public  every sitemap page can be indexed
//   hidden  turns every page into noindex, for staging
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { root } from './routes.mjs';

const dist = path.join(root, 'dist');
const robotsMeta = /(<meta name="(?:robots|googlebot)" content=")([^"]*)(")/g;

async function readPages() {
  const files = (await readdir(dist, { recursive: true })).filter((file) => file.endsWith('.html'));
  return Promise.all(
    files.map(async (file) => {
      const html = await readFile(path.join(dist, file), 'utf8');
      const route = `/${file.replaceAll('\\', '/').replace(/(\/?index)?\.html$/, '')}`;
      return { file, html, route };
    }),
  );
}

const directives = (html) => [...html.matchAll(robotsMeta)].map((match) => match[2]);
const isHidden = (content) => /\b(noindex|none)\b/.test(content);

async function findHiddenPages() {
  const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
  const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  if (!routes.length) return ['sitemap.xml lists no pages'];
  const pages = new Map((await readPages()).map((page) => [page.route, page.html]));
  return routes.filter((route) => {
    const found = directives(pages.get(route.replace(/(.)\/$/, '$1')) ?? '');
    return !found.length || found.some(isHidden);
  });
}

async function hidePages() {
  const pages = await readPages();
  if (!pages.length) return ['dist has no pages'];
  for (const page of pages) {
    page.html = page.html.replace(robotsMeta, '$1noindex, nofollow$3');
    await writeFile(path.join(dist, page.file), page.html);
  }
  return pages.filter((page) => !directives(page.html).length).map((page) => page.route);
}

const modes = { public: findHiddenPages, hidden: hidePages };
const mode = process.argv[2];
if (!Object.hasOwn(modes, mode)) throw new Error('Usage: node scripts/robots.mjs public|hidden');

const wrong = await modes[mode]();
console.log(wrong.length ? `not ${mode}: ${wrong.join(', ')}` : `robots: the site is ${mode}`);
if (wrong.length) process.exitCode = 1;
