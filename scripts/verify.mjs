// Everything to run before committing, stopping at the first failure.
import { execFileSync } from 'node:child_process';
import { root } from './routes.mjs';

const steps = [
  'icons',
  'format:check',
  'lint',
  'layout:check',
  'sitemap:check',
  'check:pages',
  'robots:check',
];
const manager = process.env.npm_execpath;
const viaNode = /\.[cm]?js$/.test(manager);

for (const step of steps) {
  console.log(`\n== ${step}`);
  const args = viaNode ? [manager, 'run', step] : ['run', step];
  try {
    execFileSync(viaNode ? process.execPath : manager, args, { cwd: root, stdio: 'inherit' });
  } catch {
    console.error(`\nverify failed at ${step}`);
    process.exit(1);
  }
}
