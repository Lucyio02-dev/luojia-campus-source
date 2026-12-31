import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {offlineName} from '../scripts/release-version.mjs';

// CI runners render WebGL in software. Keep the original scene and CSS layout,
// use fewer physical pixels, and leave full interaction coverage to npm test.
const offline = !process.env.TEST_URL;
const url = process.env.TEST_URL || pathToFileURL(offlineName).href;
const mode = offline ? 'offline-desktop' : 'site-touch';
const viewport = offline ? {width: 1120, height: 720} : {width: 393, height: 852};
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
const report = {mode, viewport, browser: browser.version(), errors: [], requests: 0, passed: false};
try {
  const page = await browser.newPage({
    viewport, deviceScaleFactor: 0.5, hasTouch: !offline, isMobile: !offline, offline
  });
  page.setDefaultTimeout(90000);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' || m.text().includes('OUT_OF_MEMORY')) report.errors.push(m.text().slice(0, 300));
  });
  page.on('request', r => {
    if (/^https?:/.test(r.url())) {
      report.requests++;
      if (!r.url().startsWith(url)) report.errors.push('Unexpected URL: ' + r.url());
    }
  });
  page.on('requestfailed', r => report.errors.push(r.failure()?.errorText + ' ' + r.url().slice(0, 140)));
  page.on('response', r => {
    if (r.status() >= 400) report.errors.push(r.status() + ' ' + r.url().slice(0, 140));
  });
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await page.waitForSelector('body[data-ready="true"], #loading button', {state: 'attached', timeout: 150000});
  assert.equal(await page.getAttribute('body', 'data-ready'), 'true', await page.textContent('#loadlabel'));
  report.webgl2 = await page.locator('#view').evaluate(canvas => {
    const gl = canvas.getContext('webgl2');
    return Boolean(gl && !gl.isContextLost() && gl.drawingBufferWidth && gl.drawingBufferHeight);
  });
  assert.ok(report.webgl2);
  assert.equal(await page.textContent('#spot'), '九一二操场');
  assert.equal(await page.textContent('#count'), '25');
  assert.equal(await page.getAttribute('#detail', 'aria-pressed'), 'false');
  const activate = selector => offline ? page.click(selector) : page.tap(selector);
  await activate(offline ? '#places' : '#mini');
  await activate('[data-zone="2"]');
  await page.locator('#profile svg').waitFor();
  assert.equal(await page.locator('#trails button').count(), 8);
  await activate('#trails button:nth-child(6)');
  await page.locator('#profile').filter({hasText: /913 m/}).waitFor();
  assert.ok(offline ? report.requests === 0 : report.requests > 0);
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  await browser.close();
  await mkdir('shots', {recursive: true});
  await writeFile('shots/interface-ci-' + mode + '.json', JSON.stringify(report, null, 2));
  console.log(report);
}
