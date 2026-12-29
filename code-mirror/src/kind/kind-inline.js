// The default kinds of things inside a line: bold, italic, struck and marked
// text, code, links, images, escapes, comments, the box of a task.
// How a kind is written: code-mirror/doc/kind.md
//
// The marks of a thing in a line (the ** of bold, the brackets and the
// address of a link) are never shown: showing them when the caret comes
// would move the text. They are its frame (core/frame.js), kept whole; a
// style is given and taken away by the style bar and its keys
// (style/style-command.js), the address of a link is set in the bar.

import { kindDefine, part, KIND_LAYER_INLINE } from '../core/kind.js';
import { liveEventEmit } from '../core/config.js';
import { boxAloneIs } from '../core/text-place.js';
import { lineTextWordsGet } from '../comp/line-element.js';
import { LinkTile } from './LinkTile.js';

const CLASS_SYNTAX = 'lv-syntax';

const rangeOf = (node) => ({ from: node.from, to: node.to });

// the drawing of a style for the bar: the paths of a 24 × 24 line drawing
const STYLE_ICON = {
  strong: ['M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8'],
  emphasis: ['M19 4h-9', 'M14 20H5', 'M15 4 9 20'],
  underline: ['M6 4v6a6 6 0 0 0 12 0V4', 'M4 20h16'],
  strike: ['M16 4H9a3 3 0 0 0-2.83 4', 'M14 12a4 4 0 0 1 0 8H6', 'M4 12h16'],
  highlight: ['m9 11-6 6v3h9l3-3', 'm22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4'],
  codeInline: ['m16 18 6-6-6-6', 'm8 6-6 6 6 6'],
};

// a kind of text between marks: its class on the whole, its marks hidden,
// the caret before them (what is typed at the end of bold text is bold)
//   kindMarkedBuild({ name, nodeName, markName, className, style, isEdged })
//   style   optional: { label, mark, key, icon } (kindDefine); mark: the text written on
//           both sides, or [open, close] when they differ
//   isEdged   it is drawn with an edge (the ground of code), so inside it and beside it are two places at
//           either end (core/caret.js): right after it, where what is typed is not of it; at its start
//           inside, where it is. The arrow keys stop at both, and a press inside the edge lands inside
export function kindMarkedBuild({ name, nodeName, markName, className, style, isEdged = false }) {
  return kindDefine({
    name,
    layer: KIND_LAYER_INLINE,
    nodeList: [nodeName],
    read(node) {
      const markList = node.node.getChildren(markName).map(rangeOf);
      return markList.length >= 2 ? { markList } : undefined;
    },
    frame: (thing) => {
      const { markList } = thing.data;
      return {
        partList: markList.map((mark) => [mark.from, mark.to]),
        contentFrom: markList[0].to,
        contentTo: markList[markList.length - 1].from,
      };
    },
    draw(thing) {
      const partList = [part.mark(thing.from, thing.to, { class: className })];
      const { markList } = thing.data;
      markList.forEach((mark, index) => partList.push(part.hide(mark.from, mark.to, isEdged ? { isEndStop: index === markList.length - 1, stopList: index === 0 ? [mark.to] : [] } : {})));
      return partList;
    },
    style,
  });
}

