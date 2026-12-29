import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { langTextOf, useLangNear } from './LangText.js';
import { wordsPressStart, wordsTextSet, wordsViewBuild } from './words-view.js';

// A short text typed where it stands: the title or the address of a URL, the
// name a file or a picture has in this document. The field is as large as
// the text it stands for and in its face, so nothing moves when it is there.
// Until it is pressed it shows the text as it is shown anywhere (the fonts of
// Chinese, Japanese and Korean, comp/LangText.js).
// Written without JSX, so that the kinds using it load in node.
//
//   TextInPlace   the field alone; what is typed is its owner's
//     { kind, value, placeholder, label, isFocused, maskText?, onDraft(text), onLeave(), onKey('Enter' | 'Escape', el) -> false: not taken }
//                 kind: WORDS ('name', 'title') are typed in an editor of plain words, made when they are pressed
//                 (words-view.js says why): not one letter moves or changes its font. What is no words (an address,
//                 a value) is typed in a field of the browser
//                 maskText: the text is not shown, this is in its place; what is typed is dots, in the room of it
//                 el: what is typed in, to be left by el.blur()
//   NameInPlace   a name that is written once it is given: by Enter, by leaving
//                 the field, and when what it stands in is closed. Escape drops
//                 what was typed; with nothing typed, Escape is not the field's
//     { name, label, placeholder?, isEmptyTaken?, isFocused?, onNameSet(name) }
//                 isEmptyTaken: a name emptied is taken away (onNameSet('')); else an empty one keeps the name
//                 isFocused: typed from the start
const WORDS_KIND_LIST = ['name', 'title'];

// once the panel it stands in is placed and the editor has taken its own focus back
function laterRun(run) {
  let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(run); });
  return () => cancelAnimationFrame(frame);
}

export function TextInPlace(props) {
  return h(WORDS_KIND_LIST.includes(props.kind) && !props.maskText ? WordsInPlace : FieldInPlace, props);
}

// words: at rest the text itself, under a ground that takes the press; pressed, an editor of plain words over it
function WordsInPlace({ kind, value, placeholder = '', label, isFocused = false, onDraft, onKey, onLeave }) {
  // how it was opened: { x, y } of the press; 'end', 'all': where the caret stands. null: at rest
  const [open, openSet] = useState(null);
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const langNear = useLangNear();
  const callRef = useRef(null);
  callRef.current = { onDraft, onKey, onLeave };

  useEffect(() => (isFocused ? laterRun(() => openSet((now) => now ?? 'end')) : undefined),
    // where the edit starts; after that the author goes where they press
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    let isDone = false;
    const view = wordsViewBuild({
      parent: hostRef.current,
      text: value,
      langNear,
      label,
      placeholder,
      onText: (text) => callRef.current.onDraft(text),
      onKey: (key) => callRef.current.onKey(key, view.contentDOM),
      onLeave: () => {
        if (isDone) return;
        isDone = true;
        callRef.current.onLeave();
        openSet(null);
      },
    });
    viewRef.current = view;
    if (typeof open === 'object') wordsPressStart(view, open);
    else {
      view.contentDOM.focus({ preventScroll: true });
      view.dispatch({ selection: open === 'all' ? { anchor: 0, head: view.state.doc.length } : { anchor: view.state.doc.length } });
    }
    return () => {
      isDone = true;
      viewRef.current = null;
      view.destroy();
    };
    // made as it opens; what it holds then is its own, told as it is typed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // what was typed dropped, or the text changed elsewhere
  useLayoutEffect(() => {
    if (viewRef.current) wordsTextSet(viewRef.current, value);
  }, [value]);

  return h('span', { className: `lv-label-input-box is-words${open ? ' is-open' : ''}` },
    // the text itself: gives the field its size, and is what is seen at rest
    h('span', { className: `lv-label-input-size${value ? '' : ' is-empty'}`, 'aria-hidden': true }, value ? langTextOf(value, langNear) : placeholder),
    h('span', {
      ref: hostRef,
      className: `lv-label-input is-${kind}${open ? ' is-open' : ''}`,
      title: label,
      ...(open ? {} : { role: 'textbox', tabIndex: 0, 'aria-label': label, 'aria-placeholder': placeholder || undefined }),
      onMouseDown: (event) => {
        event.stopPropagation();
        if (open || event.button !== 0) return;
        event.preventDefault();
        openSet({ x: event.clientX, y: event.clientY });
      },
      onClick: (event) => event.stopPropagation(),
      // (come to by a key)
      onFocus: (event) => { if (event.target === hostRef.current) openSet((now) => now ?? 'all'); },
      onKeyDown: (event) => {
        // Escape it did not take is what it stands in's
        if (event.key === 'Escape' && !event.defaultPrevented) return;
        event.stopPropagation();
      },
    }));
}

// a field of the browser
function FieldInPlace({ kind = 'text', value, placeholder = '', label, isFocused = false, maskText = '', onDraft, onKey, onLeave }) {
  const ref = useRef(null);
  const langNear = useLangNear();
  useEffect(() => {
    if (!isFocused) return undefined;
    return laterRun(() => {
      const el = ref.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    });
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

export function NameInPlace({ name, label, placeholder = '', isEmptyTaken = false, isFocused = false, onNameSet }) {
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
    // an empty one keeps the name it has, unless it may have none
    if (isGiven && (text || isEmptyTaken) && text !== name) onNameSet(text);
  };
  const giveRef = useRef(give);
  giveRef.current = give;
  useEffect(() => () => {
    if (draftRef.current !== null) giveRef.current();
  }, []);
  return h(TextInPlace, {
    kind: 'name',
    value: draft ?? name,
    placeholder,
    label,
    isFocused,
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
