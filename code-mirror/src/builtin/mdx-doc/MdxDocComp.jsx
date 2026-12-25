import React from 'react';
import { EditorSelection, Prec } from '@codemirror/state';
import { keymap, placeholder } from '@codemirror/view';
import { compPropRead } from '../../comp/comp-define.js';
import { VIEW_ICON, VIEW_LABEL, compactViewIs } from '../../comp/compact-view.js';
import { CompactIcon, CompactLabel, CompactPanel } from '../../comp/CompactView.js';
import { langTextOf } from '../../comp/LangText.js';
import { NameInPlace } from '../../comp/TextInPlace.js';
import { MDX_DOC_EDIT_TEXT, mdxBlockTextRead, mdxDocPropDefineList } from './mdx-doc-options.js';

// A document of its own inside the document. Design: ./mdx-doc.md
//
// It is an editor of the same config: everything of a document holds in it
// (headings, lists, components, the slash menu, files, dragging), typed where
// it stands, with no edit to open. What is typed is written into the block as
// it is typed. Escape, and Up and Down past its ends, go back to the text
// around it.
//
//   data     { raw, props: { title, format, view } }
//   config   { view, editMode, isReadOnly, ChildrenRender, ChildrenEdit }
//   onEvent  ('rawChange', { raw }) ('editEnd', { side } | { isFocusKept })
//            ('propsChange', { props })

const MARK = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3h8l4 4v14H6Z" /><path d="M14 3v4h4" /><path d="M9 12h6" /><path d="M9 16h4" />
  </svg>
);

