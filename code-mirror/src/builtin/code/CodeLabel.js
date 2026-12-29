import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { VIEW_DEF, compactViewIs } from '../../comp/compact-view.js';
import { ViewMenu } from '../../comp/ViewMenu.js';

// The label of a code block, at the top right of its first line (in the
// label and icon views: above its label or tile, from its left): its title and its
// language ("code" when it has none). A press on its name opens a field for the
// language and the title; while the pointer is on the label it also shows
// Display (how the block is displayed: card, plain lines, label, icon, in a
// list under it), whether its lines are numbered, and a button that takes the
// block away whole. Drawn by React through the widgets of the editor;
// written without JSX so that the kind of the code block loads in node.
// Design: ./code.md
//
//   data     { lang, title, view, isNumbered, toolList }   toolList: the switches the features of the
//            editor offer for it ([{ name, label, description, isOn, whyDisabled }]: comp/comp-tool.js)
//   config   { isReadOnly, isEditing, isLineShown }     isEditing: the field is open
//            isLineShown: its lines are in sight where the label stands, whatever its view (over the
//            code in the panel of a label or a tile): their numbers are switched there
//            isTitleApart: its title is shown and typed beside the label (the head of the panel of a label
//            or a tile): the label and its field are about the language alone
//   onEvent  ('langEditOpen')  ('infoSet', { lang, title })  ('langEditEnd')
//            ('viewSet', { view })  ('lineNumbersSet', { isOn })  ('remove')  ('toolRun', { name })

export const CODE_VIEW_CARD = 'card';
export const CODE_VIEW_PLAIN = 'plain';
// the compact views every thing shares (comp/compact-view.js)
export const CODE_VIEW_LABEL = VIEW_DEF.label.name;
export const CODE_VIEW_ICON = VIEW_DEF.icon.name;
export const codeViewIsCompact = compactViewIs;

// the ways a code block is displayed
export const codeViewList = Object.freeze([
  Object.freeze({ name: CODE_VIEW_CARD, label: 'Card', description: 'its lines on a ground of their own' }),
  Object.freeze({ name: CODE_VIEW_PLAIN, label: 'Plain', description: 'its lines alone' }),
  VIEW_DEF.label,
  VIEW_DEF.icon,
]);

const svg = (...childList) => h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, ...childList);

export function CodeLabel({ data, config, onEvent }) {
  const [lang, langSet] = useState(data.lang || '');
  // the list of its views open: its tools stay shown while it is
  const [isViewMenuOpen, isViewMenuOpenSet] = useState(false);
  const [title, titleSet] = useState(data.title || '');
  const fieldRef = useRef(null);
  const boxRef = useRef(null);
  // Enter, Escape or the field left: the first one counts
  const isDoneRef = useRef(false);
  const draftRef = useRef({ lang, title });
  draftRef.current = { lang, title };

  useEffect(() => {
    if (config.isEditing) {
      langSet(data.lang || '');
      titleSet(data.title || '');
      isDoneRef.current = false;
    }
  }, [config.isEditing, data.lang, data.title]);

  // focused as soon as it is drawn: what is typed right after "```" goes in it
  useLayoutEffect(() => {
    if (config.isEditing) fieldRef.current?.focus({ preventScroll: true });
  }, [config.isEditing]);

  const done = (eventType) => {
    if (isDoneRef.current) return;
    isDoneRef.current = true;
    onEvent(eventType, eventType === 'infoSet' ? { ...draftRef.current } : {});
  };
  const press = (eventType, eventData = {}) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!config.isReadOnly) onEvent(eventType, eventData);
  };
  const keyHandle = (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      done('infoSet');
    } else if (event.key === 'Escape') {
      event.preventDefault();
      done('langEditEnd');
    }
  };

  const name = data.lang || 'code';
  // the label is held at its right end, and what the pointer brings stands
  // left of its name: the name never moves from under the pointer
  return h('span', { className: `lv-code-label${config.isEditing ? ' is-editing' : ''}${config.isReadOnly ? ' is-read-only' : ''}${isViewMenuOpen ? ' is-open' : ''}` },
    config.isReadOnly ? null : h('span', { className: 'lv-code-label-tool' },
      // how it is displayed: one button, its views in a list under it (comp/ViewMenu.js)
      h(ViewMenu, {
        data: { viewList: codeViewList, view: data.view },
        config: { className: 'lv-code-label-button lv-code-label-display' },
        onEvent: (eventType, eventData) => {
          if (eventType === 'openChange') isViewMenuOpenSet(eventData.isOpen);
          else if (eventType === 'viewChoose' && !config.isReadOnly) onEvent('viewSet', { view: eventData.view });
        },
      }),
      compactViewIs(data.view) && !config.isLineShown ? null : h('span', {
        className: `lv-code-label-button lv-code-label-numbers${data.isNumbered ? ' is-selected' : ''}`,
        role: 'button',
        'aria-label': 'Line numbers',
        'aria-pressed': Boolean(data.isNumbered),
        title: data.isNumbered ? 'Its lines are numbered: press to take the numbers away' : 'Number its lines',
        onMouseDown: press('lineNumbersSet', { isOn: !data.isNumbered }),
      }, '#'),
      ...(data.toolList || []).map((tool) => h('span', {
        key: tool.name,
        className: `lv-code-label-button lv-code-label-tool-switch${tool.isOn ? ' is-selected' : ''}${tool.whyDisabled ? ' is-disabled' : ''}`,
        role: 'button',
        'data-tool': tool.name,
        'aria-pressed': tool.isOn,
        'aria-disabled': tool.whyDisabled ? true : undefined,
        title: tool.whyDisabled || tool.description || tool.label,
        onMouseDown: tool.whyDisabled ? (event) => { event.preventDefault(); event.stopPropagation(); } : press('toolRun', { name: tool.name }),
      }, tool.label))),
    data.title && !config.isTitleApart ? h('span', { className: 'lv-code-label-title', title: data.title }, data.title) : null,
    h('span', {
      className: `lv-code-label-name${data.lang ? '' : ' is-none'}`,
      role: config.isReadOnly ? undefined : 'button',
      title: config.isReadOnly ? undefined : config.isTitleApart ? 'Its language' : 'Its language and its title',
      onMouseDown: press('langEditOpen'),
    }, name),
    config.isReadOnly ? null : h('span', {
      className: 'lv-code-label-remove',
      role: 'button',
      title: 'Remove the code block',
      onMouseDown: press('remove'),
    }, svg(h('path', { d: 'M18 6 6 18' }), h('path', { d: 'm6 6 12 12' }))),
    config.isEditing ? h('span', {
      ref: boxRef,
      className: 'lv-code-label-field',
      onMouseDown: (event) => event.stopPropagation(),
      // left for something outside the field: written
      onBlur: (event) => {
        if (!boxRef.current?.contains(event.relatedTarget)) done('infoSet');
      },
    },
    h('input', {
      ref: fieldRef,
      value: lang,
      placeholder: 'its language: js, python …',
      'aria-label': 'Language',
      spellCheck: false,
      onChange: (event) => langSet(event.target.value),
      onKeyDown: keyHandle,
    }),
    config.isTitleApart ? null : h('input', {
      className: 'is-title',
      value: title,
      placeholder: 'its title (optional)',
      'aria-label': 'Title',
      spellCheck: false,
      onChange: (event) => titleSet(event.target.value),
      onKeyDown: keyHandle,
    }),
    h('span', { className: 'lv-code-label-hint' }, 'Enter · Esc')) : null);
}
