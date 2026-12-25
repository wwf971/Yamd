// The rules of the right-click menu of a list element (code-mirror/doc/behavior/context-menu.md):
// what the text becomes. The menu itself: code-mirror/test/ui/context-menu.ui.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { testStateBuild } from '../../src/test-util.js';
import { compDefine } from '../../src/comp/comp-define.js';
import { liveConfigBuild } from '../../src/live-config.js';
import { MDX_DOC, mdxDocOptions } from '../../src/builtin/mdx-doc/mdx-doc-options.js';
import { elementAt, elementToPanelGet, mdxDocItemMenuGet, panelToElementGet } from '../../src/builtin/mdx-doc/mdx-doc-list.js';

const config = liveConfigBuild({ compByName: { [MDX_DOC]: compDefine(() => null, mdxDocOptions) } });
const stateOf = (textWithCaret, format) => {
  const anchor = textWithCaret.indexOf('§');
  return { state: testStateBuild(textWithCaret.replace('§', ''), { format, config, anchor }), pos: anchor };
};
const entryOf = (textWithCaret, format = 'mdx') => {
  const { state, pos } = stateOf(textWithCaret, format);
  return mdxDocItemMenuGet(state, pos)?.entryList[0];
};
// the text with the element at § turned into a panel; and back
const toPanel = (textWithCaret, format = 'mdx') => {
  const { state, pos } = stateOf(textWithCaret, format);
  return state.update(elementToPanelGet(state, elementAt(state, pos))).state.doc.toString();
};
const back = (textWithCaret, format = 'mdx') => {
  const { state, pos } = stateOf(textWithCaret, format);
  return state.update(panelToElementGet(state, elementAt(state, pos))).state.doc.toString();
};

test('context-menu-2: the text of the element is the title, what it held the text of the panel; the rest as it was', () => {
  assert.equal(entryOf('- a§aa\n   - bbb\n').label, 'Turn into an MDX panel');
  assert.equal(toPanel('- a§aa\n   - bbb\n   - ccc\n- next\n'), '- ```mdx doc title=aaa\n  - bbb\n  - ccc\n  ```\n- next\n');
  // at a depth; numbered; indented with tabs, with four spaces
  assert.equal(toPanel('- x\n  - a§aa\n    - bbb\n      - ccc\n  - y\n'), '- x\n  - ```mdx doc title=aaa\n    - bbb\n      - ccc\n    ```\n  - y\n');
  assert.equal(toPanel('1. one\n2. t§wo\n   - bbb\n3. three\n'), '1. one\n2. ```mdx doc title=two\n   - bbb\n   ```\n3. three\n');
  assert.equal(toPanel('-\ta§aa\n\t- bbb\n\t\t- ccc\n'), '- ```mdx doc title=aaa\n  - bbb\n      - ccc\n  ```\n');
  // in Markdown: read as it was read
  assert.equal(toPanel('- a§aa\n  - bbb\n', 'md'), '- ```md doc title=aaa\n  - bbb\n  ```\n');
  // the innermost element of the line pressed on; nothing beside a list
  assert.equal(toPanel('- aaa\n  - b§bb\n'), '- aaa\n  - ```mdx doc title=bbb\n\n    ```\n');
  assert.equal(entryOf('pa§ra\n\n- a\n'), undefined);
});

test('context-menu-3: nothing is lost: what a title cannot show stays as the first line; more than a list stands in the panel', () => {
  // styles aside, the words; the signs of the text that are no style
  assert.equal(toPanel('- **a§aa** my_var `c` \\* 1\n  - bbb\n'), '- ```mdx doc title="aaa my_var c * 1"\n  - bbb\n  ```\n');
  assert.equal(toPanel('- see [l§ink](https://x.org) $a^2$\n  - bbb\n'), '- ```mdx doc title="see link a^2"\n  see [link](https://x.org) $a^2$\n  - bbb\n  ```\n');
  assert.equal(toPanel('- ![a§ shot|label](asset:1)\n'), '- ```mdx doc title="a shot"\n  ![a shot|label](asset:1)\n  ```\n');
  assert.equal(toPanel('- a§aa\n  second line\n\n  para\n\n  ```js\n  x\n  ```\n  - bbb\n\nafter\n'), '- ````mdx doc title=aaa\n  second line\n\n  para\n\n  ```js\n  x\n  ```\n  - bbb\n  ````\n\nafter\n');
  // a block beside the bullet, no text: no title
  assert.equal(toPanel('- ```js\n  x§\n  ```\n  - b\n'), '- ````mdx doc\n  ```js\n  x\n  ```\n  - b\n  ````\n');
  // a panel under it goes into the new one
  assert.equal(toPanel('- a§aa\n  - ```mdx doc title=in\n    - z\n    ```\n'), '- ````mdx doc title=aaa\n  - ```mdx doc title=in\n    - z\n    ```\n  ````\n');
  // a title that holds double quotes keeps them
  assert.equal(toPanel('- say "hi"§\n'), '- ```mdx doc title=\'say "hi"\'\n\n  ```\n');
});

test('context-menu-4, context-menu-5: nothing under it: an empty panel; a task keeps its box and its text', () => {
  assert.equal(toPanel('- a§aa\n- b\n'), '- ```mdx doc title=aaa\n\n  ```\n- b\n');
  assert.match(entryOf('- a§aa\n').description, /“aaa”, empty/);
  assert.equal(toPanel('- [ ] t§ask\n  - bbb\n- [ ] n\n'), '- [ ] task\n  ```mdx doc\n  - bbb\n  ```\n- [ ] n\n');
  assert.equal(toPanel('- [x] t§ask\n'), '- [x] task\n  ```mdx doc\n\n  ```\n');
});

test('context-menu-6: turned back, the list it was', () => {
  const same = [
    '- a§aa\n  - bbb\n    - ccc\n- next\n', '- a§aa\n', '- §\n  - bbb\n', '1. one\n2. t§wo\n   - bbb\n3. three\n', '- [ ] t§ask\n  - bbb\n- [ ] n\n', '- [x] t§ask\n',
    '- see [l§ink](https://x.org) $a^2$\n  - bbb\n', '- a§aa\n\n  para\n\n  ```js\n  x\n  ```\n\nafter\n', '- ```js\n  x§\n  ```\n  - b\n',
  ];
  for (const textWithCaret of same) {
    const text = textWithCaret.replace('§', '');
    const panel = toPanel(textWithCaret);
    const at = textWithCaret.indexOf('§');
    const lineFrom = text.lastIndexOf('\n', at - 1) + 1;
    const panelWithCaret = `${panel.slice(0, lineFrom + 2)}§${panel.slice(lineFrom + 2)}`;
    assert.equal(entryOf(panelWithCaret).label, 'Turn back into a list element', panel);
    assert.equal(back(panelWithCaret), text, panel);
  }
  // a backslash that changes nothing is not written again
  assert.equal(back(toPanel('- 2 \\* 3§\n').replace('- ', '- §')), '- 2 * 3\n');
  // one written by hand: its first paragraph stays apart from the title; what stands under it too
  assert.equal(back('- §```mdx doc title="A *b*"\n  para\n  ```\n  under\n'), '- A \\*b\\*\n\n  para\n\n  under\n');
});

test('context-menu-10: in a quote the entry says why it cannot be chosen; in the source of the text nothing is offered', () => {
  assert.match(entryOf('> - a§aa\n>   - b\n').whyDisabled, /quote/);
  assert.equal(mdxDocItemMenuGet(testStateBuild('- aaa\n', { format: 'mdx', config, mode: 'source' }), 3), null);
});
