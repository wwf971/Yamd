import React from 'react';
import { CompPropPanel } from './CompPropPanel.jsx';
import { ViewMenu } from './ViewMenu.js';
import { compactViewIs } from './compact-view.js';

// What stands around a component of a document: nothing where the document
// is only read; where it is edited, its bar, shown while the pointer is over
// it, and all the while one of its own edits is open. The component itself
// is the children. Design: code-mirror/doc/mdx.md#edit-modes
//
//   [label] [Display ▾] [View | Cells | Grid] [Properties] [Source] [Remove] [tools of the open edit]
//
// - the label of a component in a line drags it (drag/drag-session.js), also one whose own face takes
//   every press (the cells of a key-value table)
// - its views (how it is displayed: compDefine({ viewList })) are one button,
//   Display, opening their list (ViewMenu.js): the one this instance is in is
//   marked, a press on another writes it into
//   its source
// - its own edit modes are one switch of states: View (no edit open), then
//   each mode; the one it is in is marked, a press on another opens it
// - Properties: the properties it declares (compDefine({ propDefineList })),
//   set in a panel floating under the bar (CompPropPanel.jsx)
// - the tools of the open edit: what the component puts in the bar's slot
//   (useCompBarSlot), so that its tools float over the page with the bar and
//   take no room
// - Source: the editor's own mode, when the component offers it
// - the switches of the features of the editor (config.toolList: comp/comp-tool.js): each a
//   state of the thing, on or off, pressed to change it
//
//   data     { compName, … } of the component
//   config   { isReadOnly, isInline, isEditOwn, label, editMode, editModeList, view, viewList, propDefineList, toolList }
//   onEvent  the component's own: 'editOpen' { mode }, 'editEnd', 'viewSet' { view },
//            'propsChange' { props }, 'remove', 'toolRun' { name }

const CompBarSlotContext = React.createContext(null);

// the element of the bar a component draws the tools of its open edit into
// (createPortal), or null where there is no bar
export function useCompBarSlot() {
  return React.useContext(CompBarSlotContext);
}

export function CompFrame({ data, config, onEvent, children }) {
  const [slotEl, slotElSet] = React.useState(null);
  const [isPropOpen, isPropOpenSet] = React.useState(false);
  // the list of its views open: the bar stays while it is
  const [isViewMenuOpen, isViewMenuOpenSet] = React.useState(false);
  const barRef = React.useRef(null);
  if (config?.isReadOnly) return children;
  // a press on the bar is the bar's: the text keeps its selection
  const press = (eventType, eventData = {}) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (eventType) onEvent(eventType, eventData);
  };
  const modeList = config?.editModeList || [];
  // (one that edits itself is worked in what it opens, never by its bar: a label of it has its bar for the rest)
  const ownList = config?.isEditOwn ? [] : modeList.filter((mode) => mode.name !== 'source' && mode.isInBar !== false);
  const isSourceOffered = modeList.some((mode) => mode.name === 'source');
  const editMode = config?.editMode || '';
  const segList = ownList.length > 0 ? [{ name: '', label: 'View', description: 'drawn as it is read' }, ...ownList] : [];
  const viewList = config?.viewList || [];
  const propDefineList = config?.propDefineList || [];
  return (
    <CompBarSlotContext.Provider value={slotEl}>
      {children}
      {/* above a component in a line, and above one shown as a label or an icon (it would cover it) */}
      <span ref={barRef} className={`lv-comp-bar${config?.isInline || compactViewIs(config?.view) ? ' is-inline' : ''}${editMode ? ' is-editing' : ''}${isPropOpen || isViewMenuOpen ? ' is-open' : ''}`} contentEditable={false}>
        {config?.isInline ? (
          <span className="lv-comp-bar-label is-handle" data-drag-handle="" title="Drag to move" onMouseDown={press('')}>
            <span className="lv-grip-dots" aria-hidden="true" />
            {config?.label || data?.compName}
          </span>
        ) : <span className="lv-comp-bar-label">{config?.label || data?.compName}</span>}
        {viewList.length > 1 ? (
          <ViewMenu
            data={{ viewList, view: config.view }}
            config={{ className: 'lv-comp-bar-button' }}
            onEvent={(eventType, eventData) => {
              if (eventType === 'openChange') isViewMenuOpenSet(eventData.isOpen);
              else if (eventType === 'viewChoose') onEvent('viewSet', { view: eventData.view });
            }}
          />
        ) : null}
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
        {propDefineList.length > 0 ? (
          <span
            className={`lv-comp-bar-button${isPropOpen ? ' is-selected' : ''}`}
            role="button"
            aria-expanded={isPropOpen}
            title="Its properties"
            onMouseDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              isPropOpenSet((value) => !value);
            }}
          >
            Properties
          </span>
        ) : null}
        {isSourceOffered ? <span className="lv-comp-bar-button" role="button" title="Show the source" onMouseDown={press('editOpen', { mode: 'source' })}>Source</span> : null}
        {(config?.toolList || []).map((tool) => (
          <span
            key={tool.name}
            className={`lv-comp-bar-button lv-comp-bar-tool${tool.isOn ? ' is-selected' : ''}${tool.whyDisabled ? ' is-disabled' : ''}`}
            role="button"
            data-tool={tool.name}
            aria-pressed={tool.isOn}
            aria-disabled={tool.whyDisabled ? true : undefined}
            title={tool.whyDisabled || tool.description || tool.label}
            onMouseDown={tool.whyDisabled ? press('') : press('toolRun', { name: tool.name })}
          >
            {tool.label}
          </span>
        ))}
        <span className="lv-comp-bar-button is-danger" role="button" title="Remove from the document" onMouseDown={press('remove')}>Remove</span>
        <span className="lv-comp-bar-slot" ref={slotElSet} />
      </span>
      {isPropOpen ? (
        <CompPropPanel
          data={data}
          config={{ propDefineList, anchorRef: barRef, label: config?.label || data?.compName }}
          onEvent={(eventType, eventData) => {
            if (eventType === 'close') isPropOpenSet(false);
            else onEvent(eventType, eventData);
          }}
        />
      ) : null}
    </CompBarSlotContext.Provider>
  );
}