const kindEmphasis = kindMarkedBuild({
  name: 'emphasis', nodeName: 'Emphasis', markName: 'EmphasisMark', className: 'lv-em',
  style: { label: 'Italic', mark: '*', key: 'Mod-i', icon: STYLE_ICON.emphasis },
});
const kindStrong = kindMarkedBuild({
  name: 'strong', nodeName: 'StrongEmphasis', markName: 'EmphasisMark', className: 'lv-strong',
  style: { label: 'Bold', mark: '**', key: 'Mod-b', icon: STYLE_ICON.strong },
});
const kindUnderline = kindMarkedBuild({
  name: 'underline', nodeName: 'Underline', markName: 'UnderlineMark', className: 'lv-underline',
  style: { label: 'Underline', mark: ['<u>', '</u>'], key: 'Mod-u', icon: STYLE_ICON.underline },
});
const kindStrike = kindMarkedBuild({
  name: 'strike', nodeName: 'Strikethrough', markName: 'StrikethroughMark', className: 'lv-strike',
  style: { label: 'Strikethrough', mark: '~~', key: 'Mod-Shift-x', icon: STYLE_ICON.strike },
});
const kindHighlight = kindMarkedBuild({
  name: 'highlight', nodeName: 'Highlight', markName: 'HighlightMark', className: 'lv-highlight',
  style: { label: 'Highlight', mark: '==', key: 'Mod-Shift-h', icon: STYLE_ICON.highlight },
});
const kindCodeInline = kindMarkedBuild({
  name: 'codeInline', nodeName: 'InlineCode', markName: 'CodeMark', className: 'lv-code-inline',
  style: { label: 'Code', mark: '`', key: 'Mod-e', icon: STYLE_ICON.codeInline },
  isEdged: true,
});

// [text](url): the text as a link, the rest hidden; its address is set in
// the bar. a [text] with no url is left as written: it is text until
// something defines it
const kindLink = kindDefine({
  name: 'link',
  layer: KIND_LAYER_INLINE,
  nodeList: ['Link'],
  read(node, context) {
    const markList = node.node.getChildren('LinkMark');
    const url = node.node.getChild('URL');
    if (!url || markList.length < 2) return undefined;
    const textFrom = markList[0].to;
    const textTo = markList[1].from;
    if (textTo <= textFrom) return undefined;
    return { textFrom, textTo, href: context.textGet(url.from, url.to).replace(/^<|>$/g, ''), hrefFrom: url.from, hrefTo: url.to };
  },
  frame: (thing) => ({ partList: [[thing.from, thing.data.textFrom], [thing.data.textTo, thing.to]], contentFrom: thing.data.textFrom, contentTo: thing.data.textTo }),
  link: (thing) => ({ href: thing.data.href, hrefFrom: thing.data.hrefFrom, hrefTo: thing.data.hrefTo, linkKind: 'link' }),
  draw(thing, context) {
    const { textFrom, textTo, href } = thing.data;
    // alone in a box, where the text is read: its tile, which fills the box; a press goes there
    if (context.modeDef?.isReadOnly === true && boxAloneIs(context.state, thing.from, thing.to)) {
      const words = lineTextWordsGet(context.textGet(textFrom, textTo));
      return {
        partList: [part.widget(thing.from, thing.to, {
          type: 'linkTile',
          key: JSON.stringify([href, words]),
          className: 'lv-comp-inline lv-link-tile-unit',
          isUnitInline: true,
          Comp: LinkTile,
          props: { data: { href, words } },
          eventHandle: (eventType, eventData, { view }) => (eventType === 'linkOpen' ? linkFollow(view, { href, linkKind: 'link', isNewTab: eventData?.isNewTab === true }) : undefined),
          textFallback: words,
        })],
        isChildSkipped: true,
      };
    }
    return [
      part.hide(thing.from, textFrom),
      part.mark(textFrom, textTo, { class: 'lv-link', attributes: { 'data-href': href } }),
      part.hide(textTo, thing.to),
    ];
  },
});

// <https://…>: the address as a link, its brackets hidden
const kindAutolink = kindDefine({
  name: 'autolink',
  layer: KIND_LAYER_INLINE,
  nodeList: ['Autolink'],
  read(node, context) {
    const url = node.node.getChild('URL');
    if (!url) return undefined;
    return { urlFrom: url.from, urlTo: url.to, href: context.textGet(url.from, url.to) };
  },
  frame: (thing) => ({ partList: [[thing.from, thing.data.urlFrom], [thing.data.urlTo, thing.to]], contentFrom: thing.data.urlFrom, contentTo: thing.data.urlTo }),
  link: (thing) => ({ href: thing.data.href, hrefFrom: thing.data.urlFrom, hrefTo: thing.data.urlTo, linkKind: 'url' }),
  draw(thing) {
    const { urlFrom, urlTo, href } = thing.data;
    return {
      partList: [part.hide(thing.from, urlFrom), part.mark(urlFrom, urlTo, { class: 'lv-link', attributes: { 'data-href': href } }), part.hide(urlTo, thing.to)],
      isChildSkipped: true,
    };
  },
});

