import React from 'react';
import { LiveBench } from './LiveBench.jsx';
import { testConfig, testConfigFrontmatter, testConfigKind, testConfigMode, testConfigTrigger } from './test-config.js';
import DOC_PLAYGROUND from './doc/playground.mdx?raw';
import DOC_MARKDOWN_INLINE from './doc/markdown-inline.md?raw';
import DOC_MARKDOWN_BLOCK from './doc/markdown-block.md?raw';
import DOC_LIST_ELEMENT from './doc/list-element.md?raw';
import DOC_LIST_EDIT from './doc/list-edit.md?raw';
import DOC_MDX_COMP from './doc/mdx-comp.mdx?raw';
import DOC_MDX_LIST from './doc/mdx-list.mdx?raw';
import DOC_MDX_SLASH from './doc/mdx-slash.mdx?raw';
import DOC_CONFIG_MODE from './doc/config-mode.mdx?raw';
import DOC_SLASH_TRIGGER from './doc/slash-trigger.md?raw';
import DOC_MARKDOWN_FRONTMATTER from './doc/markdown-frontmatter.md?raw';
import DOC_CODE_VIEW from './doc/code-view.md?raw';
import DOC_CONFIG_KIND from './doc/config-kind.md?raw';
import { TestPackageLinked, TestPackageLoaded } from './TestPackage.jsx';
import { TestDraft } from './TestDraft.jsx';
import { TestPicture } from './TestPicture.jsx';
import './test-cm.css';

