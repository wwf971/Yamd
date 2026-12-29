// What the browser checks share: the test page opened on the Playground, its
// document replaced by the text of the check, and ways to drive and read the
// live editor. The editor of the bench is window.cmtView (test/LiveBench.jsx).
// A page that is one bench (a host's, for the checks of a part of its own:
// check-ui.mjs) is taken as it is: it has no list of tests to choose from.

const PAPER = '.cmt-paper:not(.cmt-paper-source)';

export async function helperBuild(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(document.querySelector('.side-list-item-label') || window.cmtView), null, { timeout: 60000 });
  if (await page.locator('.side-list-item-label').count()) await page.locator('.side-list-item-label', { hasText: /^Playground$/ }).first().click();
  await page.waitForFunction(() => Boolean(window.cmtView), null, { timeout: 30000 });
  await page.waitForTimeout(300);

  const helper = {
    page,
    wait: (ms) => page.waitForTimeout(ms),
    // the whole text of the document, given and read
    async textSet(text) {
      await page.evaluate((value) => {
        const view = window.cmtView;
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value }, selection: { anchor: 0 }, filter: false });
      }, text);
      await page.waitForTimeout(250);
    },
    text: () => page.evaluate(() => window.cmtView.state.doc.toString()),
    // the caret put at a position of the text: the first place of a needle, and an offset
    async caretAt(needle, offset = 0) {
      await page.evaluate(([value, add]) => {
        const view = window.cmtView;
        const index = view.state.doc.toString().indexOf(value);
        if (index < 0) throw new Error(`not in the text: ${JSON.stringify(value)}`);
        view.focus();
        view.dispatch({ selection: { anchor: index + add } });
      }, [needle, offset]);
      await page.waitForTimeout(150);
    },
    // where the caret is: { head, anchor, line, before, after }
    caret: () => page.evaluate(() => {
      const view = window.cmtView;
      const range = view.state.selection.main;
      const line = view.state.doc.lineAt(range.head);
      return { head: range.head, anchor: range.anchor, line: line.text, before: line.text.slice(0, range.head - line.from), after: line.text.slice(range.head - line.from) };
    }),
    async key(name) {
      await page.keyboard.press(name);
      await page.waitForTimeout(150);
    },
    async type(text) {
      await page.keyboard.type(text);
      await page.waitForTimeout(200);
    },
    // the box of the first element of the live document matching a selector, or null
    box: (selector) => page.evaluate(([paper, sel]) => {
      const el = document.querySelector(`${paper} ${sel}`);
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height, text: el.textContent };
    }, [PAPER, selector]),
    // the rows of the live document, in order: { text, top, bottom, className }
    rowList: () => page.evaluate((paper) => [...document.querySelectorAll(`${paper} .cm-content > *`)].map((el) => {
      const rect = el.getBoundingClientRect();
      return { text: el.textContent, top: rect.top, bottom: rect.bottom, className: el.className };
    }), PAPER),
    // a press at a point, moved to another and let go there. onOver: run with
    // the pointer still down over the second point; isGivenUp: Escape instead
    // of letting go there
    async drag(from, to, { onOver, isGivenUp = false } = {}) {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 4, from.y + 6, { steps: 2 });
      await page.mouse.move(to.x, to.y, { steps: 6 });
      await page.waitForTimeout(80);
      if (onOver) await onOver();
      if (isGivenUp) await page.keyboard.press('Escape');
      await page.mouse.up();
      await page.waitForTimeout(200);
    },
    // what is shown while a thing is dragged: the mark where it goes, its name, why not
    dragShown: () => page.evaluate(() => {
      const mark = document.querySelector('.lv-drop-mark');
      const rect = mark?.getBoundingClientRect();
      return {
        mark: mark ? { type: /is-(\w+)/.exec(mark.className)[1], left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null,
        name: document.querySelector('.lv-drag-ghost-name')?.textContent ?? null,
        why: document.querySelector('.lv-drag-ghost-why')?.textContent ?? '',
      };
    }),
    // what is drawn now, and what is drawn of the same text opened anew: they must be one.
    // answers the first row that differs, or null
    async drawnAnewDiffer() {
      // (without the bars floating over things: what they offer waits for a picture to load)
      const rowsGet = () => page.evaluate((paper) => [...document.querySelectorAll(`${paper} .cm-content > *`)].map((el) => {
        const row = el.cloneNode(true);
        for (const bar of row.querySelectorAll('.lv-comp-bar')) bar.remove();
        return `${[...el.classList].filter((name) => /^lv-/.test(name)).sort().join('.')} ${JSON.stringify(row.textContent)}`;
      }), PAPER);
      const { head } = await helper.caret();
      const drawn = await rowsGet();
      const text = await helper.text();
      await helper.textSet('');
      await helper.textSet(text);
      await page.evaluate((at) => window.cmtView.dispatch({ selection: { anchor: at } }), head);
      await page.waitForTimeout(150);
      const anew = await rowsGet();
      const index = anew.findIndex((row, at) => row !== drawn[at]);
      if (index < 0 && anew.length === drawn.length) return null;
      return { row: Math.max(index, 0) + 1, drawn: drawn[Math.max(index, 0)], anew: anew[Math.max(index, 0)], rowCount: [drawn.length, anew.length] };
    },
    // the caret drawn beside a unit, as tall as it: its box, or null
    unitCaret: () => helper.box('.lv-unit-caret'),
    async click(x, y) {
      await page.mouse.click(x, y);
      await page.waitForTimeout(200);
    },
  };
  return helper;
}

