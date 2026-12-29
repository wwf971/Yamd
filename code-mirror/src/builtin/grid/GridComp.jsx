import React from 'react';
import { createPortal } from 'react-dom';
import { Prec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useAssetUrl } from '../../comp/asset-url.js';
import { ARROW_NAME_BY_KEY, caretAtOf } from '../../comp/caret-edge.js';
import { compPropRead } from '../../comp/comp-define.js';
import { useCompBarSlot } from '../../comp/CompFrame.jsx';
import { COMPACT_MARK } from '../../comp/CompactView.js';
import { VIEW_ICON } from '../../comp/compact-view.js';
import { hostFileOf, isOpenOffered } from '../../comp/host-file.js';
import { Icon } from '../../comp/Icon.js';
import { LineField } from '../../comp/LineField.jsx';
import { langTextOf } from '../../comp/LangText.js';
import { lineTextPlainIs, lineTextPressTakenIs } from '../../comp/line-element.js';
import { NumField } from '../../comp/NumField.js';
import { ViewMenu } from '../../comp/ViewMenu.js';
import { TEXT_PLACE_BOX } from '../../core/text-place.js';
import { useHoldZone } from '../../drag/hold.js';
import { filePick } from '../../file-take/file-pick.js';
import { folderOfPicked } from '../../file-take/folder-read.js';
import { PicturePopup } from '../picture/PictureWidget.js';
import { boxToolListGet } from '../../comp/box-tool.js';
import { FORM_FILE, pictureFormListGet } from '../file/file-form.js';
import { pictureHandoverDone, pictureHandoverGet } from '../picture/picture-pending.js';
import { CELL_MODE_EMPTY, CELL_PICK_FOLDER, CELL_PICK_PICTURE, cellModeEntryListGet, cellModeListGet, cellModeOf } from './grid-cell-mode.js';
import { cellThingGet } from './grid-cell-view.js';
import {
  GRID_COL_MAX, GRID_ROW_MAX, cellEmptyIs, cellFreeGet, cellPictureGet, cellPictureWaitGet, cellSet as gridCellSet, colCountMinGet, colCountSet, gridRead, gridWrite, rowCountMinGet, rowCountSet,
} from './grid-model.js';
import { GRID_EDIT_CELLS, GRID_GAP_PX, GRID_RATIO_DEFAULT, GRID_WIDTH_FULL, gridColumnsGet, gridPropDefineList } from './grid-options.js';

// A grid: cells near square in rows and columns, each a picture that fits it
// or a line of Markdown. Design: ./grid.md
//
//   <Grid columns={5} rows={6}><li>![a field](asset:curl)</li><li>words</li></Grid>
//
// A cell is typed where it stands (a field over it); one that is a picture is
// chosen instead: a frame around it, and the keys act on it. Images pasted into
// a cell, dropped on it or chosen for it fill it, then the empty ones after it.
// Its columns and its rows are numbers in its bar.
//
//   data     { props: { columns, rows, width, height, cellWidth, ratio }, children }
//   config   { editMode, isReadOnly, hold, waitList, liveConfig, ChildrenRender, ChildrenEdit }
//   onEvent  ('editOpen', { mode }) ('editEnd') ('childrenChange', { children, props })

const CELL_KEY_EVENT = Object.freeze({ Enter: 'next', Tab: 'next', 'Shift-Tab': 'previous', Escape: 'cancel' });
const PICTURE_KEY_EVENT = Object.freeze({ ...ARROW_NAME_BY_KEY, Tab: 'next', Enter: 'open', Escape: 'cancel', Backspace: 'empty', Delete: 'empty' });

const pressOwn = (run) => (event) => {
  event.preventDefault();
  event.stopPropagation();
  if (event.button === 0) run(event);
};