// The tests of the CodeMirror version, as the tester shows them: a tree of
// groups, each test one document on the bench (LiveBench) with what to
// check written above it. A test is data: its document, its format, its
// config, its checks.
const testList = [
  {
    key: 'cm-playground',
    label: 'Playground',
    description: 'One document with a bit of everything. Switch its format and its mode, type in the document or in its source.',
    text: DOC_PLAYGROUND,
    format: 'mdx',
    isFormatSwitched: true,
  },
  { key: 'cm-group-markdown', label: 'Markdown' },
  {
    key: 'cm-markdown-inline',
    parentKey: 'cm-group-markdown',
    label: 'Things in a line',
    description: 'Bold, italic, code, links, images, formulas: drawn, their marks never shown, so nothing moves when the caret comes. A style is given and taken away in the bar above the text.',
    text: DOC_MARKDOWN_INLINE,
    format: 'md',
    tryList: [
      'Click into bold text: nothing moves, and the bar above it shows Bold pressed. Press Bold there: the word is no longer bold.',
      'Move the caret through a line with the arrow keys: every press moves it one letter on the screen, also across bold and links.',
      'Select a few words and press Ctrl or Cmd + B (I italic, U underline, E code, Shift + X struck, Shift + H marked), or the buttons of the bar. Styles stack: B, U, I, then B again leaves the words italic and underlined.',
      'At the end of a sentence press Ctrl or Cmd + B, then type: what you type is bold. Press it again: what follows is not.',
      'Put the caret at the end of bold text and type a space, then a word: the word is bold too and no star is ever shown (see the source: the closing stars move after the word).',
      'Make "2" bold, type "/" at its end: the slash menu opens; Escape, then type "2": "**2/2**", never "**2/**2" with its stars shown.',
      'Click into a link: its address is in the bar, to be changed (Enter) or opened. Select words and press Ctrl or Cmd + K to make a link.',
      'Delete the letters of bold text one by one: with the last one its marks go too. The marks themselves cannot be typed in or deleted.',
      'Click the formula: its LaTeX is in a field below it, the formula follows what is typed; Enter writes, Escape leaves it. Click the picture: the caret beside it, as tall as it (the test Pictures has more).',
    ],
  },
  {
    key: 'cm-markdown-block',
    parentKey: 'cm-group-markdown',
    label: 'Blocks',
    description: 'Headings, quotes, a rule, a code block, a table, a formula on lines of its own.',
    text: DOC_MARKDOWN_BLOCK,
    format: 'md',
    tryList: [
      'Click left of the code block and type "- ": the code block is the text of a new item, beside its bullet, as large as any bullet. Drag it by its grip between other blocks: a block again.',
      'Caret at the start of the code, Left: the caret before the block, as tall as it; Left again: the line above; Right: before the block again, then the code. At the end of the code, Right: after the block.',
      'Click a heading: nothing moves, its # is never shown, and the bar offers its level (H1, H2, H3, ¶ for a paragraph). Backspace at its start makes it a paragraph.',
      'Type "## " at the start of an empty line: the line becomes a heading of level two at once.',
      'The fences of the code block are never shown: its language is on its label (click it to change it, the cross takes the block away). Backspace at the start of its first line does nothing; a selection from the text above into it, deleted, leaves the block whole.',
      'Enter at the end of the last line of code: out of the block, the caret on a line under it. Shift + Enter there adds a line of code.',
      'Click to the right of the code block (beside its card): the caret after it, as tall as the block; Right at the end of its last line goes there too. Type: the text goes under the block.',
      'Click a cell of the table: the Cells edit, a field over that cell, as large as it; nothing moves. Type, Tab to the next cell (Tab at the last cell makes a row), Enter to the cell below, Escape to leave. Whatever is typed (a pipe too), it stays a table: see the source.',
      'In a cell, Ctrl or Cmd + B, then a word: bold; a space, then another word: still bold, no star shown. /math: a formula in the cell. Leave the cell: it is drawn with its style and its formula. The slash menu of a cell offers only what stands in a line.',
      'Put the caret at the end of the quote, Enter twice, type: the text is a paragraph of its own right under the quote, never more of the quote. The source has a blank line between; the page shows none.',
      'Move the pointer over the table and choose Grid in its bar: click a cell, then Row Add above / Add below / Remove, Column Add left / Add right / Remove, Align. The bar floats above the table: nothing moves when it opens.',
      'Click to the right of the table: the caret right after it, drawn beside the table as tall as it. Type: the text stands right under the table, never a row of it. Backspace right after the table takes it away whole.',
      'With the console open (F12), open every edit of this page: none may say "[live-editor] … moved" or "changed its height".',
      'Click the formula: its field opens below it, and nothing moves.',
      'Drag a selection from above the table to below it: the table stays drawn.',
    ],
  },
  {
    key: 'cm-code-view',
    parentKey: 'cm-group-markdown',
    label: 'The views of a code block',
    description: 'A code block as a card, as plain lines or as an icon that opens its code, with its lines numbered or not: written in its info, set on its label.',
    text: DOC_CODE_VIEW,
    format: 'md',
    tryList: [
      'Move the pointer over the label of the first block: three small buttons show it as a card, as plain lines or as an icon; "#" numbers its lines. Each writes the info of the block (see the source).',
      'The second block is numbered from 5 and has a title; click its language: a field for the language and the title. Type lines in it: the numbers follow.',
      'Click the tile of the icon block: its code opens in a panel under it, and nothing on the page moves. Type in the panel: the block in the source follows. Escape, or a press outside, closes it.',
      'Click to the right of the tile: the caret after it, as tall as it. Backspace there takes the block away whole.',
      'Switch the mode to View: the tile still opens its code, which cannot be typed in; the labels offer nothing.',
      'In the list, the numbered block stands under the text of its item, and the tile beside its bullet.',
      'With the console open, switch views and open the tile: no "[live-editor] … moved".',
    ],
  },
  {
    key: 'cm-picture',
    parentKey: 'cm-group-markdown',
    label: 'Pictures',
    description: 'A picture is one unit: the caret stands before it or after it, as tall as it; a bar over it opens it, and in edit mode sets how it stands and takes it away. A picture on its way is a box at the caret until its text is written.',
    Comp: TestPicture,
  },
  {
    key: 'cm-markdown-frontmatter',
    parentKey: 'cm-group-markdown',
    label: 'Properties (frontmatter)',
    description: 'The block of YAML a document starts with, turned on by the host: drawn as its own lines, its two lines of hyphens never shown.',
    text: DOC_MARKDOWN_FRONTMATTER,
    format: 'md',
    liveConfig: testConfigFrontmatter,
    tryList: [
      'The properties are typed where they stand: change a value, add a line with Enter. Nothing moves when the caret comes.',
      'Choose Tree beside the document: its first node is Frontmatter, and the rule further down is still a HorizontalRule.',
      'Backspace at the start of the first property does nothing; a selection from the properties into the heading, deleted, leaves the block whole (see the source: its hyphens stay).',
      'Click to the right of the block and press Backspace: the block goes whole.',
      'Then type three hyphens on the first line of the document and press Enter: a block of properties at once, the caret on its empty line.',
      'In the source beside it, delete a hyphen of the closing line: the block is no properties any more (a rule and text), and is again when the hyphen is typed back.',
    ],
  },
  { key: 'cm-group-list', label: 'Lists' },
  {
    key: 'cm-list-element',
    parentKey: 'cm-group-list',
    label: 'Anything as a list element',
    description: 'Code blocks, tables, formulas, quotes and components as elements of items, at any depth, in ordered and unordered lists.',
    text: DOC_LIST_ELEMENT,
    format: 'md',
    tryList: [
      'Every block stands at the text of its item, and the text after a block is still the item\'s.',
      'An item that is a block and nothing else has the block beside its bullet.',
      'Choose Things beside the document: each block says how deep in lists it stands.',
      'Press Tab on the item "a code block under the text of an item" after moving it below another: its block moves with it.',
    ],
  },
  {
    key: 'cm-list-edit',
    parentKey: 'cm-group-list',
    label: 'Editing a list',
    description: 'Enter, Tab, Shift + Tab and Backspace on items, tasks typed as "[]", with the source beside.',
    text: DOC_LIST_EDIT,
    format: 'md',
    tryList: [
      'Move the pointer over an item: a grip left of its bullet. Drag "bread" above "fruit"; drag "milk" under "apple", then a little right: a child of "apple". Drag "first" between "bread" and "milk": a bullet item. Escape while dragging: nothing moves.',
      'Tab on "pear": it goes under "apple" with its block. Shift + Tab brings it back.',
      'Tab on "second": it goes under "first", and "third", "fourth" are counted again.',
      'Enter at the end of an item makes the next item; Enter on an empty item leaves the list.',
      'Backspace at the start of an item takes its marker away.',
      'Type "[]" at the start of "milk": it is a box at once. Click the box to check it; Backspace right after it takes the box away whole.',
      'In an item, type ``` : a closed code block at once, its language field open; type "py" and Enter, then lines of code with Shift + Enter: each stays in the item (see the source). Enter at the end of the last line: the next item. Click beside the block instead (on its right) and type: the text goes under the block, in the same item.',
      'Click to the right of the table that ends "fourth": a caret as tall as the table beside it. Press Enter: the next item. Type right after it instead: the text stands right under it, never a row of it. Backspace right after it: the table goes whole.',
      'Type "[]" at the start of an empty line: a task item. "[]" in a sentence, or "`[]`", stays text.',
    ],
  },
  { key: 'cm-group-mdx', label: 'MDX' },
  {
    key: 'cm-mdx-comp',
    parentKey: 'cm-group-mdx',
    label: 'Components',
    description: 'JSX elements as blocks and in a line, with props and with children, expressions, and the marker form.',
    text: DOC_MDX_COMP,
    format: 'mdx',
    isFormatSwitched: true,
    tryList: [
      'Press + on the counter: the tag in the source gets the new count. Type another count in the source: the counter follows.',
      'Press a type on the callout: its tag is written anew.',
      'Move the pointer over a component and press Source: its source opens in the room the component took, and nothing under it moves.',
      'In the open callout, type in its props and in its children. Its frame (<Callout, >, </Callout>) is dimmed: try to type or delete in it.',
      'Drag a selection across a component, or move through it with the arrow keys: it stays drawn. Select it whole and delete: it goes whole.',
      'Put the caret right after the counter and type: the text goes to a line of its own.',
      'Click to the left of the callout: the caret before it, as tall as it. Type "- ": an empty item above it. Click to its left again and press Backspace: the callout becomes the text of that item, beside its bullet.',
      'Switch the format to Markdown: tags are text there, the marker form still draws.',
    ],
  },
  {
    key: 'cm-mdx-list',
    parentKey: 'cm-group-mdx',
    label: 'Components in lists',
    description: 'Components and whole documents as elements of items, at any depth.',
    text: DOC_MDX_LIST,
    format: 'mdx',
    tryList: [
      'A component right after a marker stands beside its bullet; one under text stands under the text.',
      'Click to the right of a callout (or the document, the formula) that ends its item and press Enter: an empty item under it, a bullet or the next number. Click to its left and press Enter: a line above it, or an empty item above when it stands beside a bullet.',
      'The counter is as wide as it draws, also alone in its item: click to its right and type, the text goes on in its line.',
      'The children of the callout hold a list of their own.',
      'Type in the document inside the item: the block of the outer document is written as you type.',
      'Press Source on a callout or a counter of an item: it opens in its room, at its place in the list.',
    ],
  },
  {
    key: 'cm-mdx-slash',
    parentKey: 'cm-group-mdx',
    label: 'Slash',
    description: 'Typing / lists the components of the document; choosing one puts its source at the caret.',
    text: DOC_MDX_SLASH,
    format: 'mdx',
    isFormatSwitched: true,
    tryList: [
      'Type / after "Try it here:" then "ca" and Enter: a callout is put on lines of its own.',
      'Type / in an item: the block is written at the text column of the item, with no blank line.',
      'Type /kbd or /counter: a component of layout inline is put where the caret is, in the line.',
      'Type /code, then Tab and "py", Enter: a Python block, the caret inside it. In an item it is written at the text column of the item.',
      'Type /table and Enter: a table of two columns, its first cell open; type a name, Tab, another. /table 3x4 (Tab after the name): three columns and four rows.',
      'Type /math and Enter: a formula with its field open below it; type a^2 and Enter. /math, Tab, "row": a formula on a row. Escape on a new formula leaves nothing.',
      'Escape, or two spaces, close the menu and keep the text. A / inside a word ("and/or") opens nothing.',
      'In the format Markdown only the components with a marker form are listed.',
    ],
  },
  {
    key: 'cm-slash-trigger',
    parentKey: 'cm-group-mdx',
    label: 'Triggers and searches',
    description: 'A text of the host that opens the items of one action at once ("[["), and a list that arrives later, as a search somewhere else answers.',
    text: DOC_SLASH_TRIGGER,
    format: 'md',
    liveConfig: testConfigTrigger,
    tryList: [
      'After "Try it here:" type [[ : the menu opens at once and says it is searching; a third of a second later it lists the notes.',
      'Type "ma": while the new list is waited for, the list before stays, dimmed. Enter puts the link: [[Maxwell\'s equations]], drawn as a link.',
      'Type [[ then "new" and press Enter at once, before the list is there: the first note of the list is chosen when it arrives.',
      'Type [[ at the start of the empty item: it opens the notes, it makes no task box. "[]" there is still a box.',
      'Type [[x] : the closing bracket ends it, the text stays as typed. Escape ends it too.',
      '/link (or /note) and a space reaches the same list by its name.',
    ],
  },
  { key: 'cm-group-package', label: 'Packages of components' },
  {
    key: 'cm-package-linked',
    parentKey: 'cm-group-package',
    label: 'Linked into the page',
    description: 'The packages callout and media imported as source: components with views and declared properties, and addresses the page looks up.',
    Comp: TestPackageLinked,
  },
  {
    key: 'cm-package-loaded',
    parentKey: 'cm-group-package',
    label: 'Loaded from the build',
    description: 'The same packages loaded as a page loads them from a registry: the built module of each, checked against its manifest, then imported.',
    Comp: TestPackageLoaded,
  },
  { key: 'cm-group-config', label: 'Configuration' },
  {
    key: 'cm-config-mode',
    parentKey: 'cm-group-config',
    label: 'Modes',
    description: 'The mode is a property of the document. A host adds modes, and a kind or a component draws by mode.',
    text: DOC_CONFIG_MODE,
    format: 'mdx',
    liveConfig: testConfigMode,
    tryList: [
      'Switch through Edit, View, Source and Review: the note, the callout and the links change with the mode.',
      'In View and Review nothing can be typed.',
    ],
  },
  {
    key: 'cm-config-kind',
    parentKey: 'cm-group-config',
    label: 'A syntax and a kind of the host',
    description: 'A new syntax with its kind, a syntax turned on, and a default kind replaced.',
    text: DOC_CONFIG_KIND,
    format: 'md',
    liveConfig: testConfigKind,
    tryList: [
      'Type @ and a name: it becomes a chip as it is typed.',
      'Choose Tree beside the document: the node Mention is in it.',
    ],
  },
  { key: 'cm-group-host', label: 'For a host' },
  {
    key: 'cm-draft',
    parentKey: 'cm-group-host',
    label: 'Drafts',
    description: 'Text typed and not saved yet, kept in the browser by the draft keeper until the host saves it.',
    Comp: TestDraft,
  },
];

function testCompBuild(test) {
  return function CodeMirrorTest() {
    return (
      <LiveBench
        data={{ text: test.text, format: test.format }}
        config={{ liveConfig: test.liveConfig || testConfig, isFormatSwitched: test.isFormatSwitched, tryList: test.tryList }}
      />
    );
  };
}

export const codeMirrorTestItems = testList.map((test) => ({
  key: test.key,
  label: test.label,
  description: test.description || '',
  parentKey: test.parentKey,
  ...(test.Comp ? { Comp: test.Comp } : test.text !== undefined ? { Comp: testCompBuild(test) } : {}),
}));