// the assertions of a check: a failure says what was expected and what was seen
export function expect(isTrue, message) {
  if (!isTrue) throw new Error(message);
}

// a name or a title typed where it stands (src/comp/TextInPlace.js): at rest the text itself; pressed, an editor of
// plain words over it (src/comp/words-view.js). Driven and read as a field is
export function wordsField(page, selector) {
  const el = () => page.locator(selector).first();
  const isOpen = () => el().evaluate((one) => one.classList.contains('is-open'));
  const field = {
    count: () => page.locator(selector).count(),
    box: () => el().boundingBox(),
    click: async () => { await el().click(); await page.waitForTimeout(80); },
    // what it holds: '' where it shows its placeholder
    value: () => el().evaluate((one) => {
      const line = one.querySelector('.cm-line');
      if (line) return line.querySelector('.cm-placeholder') ? '' : line.textContent;
      const size = one.parentElement.querySelector('.lv-label-input-size');
      return size.classList.contains('is-empty') ? '' : size.textContent;
    }),
    placeholder: () => el().evaluate((one) => (one.querySelector('.cm-placeholder') ?? one.parentElement.querySelector('.lv-label-input-size.is-empty'))?.textContent ?? ''),
    fill: async (text) => {
      if (!(await isOpen())) await field.click();
      await page.keyboard.press('ControlOrMeta+a');
      if (text) await page.keyboard.type(text);
      else await page.keyboard.press('Backspace');
      await page.waitForTimeout(80);
    },
    press: async (key) => { await page.keyboard.press(key); await page.waitForTimeout(80); },
  };
  return field;
}
export const near = (a, b, tolerance = 2) => Math.abs(a - b) <= tolerance;

// the caret the reader sees, of the editor that has the focus (the document, or
// one inside it): { shown, line, col }. shown: how many are seen, the browser's
// own and the one drawn beside a unit (core/unit.js); it must be one. line: of
// that editor's text, from 1. null: no editor has the focus
export const caretSeen = (page) => page.evaluate(() => {
  const el = document.activeElement;
  if (!el?.classList.contains('cm-content')) return null;
  const view = (el.cmTile ?? el.cmView).view;
  const { head } = view.state.selection.main;
  const line = view.state.doc.lineAt(head);
  const isOwnSeen = !/^(?:transparent|rgba\(.*, 0\))$/.test(getComputedStyle(el).caretColor) && el.contains(getSelection().focusNode);
  const drawnCount = [...el.parentElement.querySelectorAll(':scope > .lv-unit-caret-layer > .lv-unit-caret')].filter((one) => one.getBoundingClientRect().height > 0).length;
  return { shown: (isOwnSeen ? 1 : 0) + drawnCount, line: line.number, col: head - line.from };
});

// the top of a word on the screen, in the live document (the first one found)
export const wordTop = (page, word, root = PAPER) => page.evaluate(([rootSel, needle]) => {
  const rootEl = document.querySelector(rootSel);
  if (!rootEl) return null;
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const index = node.textContent.indexOf(needle);
    if (index < 0) continue;
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + needle.length);
    return range.getBoundingClientRect().top;
  }
  return null;
}, [root, word]);

// the format or the mode of the bench: Markdown, MDX; Edit, View, Source
export async function benchSet(helper, label) {
  await helper.page.locator('.tester-panel-actions').getByText(label, { exact: true }).first().click();
  await helper.wait(300);
}
