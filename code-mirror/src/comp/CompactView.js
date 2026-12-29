import { createElement as h, forwardRef } from 'react';
import { FloatPanel } from './FloatPanel.js';
import { fileKindOf } from './compact-view.js';
import { langTextOf, useLangNear } from './LangText.js';
import { NameInPlace } from './TextInPlace.js';

// How the compact views are drawn (compact-view.js says what they are): every thing that offers
// them draws them with these, so they look and behave alike. Design: code-mirror/doc/mdx.md#compact-views
//
//   CompactLabel   { mark?, name, nameNode?, isNameEmpty?, sub?, tail?, isOpen, hint, onPress?, src? }   its mark and
//                  its name in a small frame in the line (sub: a few words after its name, dimmed; tail: small
//                  buttons at its end, a press on one its own: CopyButton.js; nameNode: drawn in the place of
//                  its name, the field it is typed in)
//   CompactIcon    { mark, pictureUrl?, name, isNameEmpty?, sub?, isOpen, hint, onPress, src? }   a tile near
//                  square: a large mark, or the picture itself (pictureUrl), its name under it (two lines
//                  at most), its facts under that. As large whatever it shows: nothing moves when a
//                  picture comes
//   CompactPanel   { anchorRef, mark, name, nameNode?, tool?, onClose, onNameSet?, children }   what a press opens: a panel
//                  floating under it, its mark and its name at the top (tool: buttons at the right),
//                  as wide as from it to the right edge of the text it stands in. onNameSet(name): its
//                  name is typed there, where it stands (the name the thing has in this document).
//                  nameNode: drawn in the place of its name (a file the host keeps: host-file.js)
//                  isShowing: it shows what the thing holds (a child of the class lv-compact-show): wide and
//                  high enough to look at it, above the thing where there is more room; that child takes
//                  what height there is, so the panel itself is not scrolled
//   CompactButton  { label, isDisabled?, disabledWhy?, onPress }   a button of a panel: a press is its own
//   FileMark       { name, type, isLarge? }   the mark of a file: a page in the color of its kind; large
//                  (an icon), with its kind written on it (PDF, DOCX)
//   COMPACT_MARK   the marks of things that are no file: picture, code, open, link
//
// src: the address it is drawn for, on its element as data-src (with its name as data-name), so that
// a host may mark what it knows of the thing there (a file in the trash: its name struck through) by
// rules of its own (doc/comp-package.md#addresses)
//
// Both views are one unit of the text (the caret beside them, taken away whole), and a press on them
// is theirs. onPress gets the click, not the press itself: pressed and moved, the label is dragged
// (drag/drag-session.js), and nothing was opened by it. The press leaves the focus and the selection
// of the text as they are.
//
// Written without JSX, so that the kinds using them load in node.

const svg = (...childList) => h('svg', {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
}, ...childList);

export const COMPACT_MARK = Object.freeze({
  picture: () => svg(h('rect', { key: 'a', x: 3, y: 4, width: 18, height: 16, rx: 3 }), h('circle', { key: 'b', cx: 9, cy: 10, r: 1.6 }), h('path', { key: 'c', d: 'm5 18 5-5 3 3 2.5-2.5L20 18' })),
  code: () => svg(h('path', { key: 'a', d: 'm8 8-4 4 4 4' }), h('path', { key: 'b', d: 'm16 8 4 4-4 4' }), h('path', { key: 'c', d: 'm13.5 5-3 14' })),
  open: () => svg(h('path', { key: 'a', d: 'M14 5h5v5' }), h('path', { key: 'b', d: 'M19 5 11 13' }), h('path', { key: 'c', d: 'M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4' })),
  link: () => svg(h('path', { key: 'a', d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1' }), h('path', { key: 'b', d: 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' })),
});

const filePage = () => svg(h('path', { key: 'a', d: 'M7 3h7l4 4v14H7V3Z' }), h('path', { key: 'b', d: 'M14 3v4h4' }));

