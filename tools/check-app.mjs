// Drives the real app in Chrome and checks the main journeys, accessibility
// (axe) and offline use. Also takes the README screenshots.
//   npm run check
// Needs npm run setup and Google Chrome. Uses a tone, not speech, as the
// microphone, so it checks the plumbing and not caption accuracy.

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from './serve.mjs';

const PORT = 8096;
const URL_APP = `http://localhost:${PORT}/app/`;
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const SHOTS = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
const PHONE = { viewport: { width: 390, height: 844 }, permissions: ['microphone', 'clipboard-read', 'clipboard-write'], bypassCSP: false };

let server = await startServer(PORT);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

async function open(options = {}, storage = {}) {
  const context = await browser.newContext({ ...PHONE, ...options });
  await context.addInitScript((items) => {
    for (const [k, v] of Object.entries(items)) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v));
  }, storage);
  const page = await context.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.problems.push(m.text()); });
  await page.goto(URL_APP);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function accessible(page, name) {
  if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(`(() => { ${await (await import('node:fs/promises')).readFile(AXE, 'utf8')} })()`);
  const { violations } = await page.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  assert.deepEqual(violations.map((v) => `${name}: ${v.id} ${v.nodes.map((n) => n.target).join(' ')}`), []);
  // Nothing sideways, and every control at least 48 px in one direction and 44 in the other.
  const layout = await page.evaluate(() => ({
    wide: document.documentElement.scrollWidth - innerWidth,
    small: [...document.querySelectorAll('button, .choice, .switch, input:not([type=radio], [type=checkbox], [type=file])')]
      .filter((n) => n.checkVisibility()).map((n) => [n.id || n.textContent, n.getBoundingClientRect()])
      .filter(([, r]) => Math.min(r.width, r.height) < 48).map(([id, r]) => `${id} ${r.width}x${r.height}`),
  }));
  assert.ok(layout.wide <= 0, `${name} scrolls sideways by ${layout.wide}px`);
  assert.deepEqual(layout.small, [], `${name}: small controls`);
}

const shot = (page, name) => page.screenshot({ path: `${SHOTS}${name}.png` });
const nav = (page, name) => page.click(`[data-go=${name}]`);
const lines = (page) => page.locator('#lines li');
const finished = (page) => page.waitForFunction(() => !document.body.classList.contains('live'), null, { timeout: 40000 });

// Dialogs report their result just after closing, so wait for the change.
const shows = (page, selector, text) => page.locator(selector).filter({ hasText: text }).first().waitFor({ timeout: 5000 });