// a url written bare in the text
const kindUrl = kindDefine({
  name: 'url',
  layer: KIND_LAYER_INLINE,
  nodeList: ['URL'],
  read(node, context) {
    const parentName = node.node.parent?.name;
    if (parentName === 'Link' || parentName === 'Image' || parentName === 'Autolink' || parentName === 'LinkReference') return undefined;
    return { href: context.textGet(node.from, node.to) };
  },
  draw: (thing) => [part.mark(thing.from, thing.to, { class: 'lv-link', attributes: { 'data-href': thing.data.href } })],
});

// \* : the backslash hidden; the escaped character is its content, and
// the backslash goes with it
const kindEscape = kindDefine({
  name: 'escape',
  layer: KIND_LAYER_INLINE,
  nodeList: ['Escape'],
  frame: (thing) => ({ partList: [[thing.from, thing.from + 1]], contentFrom: thing.from + 1, contentTo: thing.to }),
  draw: (thing) => [part.hide(thing.from, thing.from + 1)],
});

// <!-- a comment --> in a line: dimmed while the document is edited, not
// shown where it is only read
const kindComment = kindDefine({
  name: 'comment',
  layer: KIND_LAYER_INLINE,
  nodeList: ['Comment'],
  draw: (thing, context) => (context.modeDef.isReadOnly
    ? [part.hide(thing.from, thing.to)]
    : [part.mark(thing.from, thing.to, { class: 'lv-comment' })]),
});

// an HTML tag in a line: shown as code
const kindHtmlTag = kindDefine({
  name: 'htmlTag',
  layer: KIND_LAYER_INLINE,
  nodeList: ['HTMLTag'],
  draw: (thing) => [part.mark(thing.from, thing.to, { class: 'lv-tag' })],
});

// [ ] and [x] of a task: a box, from the moment it is written, drawn with
// the space after it. a box is one thing like a letter: the caret stands
// before it and after it, nothing is typed inside it, Backspace right after
// it (list/task-input.js) and Delete right before it take it away whole, and
// it may be followed by nothing (Enter right after it cuts the item there,
// list/task-input.js). a press on it writes the other state into the text
const kindTaskMarker = kindDefine({
  name: 'taskMarker',
  layer: KIND_LAYER_INLINE,
  nodeList: ['TaskMarker'],
  read(node, context) {
    const spaceTo = context.textGet(node.to, node.to + 1) === ' ' ? node.to + 1 : node.to;
    return { isDone: /[xX]/.test(context.textGet(node.from, node.to)), to: spaceTo };
  },
  frame: (thing) => ({ partList: [[thing.from, thing.to]], isLineLead: true }),
  draw(thing) {
    const { isDone } = thing.data;
    return [part.widget(thing.from, thing.to, {
      type: 'taskBox',
      key: isDone ? 'done' : 'open',
      className: `lv-task-box${isDone ? ' is-done' : ''}`,
      attributes: { role: 'checkbox', 'aria-checked': isDone ? 'true' : 'false' },
      domBuild(el, view) {
        el.addEventListener('mousedown', (event) => {
          event.preventDefault();
          if (view.state.readOnly) return;
          const pos = view.posAtDOM(el);
          const text = view.state.doc.sliceString(pos, pos + 3);
          if (!/^\[[ xX]\]$/.test(text)) return;
          view.dispatch({ changes: { from: pos + 1, to: pos + 2, insert: text[1] === ' ' ? 'x' : ' ' }, userEvent: 'input.task', filter: false });
        });
      },
    })];
  },
});

