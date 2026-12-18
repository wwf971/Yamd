import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';

// The label of a code block, at the top right of its first line (in the
// icon view: at the right of its tile): its title and its language ("code"
// when it has none). A press on its name opens a field for the language and
// the title; while the pointer is on the label it also shows how the block
// is displayed (card, plain lines, icon), whether its lines are numbered,
// and a button that takes the block away whole. Drawn by React through the
// widgets of the editor; written without JSX so that the kind of the code
// block loads in node. Design: ./code.md
//
//   data     { lang, title, view, isNumbered }
//   config   { isReadOnly, isEditing }     isEditing: the field is open
//   onEvent  ('langEditOpen')  ('infoSet', { lang, title })  ('langEditEnd')
//            ('viewSet', { view })  ('lineNumbersSet', { isOn })  ('remove')

export const CODE_VIEW_CARD = 'card';
export const CODE_VIEW_PLAIN = 'plain';
export const CODE_VIEW_ICON = 'icon';

// the ways a code block is displayed
export const codeViewList = Object.freeze([
  Object.freeze({ name: CODE_VIEW_CARD, label: 'Card', description: 'its lines on a ground of their own' }),
  Object.freeze({ name: CODE_VIEW_PLAIN, label: 'Plain', description: 'its lines alone' }),
  Object.freeze({ name: CODE_VIEW_ICON, label: 'Icon', description: 'a tile that opens the code' }),
]);

const svg = (...childList) => h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, ...childList);
const VIEW_ICON = {
  [CODE_VIEW_CARD]: () => svg(h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 3 }), h('path', { d: 'M7 10h7' }), h('path', { d: 'M7 14h10' })),
  [CODE_VIEW_PLAIN]: () => svg(h('path', { d: 'M4 7h12' }), h('path', { d: 'M4 12h16' }), h('path', { d: 'M4 17h9' })),
  [CODE_VIEW_ICON]: () => svg(h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 3 }), h('path', { d: 'm10.5 10.5-1.5 1.5 1.5 1.5' }), h('path', { d: 'm13.5 10.5 1.5 1.5-1.5 1.5' })),
};

export function CodeLabel({ data, config, onEvent }) {
  const [lang, langSet] = useState(data.lang || '');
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
  return h('span', { className: `lv-code-label${config.isEditing ? ' is-editing' : ''}${config.isReadOnly ? ' is-read-only' : ''}` },
    config.isReadOnly ? null : h('span', { className: 'lv-code-label-tool' },
      h('span', { className: 'lv-code-label-seg', role: 'radiogroup', 'aria-label': 'Shown as' },
        codeViewList.map((view) => h('span', {
          key: view.name,
          className: `lv-code-label-seg-item${view.name === data.view ? ' is-selected' : ''}`,
          role: 'radio',
          'aria-checked': view.name === data.view,
          title: `${view.label}: ${view.description}`,
          onMouseDown: view.name === data.view ? press('') : press('viewSet', { view: view.name }),
        }, VIEW_ICON[view.name]()))),
      data.view === CODE_VIEW_ICON ? null : h('span', {
        className: `lv-code-label-button${data.isNumbered ? ' is-selected' : ''}`,
        role: 'button',
        'aria-pressed': Boolean(data.isNumbered),
        title: data.isNumbered ? 'Its lines are numbered: press to take the numbers away' : 'Number its lines',
        onMouseDown: press('lineNumbersSet', { isOn: !data.isNumbered }),
      }, '#')),
    data.title ? h('span', { className: 'lv-code-label-title', title: data.title }, data.title) : null,
    h('span', {
      className: `lv-code-label-name${data.lang ? '' : ' is-none'}`,
      role: config.isReadOnly ? undefined : 'button',
      title: config.isReadOnly ? undefined : 'Its language and its title',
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
    h('input', {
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
