import React from 'react';

// What stands around a component of a document: nothing where the document
// is only read; where it is edited, its bar, shown while the pointer is over
// it, and all the while one of its own edits is open. The component itself
// is the children. Design: code-mirror/doc/mdx.md#edit-modes
//
//   [label] [View | Cells | Grid] [Source] [Remove] [tools of the open edit]
//
// - its own edit modes are one switch of states: View (no edit open), then
//   each mode; the one it is in is marked, a press on another opens it
// - the tools of the open edit: what the component puts in the bar's slot
//   (useCompBarSlot), so that its tools float over the page with the bar and
//   take no room
// - Source: the editor's own mode, when the component offers it
//
//   data     { compName, … } of the component
//   config   { isReadOnly, isInline, label, editMode, editModeList }
//   onEvent  the component's own: 'editOpen' { mode }, 'editEnd', 'remove'

const CompBarSlotContext = React.createContext(null);

// the element of the bar a component draws the tools of its open edit into
// (createPortal), or null where there is no bar
export function useCompBarSlot() {
  return React.useContext(CompBarSlotContext);
}

export function CompFrame({ data, config, onEvent, children }) {
  const [slotEl, slotElSet] = React.useState(null);
  if (config?.isReadOnly) return children;
  // a press on the bar is the bar's: the text keeps its selection
  const press = (eventType, eventData = {}) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (eventType) onEvent(eventType, eventData);
  };
  const modeList = config?.editModeList || [];
  const ownList = modeList.filter((mode) => mode.name !== 'source');
  const isSourceOffered = modeList.some((mode) => mode.name === 'source');
  const editMode = config?.editMode || '';
  const segList = ownList.length > 0 ? [{ name: '', label: 'View', description: 'drawn as it is read' }, ...ownList] : [];
  return (
    <CompBarSlotContext.Provider value={slotEl}>
      {children}
      <span className={`lv-comp-bar${config?.isInline ? ' is-inline' : ''}${editMode ? ' is-editing' : ''}`} contentEditable={false}>
        <span className="lv-comp-bar-label">{config?.label || data?.compName}</span>
        {segList.length > 0 ? (
          <span className="lv-comp-bar-seg" role="radiogroup" aria-label="Edit mode">
            {segList.map((mode) => (
              <span
                key={mode.name || 'view'}
                className={`lv-comp-bar-seg-item${mode.name === editMode ? ' is-selected' : ''}`}
                role="radio"
                aria-checked={mode.name === editMode}
                title={mode.description || mode.label}
                onMouseDown={mode.name === editMode ? press('') : mode.name ? press('editOpen', { mode: mode.name }) : press('editEnd')}
              >
                {mode.label}
              </span>
            ))}
          </span>
        ) : null}
        {isSourceOffered ? <span className="lv-comp-bar-button" role="button" title="Show the source" onMouseDown={press('editOpen', { mode: 'source' })}>Source</span> : null}
        <span className="lv-comp-bar-button is-danger" role="button" title="Remove from the document" onMouseDown={press('remove')}>Remove</span>
        <span className="lv-comp-bar-slot" ref={slotElSet} />
      </span>
    </CompBarSlotContext.Provider>
  );
}
