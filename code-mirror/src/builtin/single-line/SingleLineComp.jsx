import React from 'react';
import { EditorSelection, Prec } from '@codemirror/state';
import { keymap, placeholder } from '@codemirror/view';
import { liveLineWordsExtension, liveOneLineExtension } from '../../core/one-line.js';
import { TEXT_PLACE_LINE } from '../../core/text-place.js';
import { SINGLE_LINE_EDIT_TEXT, singleLineSafe, singleLineTextRead } from './single-line-options.js';

// One line of text as a thing of its own. Design: ./single-line.md
//
// It is an editor of the same config held to one line, typed where it stands, with no edit to open. Enter, Escape,
// and Up and Down past its rows go back to the text around it.
//
//   data     { children }
//   config   { editMode, isReadOnly, ChildrenRender, ChildrenEdit }
//   onEvent  ('childrenChange', { children }) as it is typed ('editEnd', { side } | { isFocusKept })

export function SingleLineComp({ data, config, onEvent }) {
  const isEditable = !config.isReadOnly && Boolean(config.ChildrenEdit);
  const viewRef = React.useRef(null);
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;
  const text = singleLineTextRead(data);

  // what is typed, and what was written for it: a "<" not closed yet is written escaped, so that it cannot reach over
  // the end of the line. The editor keeps what was typed while what is written stands
  const typedRef = React.useRef({ typed: text, written: text });
  const textShown = typedRef.current.written === text ? typedRef.current.typed : text;

  // a new one: the caret into it, and the edit that asked for that is over
  const isAsked = isEditable && config.editMode === SINGLE_LINE_EDIT_TEXT;
  React.useEffect(() => {
    if (!isAsked) return undefined;
    // once the editor around it has taken its own focus back
    const frame = requestAnimationFrame(() => {
      viewRef.current?.focus();
      onEventRef.current('editEnd', { isFocusKept: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [isAsked]);

  const extensionList = React.useMemo(() => {
    const leave = (side) => {
      onEventRef.current('editEnd', { side });
      return true;
    };
    // (a long line is drawn in several rows: Up and Down go through them first)
    const rowEdgeIs = (view, isLast) => {
      const range = view.state.selection.main;
      const caret = range.empty ? view.coordsAtPos(range.head) : null;
      const edge = view.coordsAtPos(isLast ? view.state.doc.length : 0);
      return Boolean(caret && edge) && (isLast ? caret.bottom >= edge.bottom - 4 : caret.top <= edge.top + 4);
    };
    return [
      liveOneLineExtension,
      liveLineWordsExtension,
      placeholder('Write a line…'),
      Prec.high(keymap.of([
        { key: 'ArrowDown', run: (view) => rowEdgeIs(view, true) && leave('after') },
        { key: 'ArrowUp', run: (view) => rowEdgeIs(view, false) && leave('before') },
      ])),
      // (before the keys that break a line, after the menus of the editor: an open slash menu keeps Enter and Escape)
      Prec.highest(keymap.of([{ key: 'Enter', run: () => leave('after'), shift: () => leave('after') }])),
      keymap.of([{ key: 'Escape', run: () => leave('after') }]),
    ];
  }, []);

  // a press in its frame beside its words: the caret to the end of them
  const onPress = isEditable ? (event) => {
    const view = viewRef.current;
    if (event.button !== 0 || !view || view.contentDOM.contains(event.target) || event.target.closest('button, input, [role="button"]')) return;
    event.preventDefault();
    event.stopPropagation();
    view.focus();
    view.dispatch({ selection: EditorSelection.cursor(view.state.doc.length), userEvent: 'select.pointer' });
  } : undefined;

  return (
    <div className="lv-single-line" onMouseDown={onPress}>
      {isEditable ? (
        <config.ChildrenEdit
          text={textShown}
          textPlace={TEXT_PLACE_LINE}
          className="lv-single-line-editor"
          extensionList={extensionList}
          onEvent={(eventType, eventData) => {
            if (eventType === 'viewReady') viewRef.current = eventData.view;
            if (eventType !== 'textChange') return;
            const written = singleLineSafe(eventData.text);
            typedRef.current = { typed: eventData.text, written };
            onEventRef.current('childrenChange', { children: written });
          }}
        />
      ) : <config.ChildrenRender text={text} textPlace={TEXT_PLACE_LINE} className="lv-single-line-editor" />}
    </div>
  );
}