const checks = {
  async 'demo captions, then fix a line'() {
    const page = await open();
    await accessible(page, 'home');
    await shot(page, '01-home');
    await page.click('#demo');
    await page.waitForFunction(() => document.querySelectorAll('#lines li').length >= 3 && document.getElementById('partial').textContent.length > 12);
    await shot(page, '02-captions');
    await accessible(page, 'live');
    await finished(page);
    assert.equal(await lines(page).count(), 6);
    assert.match(await lines(page).nth(0).innerText(), /photosynthesis का chapter/);
    assert.equal(await page.locator('#lines .unsure').innerText(), 'diagram');

    await lines(page).nth(3).locator('.fix').click();
    await page.locator('#fix-words button.unsure').click();
    await page.fill('#fix-word', 'flowchart');
    await accessible(page, 'fix');
    await shot(page, '03-fix');
    await page.keyboard.press('Enter');
    await shows(page, '#lines li:nth-child(4)', 'flowchart');
    assert.equal(await page.evaluate(() => document.activeElement.closest('li') === document.querySelectorAll('#lines li')[3]), true, 'focus returns to the line');

    // Move a line to a new, named person; then cancel an edit.
    await lines(page).nth(5).locator('.fix').click();
    await page.click('#fix-people .choice:last-child');
    await page.fill('#fix-name', 'Ravi');
    await page.click('#fix button.solid');
    await shows(page, '#lines li:nth-child(6)', 'Ravi');
    await lines(page).nth(0).locator('.fix').click();
    await page.fill('#fix-name', 'Nobody');
    await page.keyboard.press('Escape');
    assert.doesNotMatch(await page.innerText('#lines'), /Nobody/);

    // The corrected word was remembered; the demo itself was not saved.
    await nav(page, 'words');
    assert.match(await page.innerText('#word-list'), /flowchart/);
    await nav(page, 'saved');
    assert.equal(await page.locator('#saved-list li').count(), 2);
    return page;
  },

  async 'saved captions'() {
    const page = await open();
    await nav(page, 'saved');
    await accessible(page, 'saved');
    await shot(page, '04-saved');
    await page.click('#saved-list li:first-child button');
    await accessible(page, 'transcript');
    await shot(page, '05-transcript');
    await page.click('#copy');
    await page.waitForFunction(() => document.getElementById('toast').textContent);
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^Meera: .*meeting/);
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#save-srt')]);
    assert.equal(file.suggestedFilename(), 'Project-meeting.srt');
    await page.click('#delete');
    await accessible(page, 'confirm');
    await page.keyboard.press('Enter'); // the safe button has focus
    assert.equal(await page.innerText('#transcript-title'), 'Project meeting');
    await page.click('#delete');
    await page.click('#confirm .danger');
    await shows(page, '#toast', 'Deleted');
    assert.equal(await page.locator('#saved-list li').count(), 1);
    return page;
  },

  async 'words and settings'() {
    const page = await open();
    await nav(page, 'words');
    await accessible(page, 'words');
    await page.click('#add-word button');
    assert.notEqual(await page.innerText('#word-error'), '');
    await page.fill('#heard', 'ठंडा पर');
    await page.fill('#written', 'Thunderbird');
    await page.keyboard.press('Enter');
    assert.match(await page.innerText('#word-list'), /Thunderbird/);
    await page.click('#packs .switch:first-child');
    await page.evaluate(() => scrollTo(0, 0));
    await shot(page, '06-words');
    await nav(page, 'settings');
    await accessible(page, 'settings');
    await shot(page, '07-settings');
    await page.click('[data-setting=theme] .choice:last-child');
    await page.click('[data-setting=script] .choice:nth-child(2)');
    await page.click('[data-setting=language] .choice:last-child');
    await accessible(page, 'settings, bright, Hindi');
    await page.reload();
    assert.equal(await page.getAttribute('html', 'lang'), 'hi');
    await page.click('#demo');
    await finished(page);
    assert.match(await page.innerText('#lines'), /aaj ham photosynthesis/);
    await accessible(page, 'captions, bright, Hindi');
    await shot(page, '08-bright-hindi');
    return page;
  },

  async 'largest text on a small phone, sideways, and on a computer'() {
    const page = await open({ viewport: { width: 320, height: 568 } }, { 'bolo.settings': { textSize: 64 } });
    await accessible(page, 'small home');
    await page.click('#demo');
    await finished(page);
    await accessible(page, 'small captions');
    await nav(page, 'settings');
    await accessible(page, 'small settings');
    await page.setViewportSize({ width: 740, height: 360 });
    await nav(page, 'captions');
    await accessible(page, 'sideways');
    assert.ok(await page.evaluate(() => document.getElementById('scroller').clientHeight > 90));
    await page.setViewportSize({ width: 1280, height: 800 });
    await accessible(page, 'computer');
    await shot(page, '09-computer');
    return page;
  },

  async 'microphone, blocked microphone, and an unreadable file'() {
    const page = await open();
    await page.click('#toggle');
    await page.waitForFunction(() => document.querySelectorAll('#level .on').length > 0, null, { timeout: 40000 });
    await page.click('#toggle');
    await finished(page);
    await page.setInputFiles('#file', { name: 'notes.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not audio') });
    await page.waitForFunction(() => document.getElementById('status').dataset.tone === 'error');
    assert.match(await page.innerText('#status'), /could not be read/);
    await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
    await page.click('#toggle');
    await page.waitForFunction(() => /blocked/.test(document.getElementById('status').textContent));
    await accessible(page, 'error');

    const fresh = await open();
    await fresh.route('**/model-hi.tar.gz', (route) => route.fulfill({ status: 404 }));
    await fresh.click('#toggle');
    await fresh.waitForFunction(() => /not installed/.test(document.getElementById('status').textContent));
    await fresh.context().close();
    return page;
  },
};

let failed = 0;
async function runCheck(name, check) {
  try {
    const page = await check();
    assert.deepEqual(page.problems, [], 'errors in the console');
    await page.context().close();
    console.log(`ok      ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAILED  ${name}\n${err.message}`);
  }
}
await Promise.all(Object.entries(checks).map(([name, check]) => runCheck(name, check)));

await runCheck('works with the server gone (offline)', async () => {
  const page = await open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now served through the service worker
  await page.click('#toggle');
  await page.waitForFunction(() => document.querySelectorAll('#level .on').length > 0, null, { timeout: 40000 });
  await page.click('#toggle');
  await finished(page);
  page.problems.length = 0;
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  server = null;
  await page.reload();
  await page.click('#toggle');
  await page.waitForFunction(() => document.querySelectorAll('#level .on').length > 0 || document.getElementById('status').dataset.tone === 'error', null, { timeout: 40000 });
  assert.notEqual(await page.getAttribute('#status', 'data-tone'), 'error', await page.innerText('#status'));
  await page.click('#toggle');
  await finished(page);
  page.problems = page.problems.filter((p) => !/ERR_CONNECTION_REFUSED/.test(p));
  return page;
});

await browser.close();
server?.close();
process.exitCode = failed ? 1 : 0;
