// The configs of the tests: the default config with the components of the
// test documents, and what single tests add to show how a host extends it.

import { tags } from '@lezer/highlight';
import { liveConfigBuild } from '../live-config-full.js';
import { syntaxFrontmatter, syntaxWikiLink } from '../live-config.js';
import { slashActionDefine, slashEffect } from '../slash/slash-grammar.js';
import { syntaxDefine } from '../core/config.js';
import { kindDefine, part, KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_CARET } from '../core/kind.js';
import { modeDefine, modeListDefault } from '../core/doc-prop.js';
import { demoCompByName } from './DemoComp.jsx';
import { testAssetUrlGet } from './test-asset.js';

export const testConfig = liveConfigBuild({ compByName: demoCompByName });

// ---- the test Pictures: pictures of the test page's own files, looked up a moment later ----
export const testConfigPicture = liveConfigBuild({ compByName: demoCompByName, assetUrlGet: testAssetUrlGet });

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
  syntaxList: [syntaxWikiLink],
  slashActionList: [noteLinkAction],
  slashTriggerList: [{ text: '[[', action: 'link', endList: [']'] }],
});

// ---- the test Properties: frontmatter turned on ----

export const testConfigFrontmatter = liveConfigBuild({ compByName: demoCompByName, syntaxList: [syntaxFrontmatter] });