// [[target|alias]]: the alias, or the target, as a link; the target is set in the bar
const kindWikiLink = kindDefine({
  name: 'wikiLink',
  layer: KIND_LAYER_INLINE,
  nodeList: ['WikiLink'],
  read(node, context) {
    const target = node.node.getChild('WikiLinkTarget');
    if (!target) return undefined;
    const alias = node.node.getChild('WikiLinkAlias');
    const shown = alias || target;
    return { shownFrom: shown.from, shownTo: shown.to, target: context.textGet(target.from, target.to), targetFrom: target.from, targetTo: target.to, hasAlias: Boolean(alias) };
  },
  frame: (thing) => ({ partList: [[thing.from, thing.data.shownFrom], [thing.data.shownTo, thing.to]], contentFrom: thing.data.shownFrom, contentTo: thing.data.shownTo }),
  // with no alias, the target is the text: setting it sets the text too
  link: (thing) => ({ href: thing.data.target, hrefFrom: thing.data.targetFrom, hrefTo: thing.data.targetTo, linkKind: 'wiki' }),
  draw(thing) {
    const { shownFrom, shownTo, target } = thing.data;
    return [
      part.hide(thing.from, shownFrom),
      part.mark(shownFrom, shownTo, { class: 'lv-link lv-link-wiki', attributes: { 'data-href': target, 'data-link-kind': 'wiki' } }),
      part.hide(shownTo, thing.to),
    ];
  },
});

// <br /> (and <br>, <br/>) in a line: a line break inside the line, the way
// Markdown breaks a line where it has to stay one line (the cell of a table,
// the text of a component written in a line). Its tag is never shown: it is
// one place the caret steps over, and it is deleted whole. It is asked before
// the kinds of tags (an HTML tag, a JSX tag), so it is put after them in a
// config (live-config.js)
export const LINE_BREAK_TAG = '<br />';
export const lineBreakTagIs = (text) => /^<br\s*\/?>$/i.test(text);

export const kindLineBreak = kindDefine({
  name: 'lineBreak',
  layer: KIND_LAYER_INLINE,
  nodeList: ['HTMLTag', 'JsxSelfTag'],
  read: (node, context) => (lineBreakTagIs(context.textGet(node.from, node.to)) ? {} : undefined),
  draw: (thing) => [part.widget(thing.from, thing.to, {
    type: 'lineBreak',
    key: 'br',
    className: 'lv-br',
    domBuild(el) {
      el.appendChild(document.createElement('br'));
    },
  })],
});

export const kindListInline = [
  kindStrong, kindEmphasis, kindUnderline, kindStrike, kindHighlight, kindCodeInline,
  kindLink, kindAutolink, kindUrl, kindEscape, kindComment, kindHtmlTag, kindTaskMarker, kindWikiLink,
];

// a press on a link: in a document that is only read, a click follows it; in
// one that is edited, a click with Ctrl or Cmd does, and a plain click puts
// the caret there. the host is told (onEvent 'linkOpen' { href, linkKind });
// a host that answers nothing gets the browser's own opening of a url.
export function linkPressHandle(event, view) {
  const el = event.target instanceof Element ? event.target.closest('[data-href]') : null;
  if (!el || !view.dom.contains(el)) return false;
  if (!view.state.readOnly && !(event.metaKey || event.ctrlKey)) return false;
  const href = el.getAttribute('data-href') || '';
  const linkKind = el.getAttribute('data-link-kind') || 'url';
  event.preventDefault();
  linkFollow(view, { href, linkKind, isNewTab: event.metaKey || event.ctrlKey });
  return true;
}

// a link followed: the host is told; one that answers nothing gets the browser's own opening of an address of the web
export function linkFollow(view, { href, linkKind, isNewTab }) {
  const answer = liveEventEmit(view.state, 'linkOpen', { href, linkKind, isNewTab });
  if (answer === undefined && /^(https?:|mailto:)/.test(href)) window.open(href, '_blank', 'noopener');
  return answer;
}