export function FileMark({ name, type, isLarge = false }) {
  const { kind, short } = fileKindOf({ name, type });
  return h('span', { className: `lv-file-mark is-${kind}${isLarge ? ' is-large' : ''}` },
    filePage(),
    isLarge && short ? h('span', { className: 'lv-file-mark-type' }, short) : null);
}

const classOf = (base, { isOpen, className }) => `${base}${isOpen ? ' is-open' : ''}${className ? ` ${className}` : ''}`;

const pressOf = (onPress) => ({
  onMouseDown: (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
  },
  onClick: onPress,
});

const srcAttrOf = (src, name) => (src ? { 'data-src': src, 'data-name': name } : {});

export const CompactLabel = forwardRef(function CompactLabel({ mark = null, name, nameNode = null, isNameEmpty = false, sub = '', tail = null, isOpen = false, hint, onPress, className, src = '' }, ref) {
  const langNear = useLangNear();
  return h('span', { ref, className: classOf('lv-compact-label', { isOpen, className }), role: 'button', 'aria-expanded': isOpen, title: hint, ...pressOf(onPress), ...srcAttrOf(src, name) },
    mark ? h('span', { className: 'lv-compact-mark' }, mark) : null,
    h('span', { className: `lv-compact-name${isNameEmpty && !nameNode ? ' is-empty' : ''}` }, nameNode ?? langTextOf(name, langNear)),
    sub ? h('span', { className: 'lv-compact-sub' }, sub) : null,
    tail ? h('span', { className: 'lv-compact-tail' }, tail) : null);
});

export const CompactIcon = forwardRef(function CompactIcon({ mark, pictureUrl = '', name, isNameEmpty = false, sub = '', isOpen = false, hint, onPress, className, src = '' }, ref) {
  const langNear = useLangNear();
  return h('span', { ref, className: classOf('lv-compact-icon', { isOpen, className }), role: 'button', 'aria-expanded': isOpen, title: hint, ...pressOf(onPress), ...srcAttrOf(src, name) },
    h('span', { className: `lv-compact-icon-face${pictureUrl ? ' is-picture' : ''}` },
      pictureUrl ? h('img', { src: pictureUrl, alt: '', draggable: false }) : mark),
    h('span', { className: `lv-compact-icon-name${isNameEmpty ? ' is-empty' : ''}` }, langTextOf(name, langNear)),
    h('span', { className: 'lv-compact-icon-sub' }, sub || ' '));
});

export function CompactButton({ label, mark = null, isDisabled = false, disabledWhy = '', onPress }) {
  return h('span', {
    className: `lv-compact-button${isDisabled ? ' is-disabled' : ''}`,
    role: 'button',
    'aria-disabled': isDisabled,
    title: isDisabled ? disabledWhy : label,
    onMouseDown: (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!isDisabled) onPress();
    },
  }, mark, h('span', null, label));
}

// the room of a panel that shows what its thing holds
const SHOW_WIDTH_MIN_PX = 560;
const SHOW_HEIGHT_WISH_PX = 520;

export function CompactPanel({ anchorRef, mark, name, nameNode = null, isNameEmpty = false, tool = null, widthMin = 280, isShowing = false, onClose, onNameSet, children }) {
  const langNear = useLangNear();
  return h(FloatPanel, { config: { anchorRef, className: `lv-compact-panel${isShowing ? ' is-showing' : ''}`, widthMin: isShowing ? Math.max(widthMin, SHOW_WIDTH_MIN_PX) : widthMin, heightWish: isShowing ? SHOW_HEIGHT_WISH_PX : undefined, isToTextEnd: true, label: name }, onEvent: onClose },
    h('div', { className: 'lv-compact-panel-head' },
      h('span', { className: 'lv-compact-mark' }, mark),
      h('span', { className: `lv-compact-panel-name${isNameEmpty ? ' is-empty' : ''}` }, nameNode ?? (onNameSet ? h(NameInPlace, { name, label: 'Its name in this document: press to change it', onNameSet }) : langTextOf(name, langNear))),
      tool),
    h('div', { className: 'lv-compact-panel-body' }, children));
}
