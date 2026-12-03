// End-to-end acceptance checks against the built demo.
// Usage: npm run demo:build && npm run e2e   (needs the `playwright` package and a Chromium build)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PORT = 4179;
const BASE = `http://localhost:${PORT}/url-filter-state/`;

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--config', 'demo/vite.config.ts', '--port', String(PORT), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => d.toString().includes(String(PORT)) && resolve());
  server.on('exit', (code) => reject(new Error(`preview exited with ${code}`)));
  setTimeout(() => reject(new Error('preview did not start')), 20000);
});

const browser = await chromium.launch();
const results = [];
const check = async (name, fn) => {
  try {
    await fn();
    results.push(`  ✓ ${name}`);
  } catch (err) {
    results.push(`  ✗ ${name}\n    ${err.message}`);
    process.exitCode = 1;
  }
};

const snapshot = (page) =>
  page.evaluate(() => ({
    search: location.search,
    names: [...document.querySelectorAll('.product h3')].map((h) => h.textContent),
    summary: document.querySelector('.results-head')?.textContent,
    q: document.querySelector('input[type=search]').value,
  }));

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(BASE + '?utm_source=e2e');

  // Main workflow: type, filter, sort, page, collecting a snapshot after each committed change.
  const startLength = await page.evaluate(() => history.length);
  const states = [await snapshot(page)];
  await page.fill('input[type=search]', '');
  await page.type('input[type=search]', 'oak', { delay: 20 });
  await page.keyboard.press('Enter');
  states.push(await snapshot(page));
  await page.getByRole('button', { name: 'desk' }).click();
  states.push(await snapshot(page));
  await page.getByRole('button', { name: 'shelf' }).click();
  states.push(await snapshot(page));
  await page.getByRole('radio', { name: 'Price' }).click();
  states.push(await snapshot(page));
  await page.getByRole('button', { name: /Direction/ }).click();
  states.push(await snapshot(page));

  await check('typing "oak" adds exactly one history entry', async () => {
    const len = await page.evaluate(() => history.length);
    assert.equal(len - startLength, states.length - 1); // one entry per committed change
  });

  await check('unrelated parameters stay intact', async () => {
    for (const s of states) assert.match(s.search, /utm_source=e2e/);
  });

  await check('Back walks through every committed state, Forward replays them', async () => {
    for (let i = states.length - 2; i >= 0; i--) {
      await page.goBack({ waitUntil: 'commit' });
      assert.deepEqual(await snapshot(page), states[i]);
    }
    for (let i = 1; i < states.length; i++) {
      await page.goForward({ waitUntil: 'commit' });
      assert.deepEqual(await snapshot(page), states[i]);
    }
  });

  await check('opening a copied URL produces the same filters and results (ACC)', async () => {
    const last = states.at(-1);
    const fresh = await browser.newPage();
    await fresh.goto(BASE + last.search);
    assert.deepEqual(await snapshot(fresh), last);
    await fresh.close();
  });

  await check('a filter change resets pagination', async () => {
    await page.goto(BASE + '?page=3');
    await page.getByRole('button', { name: 'lamp' }).click();
    assert.equal(new URL(page.url()).searchParams.get('page'), null);
  });

  await check('an invalid page falls back to page one without discarding a valid query (ACC)', async () => {
    await page.goto(BASE + '?q=lamp&page=abc');
    const s = await snapshot(page);
    assert.equal(s.q, 'lamp');
    assert.match(s.summary, /Page 1 of/);
    assert.ok(s.names.length > 0 && s.names.every((n) => n.toLowerCase().includes('lamp')));
  });
} finally {
  await browser.close();
  server.kill();
}

console.log(`\nAcceptance checks against ${BASE}\n${results.join('\n')}\n`);
