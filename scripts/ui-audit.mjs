// Captures real screenshots of every implemented page at six viewports and
// measures horizontal overflow and broken images. Run against local test stack.
// Usage: node scripts/ui-audit.mjs
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const base = process.env.AUDIT_BASE_URL ?? 'http://127.0.0.1:5174';
const outDir = resolve('docs/screenshots');
const viewports = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const publicPages = [
  { name: 'discover', path: '/' },
  { name: 'login', path: '/login' },
];
const authPages = [
  { name: 'library', path: '/library' },
  { name: 'game-detail', path: '/games/999000001' },
  { name: 'journal', path: '/journal' },
  { name: 'analytics', path: '/analytics' },
  { name: 'recommendations', path: '/recommendations' },
  { name: 'collections', path: '/collections' },
  { name: 'collection-detail', path: '/collections', dynamicCollection: true },
  { name: 'feed', path: '/feed' },
  { name: 'notifications', path: '/notifications' },
  { name: 'people', path: '/people' },
  { name: 'profile', path: '/people/demo_player' },
  { name: 'profile-peer', path: '/people/pixel_peer' },
  { name: 'settings', path: '/settings' },
  { name: 'admin', path: '/admin' },
];

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const findings = [];

async function measure(page) {
  return page.evaluate(() => {
    const brokenImages = [...document.images]
      .filter((image) => image.complete && image.naturalWidth === 0)
      .map((image) => image.getAttribute('src'))
      .filter(Boolean);
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    const offenders = [];
    if (overflow > 1) {
      for (const element of document.querySelectorAll('body *')) {
        const rect = element.getBoundingClientRect();
        if (rect.right > window.innerWidth + 1 && rect.width > 0)
          offenders.push(
            `${element.tagName.toLowerCase()}.${String(element.className || '')
              .split(' ')
              .slice(0, 2)
              .join('.')}`,
          );
      }
    }
    return {
      overflow: Math.max(0, Math.round(overflow)),
      brokenImages,
      offenders: [...new Set(offenders)].slice(0, 6),
      heading: document.querySelector('h1')?.textContent?.trim() ?? '',
    };
  });
}

// ---------- Public pages (signed out) ----------
{
  const context = await browser.newContext({ baseURL: base, viewport: viewports[0] });
  const page = await context.newPage();
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const target of publicPages) {
      try {
        await page.goto(target.path, { waitUntil: 'networkidle', timeout: 30000 });
        await page.waitForTimeout(400);
        const metrics = await measure(page);
        if (metrics.overflow > 1 || metrics.brokenImages.length > 0)
          findings.push({
            page: target.name,
            viewport: `${viewport.width}x${viewport.height}`,
            ...metrics,
          });
        await page.screenshot({
          path: resolve(outDir, `${target.name}-${viewport.width}x${viewport.height}.png`),
          fullPage: true,
        });
      } catch (error) {
        findings.push({
          page: target.name,
          viewport: `${viewport.width}x${viewport.height}`,
          error: error instanceof Error ? error.message.split('\n')[0] : String(error),
        });
      }
    }
  }
  await context.close();
}

// ---------- Signed-in pages ----------
const context = await browser.newContext({ baseURL: base, viewport: viewports[0] });
const page = await context.newPage();
await page.goto('/login');
await page.getByLabel('Email address').fill('demo.visual@gamelog.test');
await page.getByLabel('Password', { exact: true }).fill('visual-audit-password-123');
await page.getByRole('button', { name: 'Sign in', exact: true }).click();
await page.getByRole('heading', { name: 'My library.' }).waitFor({ timeout: 15000 });

let collectionPath = '/collections';
await page.goto('/collections', { waitUntil: 'networkidle' });
const collectionHref = await page
  .locator('a[href^="/collections/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
if (collectionHref) collectionPath = collectionHref;

for (const viewport of viewports) {
  await page.setViewportSize(viewport);
  for (const target of authPages) {
    const path = target.dynamicCollection ? collectionPath : target.path;
    try {
      await page.goto(path, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(450);
      const metrics = await measure(page);
      if (metrics.overflow > 1 || metrics.brokenImages.length > 0)
        findings.push({
          page: target.name,
          viewport: `${viewport.width}x${viewport.height}`,
          ...metrics,
        });
      await page.screenshot({
        path: resolve(outDir, `${target.name}-${viewport.width}x${viewport.height}.png`),
        fullPage: true,
      });
    } catch (error) {
      findings.push({
        page: target.name,
        viewport: `${viewport.width}x${viewport.height}`,
        error: error instanceof Error ? error.message.split('\n')[0] : String(error),
      });
    }
  }
}

await writeFile(resolve('.local/ui-audit.json'), JSON.stringify({ findings }, null, 2));
console.log(
  JSON.stringify(
    { captures: (publicPages.length + authPages.length) * viewports.length, findings },
    null,
    2,
  ),
);
await browser.close();
