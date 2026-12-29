// The configs of the tests: the default config with the components of the
// test documents, and what single tests add to show how a host extends it.

import { createElement as h, useState } from 'react';
import { createPortal } from 'react-dom';
import { tags } from '@lezer/highlight';
import { liveConfigBuild } from '../live-config-full.js';
import { syntaxFrontmatter, syntaxWikiLink } from '../live-config.js';
import { slashActionDefine, slashEffect } from '../slash/slash-grammar.js';
import { syntaxDefine } from '../core/config.js';
import { kindDefine, part, KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_CARET } from '../core/kind.js';
import { modeDefine, modeListDefault } from '../core/doc-prop.js';
import { demoCompByName } from './DemoComp.jsx';
import { testAssetUrlGet } from './test-asset.js';
import { testFeature } from './test-feature.js';

// a host that keeps the files named asset:hosted-…: their names as it says them, and a menu of its own,
// drawn at the end of the page (src/comp/host-file.js)
const testHostFile = {
  isOf: (src) => String(src).startsWith('asset:hosted-'),
  // its menu opens the file: the editor offers no Open beside it
  isOpenInMenu: () => true,
  // a file it shows its own way where it stands alone in a box (a cell of a grid): those named asset:hosted-box…;
  // here it only says which was pressed
  boxOpen(src) {
    if (!String(src).startsWith('asset:hosted-box')) return false;
    document.body.dataset.hostBoxOpen = String(src);
    return true;
  },
  // a file it shows what is in, in the panel of its label: those named asset:hosted-shown…
  isShown: (src) => String(src).startsWith('asset:hosted-shown'),
  ShowComp: ({ src, name, type }) => h('div', { className: 'cmt-host-show', style: { flex: '1 1 auto', minHeight: 0, overflow: 'auto', background: '#eef' } },
    h('div', { style: { height: 1200 } }, `what is in ${name} (${type}, ${String(src).slice('asset:hosted-'.length)})`)),
  NameComp: ({ src, name }) => h('span', { className: 'cmt-host-name' }, `${name} (the file: ${String(src).slice('asset:hosted-'.length)})`),
  MenuComp({ place, onOpenChange, onClose }) {
    const [isOpen, isOpenSet] = useState(false);
    const openSet = (isNext) => { isOpenSet(isNext); onOpenChange?.(isNext); };
    // (the menu beside its button, not in it: a press in it is none of the button)
    return h('span', null, h('span', { className: 'cmt-host-menu-button', role: 'button', 'data-place': place, onMouseDown: (event) => { event.preventDefault(); event.stopPropagation(); openSet(!isOpen); } }, '…'),
      isOpen ? createPortal(h('div', { className: 'cmt-host-menu', 'data-lv-float-part': '', style: { position: 'fixed', left: 8, top: 8, zIndex: 2000, padding: 8, background: '#fff', border: '1px solid #999' } },
        h('button', { type: 'button', onClick: () => { document.body.dataset.hostMenu = 'stay'; } }, 'Stay'),
        h('button', { type: 'button', onClick: () => { openSet(false); onClose(); } }, 'Done')), document.body) : null);
  },
};

// the files a test document names are looked up a moment later, as a host that has to ask does
// (given to a host too, for a bench of its own: ../test-kit.js)
export const testOptions = { compByName: demoCompByName, assetUrlGet: (src) => testAssetUrlGet(testHostFile.isOf(src) ? src.replace('hosted-', '') : src), hostFile: testHostFile };
export const testConfig = liveConfigBuild(testOptions);
// the same with a feature of the test page (test-feature.js: the test What a host adds): what a feature
// offers is there, and in no other test
// and a host that takes several files together: files all named "together…" are one thing it writes itself,
// files all named "giveup…" are given up; any others are taken one by one (file-take/file-take.js fileManyTake)
function testFileManyTake(fileList) {
  const nameList = fileList.map((file) => String(file.name || ''));
  return new Promise((resolve) => {
    setTimeout(() => {
      if (nameList.every((name) => /^together/i.test(name))) resolve({ text: `**${nameList.length} files together: ${nameList.join(', ')}**` });
      else if (nameList.every((name) => /^giveup/i.test(name))) resolve({ isDropped: true });
      else resolve(undefined);
    }, 200);
  });
}
// and a host that takes a folder of the computer whole: one thing it writes itself, naming every file by its way
// below the folder; a folder named "refuse…" is refused (file-take/file-take.js folderTake)
function testFolderTake({ name, itemList }) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (/^refuse/i.test(name)) reject(new Error(`This page takes no folder named ${name}`));
      else resolve({ text: `**the folder ${name}: ${itemList.map((item) => item.path).sort().join(', ')}**` });
    }, 200);
  });
}
export const testConfigFeature = liveConfigBuild({ ...testOptions, featureList: [testFeature], fileManyTake: testFileManyTake, folderTake: testFolderTake });

// ---- the test Modes: a mode of the host, and a kind drawn by mode ----

// %%a note%%: a syntax of the test
const noteSyntax = syntaxDefine({
  name: 'note',
  extension: {
    defineNodes: [{ name: 'Note' }, { name: 'NoteMark', style: tags.processingInstruction }],
    parseInline: [{
      name: 'Note',
      parse(cx, next, pos) {
        if (next !== 37 || cx.char(pos + 1) !== 37) return -1;
        const end = cx.slice(pos + 2, cx.end).indexOf('%%');
        if (end <= 0) return -1;
        const to = pos + 2 + end + 2;
        return cx.addElement(cx.elt('Note', pos, to, [cx.elt('NoteMark', pos, pos + 2), cx.elt('NoteMark', to - 2, to)]));
      },
    }],
  },
});

