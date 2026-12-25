import React from 'react';
import { useLeavePress } from '../../comp/leave-press.js';
import { createPortal } from 'react-dom';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { liveOneLineBreakExtension } from '../../core/one-line.js';
import { CompactLabel } from '../../comp/CompactView.js';
import { langTextOf, useLangNear } from '../../comp/LangText.js';

// What the components shown as a label or expanded share (TextPanel.jsx,
// UrlLink.jsx). Design: ./label.md
//
//   LabelChip    the label view: its icon and its title in the line, a press
//                opens what it holds (a panel floating under it). The label of
//                every thing that has one (comp/CompactView.js: CompactLabel)
//   LabelBox     the expanded view: a title line, what it holds under it
//   LabelHead    the title line, in the box and at the top of the panel
//   FieldOver    a field floating over an element, as large as it and in its
//                face: nothing moves when it opens
//   TextField    the text of a text panel typed: an editor of the document's
//                own, of one line, its line breaks <br />

const svg = (...childList) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{childList}</svg>
);

export const LABEL_ICON = Object.freeze({
  panel: () => svg(<rect key="a" x="4" y="4" width="16" height="16" rx="2.5" />, <path key="b" d="M8 9h8" />, <path key="c" d="M8 13h8" />, <path key="d" d="M8 17h5" />),
  link: () => svg(<path key="a" d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />, <path key="b" d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />),
  open: () => svg(<path key="a" d="M14 5h5v5" />, <path key="b" d="M19 5 11 13" />, <path key="c" d="M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" />),
});

export const LabelChip = React.forwardRef(function LabelChip({ icon, title, isTitleEmpty, tail, isOpen, hint, onPress }, ref) {
  return <CompactLabel ref={ref} mark={icon()} name={title} isNameEmpty={isTitleEmpty} tail={tail} isOpen={isOpen} hint={hint} onPress={onPress} />;
});

//   title          the words of it, or the field it is typed in
//   onTitlePress   a press on it (it is typed where it stands)
export function LabelHead({ icon, title, isTitleEmpty, onTitlePress, children }) {
  const langNear = useLangNear();
  return (
    <span className="lv-label-head">
      <span className="lv-label-icon">{icon()}</span>
      <span className={`lv-label-head-title${isTitleEmpty ? ' is-empty' : ''}`} data-press-own={onTitlePress ? '' : undefined} onMouseDown={onTitlePress}>{langTextOf(title, langNear)}</span>
      {children}
    </span>
  );
}

export function LabelBox({ icon, title, isTitleEmpty, headTool, bodyRef, isEditing, hint, onPress, onTitlePress, children }) {
  return (
    <span className={`lv-label-box${isEditing ? ' is-editing' : ''}`} title={hint}>
      <LabelHead icon={icon} title={title} isTitleEmpty={isTitleEmpty} onTitlePress={onTitlePress}>{headTool}</LabelHead>
      {/* a press on its body types in it; its title line drags it, as a label is dragged */}
      <span ref={bodyRef} className="lv-label-box-body" data-press-own="" onMouseDown={onPress}>{children}</span>
    </span>
  );
}

// a button of a label's panel or title line: a press is its own
export function LabelButton({ icon, label, isDisabled, disabledWhy, onPress }) {
  return (
    <span
      className={`lv-label-button${isDisabled ? ' is-disabled' : ''}`}
      role="button"
      aria-disabled={isDisabled}
      title={isDisabled ? disabledWhy : label}
      onMouseDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isDisabled) onPress();
      }}
    >
      {icon ? icon() : null}
      <span>{label}</span>
    </span>
  );
}

// a field over an element: where it stands, as wide as it and at least as
// tall, in its face. It follows the element every frame, so what is typed,
// written into the text and drawn again under it, keeps them together
export function FieldOver({ anchorRef, className, onLeave, children }) {
  const [place, placeSet] = React.useState(null);
  const fieldRef = React.useRef(null);
  // a press beside it
  useLeavePress(fieldRef, onLeave);
  React.useLayoutEffect(() => {
    let frame = 0;
    let placeLast = '';
    const follow = () => {
      const el = anchorRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const next = { left: rect.left, top: rect.top, width: rect.width, minHeight: rect.height, font: style.font, padding: style.padding };
        const key = JSON.stringify(next);
        if (key !== placeLast) {
          placeLast = key;
          placeSet(next);
        }
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [anchorRef]);
  return createPortal(
    <div
      ref={fieldRef}
      className={`lv-label-field-over${className ? ` ${className}` : ''}`}
      style={place || { visibility: 'hidden' }}
      // a press in the field is the field's, not the component's under it
      onMouseDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>,
    document.body,
  );
}

// the text of a text panel, typed: what is typed is written into the
// document as it is typed (onText); Enter breaks the line (<br />), Escape
// (when no menu of the field takes it) leaves (onClose). The caret is put at
// the end of the text when it opens
export function TextField({ text, ChildrenEdit, onText, onClose }) {
  const [draft, draftSet] = React.useState(text);
  const onTextRef = React.useRef(onText);
  onTextRef.current = onText;
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  const extensionList = React.useMemo(() => [liveOneLineBreakExtension, Prec.highest(keymap.of([{
    key: 'Escape',
    run: () => {
      onCloseRef.current();
      return true;
    },
  }]))], []);
  if (!ChildrenEdit) return null;
  return (
    <ChildrenEdit
      text={draft}
      className="lv-label-text lv-label-text-editor"
      extensionList={extensionList}
      // under it: above stands its title line, and the bar of the component
      barSide="below"
      onEvent={(eventType, eventData) => {
        if (eventType === 'viewReady') {
          const { view } = eventData;
          // focused once it is on the page (a panel is placed a frame after it is made)
          requestAnimationFrame(() => {
            if (!view.dom.isConnected) return;
            view.focus();
            view.dispatch({ selection: { anchor: view.state.doc.length } });
          });
        } else if (eventType === 'textChange') {
          draftSet(eventData.text);
          onTextRef.current(eventData.text);
        }
      }}
    />
  );
}
