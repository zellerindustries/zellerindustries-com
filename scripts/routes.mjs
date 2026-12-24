// The site's pages and the URL each one is served at.
import { globSync } from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');

const routeOf = (file) => `/${file.replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '')}`;

export const listPages = () =>
  globSync('**/*.html', { cwd: path.join(root, 'src/pages') })
    .map((name) => name.replaceAll('\\', '/'))
    .sort()
    .map((name) => ({ file: path.join(root, 'src/pages', name), name, route: routeOf(name) }));
