// Opens every sitemap page in Chrome, dark and light, phone and desktop: accessibility violations,
// sideways overflow, broken or self links, invalid JSON-LD and console errors.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { root } from './routes.mjs';
import { startDistServer } from './serve-dist.mjs';

const port = 47_284;
const origin = `http://localhost:${port}`;
const schemes = ['dark', 'light'];
const widths = [320, 1280];

const sitemap = await readFile(path.join(root, 'dist/sitemap.xml'), 'utf8');
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const axe = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const linkStatus = new Map();

// Runs inside the page.
async function inspectPage() {
  const trim = (value) => value.replace(/(.)\/$/, '$1');
  const links = [...document.querySelectorAll('a[href]')].filter(
    (a) => a.origin === location.origin,
  );
  const isSelf = (a) =>
    trim(a.pathname) === trim(location.pathname) &&
    !a.search &&
    !a.getAttribute('href').includes('#');
  const isBroken = (script) => {
    try {
      JSON.parse(script.textContent);
      return false;
    } catch {
      return true;
    }
  };
  const report = await window.axe.run();
  return {
    violations: report.violations.map((v) => `${v.id} ${v.nodes[0].target.join(' ')}`),
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    badJsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].filter(isBroken)
      .length,
    selfLinks: links.filter(isSelf).map((a) => a.getAttribute('href')),
    links: links.map((a) => a.href),
  };
}

async function findBroken(page, links) {
  const broken = [];
  for (const link of links) {
    if (!linkStatus.has(link)) linkStatus.set(link, (await page.request.get(link)).status());
    if (linkStatus.get(link) >= 400) broken.push(link);
  }
  return broken;
}

async function checkRoute(page, route) {
  const response = await page.goto(origin + route);
  // evaluate() is not subject to the page's CSP, a script tag would be.
  await page.evaluate(axe);
  const { links, violations, overflow, badJsonLd, selfLinks } = await page.evaluate(inspectPage);
  const broken = await findBroken(page, links);
  return [
    ...(response.status() >= 400 ? [`status ${response.status()}`] : []),
    ...violations,
    ...(overflow ? ['scrolls sideways'] : []),
    ...(badJsonLd ? ['invalid JSON-LD'] : []),
    ...selfLinks.map((href) => `links to itself: ${href}`),
    ...broken.map((href) => `broken link: ${href}`),
  ];
}

async function checkAll(browser) {
  const findings = [];
  const page = await browser.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') findings.push(`${page.url()}: ${message.text().slice(0, 160)}`);
  });
  for (const colorScheme of schemes) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      for (const route of routes) {
        const problems = await checkRoute(page, route);
        findings.push(...problems.map((p) => `${route} (${colorScheme}, ${width}px): ${p}`));
      }
    }
  }
  return findings;
}

const stopServer = await startDistServer(port);
let browser;
try {
  // The installed Chrome: no browser or driver download.
  browser = await chromium.launch({ channel: 'chrome' });
  const findings = await checkAll(browser);
  console.log(findings.join('\n') || `${routes.length} pages clean`);
  if (findings.length) process.exitCode = 1;
} finally {
  await browser?.close();
  await stopServer();
}
