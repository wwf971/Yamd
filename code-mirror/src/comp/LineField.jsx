import React from 'react';
import { createPortal } from 'react-dom';
import { Prec } from '@codemirror/state';
import { keymap, placeholder as placeholderExtension } from '@codemirror/view';
import { liveOneLineExtension } from '../core/one-line.js';
import { TEXT_PLACE_LINE } from '../core/text-place.js';
import { caretEdgeIs, caretPlaceGet, caretXGet } from './caret-edge.js';
import { useLeavePress } from './leave-press.js';

// A field of one line over an element of a component: where a cell of a
// table, the key or the value of a row, a thing of a folder is typed. It is
// an editor of the document's own (styles, formulas, components of one line,
// the style bar, the slash menu), it stands over the element, as large as it
// (and wider as what is typed needs it) and in its face, and follows it every
// frame: nothing moves when it opens, and what is typed, written into the
// text and drawn again under it, keeps the two together.
// Design: code-mirror/doc/mdx.md#a-field-of-one-line
//
//   data     { text }                  the text it opens with
//   config   { anchorGet, ChildrenEdit, keyEventByKey, barSide, className, placeholder,
//              isTextSelected, isWidthKept, textPlace, extensionList }
//              anchorGet()      the element it stands over (asked every frame: it may be drawn anew)
//              keyEventByKey    { Enter: 'down', 'Shift-Tab': 'previous', … }: the keys that are the
//                               component's, each with the name it is told by. they come after the
//                               editor's own: an open slash menu keeps its keys
//              isTextSelected   its text is selected as it opens (what is typed takes its place);
//                               else the caret stands at its end
//              isWidthKept      never wider than the element (a thing of a folder: its line breaks)
//              textPlace        'line' (the default) or 'box': as what the element draws (core/text-place.js)
//              edgeKeyByKey     { ArrowLeft: 'left', … }: arrow keys that are the component's only
//                               where the caret can go no further that way: at the start or the
//                               end of the text, on its first or its last row
//              textTyped        what is typed for the person as it opens, after what it holds (it may open a
//                               list of the editor: a trigger of its slash grammar)
//              caretAt          where the caret stands as it opens, coming from another cell by such
//                               a key: 'start', 'end', { x, isLastRow } (the place nearest x, on the
//                               first or the last row)
//   onEvent  ('textChange', { text })                 as it is typed
//            ('key', { name, text, textOpen, view, x })  a key of keyEventByKey; textOpen: the text it
//                               opened with. answering false leaves the key to the editor
//            ('leave', {})                            a press outside of it that opened nothing else in
//                               its place (another cell): the edit is to end
export function LineField({ data, config, onEvent }) {
  const { anchorGet, ChildrenEdit, keyEventByKey, barSide = 'above', className = '', placeholder = '', isTextSelected = true, isWidthKept = false, textPlace = TEXT_PLACE_LINE, edgeKeyByKey, caretAt, textTyped = '', extensionList: extensionListOwn } = config;
  const [place, placeSet] = React.useState(null);
  const [draft, draftSet] = React.useState(data.text);
  const draftRef = React.useRef(data.text);
  const viewRef = React.useRef(null);
  const textOpenRef = React.useRef(data.text);
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;
  const anchorGetRef = React.useRef(anchorGet);
  anchorGetRef.current = anchorGet;

  React.useLayoutEffect(() => {
    let frame = 0;
    let placeLast = '';
    const follow = () => {
      const el = anchorGetRef.current();
      if (el) {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const next = {
          left: rect.left, top: rect.top, minWidth: rect.width, minHeight: rect.height, ...(isWidthKept ? { width: rect.width } : {}),
          font: style.font, padding: style.padding, textAlign: style.textAlign,
          // the size of the element, for what is drawn as large as it (a tile in a cell of a grid)
          '--lv-field-width': `${rect.width}px`, '--lv-field-height': `${rect.height}px`,
        };
        const key = JSON.stringify(next);
        if (key !== placeLast) {
          placeLast = key;
          placeSet(next);
        }
      } else if (placeLast !== '') {
        // what it stood over is not drawn (folded away): no field over something else
        placeLast = '';
        placeSet((now) => now && { ...now, visibility: 'hidden' });
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [isWidthKept]);

  const extensionList = React.useMemo(() => [
    liveOneLineExtension,
    ...(placeholder ? [placeholderExtension(placeholder)] : []),
    ...(extensionListOwn || []),
    Prec.highest(keymap.of(Object.entries(keyEventByKey || {}).map(([key, name]) => ({
      key,
      run: (view) => onEventRef.current('key', { name, text: draftRef.current, textOpen: textOpenRef.current, view }) !== false,
    })))),
    Prec.highest(keymap.of(Object.entries(edgeKeyByKey || {}).map(([key, name]) => ({
      key,
      run: (view) => caretEdgeIs(view, key) && onEventRef.current('key', { name, text: draftRef.current, textOpen: textOpenRef.current, view, x: caretXGet(view) }) !== false,
    })))),
    // the keys of one field do not change while it is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], []);

  const fieldRef = React.useRef(null);
  useLeavePress(fieldRef, () => onEventRef.current('leave', {}));

  // focused once placed: a field not placed yet cannot take the focus
  const isPlaced = Boolean(place);
  React.useEffect(() => {
    const view = viewRef.current;
    if (!isPlaced || !view) return;
    view.focus();
    const { length } = view.state.doc;
    if (caretAt) view.dispatch({ selection: { anchor: caretPlaceGet(view, caretAt) } });
    else view.dispatch({ selection: isTextSelected ? { anchor: 0, head: length } : { anchor: length } });
    // typed for the person, as if by them: what opens on such letters (a list of the slash grammar) opens
    // (letter by letter: a list opens on the letter that completes what opens it, and reads on what follows)
    for (const letter of textTyped) {
      const { head } = view.state.selection.main;
      view.dispatch({ changes: { from: head, insert: letter }, selection: { anchor: head + letter.length }, userEvent: 'input.type' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaced]);

  if (!ChildrenEdit) return null;
  return createPortal(
    <div
      ref={fieldRef}
      className={`lv-line-field${className ? ` ${className}` : ''}`}
      style={place || { visibility: 'hidden' }}
      onMouseDown={(event) => {
        event.stopPropagation();
        // a press on the field beside its text: the caret at the nearest place
        // of the text, the focus kept in the field
        const view = viewRef.current;
        if (!view || view.contentDOM.contains(event.target) || event.target.closest?.('.lv-bar, .lv-comp-bar, .lv-float-panel, .lv-slash')) return;
        event.preventDefault();
        view.focus();
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
        view.dispatch({ selection: { anchor: pos ?? view.state.doc.length }, userEvent: 'select.pointer' });
      }}
    >
      <ChildrenEdit
        text={draft}
        textPlace={textPlace}
        className="lv-cell lv-cell-editor"
        extensionList={extensionList}
        barSide={barSide}
        onEvent={(eventType, eventData) => {
          if (eventType === 'viewReady') {
            viewRef.current = eventData.view;
          } else if (eventType === 'textChange') {
            draftRef.current = eventData.text;
            draftSet(eventData.text);
            onEventRef.current('textChange', { text: eventData.text });
          }
        }}
      />
    </div>,
    document.body,
  );
}
