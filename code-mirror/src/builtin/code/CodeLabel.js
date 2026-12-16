import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';

// The label of a code block, at the top right of its first line: its
// language ("code" when it has none), a press on it opens a field for the
// language, and a button beside it takes the block away whole. Drawn by
// React through the widgets of the editor; written without JSX so that the
// kind of the code block loads in node. Design: ./code.md
//
//   data     { lang }
//   config   { isReadOnly, isEditing }     isEditing: the field of the language is open
//   onEvent  ('langEditOpen')  ('langSet', { lang })  ('langEditEnd')  ('remove')
export function CodeLabel({ data, config, onEvent }) {
  const [draft, draftSet] = useState(data.lang || '');
  const fieldRef = useRef(null);
  // Enter, Escape or the field left: the first one counts
  const isDoneRef = useRef(false);

  useEffect(() => {
    if (config.isEditing) {
      draftSet(data.lang || '');
      isDoneRef.current = false;
    }
  }, [config.isEditing, data.lang]);

  // focused as soon as it is drawn: what is typed right after "```" goes in it
  useLayoutEffect(() => {
    if (config.isEditing) fieldRef.current?.focus({ preventScroll: true });
  }, [config.isEditing]);

  const done = (eventType, eventData) => {
    if (isDoneRef.current) return;
    isDoneRef.current = true;
    onEvent(eventType, eventData);
  };
  const press = (eventType) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!config.isReadOnly) onEvent(eventType, {});
  };

  return h('span', { className: `lv-code-label${config.isEditing ? ' is-editing' : ''}${config.isReadOnly ? ' is-read-only' : ''}` },
    h('span', {
      className: `lv-code-label-name${data.lang ? '' : ' is-none'}`,
      role: config.isReadOnly ? undefined : 'button',
      title: config.isReadOnly ? undefined : 'Its language',
      onMouseDown: press('langEditOpen'),
    }, data.lang || 'code'),
    config.isReadOnly ? null : h('span', {
      className: 'lv-code-label-remove',
      role: 'button',
      title: 'Remove the code block',
      onMouseDown: press('remove'),
    }, h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', 'aria-hidden': true },
      h('path', { d: 'M18 6 6 18' }), h('path', { d: 'm6 6 12 12' }))),
    config.isEditing ? h('span', { className: 'lv-code-label-field', onMouseDown: (event) => event.stopPropagation() },
      h('input', {
        ref: fieldRef,
        value: draft,
        placeholder: 'its language: js, python …',
        spellCheck: false,
        onChange: (event) => draftSet(event.target.value),
        onKeyDown: (event) => {
          event.stopPropagation();
          if (event.key === 'Enter') {
            event.preventDefault();
            done('langSet', { lang: event.currentTarget.value });
          } else if (event.key === 'Escape') {
            event.preventDefault();
            done('langEditEnd', {});
          }
        },
        onBlur: (event) => done('langSet', { lang: event.currentTarget.value }),
      }),
      h('span', { className: 'lv-code-label-hint' }, 'Enter · Esc')) : null);
}