// an image in a cell: as large as fits it, whole, its proportions kept. while its own image is
// loaded the preview it was given by is shown (picture-pending.js). wait: it is on its way (its place is in the
// cell already), or why it was not taken; no image and none on its way: its name says which it was to be
function GridPicture({ picture, wait, config, onOpen }) {
  const { src, alt } = picture;
  const asset = useAssetUrl(src, src ? config : null);
  const [handover] = React.useState(() => pictureHandoverGet(src));
  const [isLoaded, isLoadedSet] = React.useState(false);
  const isPreview = Boolean(handover) && !isLoaded;
  if (!src) {
    if (!wait) return <span className="lv-picture-frame lv-grid-picture" data-name={alt}><span className="lv-grid-missing" title="It has no image: paste one, or choose one">{alt} (no image)</span></span>;
    return <GridWait wait={wait.isAsFile ? { ...wait, name: alt, previewUrl: '' } : { ...wait, name: alt || wait.name }} onOpen={wait.previewUrl && !wait.isAsFile ? () => onOpen(wait.previewUrl) : undefined} />;
  }
  return (
    // data-src, data-name: a host marks what it knows of the picture by them (picture.md)
    <span className="lv-picture-frame lv-grid-picture" data-src={src} data-name={alt || 'Picture'} title={alt || undefined} onDoubleClick={asset.url ? () => onOpen(asset.url) : undefined}>
      {isPreview ? <img src={handover.previewUrl} alt="" draggable={false} /> : null}
      {asset.url ? (
        <img
          src={asset.url} alt={alt} draggable={false} className={isPreview ? 'lv-picture-own-wait' : undefined}
          onLoad={() => {
            isLoadedSet(true);
            pictureHandoverDone(src);
          }}
        />
      ) : asset.message ? <span className="lv-grid-missing" title={asset.message}>{alt || src} (not found)</span>
        : isPreview ? null : <span className="lv-picture-spinner" />}
    </span>
  );
}

// an image on its way into a cell, or why it was not taken
const GridWait = ({ wait, onOpen }) => (
  <span className="lv-picture-frame lv-grid-picture" title={wait.message || `${wait.name} is being added`} aria-busy={!wait.message} onDoubleClick={onOpen}>
    {wait.previewUrl ? <img src={wait.previewUrl} alt="" draggable={false} className="is-on-way" /> : <span className="lv-grid-wait-name">{wait.name}</span>}
    <span className={wait.message ? 'lv-picture-pending-message' : 'lv-picture-spinner'}>{wait.message || null}</span>
  </span>
);

// a component the grid draws itself in a cell it has to itself (compDefine({ isLiveInBox }): a document typed
// in its panel): the component as it is in the text, in the view it has in a box, and what it changes of itself
// is written into the cell
function GridLive({ thing, config, isEditable, onText }) {
  const { comp, compName, props, inner } = thing;
  const Comp = comp.CompRender;
  return (
    <Comp
      data={{ compName, form: 'jsx', props, children: inner, raw: '' }}
      // isInBox: it has the box of a cell to itself, and what it asks is done to the cell
      config={{ ...config, view: thing.view, viewList: comp.viewList, propDefineList: comp.propDefineList, isReadOnly: !isEditable, isInline: true, isInBox: true, isEditing: false, editMode: '', waitList: undefined, hold: undefined }}
      onEvent={(eventType, eventData) => {
        if (!isEditable) return undefined;
        if (eventType === 'propsChange') onText(thing.textOf({ ...props, ...(eventData?.props || {}) }));
        // what it is written as instead: one line, as a cell is; taken away: the cell is empty
        else if (eventType === 'sourceSet') onText(String(eventData?.text ?? '').replace(/\s*\n\s*/g, ' '));
        else if (eventType === 'remove') onText('');
        else return undefined;
        return { code: 0 };
      }}
    />
  );
}

const CellButton = ({ label, onPress, children }) => (
  <span className="lv-grid-button" role="button" aria-label={label} title={label} onMouseDown={pressOwn(() => {})} onPointerDown={(event) => event.stopPropagation()} onClick={onPress}>{children}</span>
);