export function MdxDocComp({ data, config, onEvent }) {
  const { title, format } = compPropRead({ propDefineList: mdxDocPropDefineList }, data.props);
  const isEditable = !config.isReadOnly && Boolean(config.ChildrenEdit);
  const [isOpen, isOpenSet] = React.useState(false);
  const anchorRef = React.useRef(null);
  const viewRef = React.useRef(null);
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;

  const isCompact = compactViewIs(config.view);
  // its panel closed by a key of its editor: read where the keys are made, once
  const panelCloseRef = React.useRef(() => {});
  panelCloseRef.current = () => { if (isCompact) isOpenSet(false); };
  // a new one shown as a label or an icon: the caret goes into its panel once the editor there is made
  const focusWantedRef = React.useRef(false);

  // a new one: the caret into it, and the edit that asked for that is over
  const isAsked = isEditable && config.editMode === MDX_DOC_EDIT_TEXT;
  React.useEffect(() => {
    if (!isAsked) return undefined;
    if (isCompact) {
      focusWantedRef.current = true;
      isOpenSet(true);
    }
    // once the editor around it has taken its own focus back
    const frame = requestAnimationFrame(() => {
      viewRef.current?.focus();
      onEventRef.current('editEnd', { isFocusKept: true });
    });
    return () => cancelAnimationFrame(frame);
    // when it is asked, not when its view changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAsked]);

  // the keys that leave it: Escape that no menu or field of it takes, Down on
  // its last row, Up on its first, as they leave any line of a text
  const extensionList = React.useMemo(() => {
    const leave = (side) => {
      onEventRef.current('editEnd', { side });
      return true;
    };
    const rowEdgeIs = (view, isLast) => {
      const range = view.state.selection.main;
      const caret = range.empty ? view.coordsAtPos(range.head) : null;
      const edge = view.coordsAtPos(isLast ? view.state.doc.length : 0);
      return Boolean(caret && edge) && (isLast ? caret.bottom >= edge.bottom - 4 : caret.top <= edge.top + 4);
    };
    return [
      placeholder('Write here…'),
      Prec.high(keymap.of([
        { key: 'ArrowDown', run: (view) => rowEdgeIs(view, true) && leave('after') },
        { key: 'ArrowUp', run: (view) => rowEdgeIs(view, false) && leave('before') },
      ])),
      // in the panel of a label or an icon, Escape closes the panel too
      keymap.of([{ key: 'Escape', run: () => { panelCloseRef.current(); return leave('after'); } }]),
    ];
  }, []);

  const body = isEditable ? (
    <config.ChildrenEdit
      text={data.raw}
      format={format}
      className="lv-mdx-doc-editor"
      extensionList={extensionList}
      onEvent={(eventType, eventData) => {
        if (eventType === 'viewReady') {
          viewRef.current = eventData.view;
          if (focusWantedRef.current) {
            focusWantedRef.current = false;
            requestAnimationFrame(() => eventData.view.focus());
          }
        } else if (eventType === 'textChange') onEventRef.current('rawChange', { raw: eventData.text });
      }}
    />
  ) : <config.ChildrenRender text={data.raw} format={format} className="lv-mdx-doc-editor" />;

  const titleSet = isEditable ? (text) => onEvent('propsChange', { props: { title: text } }) : undefined;

  // a press on its title row beside the title: the caret to the start of its
  // text. left to the browser, the selection goes into the words of the title,
  // where no caret is drawn and nothing typed arrives
  const onHeadPress = isEditable ? (event) => {
    const view = viewRef.current;
    if (event.button !== 0 || !view || event.target.closest('input, button')) return;
    event.preventDefault();
    event.stopPropagation();
    view.focus();
    view.dispatch({ selection: EditorSelection.cursor(0), userEvent: 'select.pointer' });
  } : undefined;

  // its label or its icon: the document in a panel under it
  if (isCompact) {
    const name = title || 'MDX block';
    const compact = { ref: anchorRef, mark: <MARK />, name, isNameEmpty: !title, isOpen, hint: `${name}: press to open it`, onPress: () => isOpenSet((value) => !value) };
    const lineCount = data.raw.split('\n').filter((line) => line.trim() !== '').length;
    return (
      <>
        {config.view === VIEW_ICON ? <CompactIcon {...compact} sub={lineCount === 0 ? 'empty' : `${lineCount} ${lineCount === 1 ? 'line' : 'lines'}`} /> : <CompactLabel {...compact} />}
        {isOpen ? (
          <CompactPanel anchorRef={anchorRef} mark={<MARK />} name={name} isNameEmpty={!title} widthMin={420} onClose={() => isOpenSet(false)} onNameSet={titleSet}>
            <div className="lv-mdx-doc is-in-panel">{body}</div>
          </CompactPanel>
        ) : null}
      </>
    );
  }
  return (
    <div className="lv-mdx-doc">
      {title ? (
        <div className="lv-mdx-doc-head" onMouseDown={onHeadPress}>
          <div className="lv-mdx-doc-title">
            {titleSet ? <NameInPlace name={title} label="Its title: press to change it" onNameSet={titleSet} /> : langTextOf(title, config.langNear)}
          </div>
        </div>
      ) : null}
      <span className="lv-mdx-doc-format" aria-hidden="true">{format}</span>
      <div className="lv-mdx-doc-body">{body}</div>
    </div>
  );
}

// The same block written in one line, as a tag whose prop "text" holds its document
// (mdx-doc-options.js mdxBlockOptions; ./mdx-doc.md#written-in-one-line): drawn as the fenced block is when it is
// shown as a label or an icon, and what is typed in its panel is written into that prop.
//
//   data     { props: { title, format, text, view } }
//   onEvent  ('propsChange', { props: { text } | { title } }) and what the block above tells
export function MdxBlockComp({ data, config, onEvent }) {
  const { text, ...props } = data.props || {};
  return (
    <MdxDocComp
      data={{ ...data, raw: mdxBlockTextRead(data.props), props }}
      config={{ ...config, view: compactViewIs(config.view) ? config.view : VIEW_LABEL }}
      onEvent={(eventType, eventData) => (eventType === 'rawChange' ? onEvent('propsChange', { props: { text: String(eventData.raw ?? '') } }) : onEvent(eventType, eventData))}
    />
  );
}
