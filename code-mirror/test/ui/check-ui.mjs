// The browser checks of the expected behavior (code-mirror/doc/behavior/README.md):
// each *.ui.mjs of this folder lists checks by the id of the rule they hold;
// each check runs on the test page opened anew, on a text of its own.
//
//   pnpm check:ui                 every check
//   pnpm check:ui divider         the checks of one file (divider.ui.mjs)
//   pnpm check:ui divider-4       the checks of one rule
//
// The test page must be served: launch-dev yamd, or another address in
// YAMD_UI_URL. A check fails on what it asserts, and on any message of the
// editor's own checks in the console ("[live-editor] …": something moved).
//
// A HOST CHECKS A PART OF ITS OWN THE SAME WAY (a feature it adds to the editor): its checks lie
// in a folder of its own, YAMD_UI_DIR, and run on a page of its own that shows the bench of the
// test page (src/test-kit.js LiveBench), YAMD_UI_URL. Such a page is one bench: the checks open
// on it as it is. What the checks of this folder share (ui-helper.mjs: expect, near, benchSet, …)
// is given to a host's checks as globalThis.yamdUiKit, since they lie outside this package.
//
// The checks run in the Chromium Playwright brings, which can be years older
// than the browser people use: YAMD_UI_CHANNEL=chrome (or msedge) runs them in
// the one installed on this desk, headless too. YAMD_UI_BROWSER=firefox runs them in the Firefox
// Playwright brings: where the caret is and where a letter goes differ most there (src/core/caret.js).

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as kit from './ui-helper.mjs';

const { helperBuild } = kit;
const dir = process.env.YAMD_UI_DIR ? path.resolve(process.env.YAMD_UI_DIR) : path.dirname(fileURLToPath(import.meta.url));
globalThis.yamdUiKit = kit;
const url = process.env.YAMD_UI_URL || 'http://localhost:45471/?portal=code-mirror';
const filter = process.argv[2] || '';

let chromium;
let firefox;
try {
  ({ chromium, firefox } = await import('playwright'));
} catch {
  console.error('Playwright is needed: pnpm add -D playwright, then npx playwright install chromium');
  process.exit(2);
}

try {
  await fetch(url);
} catch {
  console.error(`The test page is not served at ${url}: start it (launch-dev yamd), or give its address in YAMD_UI_URL`);
  process.exit(2);
}

const checkList = [];
for (const file of (await readdir(dir)).filter((name) => name.endsWith('.ui.mjs')).sort()) {
  const thing = file.replace(/\.ui\.mjs$/, '');
  if (filter && filter !== thing && !filter.startsWith(`${thing}-`)) continue;
  const module = await import(pathToFileURL(path.join(dir, file)).href);
  for (const check of module.checkList) {
    if (filter && filter !== thing && filter !== check.id) continue;
    checkList.push(check);
  }
}
if (checkList.length === 0) {
  console.error(`No check matches "${filter}"`);
  process.exit(2);
}

const isFirefox = process.env.YAMD_UI_BROWSER === 'firefox';
const browser = isFirefox ? await firefox.launch() : await chromium.launch(process.env.YAMD_UI_CHANNEL ? { channel: process.env.YAMD_UI_CHANNEL } : {});
if (isFirefox || process.env.YAMD_UI_CHANNEL) console.log(`in ${isFirefox ? 'firefox' : process.env.YAMD_UI_CHANNEL} ${browser.version()}`);
let failCount = 0;
for (const check of checkList) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1200 } });
  const messageList = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('[live-editor]')) messageList.push(message.text());
  });
  page.on('pageerror', (error) => messageList.push(`page error: ${error.message}`));
  let problem = '';
  try {
    const helper = await helperBuild(page, url);
    await check.run(helper);
    await page.waitForTimeout(150);
    if (messageList.length > 0) problem = messageList.join('\n');
  } catch (error) {
    problem = error.message;
  }
  await page.close();
  if (problem) {
    failCount += 1;
    console.log(`FAIL ${check.id}  ${check.title}\n     ${problem.split('\n').join('\n     ')}`);
  } else {
    console.log(`ok   ${check.id}  ${check.title}`);
  }
}
await browser.close();
console.log(`\n${checkList.length - failCount} passed, ${failCount} failed`);
process.exit(failCount > 0 ? 1 : 0);