export function GridComp({ data, config, onEvent }) {
  const grid = React.useMemo(() => gridRead({ props: data.props, children: data.children }), [data.props, data.children]);
  const { colCount, cellList } = grid;
  const { width, height, ratio, cellWidth } = compPropRead({ propDefineList: gridPropDefineList }, data.props);
  const isEditable = !config.isReadOnly && Boolean(config.ChildrenEdit);
  const isEdit = isEditable && config.editMode === GRID_EDIT_CELLS;
  // the cell typed in or chosen: { index, caretAt?, textTyped? }, or null
  const [cellRaw, cellSet] = React.useState(null);
  const cell = isEdit && cellRaw && cellRaw.index < cellList.length ? cellRaw : null;
  // a cell pressed while the grid is read: it is the one when the edit opens
  const cellPendingRef = React.useRef(null);
  const rootRef = React.useRef(null);
  const slotEl = useCompBarSlot();
  const [popup, popupSet] = React.useState(null);
  // the cell one of whose menus is open: its buttons stay
  const [menuIndex, menuIndexSet] = React.useState(-1);
  // the cell a button of a feature runs on (comp/box-tool.js: it may ask a host, and take a while):
  // { index, name, className }, or null
  const [toolRun, toolRunSet] = React.useState(null);

  // the cell each file on its way goes into: as it will be put there (grid-options.js gridHold)
  const waitByIndex = new Map();
  for (const wait of config.waitList || []) {
    const { index, isReplaced } = wait.place;
    waitByIndex.set(isReplaced ? index : cellFreeGet(grid, index, waitByIndex), wait);
  }
  // pictures on their way that stand in their cells already: anything may be done with them (grid-model.js)
  const pictureWaitByIndex = cellPictureWaitGet(cellList, config.pictureWaitList);
  const countShown = Math.max(cellList.length, Math.ceil((Math.max(-1, ...waitByIndex.keys()) + 1) / colCount) * colCount);

  const isPicture = (index) => Boolean(cellPictureGet(cellList[index]));
  const isChosen = cell !== null && (isPicture(cell.index) || waitByIndex.has(cell.index));
  const cellElGet = (index) => rootRef.current?.querySelector(`:scope > [data-index="${index}"]`);

  const write = (gridNext) => {
    const now = gridWrite(grid);
    const next = gridWrite(gridNext);
    const isPropsChanged = next.props.columns !== now.props.columns || next.props.rows !== now.props.rows;
    if (next.children !== now.children || isPropsChanged) onEvent('childrenChange', isPropsChanged ? next : { children: next.children });
  };

  React.useEffect(() => {
    // read now: the state may be worked out after this effect has ended
    const cellPending = cellPendingRef.current;
    cellSet((now) => (isEdit ? cellPending || now || { index: cellFreeGet(grid, 0) % cellList.length } : null));
    cellPendingRef.current = null;
    // when the edit opens or ends, not at every change of the cells
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  // a chosen cell has the focus: the keys, what is pasted, act on it
  const chosenIndex = isChosen ? cell.index : -1;
  React.useEffect(() => {
    if (chosenIndex < 0) return undefined;
    // once the page has drawn it and the editor has taken its own focus back
    const frame = requestAnimationFrame(() => cellElGet(chosenIndex)?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [chosenIndex]);

  const cellOpen = (next) => {
    if (isEdit) {
      cellSet(next);
      return;
    }
    cellPendingRef.current = next;
    onEvent('editOpen', { mode: GRID_EDIT_CELLS });
  };
  const leave = () => onEvent('editEnd', {});

  // files given to a cell: the first into it (in the place of what a chosen one holds), the
  // others into the empty ones after it
  const filesGive = (index, fileList, option) => {
    const isFilled = !cellEmptyIs(cellList[index]);
    if (!config.hold?.filesPut({ index, isReplaced: isFilled }, isFilled ? fileList.slice(0, 1) : fileList, option)) return false;
    if (isFilled && fileList.length > 1) config.hold.filesPut({ index }, fileList.slice(1), option);
    cellSet({ index });
    return true;
  };

  // on to another cell, or out of the grid past its ends
  const cellGo = (name, x) => {
    const { index } = cell;
    const step = { next: 1, right: 1, previous: -1, left: -1, down: colCount, up: -colCount }[name];
    const next = index + step;
    if (next >= 0 && next < cellList.length) cellSet({ index: next, caretAt: ARROW_NAME_LIST.includes(name) ? caretAtOf(name, x) : undefined });
    else if (name === 'next') leave();
    else onEvent('editEnd', { side: step > 0 ? 'after' : 'before' });
  };
  const fieldKeyHandle = ({ name, text, textOpen, x }) => {
    if (name === 'cancel') {
      // as it was. but what a component worked where it stands wrote of itself (a document typed in its panel)
      // is no typing of the cell to take back: Escape there closed its panel, and a second one leaves the cell
      if (textOpen !== text && !cellThingOf(text)?.comp?.isLiveInBox) write(gridCellSet(grid, cell.index, textOpen));
      leave();
    } else cellGo(name, x);
    return undefined;
  };
  const chosenKeyHandle = (event) => {
    const isMod = event.metaKey || event.ctrlKey;
    const letter = event.key.toLowerCase();
    let run = null;
    if (isMod && !event.altKey && (letter === 'z' || letter === 'y')) run = () => (letter === 'y' || event.shiftKey ? config.hold?.redo() : config.hold?.undo());
    else if (!isMod && !event.altKey) {
      const name = event.key === 'Tab' && event.shiftKey ? 'previous' : PICTURE_KEY_EVENT[event.key];
      if (name === 'cancel') run = leave;
      else if (name === 'empty') run = () => write(gridCellSet(grid, cell.index, ''));
      else if (name === 'open') run = () => cellElGet(cell.index)?.querySelector('.lv-grid-picture')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      else if (name) run = () => cellGo(name);
    }
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  };

  // what is pasted into a cell: files fill it; into a chosen one, text takes its place
  const filesPasted = (transfer) => {
    const fileList = [...(transfer?.files || [])];
    return fileList.length > 0 && !(transfer.getData('text/plain') || '').trim() ? fileList : [];
  };
  const chosenPaste = (event) => {
    const fileList = filesPasted(event.clipboardData);
    const text = (event.clipboardData?.getData('text/plain') || '').replace(/\s*\r?\n\s*/g, ' ').trim();
    event.preventDefault();
    event.stopPropagation();
    if (fileList.length > 0) filesGive(cell.index, fileList, { isPasted: true });
    else if (text) write(gridCellSet(grid, cell.index, text));
  };
  const chosenCopy = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.clipboardData.setData('text/plain', cellList[cell.index]);
    if (event.type === 'cut') write(gridCellSet(grid, cell.index, ''));
  };
  const fieldPasteRef = React.useRef(null);
  fieldPasteRef.current = (transfer) => {
    const fileList = filesPasted(transfer);
    return cell !== null && fileList.length > 0 && filesGive(cell.index, fileList, { isPasted: true });
  };
  // before the field's own: a picture is given to the cell, not written among its words
  const extensionList = React.useMemo(() => [Prec.highest(EditorView.domEventHandlers({
    paste(event) {
      if (!fieldPasteRef.current(event.clipboardData)) return false;
      event.preventDefault();
      return true;
    },
  }))], []);

  // where a thing dragged over it goes: the cell under the pointer. one of its own changes
  // places with what is there; another, to the next empty one after a filled one
  useHoldZone(config, rootRef, ({ x, y, key }) => {
    const boxOf = ({ left, top, width, height }) => ({ type: 'box', left, top, width, height });
    const rectList = [...rootRef.current.querySelectorAll(':scope > [data-index]')].map((el) => el.getBoundingClientRect());
    let index = -1;
    let distance = Infinity;
    rectList.forEach((rect, at) => {
      const away = Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom));
      if (away < distance) {
        distance = away;
        index = at;
      }
    });
    if (index < 0) return null;
    if (key !== null && key !== undefined) return { place: { index }, mark: boxOf(rectList[index]) };
    const free = cellFreeGet(grid, index, waitByIndex);
    const under = rectList[rectList.length - 1];
    return {
      place: { index: free },
      mark: rectList[free] ? boxOf(rectList[free]) : { type: 'line', left: rectList[0].left, top: under.bottom + 3, width: rootRef.current.getBoundingClientRect().width },
    };
  });

  const cellThingOf = (text) => (cellEmptyIs(text) ? null : cellThingGet(text, { compByName: config.liveConfig?.compByName, format: config.format }));
  // a button of a feature pressed on the thing of a cell (comp/box-tool.js): what it answers is written
  // into the cell in the place of the thing. it may take a while: the cell is read again when it asks
  // (typed in meanwhile, the thing is taken as it is then; no longer there, nothing is written)
  const latestRef = React.useRef(null);
  latestRef.current = { grid, write };
  const cellToolRun = async (index, thing, tool, choice) => {
    if (toolRun) return;
    toolRunSet({ index, name: tool.name, className: tool.pendingClassName });
    const answer = await tool.run({
      choice,
      text: cellList[index],
      textNowGet: () => {
        const textNow = latestRef.current.grid.cellList[index] ?? '';
        return cellThingOf(textNow)?.compName === thing.compName ? textNow : null;
      },
    });
    toolRunSet(null);
    if (answer.code !== 0 || typeof answer.data?.text !== 'string') return;
    const now = latestRef.current;
    now.write(gridCellSet(now.grid, index, answer.data.text));
  };
  // THE MODES OF A CELL (grid-cell-mode.js): what an empty cell is offered to hold, and what a cell is now
  const modeList = cellModeListGet(config.liveConfig, { format: config.format, isFilesTaken: Boolean(config.hold?.filesTakenIs()), isFolderTaken: Boolean(config.hold?.folderTakenIs?.()) });
  // a mode chosen for an empty cell: its files chosen, its field opened (with what the mode types), or what it holds written
  const modeStart = (index, mode) => {
    if (mode.pick === CELL_PICK_FOLDER) filePick((fileList) => { if (config.hold.folderPut({ index }, folderOfPicked(fileList))) cellSet({ index }); }, { isFolder: true });
    else if (mode.pick) filePick((fileList) => filesGive(index, fileList), { isMany: true, accept: mode.pick === CELL_PICK_PICTURE ? 'image/*' : '' });
    else if (typeof mode.text === 'string') write(gridCellSet(grid, index, mode.text));
    else cellOpen({ index, textTyped: mode.typeText || '' });
  };
  const cellRender = (index) => {
    const text = cellList[index] ?? '';
    const wait = waitByIndex.get(index);
    const picture = cellPictureGet(text);
    const isEmpty = cellEmptyIs(text);
    const isHere = cell?.index === index;
    // one thing and nothing else: a picture, or a component (a file: its tile fits the cell)
    // a picture on its way may be made a file already: it is written as one once it is there
    const pictureWait = pictureWaitByIndex.get(index);
    const thingRead = cellThingOf(text);
    const thing = pictureWait && thingRead && !pictureWait.message ? {
      ...thingRead,
      viewList: [...thingRead.viewList, ...pictureFormListGet({ src: 'waiting', alt: thingRead.name }, { format: config.format, compByName: config.liveConfig?.compByName })],
      view: pictureWait.isAsFile ? FORM_FILE : thingRead.view,
    } : thingRead;
    const isTile = isTileIs(thing);
    const hostFile = thing?.src ? hostFileOf(config.liveConfig, thing.src) : null;
    const menuOpenSet = (isOpen) => menuIndexSet(isOpen ? index : -1);
    const isMarkdown = !isEmpty && !lineTextPlainIs(text) && config.ChildrenRender;
    const isThing = isEditable && index < cellList.length && !wait;
    const modeNow = cellModeOf({ thing, picture, isEmpty }, modeList);
    // a component worked where it stands (a document in its panel): the grid draws it, and writes what it changes
    const isLive = thing?.comp?.isLiveInBox === true && !wait;
    // what a panel of the cell is pressed in (drawn elsewhere on the page) is no press on the cell
    const isOnCell = (event) => event.currentTarget.contains(event.target);
    return (
      <span
        // a cell has no name of its own: it is its place
        key={index}
        className={`lv-grid-cell${picture || wait ? ' is-picture' : ''}${isTile && !wait ? ' is-tile' : ''}${isEmpty && !wait ? ' is-empty' : ''}${isHere ? (isChosen ? ' is-chosen' : ' is-field') : ''}${menuIndex === index ? ' is-menu-open' : ''}${toolRun?.index === index && toolRun.className ? ` ${toolRun.className}` : ''}`}
        role="gridcell"
        data-index={index}
        data-press-own=""
        data-hold-item=""
        tabIndex={isHere && isChosen ? -1 : undefined}
        onPointerDown={isThing && !isEmpty && !(isHere && !isChosen) ? (event) => { if (isOnCell(event)) config.hold?.itemPress(event, index); } : undefined}
        onMouseDown={isThing ? (event) => {
          if (event.button !== 0 || !isOnCell(event) || (!picture && lineTextPressTakenIs(event))) return;
          event.preventDefault();
          event.stopPropagation();
          if (!isHere) cellOpen({ index });
        } : undefined}
        {...(isHere && isChosen ? { onKeyDown: chosenKeyHandle, onPaste: chosenPaste, onCopy: chosenCopy, onCut: chosenCopy } : {})}
      >
        {wait ? <GridWait wait={wait} />
          : picture ? <GridPicture key={picture.src} picture={picture} wait={pictureWait} config={config} onOpen={(url) => popupSet({ url, alt: picture.alt })} />
            : isEmpty ? (isEditable ? <span className="lv-grid-hint" aria-hidden="true"><Icon name="image" /></span> : null)
              : isLive ? <GridLive thing={thing} config={config} isEditable={isEditable} onText={(textNext) => write(gridCellSet(grid, index, textNext))} />
                : isMarkdown ? <config.ChildrenRender text={text} textPlace={TEXT_PLACE_BOX} className="lv-cell" /> : langTextOf(text, config.langNear)}
        {/* where the document is only read, a picture of a host that keeps it keeps the host's ⋯ (its names, its file: grid-8) */}
        {isThing || (!wait && hostFile?.MenuComp) ? (
          <span className="lv-grid-tools" data-press-own="">
            {/* what the cell is, in a word, and the list of what a cell may hold: an empty one is made one of them
                by choosing it (its files chosen, its field opened); Empty takes out what it holds */}
            {isThing ? (
              <ViewMenu
                data={{ viewList: cellModeEntryListGet(modeList, modeNow), view: modeNow.name }}
                config={{ className: 'lv-grid-mode', title: 'What the cell holds', label: 'What the cell holds', word: modeNow.label }}
                onEvent={(eventType, eventData) => {
                  if (eventType === 'openChange') return menuOpenSet(eventData.isOpen);
                  if (eventType !== 'viewChoose') return undefined;
                  if (eventData.view === CELL_MODE_EMPTY) return write(gridCellSet(grid, index, ''));
                  const mode = modeList.find((one) => one.name === eventData.view);
                  return mode && isEmpty ? modeStart(index, mode) : undefined;
                }}
              />
            ) : null}
            {picture && (picture.src ? isOpenOffered(hostFile, picture.src) : pictureWait?.previewUrl && !pictureWait.isAsFile) ? (
              <CellButton label="Open it large" onPress={(event) => event.currentTarget.closest('.lv-grid-cell').querySelector('.lv-grid-picture').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))}>{COMPACT_MARK.open()}</CellButton>
            ) : null}
            {isThing && (thing?.compName || thing?.link) ? <CellButton label="Type in the cell" onPress={() => cellOpen({ index })}><Icon name="edit" /></CellButton> : null}
            {isThing && thing?.viewList.length > 1 ? (
              <ViewMenu
                data={{ viewList: thing.viewList, view: thing.view }}
                config={{ className: 'lv-grid-button', isMarkAlone: true }}
                onEvent={(eventType, eventData) => {
                  if (eventType === 'openChange') menuOpenSet(eventData.isOpen);
                  else if (eventType !== 'viewChoose') return;
                  else if (pictureWait) onEvent('waitAsFile', { id: pictureWait.id, isAsFile: eventData.view === FORM_FILE });
                  else write(gridCellSet(grid, index, thing.viewList.find((one) => one.name === eventData.view).text));
                }}
              />
            ) : null}
            {isThing ? boxToolListGet(config.liveConfig, thing).map((tool) => {
              // (while one runs, on this cell or another: said on the button, which waits)
              const why = tool.whyDisabled || (toolRun ? (toolRun.index === index && toolRun.name === tool.name ? tool.pendingWords : tool.busyWords) || 'Wait a moment' : '');
              // a choice among a few: its list under the button, the one it is at marked
              if (tool.choiceList && !why) {
                return (
                  <ViewMenu
                    key={tool.name}
                    data={{ viewList: tool.choiceList, view: tool.choice }}
                    config={{
                      className: 'lv-grid-button', isMarkAlone: true, title: tool.label, label: tool.label,
                      mark: <svg className="lv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={tool.icon} /></svg>,
                    }}
                    onEvent={(eventType, eventData) => {
                      if (eventType === 'openChange') menuOpenSet(eventData.isOpen);
                      else if (eventType === 'viewChoose') void cellToolRun(index, thing, tool, eventData.view);
                    }}
                  />
                );
              }
              return (
                <CellButton key={tool.name} label={why || tool.label} onPress={why ? undefined : () => { void cellToolRun(index, thing, tool); }}>
                  <svg className="lv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={why ? { opacity: 0.4 } : undefined}><path d={tool.icon} /></svg>
                </CellButton>
              );
            }) : null}
            {hostFile?.MenuComp ? (
              <hostFile.MenuComp src={thing.src} name={thing.name} isReadOnly={!isEditable} place="bar" onOpenChange={menuOpenSet} onClose={() => {}} />
            ) : null}
            {isThing && !isEmpty ? <CellButton label="Empty the cell" onPress={() => write(gridCellSet(grid, index, ''))}>×</CellButton> : null}
          </span>
        ) : null}
      </span>
    );
  };

  const colMin = colCountMinGet(grid);
  const rowMin = rowCountMinGet(grid);
  return (
    <span
      ref={rootRef}
      className={`lv-grid${isEditable ? ' is-editable' : ''}${isEdit ? ' is-edited' : ''}${height > 0 ? ' is-height-set' : ''}`}
      role="grid"
      style={{
        '--lv-grid-ratio': ratio > 0 ? ratio : GRID_RATIO_DEFAULT,
        gap: `${GRID_GAP_PX}px`,
        gridTemplateColumns: gridColumnsGet({ width, cellWidth }, colCount),
        ...(width === GRID_WIDTH_FULL ? { width: '100%' } : {}),
        // what is written in its cells may need more height than is set
        ...(height > 0 ? { minHeight: `${height}px` } : {}),
      }}
    >
      {Array.from({ length: countShown }, (none, index) => cellRender(index))}
      {isEdit && cell && !isChosen ? (
        <LineField
          key={cell.index}
          data={{ text: cellEmptyIs(cellList[cell.index]) ? '' : cellList[cell.index] }}
          config={{
            anchorGet: () => cellElGet(cell.index),
            ChildrenEdit: config.ChildrenEdit,
            keyEventByKey: CELL_KEY_EVENT,
            edgeKeyByKey: ARROW_NAME_BY_KEY,
            caretAt: cell.caretAt,
            // (a mode chosen that types for the person: what opens the links of the host, for one)
            textTyped: cell.textTyped,
            // a component shown as its icon is its tile in the field too; a link is its words there, typed
            className: `lv-grid-field${isTileIs(cellThingOf(cellList[cell.index])) && !cellThingOf(cellList[cell.index]).link ? ' is-tile' : ''}`,
            textPlace: TEXT_PLACE_BOX,
            placeholder: 'Paste an image, or type (/ for more)',
            isTextSelected: false,
            isWidthKept: true,
            barSide: cell.index < colCount ? 'below' : 'above',
            extensionList,
          }}
          onEvent={(eventType, eventData) => {
            if (eventType === 'key') return fieldKeyHandle(eventData);
            if (eventType === 'leave') return leave();
            write(gridCellSet(grid, cell.index, eventData.text));
            return undefined;
          }}
        />
      ) : null}
      {slotEl ? createPortal((
        <span className="lv-grid-size">
          <span>Columns</span>
          <NumField label="Columns" value={colCount} min={colMin} max={GRID_COL_MAX} minWhy={colMin > 1 ? 'The last column holds something: take it out first' : 'A grid has a column at least'} onChange={(next) => write(colCountSet(grid, next))} />
          <span>Rows</span>
          <NumField label="Rows" value={grid.rowCount} min={rowMin} max={GRID_ROW_MAX} minWhy={rowMin > 1 ? 'The last row holds something: take it out first' : 'A grid has a row at least'} onChange={(next) => write(rowCountSet(grid, next))} />
        </span>
      ), slotEl) : null}
      {popup ? <PicturePopup url={popup.url} alt={popup.alt} onClose={() => popupSet(null)} /> : null}
    </span>
  );
}

// a component shown as its icon, or a link alone: its tile is the cell
const isTileIs = (thing) => Boolean(thing?.compName || thing?.link) && thing.view === VIEW_ICON;

const ARROW_NAME_LIST = Object.values(ARROW_NAME_BY_KEY);
