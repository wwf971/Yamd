import { createElement as h, useEffect, useRef, useState } from 'react';
import { langTextOf, useLangNear } from './LangText.js';

// A short text typed where it stands: the title or the address of a URL, the
// name a file or a picture has in this document. The field is as large as
// the text it stands for and in its face, so nothing moves when it is there.
// Until it is pressed it shows the text as it is shown anywhere (the fonts of
// Chinese, Japanese and Korean, comp/LangText.js).
// Written without JSX, so that the kinds using it load in node.
//
//   TextInPlace   the field alone; what is typed is its owner's
//     { kind, value, placeholder, label, isFocused, maskText?, onDraft(text), onLeave(), onKey('Enter' | 'Escape') -> false: not taken }
//                 maskText: the text is not shown, this is in its place; what is typed is dots, in the room of it
//   NameInPlace   a name that is written once it is given: by Enter, by leaving
//                 the field, and when what it stands in is closed. Escape drops
//                 what was typed; with nothing typed, Escape is not the field's
//     { name, label, onNameSet(name) }
export function TextInPlace({ kind = 'text', value, placeholder = '', label, isFocused = false, maskText = '', onDraft, onKey, onLeave }) {
  const ref = useRef(null);
  const langNear = useLangNear();
  useEffect(() => {
    if (!isFocused) return undefined;
    // once the panel it stands in is placed and the editor has taken its own focus back
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        el.focus({ preventScroll: true });
        el.setSelectionRange(el.value.length, el.value.length);
      });
    });
    return () => cancelAnimationFrame(frame);
    // where the edit starts; after that the author goes where they press
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return h('span', { className: 'lv-label-input-box' },
    // the text itself: gives the field its size, and is what is seen at rest
    h('span', { className: `lv-label-input-size${value ? '' : ' is-empty'}`, 'aria-hidden': true }, value ? maskText || langTextOf(value, langNear) : placeholder),
    h('input', {
      ref,
      className: `lv-label-input is-${kind}${maskText ? ' is-masked' : ''}`,
      autoComplete: 'off',
      value,
      placeholder,
      title: label,
      'aria-label': label,
      spellCheck: false,
      onChange: (event) => onDraft(event.target.value),
      onMouseDown: (event) => event.stopPropagation(),
      onClick: (event) => event.stopPropagation(),
      onBlur: onLeave,
      onKeyDown: (event) => {
        if ((event.key === 'Enter' || event.key === 'Escape') && !event.nativeEvent.isComposing) {
          if (onKey(event.key, event.currentTarget) === false) return;
          event.preventDefault();
        }
        event.stopPropagation();
      },
    }));
}

export function NameInPlace({ name, label, onNameSet }) {
  // what is typed and not given yet; null: nothing
  const [draft, draftSet] = useState(null);
  const draftRef = useRef(null);
  const set = (text) => {
    draftRef.current = text;
    draftSet(text);
  };
  const give = () => {
    const text = (draftRef.current ?? '').replace(/\s+/g, ' ').trim();
    const isGiven = draftRef.current !== null;
    set(null);
    // an empty one keeps the name it has
    if (isGiven && text && text !== name) onNameSet(text);
  };
  const giveRef = useRef(give);
  giveRef.current = give;
  useEffect(() => () => {
    if (draftRef.current !== null) giveRef.current();
  }, []);
  return h(TextInPlace, {
    kind: 'name',
    value: draft ?? name,
    label,
    onDraft: set,
    onLeave: give,
    onKey: (key, el) => {
      if (key === 'Escape') {
        if (draftRef.current === null) return false;
        set(null);
      }
      // leaving it gives the name; after Escape there is none to give
      el.blur();
      return true;
    },
  });
}
