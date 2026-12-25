import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// A field floating below a thing, in which its source is typed while the
// thing stays drawn where it was read: nothing moves when it opens, and the
// thing shows what is typed as it is typed. A component that edits itself
// (compDefine({ isEditOwn })) draws one while it is edited; a picture draws
// one for its Source (builtin/picture).
// Design: code-mirror/doc/mdx.md#a-component-that-edits-itself
//
//   data     { text }                      the text of the field (the draft)
//   config   { anchorRef, placeholder, label }
//              anchorRef   the element it stands below; followed every frame,
//                          so it goes along when the page scrolls or the text moves
//   onEvent  ('textChange', { text })      typed
//            ('commit', { text })          Enter, or the field left
//            ('cancel')                    Escape
//
// The face is the page's: a source typed in a field is a value, not code.
// Written without JSX, so that the kinds using it load in node.
export function SourceField({ data, config, onEvent }) {
  const fieldRef = useRef(null);
  const [place, placeSet] = useState(null);
  // Enter, Escape or the field left: the first one counts
  const isDoneRef = useRef(false);
  const textRef = useRef(data.text);
  textRef.current = data.text;

  useLayoutEffect(() => {
    let frame = 0;
    let placeLast = null;
    const follow = () => {
      const anchor = config.anchorRef?.current;
      if (anchor) {
        const rect = anchor.getBoundingClientRect();
        const width = Math.min(Math.max(260, Math.round(rect.width)), window.innerWidth - 16);
        const next = { left: Math.max(8, Math.min(Math.round(rect.left), window.innerWidth - width - 8)), top: Math.round(rect.bottom + 6), width };
        if (!placeLast || next.left !== placeLast.left || next.top !== placeLast.top || next.width !== placeLast.width) {
          placeLast = next;
          placeSet(next);
        }
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [config.anchorRef]);

  // focused once placed: a field not placed yet cannot take the focus
  const isPlaced = Boolean(place);
  useEffect(() => {
    if (isPlaced) fieldRef.current?.focus({ preventScroll: true });
  }, [isPlaced]);

  const done = (eventType) => {
    if (isDoneRef.current) return;
    isDoneRef.current = true;
    onEvent(eventType, { text: textRef.current });
  };

  return createPortal(
    h('div', {
      className: 'lv-source-field',
      style: place ? { left: place.left, top: place.top, minWidth: place.width } : { visibility: 'hidden' },
      onMouseDown: (event) => event.stopPropagation(),
    },
    config.label ? h('span', { className: 'lv-source-field-label' }, config.label) : null,
    h('input', {
      ref: fieldRef,
      className: 'lv-source-field-input',
      value: data.text,
      placeholder: config.placeholder || '',
      spellCheck: false,
      'aria-label': config.label || undefined,
      onChange: (event) => onEvent('textChange', { text: event.target.value }),
      onKeyDown: (event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          done('commit');
        } else if (event.key === 'Escape') {
          event.preventDefault();
          done('cancel');
        }
      },
      onBlur: () => done('commit'),
    }),
    h('span', { className: 'lv-source-field-hint' }, 'Enter · Esc')),
    document.body,
  );
}
