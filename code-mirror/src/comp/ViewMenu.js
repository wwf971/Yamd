import { createElement as h, Fragment, useRef, useState } from 'react';
import { FloatPanel } from './FloatPanel.js';

// How a thing is displayed, chosen in its bar: one button, "Display" with a
// chevron, whose press opens the list of its views under it (each by its
// name, with a few words on it), the one it is in marked. A press on one
// chooses it; Escape, or a press outside, closes the list. Every bar of a
// thing with views uses it: the bar of a component (CompFrame.jsx), the
// label of a code block (CodeLabel.js), the bar of a picture (PictureWidget.js).
// Design: code-mirror/doc/mdx.md#views
//
// The same button and list serve a choice that is no view (what a button of a feature offers on a thing in a box:
// comp/box-tool.js): its words and its mark are given then.
//
//   data     { viewList: [{ name, label, description, whyDisabled? }], view }   view: the one it is in.
//            whyDisabled: why one cannot be chosen now, said under the pointer
//   config   { className, isMarkAlone, title?, label?, word?, mark? }
//            isMarkAlone: a small mark in the place of the word (a cell of a grid)
//            title: what the list chooses, in words ("How it is shown"); label: the word of the button and
//            the name of the list ("Display"); word: the word of the button where it is another than the name
//            of the list (the one it is at); mark: the mark of the button where it stands alone
//   onEvent  ('viewChoose', { view })   a view chosen, other than the one it is in
//            ('openChange', { isOpen })  the list opened or closed: the bar stays
//                                        shown while it is open
//
// Written without JSX, so that the kinds using it load in node.

const CHEVRON = () => h('svg', { className: 'lv-view-menu-chevron', viewBox: '0 0 12 12', width: 10, height: 10, 'aria-hidden': true },
  h('path', { d: 'M2.5 4.5 6 8l3.5-3.5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }));

const VIEW_MARK = () => h('svg', { viewBox: '0 0 24 24', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
  h('path', { d: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z' }), h('circle', { cx: 12, cy: 12, r: 2.8 }));

const CHECK = () => h('svg', { viewBox: '0 0 12 12', width: 11, height: 11, 'aria-hidden': true },
  h('path', { d: 'm2.5 6.2 2.3 2.3 4.7-5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }));

// a press in the bar is the bar's: the text keeps its selection, the editor its focus
const pressOwn = (act) => (event) => {
  event.preventDefault();
  event.stopPropagation();
  act();
};

export function ViewMenu({ data, config = {}, onEvent }) {
  const [isOpen, isOpenSet] = useState(false);
  const buttonRef = useRef(null);
  const { viewList = [], view } = data;
  const current = viewList.find((one) => one.name === view);
  const title = config.title || 'How it is shown';
  const label = config.label || 'Display';
  const openSet = (value) => {
    isOpenSet(value);
    onEvent?.('openChange', { isOpen: value });
  };
  return h(Fragment, null,
    h('span', {
      ref: buttonRef,
      className: `lv-view-menu-button${isOpen ? ' is-open' : ''}${config.className ? ` ${config.className}` : ''}`,
      role: 'button',
      'aria-haspopup': 'menu',
      'aria-expanded': isOpen,
      title: current ? `${title}: ${current.label}` : title,
      onMouseDown: pressOwn(() => openSet(!isOpen)),
      ...(config.isMarkAlone ? { 'aria-label': title } : {}),
    }, config.isMarkAlone ? config.mark || VIEW_MARK() : config.word || label, config.isMarkAlone ? null : CHEVRON()),
    isOpen ? h(FloatPanel, {
      config: { anchorRef: buttonRef, className: 'lv-view-menu', widthMin: 200, widthMax: 300, label, isPlaceHeld: true },
      onEvent: () => openSet(false),
    }, h('div', { role: 'menu', 'aria-label': label }, viewList.map((one) => {
      const isSelected = one.name === view;
      const why = one.whyDisabled || '';
      return h('div', {
        key: one.name,
        className: `lv-view-menu-item${isSelected ? ' is-selected' : ''}${why ? ' is-disabled' : ''}`,
        role: 'menuitemradio',
        'aria-checked': isSelected,
        'aria-disabled': why ? true : undefined,
        title: why || undefined,
        onMouseDown: pressOwn(() => {
          if (why) return;
          openSet(false);
          if (!isSelected) onEvent?.('viewChoose', { view: one.name });
        }),
      },
      h('span', { className: 'lv-view-menu-check' }, isSelected ? CHECK() : null),
      h('span', { className: 'lv-view-menu-text' },
        h('span', { className: 'lv-view-menu-label' }, one.label),
        one.description ? h('span', { className: 'lv-view-menu-description' }, one.description) : null));
    }))) : null);
}