// the note drawn by the mode of the document:
//   edit     dimmed, its marks hidden until the caret is on it
//   view     not there
//   review   a slip (drawByMode: a drawing of its own for that mode)
const kindNote = kindDefine({
  name: 'note',
  layer: KIND_LAYER_INLINE,
  nodeList: ['Note'],
  reveal: REVEAL_CARET,
  draw(thing, context) {
    if (context.mode === 'view') return [part.hide(thing.from, thing.to)];
    if (context.isRevealed) return [part.mark(thing.from, thing.to, { class: 'cmt-note-source' })];
    return [part.hide(thing.from, thing.from + 2), part.mark(thing.from + 2, thing.to - 2, { class: 'cmt-note-dim' }), part.hide(thing.to - 2, thing.to)];
  },
  drawByMode: {
    review: (thing) => [
      part.hide(thing.from, thing.from + 2),
      part.mark(thing.from + 2, thing.to - 2, { class: 'cmt-note-slip' }),
      part.hide(thing.to - 2, thing.to),
    ],
  },
});

const modeReview = modeDefine({
  name: 'review',
  label: 'Review',
  description: 'read only, the notes for reviewers shown as slips',
  isReadOnly: true,
  revealForce: 'never',
});

export const testConfigMode = liveConfigBuild({
  compByName: demoCompByName,
  assetUrlGet: testAssetUrlGet,
  syntaxList: [noteSyntax],
  kindList: [kindNote],
  modeList: [...modeListDefault, modeReview],
});

// ---- the test A syntax and a kind of the host ----

// @name: a syntax of the test
const mentionSyntax = syntaxDefine({
  name: 'mention',
  extension: {
    defineNodes: [{ name: 'Mention', style: tags.atom }],
    parseInline: [{
      name: 'Mention',
      parse(cx, next, pos) {
        if (next !== 64) return -1;
        if (/\w/.test(cx.slice(pos - 1, pos))) return -1;
        const match = /^@[A-Za-z][\w-]*/.exec(cx.slice(pos, cx.end));
        return match ? cx.addElement(cx.elt('Mention', pos, pos + match[0].length)) : -1;
      },
    }],
  },
});

const kindMention = kindDefine({
  name: 'mention',
  layer: KIND_LAYER_INLINE,
  nodeList: ['Mention'],
  draw: (thing) => [part.mark(thing.from, thing.to, { class: 'cmt-mention' })],
});

// a default kind replaced: a kind of the same name takes its place
const kindHeadingPlain = kindDefine({
  name: 'heading',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['ATXHeading1', 'ATXHeading2', 'ATXHeading3'],
  read: (node) => ({ level: Number(node.name.slice(-1)) }),
  draw: (thing) => [part.line(thing.from, thing.to, { class: `lv-heading lv-h${thing.data.level} cmt-heading-plain` })],
});

export const testConfigKind = liveConfigBuild({
  compByName: demoCompByName,
  assetUrlGet: testAssetUrlGet,
  syntaxList: [mentionSyntax, syntaxWikiLink],
  kindList: [kindMention, kindHeadingPlain],
});

// ---- the test Triggers and lists that arrive later ----

// the notes of a made-up vault, found by any part of their name, a third of
// a second after they are asked for: as a search somewhere else would answer
const NOTE_LIST = [
  ['Maxwell\'s equations', 'physics/electromagnetism'], ['Newton\'s laws', 'physics/mechanics'], ['Noether\'s theorem', 'physics/symmetry'],
  ['Fourier transform', 'mathematics/analysis'], ['Laplace transform', 'mathematics/analysis'], ['Maximum likelihood', 'statistics'],
  ['Markov chain', 'statistics'], ['Reading list', 'inbox'], ['Meeting notes 2026-12', 'work'],
].map(([label, detail], index) => ({ id: `note-${index}`, label, detail }));

const noteLinkAction = slashActionDefine({
  name: 'link',
  aliasList: ['note'],
  label: 'Link to a note',
  description: 'a note of the vault, found by a part of its name',
  isInLine: true,
  param: {
    placeholder: 'a part of its name',
    emptyText: 'No note has this in its name',
    itemListGet: (param, context) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const text = String(param ?? '').trim().toLowerCase();
        resolve(NOTE_LIST.filter((note) => note.label.toLowerCase().includes(text)));
      }, 320);
      // an answer nobody waits for any more is not worked out
      context.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('no longer asked'));
      });
    }),
    itemChoose: (item) => slashEffect.replace(`[[${item.label}]] `),
  },
});

export const testConfigTrigger = liveConfigBuild({
  compByName: demoCompByName,
  assetUrlGet: testAssetUrlGet,
  syntaxList: [syntaxWikiLink],
  slashActionList: [noteLinkAction],
  slashTriggerList: [{ text: '[[', action: 'link', endList: [']'] }],
});

// ---- the test Properties: frontmatter turned on ----

export const testConfigFrontmatter = liveConfigBuild({ compByName: demoCompByName, assetUrlGet: testAssetUrlGet, syntaxList: [syntaxFrontmatter] });
