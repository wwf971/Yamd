import React from 'react';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { compPropRead } from '../../comp/comp-define.js';
import { FieldOver, LABEL_ICON, LabelBox, LabelChip, LabelHead, TextField } from './LabelView.jsx';
import { LABEL_VIEW_EXPANDED, TEXT_PANEL_EDIT_TEXT, textPanelPropDefineList, textPanelTextGet } from './label-options.js';

// A text panel: a title, and a short text that is Markdown of one line
// (styles, formulas, links, components written in one line; its line breaks
// <br />). Design: ./label.md
//
//   <TextPanel title="Notes">first **point**<br />a second line</TextPanel>
//
// Its views:
//   label      its title in the line; a press opens its text in a panel
//              floating under it, where it is typed (where the document is
//              only read: shown)
//   expanded   its title on a line of its own, its text under it; a press on
//              it opens a field over the text, where it is typed
//
//   data     { props: { title, view }, children | raw }
//   config   { view, editMode, isReadOnly, ChildrenRender, ChildrenEdit }
//   onEvent  ('editOpen', { mode: 'text' }) ('editEnd')
//            ('childrenChange', { children }) ('rawChange', { raw }) as it is typed

export function TextPanel({ data, config, onEvent }) {
  const { title } = compPropRead({ propDefineList: textPanelPropDefineList }, data.props);
  const text = textPanelTextGet(data);
  const isEditable = !config.isReadOnly && Boolean(config.ChildrenEdit);
  const isEditing = isEditable && config.editMode === TEXT_PANEL_EDIT_TEXT;
  const isExpanded = config.view === LABEL_VIEW_EXPANDED;
  // where the document is only read, the panel a reader opened
  const [isOpen, isOpenSet] = React.useState(false);
  const anchorRef = React.useRef(null);
  const dataRef = React.useRef(data);
  dataRef.current = data;
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;

  const write = React.useCallback((textNext) => {
    const dataNow = dataRef.current;
    if (textNext === textPanelTextGet(dataNow)) return;
    if (dataNow.form === 'comment') onEventRef.current('rawChange', { raw: textNext });
    else onEventRef.current('childrenChange', { children: textNext });
  }, []);
  const close = React.useCallback(() => onEventRef.current('editEnd', {}), []);
  const press = (event) => {
    if (event.button !== 0 || isEditing) return;
    event.preventDefault();
    event.stopPropagation();
    if (isEditable) onEvent('editOpen', { mode: TEXT_PANEL_EDIT_TEXT });
    else isOpenSet((value) => !value);
  };

  const titleShown = title || 'Untitled';
  const { ChildrenRender } = config;
  const body = text
    ? (ChildrenRender ? <ChildrenRender text={text} className="lv-label-text" /> : <span className="lv-label-text">{text}</span>)
    : <span className="lv-label-empty">No text yet</span>;
  const field = <TextField text={text} ChildrenEdit={config.ChildrenEdit} onText={write} onClose={close} />;
  const hint = isEditing ? undefined : isEditable ? 'Press to type its text' : undefined;

  if (isExpanded) {
    return (
      <LabelBox icon={LABEL_ICON.panel} title={titleShown} isTitleEmpty={!title} bodyRef={anchorRef} isEditing={isEditing} hint={hint} onPress={press}>
        {body}
        {isEditing ? <FieldOver anchorRef={anchorRef} className="lv-label-field" onLeave={close}>{field}</FieldOver> : null}
      </LabelBox>
    );
  }
  const isShown = isEditing || isOpen;
  return (
    <>
      <LabelChip
        ref={anchorRef}
        icon={LABEL_ICON.panel}
        title={titleShown}
        isTitleEmpty={!title}
        isOpen={isShown}
        hint={isEditable ? 'Press to open and type its text' : 'Press to open'}
        onPress={press}
      />
      {isShown ? (
        <FloatPanel
          config={{ anchorRef, className: 'lv-label-panel', widthMin: 280, isToTextEnd: true, label: titleShown }}
          onEvent={() => (isEditing ? close() : isOpenSet(false))}
        >
          <LabelHead icon={LABEL_ICON.panel} title={titleShown} isTitleEmpty={!title} />
          <div className={`lv-label-panel-body${isEditing ? ' is-editing' : ''}`}>{isEditing ? field : body}</div>
        </FloatPanel>
      ) : null}
    </>
  );
}
