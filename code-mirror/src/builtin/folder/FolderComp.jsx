import React from 'react';
import { flushSync } from 'react-dom';
import { assetUrlResolve, useAssetUrl } from '../../comp/asset-url.js';
import { compPropRead } from '../../comp/comp-define.js';
import { VIEW_LABEL, fileNameOf } from '../../comp/compact-view.js';
import { CompactLabel } from '../../comp/CompactView.js';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { Icon } from '../../comp/Icon.js';
import { IconPicker } from '../../comp/IconPicker.jsx';
import { ARROW_NAME_BY_KEY, caretAtOf, inputCaretEdgeIs, inputCaretPlaceGet, inputCaretXGet } from '../../comp/caret-edge.js';
import { LineField } from '../../comp/LineField.jsx';
import { langTextOf } from '../../comp/LangText.js';
import { lineTextPlainIs, lineTextPressTakenIs } from '../../comp/line-element.js';
import { useHoldZone } from '../../drag/hold.js';
import { ContextMenu } from '../../menu/ContextMenu.jsx';
import { PicturePopup } from '../picture/PictureWidget.js';
import { pictureSourceRead } from '../picture/picture-alt.js';
import { iconShownGet, itemIconKindGet, itemLabelIs } from './folder-icon.js';
import {
  dropPlaceGet, emptyTake, folderFoldKeyByPath, folderNameOfText, folderNew, folderTopRead, folderTopWrite, iconAtGet, iconCrumbListGet, iconDropPlaceGet, iconRootGet,
  iconRowListGet, itemCountGet, itemNew,
  nodeAt, childListAt, nodeLevelMove, nodeOfPiece, nodePut, nodeSet, nodeTake, nodeToFolder, pathAfterTake, pathIndex, pathInsideIs, pathOf, pathParent, rowListGet,
} from './folder-model.js';
import { FOLDER_EDIT_ITEMS, FOLDER_NAME_NEW, FOLDER_VIEW_ICONS, folderPropDefineList, nodeFolderIs } from './folder-options.js';

// A folder: things gathered as a tree. Each is one line of Markdown (a link,
// a file, a picture, words) or a folder again. Design: ./folder.md
//
//   <Folder title="Papers"><li>a line</li><Folder title="Old"><li>…</li></Folder></Folder>
//   <Folder><Folder title="A">…</Folder><Folder title="B">…</Folder></Folder>   several, side by side
//
// Views: the tree; its things as icons, one folder at a time (below); a label
// in the line, which opens the tree in a panel.
// The tree is drawn as a file manager draws one: rows of one height, an arrow
// for a folder, an icon, the name. A press on a folder folds it, on a thing
// types it, on what a thing shows (a label, a link) opens that, on the icon of
// a thing lets another be chosen; a right click (or the button at the end of
// the row) lists what can be done with it. Pressed and moved, a row is dragged: in the
// folder, into another one, into the text (drag/). What is folded is how it
// is looked at, kept by the page and not written.
//
// As icons, the things of one folder stand side by side, each an icon with its
// name under it (a picture: the picture itself, small). A press on a folder
// opens it in its place; the way down to the folder shown stands over the
// icons, and a press on a folder of it goes back there. A press on a thing
// types it; on a thing that is one label or one picture, opens that. The
// folder shown is how it is looked at, as what is folded is.
//
//   data     { props: { title, icon, fold, view }, children }
//   config   { view, editMode, isReadOnly, hold, waitList, ChildrenRender, ChildrenEdit }
//   onEvent  ('editOpen', { mode }) ('editEnd') ('childrenChange', { children, props? })

const ARROW_LIST = Object.values(ARROW_NAME_BY_KEY);
const ITEM_KEY_EVENT = Object.freeze({ Enter: 'enter', Tab: 'in', 'Shift-Tab': 'out', Backspace: 'backspace', Escape: 'cancel' });
// a folder under a pointer that drags opens after this
const SPRING_OPEN_MS = 650;

const pressOwn = (run) => (event) => {
  event.preventDefault();
  event.stopPropagation();
  if (event.button === 0) run(event);
};

// a button of a row: shown while the pointer is over the row
function RowButton({ icon, label, onPress }) {
  return (
    <span className="lv-folder-button" role="button" aria-label={label} title={label} data-press-own="" onPointerDown={(event) => event.stopPropagation()} onMouseDown={pressOwn(onPress)}>
      <Icon name={icon} />
    </span>
  );
}

// the name of a folder, typed where it stands: Enter or leaving it gives the
// name, Escape keeps the one it had; an arrow key that can go no further in it
// gives it and goes on to the row it points to
function NameField({ name, caretAt, onDone }) {
  const [draft, draftSet] = React.useState(name);
  const isDoneRef = React.useRef(false);
  const done = (text, reason, x) => {
    if (isDoneRef.current) return;
    isDoneRef.current = true;
    onDone(text.trim() || name, reason, x);
  };
  return (
    <input
      className="lv-folder-name-field"
      value={draft}
      aria-label="The name of the folder"
      spellCheck={false}
      ref={(el) => {
        if (!el || el.dataset.isReady) return;
        el.dataset.isReady = 'true';
        // once the page has drawn it and the editor has taken its own focus back
        requestAnimationFrame(() => {
          el.focus({ preventScroll: true });
          if (!caretAt) el.select();
          else {
            const place = inputCaretPlaceGet(el, caretAt);
            el.setSelectionRange(place, place);
          }
        });
      }}
      onChange={(event) => draftSet(event.target.value)}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          done(draft, 'enter');
        } else if (event.key === 'Escape') {
          event.preventDefault();
          done(name, 'cancel');
        } else if (ARROW_NAME_BY_KEY[event.key] && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
          if (!inputCaretEdgeIs(event.currentTarget, event.key)) return;
          event.preventDefault();
          done(draft, ARROW_NAME_BY_KEY[event.key], inputCaretXGet(event.currentTarget));
        }
      }}
      onBlur={() => done(draft, 'leave')}
    />
  );
}

// a thing that is one picture and nothing else, with an image: { src, alt }, or null
const itemPictureGet = (text) => {
  const picture = pictureSourceRead(text);
  return picture?.src ? picture : null;
};
const pictureNameOf = (picture) => picture.alt || fileNameOf(picture.src) || 'Picture';

// the picture of such a thing, small, in the place of its icon
function TilePicture({ picture, config }) {
  const asset = useAssetUrl(picture.src, config);
  // in a frame as every picture is, with data-src and data-name: a host marks what it knows of the
  // picture by them (picture.md)
  return asset.url
    ? <span className="lv-picture-frame lv-folder-tile-frame" data-src={picture.src} data-name={pictureNameOf(picture)}><img className="lv-folder-tile-picture" src={asset.url} alt="" draggable={false} /></span>
    : <Icon name="image" />;
}

export function FolderComp({ data, config, onEvent }) {
  const { fold } = compPropRead({ propDefineList: folderPropDefineList }, data.props);
  // what stands at its top: the one folder it is, or several side by side (folder-model.js)
  const topList = React.useMemo(() => folderTopRead({ props: data.props, children: data.children }), [data.children, data.props]);
  const isEditable = !config.isReadOnly && Boolean(config.ChildrenEdit);
  const isEdit = isEditable && config.editMode === FOLDER_EDIT_ITEMS;
  const isLabel = config.view === VIEW_LABEL;
  const isIcons = config.view === FOLDER_VIEW_ICONS;
  // folded folders: by a name that stays while things move ('': the top, where several stand side by side)
  const foldKeyByPath = React.useMemo(() => ({ '': '', ...folderFoldKeyByPath(topList) }), [topList]);
  const [isFoldedByKey, isFoldedByKeySet] = React.useState(() => (
    fold && !isLabel ? Object.fromEntries(Object.entries(foldKeyByPath).filter(([path]) => !path.includes('/')).map(([, key]) => [key, true])) : {}
  ));
  const isFolded = (path) => isFoldedByKey[foldKeyByPath[path]] === true;
  const foldSet = (path, isNext) => {
    if (foldKeyByPath[path] !== undefined) isFoldedByKeySet((now) => ({ ...now, [foldKeyByPath[path]]: isNext }));
  };
  // what is typed: { path, isName, caretAt? }, or null
  const [editRaw, editSet] = React.useState(null);
  // as icons: the folder shown, by the name it is folded by (null: where the view starts)
  const [atKey, atKeySet] = React.useState(null);
  const iconRoot = iconRootGet(topList);
  const atKept = iconAtGet(topList, atKey === null ? iconRoot : Object.keys(foldKeyByPath).find((path) => foldKeyByPath[path] === atKey));
  // what is typed is shown: the folder it stands in (a thing moved out of the folder shown, one added to a folder of it)
  const atEdit = isIcons && editRaw && nodeAt(topList, editRaw.path) && !(editRaw.isName && editRaw.path === atKept) ? pathParent(editRaw.path) : null;
  const at = atEdit === null ? atKept : iconAtGet(topList, atEdit);
  React.useEffect(() => {
    if (isIcons && at !== atKept) atKeySet(foldKeyByPath[at] ?? null);
  });
  // a picture opened large: { url, alt }
  const [popup, popupSet] = React.useState(null);
  const editPendingRef = React.useRef(null);
  // the panel of the label
  const [isPanelOpen, isPanelOpenSet] = React.useState(false);
  const rootRef = React.useRef(null);
  const labelRef = React.useRef(null);
  const springRef = React.useRef({ path: null, timeMs: 0 });
  // the menu of a row: { path, x, y, isNoteShown }; the row whose icon is being chosen: its path
  const [menu, menuSet] = React.useState(null);
  const [iconPath, iconPathSet] = React.useState(null);
  // the row (the tile) of a path: its own, not one of a folder drawn in one of its things
  const rowElGet = (path) => [...(rootRef.current?.querySelectorAll('.lv-folder-row, .lv-folder-tile') || [])].find((el) => el.dataset.path === path && el.closest('.lv-folder') === rootRef.current);

  const write = (topListNext) => {
    const change = folderTopWrite(data, topListNext);
    if (change.props || change.children !== folderTopWrite(data, topList).children) onEvent('childrenChange', change);
  };
  // what is drawn of it: the rows of the tree, or the things of the folder shown as icons
  const rowList = isIcons ? iconRowListGet(topList, at) : rowListGet(topList, isFolded);
  const isEditThere = (one) => rowList.some((row) => row.path === one.path && nodeFolderIs(row.node) === one.isName) || (isIcons && one.isName && one.path === at && at !== '');
  const edit = editRaw && isEditThere(editRaw) ? editRaw : null;
  // things stand beside the folders of the top only where some do already
  const isTopFolders = topList.length > 0 && topList.every(nodeFolderIs);

  const wasEditRef = React.useRef(false);
  React.useEffect(() => {
    // read now: the state may be worked out after this effect has ended
    const editPending = editPendingRef.current;
    if (isEdit) {
      // opened by the slash menu or the bar: the name of a new one, else a first thing to type
      const isNew = topList.length === 1 && isTopFolders && topList[0].childList.length === 0;
      editSet((now) => editPending || now || (isNew ? { path: '0', isName: true } : null));
      if (isLabel) isPanelOpenSet(true);
    } else {
      editSet(null);
      // a thing left with nothing in it goes with the edit
      if (wasEditRef.current && isEditable) write(emptyTake(topList));
    }
    wasEditRef.current = isEdit;
    editPendingRef.current = null;
    // when the edit opens or ends, not at every change of the tree
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  const editOpen = (next) => {
    if (isEdit) {
      editSet(next);
      return;
    }
    editPendingRef.current = next;
    onEvent('editOpen', { mode: FOLDER_EDIT_ITEMS });
  };
  const leave = () => onEvent('editEnd', {});
  // a node put at a place and typed at once
  const nodeAdd = (place, node, list = topList) => {
    foldSet(place.path, false);
    const put = nodePut(list, place, node);
    write(put.childList);
    editOpen({ path: put.path, isName: nodeFolderIs(node) });
  };
  const folderEndPlace = (path) => ({ path, index: childListAt(topList, path)?.length ?? 0 });

  // an arrow key that goes on: the row over it, the row under it, past the last
  // (the first) out of the folder
  const rowGo = (path, name, x) => {
    const isOn = name === 'down' || name === 'right';
    const row = rowList[rowList.findIndex((one) => one.path === path) + (isOn ? 1 : -1)];
    if (row) editSet({ path: row.path, isName: nodeFolderIs(row.node), caretAt: caretAtOf(name, x) });
    else onEvent('editEnd', { side: isOn ? 'after' : 'before' });
  };

  // a key of the field of a thing
  const itemKeyHandle = ({ name, text, textOpen, view, x }) => {
    const { path } = edit;
    if (name === 'enter') {
      // an empty one: nothing more to add
      if (text.trim() === '') leave();
      else nodeAdd({ path: pathParent(path), index: pathIndex(path) + 1 }, itemNew());
    } else if (name === 'in' || name === 'out') {
      // out of a folder of the top: beside it stand folders only
      if (name === 'out' && isTopFolders && !pathParent(path).includes('/')) return undefined;
      const moved = nodeLevelMove(topList, path, name === 'in');
      if (!moved) return undefined;
      if (name === 'in') foldSet(pathOf(pathParent(path), pathIndex(path) - 1), false);
      write(moved.childList);
      editSet({ path: moved.path, isName: false });
    } else if (ARROW_LIST.includes(name)) {
      rowGo(path, name, x);
    } else if (name === 'cancel') {
      if (textOpen !== text) write(nodeSet(topList, path, { text: textOpen }));
      leave();
    } else if (name === 'backspace') {
      // at the start of an empty one: it goes, the one above is typed
      if (text !== '' || view.state.selection.main.head !== 0) return false;
      const above = rowList[rowList.findIndex((row) => row.path === path) - 1];
      write(nodeTake(topList, path).childList);
      if (above && !nodeFolderIs(above.node)) editSet({ path: above.path, isName: false });
      else leave();
    }
    return undefined;
  };
  const nameDone = (path) => (name, reason, x) => {
    const node = nodeAt(topList, path);
    if (node && node.name !== name) {
      const keyOld = foldKeyByPath[path];
      const keyNew = `${keyOld.slice(0, keyOld.lastIndexOf('/'))}/${name}`;
      isFoldedByKeySet((now) => ({ ...now, [keyNew]: isFolded(path) }));
      // the folder shown is this one, or one in it: called by its new name
      atKeySet((now) => (now !== null && (now === keyOld || now.startsWith(`${keyOld}/`)) ? `${keyNew}${now.slice(keyOld.length)}` : now));
      write(nodeSet(topList, path, { name }));
    }
    // Enter on the name of a folder that holds nothing goes on to its first thing
    if (reason === 'enter' && node?.childList.length === 0) nodeAdd({ path, index: 0 }, itemNew(), nodeSet(topList, path, { name }));
    else if (ARROW_LIST.includes(reason)) rowGo(path, reason, x);
    else if (reason !== 'leave') leave();
    else editSet((now) => (now && now.path === path && now.isName ? null : now));
  };
  // While something is typed, a press anywhere but in its field ends that, and
  // does nothing else: no other thing is typed by it. Only a folder folds too,
  // and the buttons of a row do what they say (below). A press outside of the
  // folder ends the edit of any component (comp/comp-edit.js)
  const isPressLeavingRef = React.useRef(false);
  const pressBegin = (event) => {
    // what it draws over the page (its field, a menu) is in another place of the page
    if (!rootRef.current.contains(event.target)) return;
    const { target } = event;
    isPressLeavingRef.current = isEdit && !target.closest('.lv-folder-name-field');
    if (!isPressLeavingRef.current || event.button !== 0 || target.closest('[data-press-own]')) return;
    // (a folder pressed leaves the edit itself, then folds, or is opened in its place)
    const row = target.closest('.lv-folder-row.is-folder, .lv-folder-tile.is-folder');
    if (row && !(edit?.isName && edit.path === row.dataset.path)) return;
    if (target.closest('.lv-folder-crumb') && !target.closest('.lv-folder-crumb.is-here')) return;
    leave();
  };
  // the edit ended before something else is done with a row: where the row is
  // then (a new thing with nothing in it goes with the edit)
  const leaveFor = (path) => {
    if (!isEdit) return path;
    const node = edit && !edit.isName ? nodeAt(topList, edit.path) : null;
    flushSync(leave);
    return node && node.text.trim() === '' && edit.path !== path ? pathAfterTake(path, edit.path) : path;
  };

  // ---- where a thing dragged over it goes ----

  const pieceFolderIs = (piece, key) => nodeFolderIs(key === null || key === undefined ? nodeOfPiece(piece) : nodeAt(topList, key));
  useHoldZone(config, rootRef, ({ x, y, piece, key }) => {
    const root = rootRef.current;
    const rootRect = root.getBoundingClientRect();
    const boxOf = (rect) => ({ type: 'box', left: rect.left, top: rect.top, width: rect.width, height: rect.height });
    if (isIcons) {
      const own = (selector) => [...root.querySelectorAll(selector)].filter((el) => el.closest('.lv-folder') === root);
      const isTopTaken = !isTopFolders || pieceFolderIs(piece, key);
      // on a folder of the way down: into it, at its end
      const crumb = own('.lv-folder-crumb').map((el) => ({ el, rect: el.getBoundingClientRect() })).find(({ rect }) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);
      if (crumb) {
        const path = crumb.el.dataset.crumb;
        if (path === '' && !isTopTaken) return { why: 'Beside these folders stand folders only: drop it on one of them.' };
        return { place: folderEndPlace(path), mark: boxOf(crumb.rect) };
      }
      const tileList = own('.lv-folder-tile[data-path]').map((el) => {
        const rect = el.getBoundingClientRect();
        return { path: el.dataset.path, node: nodeAt(topList, el.dataset.path), left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      }).filter((tile) => tile.node);
      if (at === '' && !isTopTaken && tileList.length === 0) return { why: 'Beside these folders stand folders only.' };
      const found = iconDropPlaceGet({ tileList, x, y, at, isTopTaken });
      const tile = tileList.find((one) => one.path === found.path);
      if (found.at === 'into') return { place: found.place, mark: boxOf(tile ? { left: tile.left, top: tile.top, width: tile.right - tile.left, height: tile.bottom - tile.top } : rootRect) };
      return { place: found.place, mark: { type: 'caret', left: (found.at === 'before' ? tile.left - 2 : tile.right + 1), top: tile.top + 4, height: Math.max(14, tile.bottom - tile.top - 8) }, piece };
    }
    const elByPath = new Map();
    for (const el of root.querySelectorAll('.lv-folder-row')) if (el.closest('.lv-folder') === root) elByPath.set(el.dataset.path, el);
    const rectOf = (path) => elByPath.get(path)?.getBoundingClientRect();
    const boxList = rowList.map((row) => ({ ...row, rect: rectOf(row.path) })).filter((row) => row.rect).map((row) => ({ ...row, top: row.rect.top, bottom: row.rect.bottom }));
    if (boxList.length === 0) return { place: folderEndPlace(''), mark: boxOf(rootRect) };
    const step = parseFloat(getComputedStyle(root).getPropertyValue('--lv-folder-step-px')) || 16;
    const leftGet = (level) => rootRect.left + 9 + level * step;
    const found = dropPlaceGet({ rowList: boxList, x, y, leftGet, isFolded, isTopTaken: !isTopFolders || pieceFolderIs(piece, key) });
    if (found.at === 'into') {
      // a folded folder under a pointer that stays opens
      const spring = springRef.current;
      const now = Date.now();
      if (spring.path !== found.path) springRef.current = { path: found.path, timeMs: now };
      else if (isFolded(found.path) && now - spring.timeMs > SPRING_OPEN_MS && !(key !== null && pathInsideIs(found.path, key))) foldSet(found.path, false);
      // into the one folder it is: all of it is marked
      return { place: found.place, mark: boxOf(topList.length === 1 && found.path === '0' ? rootRect : rectOf(found.path)) };
    }
    springRef.current = { path: null, timeMs: 0 };
    const rect = rectOf(found.path);
    // from where the icon of a thing of that level stands
    const left = leftGet(found.level) + 11;
    return { place: found.place, mark: { type: 'line', left, top: found.at === 'before' ? rect.top : rect.bottom, width: Math.max(24, rootRect.right - left - 8) }, piece };
  });
  // on its label: into it, at its end; of several folders, a thing into the last
  useHoldZone(config, labelRef, ({ piece, key }) => {
    const rect = labelRef.current.getBoundingClientRect();
    const isInto = isTopFolders && (topList.length === 1 || !pieceFolderIs(piece, key));
    return { place: folderEndPlace(isInto ? String(topList.length - 1) : ''), mark: { type: 'box', left: rect.left, top: rect.top, width: rect.width, height: rect.height } };
  });

  // ---- drawn ----

  // several folders are called by their names
  const nameList = topList.filter(nodeFolderIs).map((node) => node.name).filter(Boolean);
  const nameShown = nameList.join(', ') || 'Folder';
  const count = itemCountGet(topList);
  const isNameEdited = (path) => isEdit && edit && edit.isName && edit.path === path;

  // ---- what can be done with a row ----

  const propsOf = (path) => nodeAt(topList, path)?.props || {};
  const iconKindOf = (path) => {
    const node = nodeAt(topList, path);
    return node && !nodeFolderIs(node) ? itemIconKindGet(node.text) : 'folder';
  };
  const iconSet = (path, name) => write(nodeSet(topList, path, { props: { ...propsOf(path), icon: name || undefined } }));
  const thingAdd = (path) => nodeAdd(folderEndPlace(path), itemNew());
  const entryListGet = (path) => {
    const node = nodeAt(topList, path);
    if (!node) return [];
    const isFolder = nodeFolderIs(node);
    const isOnly = topList.length === 1 && path === '0';
    const entry = (name, label, icon, run, option) => ({ name, label, icon: <Icon name={icon} />, run, ...option });
    return [
      entry('icon', 'Choose its icon…', 'palette', () => iconPathSet(path)),
      entry('edit', isFolder ? 'Rename' : 'Edit', 'edit', () => editOpen({ path, isName: isFolder })),
      ...(isFolder ? [
        entry('addThing', 'Add a thing', 'add', () => thingAdd(path)),
        entry('addFolder', 'Add a folder in it', 'add-folder', () => nodeAdd(folderEndPlace(path), folderNew(FOLDER_NAME_NEW))),
        entry('addBeside', 'Add a folder beside it', 'add-folder', () => nodeAdd({ path: pathParent(path), index: pathIndex(path) + 1 }, folderNew(FOLDER_NAME_NEW))),
      ] : [
        entry('toFolder', 'Turn into a folder', 'folder', () => write(nodeToFolder(topList, path)), {
          whyDisabled: folderNameOfText(node.text) ? '' : node.text.trim() === '' ? 'Nothing is written in it yet' : 'Only words can be the name of a folder; this has more in it',
        }),
      ]),
      // the one folder there is goes with the component (its bar)
      ...(isOnly ? [] : [entry('remove', isFolder ? 'Take away, with all it holds' : 'Take away', 'remove', () => write(nodeTake(topList, path).childList), { isDanger: true })]),
    ];
  };
  // a right click on a row; the browser's own menu with Shift, and on what has one worth keeping
  const rowMenuProps = (path) => (isEditable ? {
    'data-menu-own': '',
    onContextMenu: (event) => {
      if (event.shiftKey || event.nativeEvent.pointerType === 'touch' || event.target.closest('input, img, a[href]')) return;
      event.preventDefault();
      event.stopPropagation();
      menuSet({ path: leaveFor(path), x: event.clientX, y: event.clientY, el: rootRef.current, isNoteShown: true });
    },
  } : {});

  const rowTools = (path, isFolder) => (isEditable ? (
    <span className="lv-folder-tools">
      {isFolder ? <RowButton icon="add" label="Add a thing to it" onPress={() => thingAdd(path)} /> : null}
      <RowButton
        icon="more"
        label="What can be done with it"
        onPress={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          menuSet({ path: leaveFor(path), x: rect.left, y: rect.bottom + 4, el: rootRef.current, isNoteShown: false });
        }}
      />
    </span>
  ) : null);
  const rowClass = (path) => `lv-folder-row${menu?.path === path || iconPath === path ? ' is-active' : ''}`;

  const folderRow = (path, name, level, countShown, holdProps) => {
    const isClosed = isFolded(path);
    return (
      <span
        key={`folder-${path}`}
        className={`${rowClass(path)} is-folder${level === 0 ? ' is-head' : ''}${isClosed ? ' is-folded' : ''}`}
        data-path={path}
        style={{ '--lv-folder-level': level }}
        role="treeitem"
        aria-expanded={!isClosed}
        title={isNameEdited(path) ? undefined : `${name || 'Folder'}: press to ${isClosed ? 'open' : 'fold'} it`}
        onMouseDown={(event) => { if (event.button === 0 && !event.target.closest('input')) event.preventDefault(); }}
        onClick={(event) => {
          if (event.target.closest('input, [data-press-own]')) return;
          // a press beside its own name while that is typed only ends that
          if (isPressLeavingRef.current && !isEdit) return;
          // what was typed is left first, and drawn so: nothing stays open in a
          // folder that closes, and the end of an edit moves nothing by itself
          if (isEdit) flushSync(leave);
          foldSet(path, !isClosed);
        }}
        onDoubleClick={isEditable ? (event) => { if (!event.target.closest('[data-press-own], input')) editOpen({ path, isName: true }); } : undefined}
        {...rowMenuProps(path)}
        {...holdProps}
      >
        <span className="lv-folder-arrow"><Icon name="arrow" /></span>
        <span className="lv-folder-icon"><Icon name={iconShownGet(propsOf(path), isClosed ? 'folder' : 'folder-open')} /></span>
        {isNameEdited(path) ? <NameField name={name || FOLDER_NAME_NEW} caretAt={edit.caretAt} onDone={nameDone(path)} /> : <span className={`lv-folder-name${name ? '' : ' is-empty'}`}>{langTextOf(name || 'Folder', config.langNear)}</span>}
        <span className="lv-folder-count" title={`${countShown} thing${countShown === 1 ? '' : 's'}`}>{countShown || ''}</span>
        {rowTools(path, true)}
      </span>
    );
  };

  const itemRow = ({ path, node, level }) => {
    const isPlain = lineTextPlainIs(node.text) || !config.ChildrenRender;
    const isField = isEdit && edit && !edit.isName && edit.path === path;
    const icon = <Icon name={iconShownGet(node.props, itemIconKindGet(node.text))} />;
    return (
      <span
        key={`item-${path}`}
        className={`${rowClass(path)} is-item${itemLabelIs(node.text) ? ' is-label' : ''}`}
        data-path={path}
        data-hold-item=""
        style={{ '--lv-folder-level': level }}
        role="treeitem"
        onPointerDown={isEditable && !isField ? (event) => config.hold?.itemPress(event, path) : undefined}
        onMouseDown={(event) => { if (event.button === 0) event.preventDefault(); }}
        onClick={isEditable ? (event) => { if (!isPressLeavingRef.current && !lineTextPressTakenIs(event)) editOpen({ path, isName: false }); } : undefined}
        {...rowMenuProps(path)}
      >
        <span className="lv-folder-arrow" />
        {isEditable ? (
          <span className="lv-folder-icon is-button" role="button" aria-label="Its icon: press to choose another" title="Its icon: press to choose another" data-press-own="" onClick={() => iconPathSet(leaveFor(path))}>{icon}</span>
        ) : <span className="lv-folder-icon">{icon}</span>}
        <span className={`lv-folder-content${isField ? ' is-field' : ''}`}>
          {node.text === '' ? '\u00a0' : isPlain ? langTextOf(node.text, config.langNear) : <config.ChildrenRender text={node.text} textPlace="line" className="lv-cell" />}
        </span>
        {rowTools(path, false)}
      </span>
    );
  };

  // a file on its way: at its place, a spinning circle for its mark
  const waitRow = (wait, level) => (
    <span key={wait.id} className={`lv-folder-row is-item is-waiting${wait.message ? ' is-failed' : ''}`} style={{ '--lv-folder-level': level }} aria-busy={!wait.message} title={wait.message || `${wait.name} is being added`}>
      <span className="lv-folder-arrow" />
      <span className="lv-folder-icon"><span className="lv-file-pending-spin" /></span>
      <span className="lv-folder-content">{wait.name}{wait.message ? <span className="lv-folder-why">{wait.message}</span> : null}</span>
    </span>
  );
  const rowElList = (isIcons ? [] : rowList).map((row) => (nodeFolderIs(row.node)
    ? folderRow(row.path, row.node.name, row.level, itemCountGet(row.node.childList), topList.length === 1 && row.level === 0 ? {} : {
      // (the one folder there is is dragged as the component)
      'data-hold-item': '',
      onPointerDown: isEditable && !isNameEdited(row.path) ? (event) => config.hold?.itemPress(event, row.path) : undefined,
    })
    : itemRow(row)));
  // where a file on its way is drawn among the things of its folder: its place, less the ones on
  // their way before it there (given with it: they are not among the things yet)
  const waitIndexOf = (wait) => wait.place.index - (config.waitList || []).filter((one) => one.place.path === wait.place.path && one.place.index < wait.place.index).length;
  for (const wait of isIcons ? [] : [...(config.waitList || [])].reverse()) {
    // after the last row of what stands before its place, or right under its folder
    let at = 0;
    const waitIndex = waitIndexOf(wait);
    rowList.forEach((row, index) => {
      const isBefore = row.path === wait.place.path || (pathInsideIs(row.path, wait.place.path) && row.path !== wait.place.path
        && Number((wait.place.path === '' ? row.path : row.path.slice(wait.place.path.length + 1)).split('/')[0]) < waitIndex);
      if (isBefore) at = index + 1;
    });
    rowElList.splice(at, 0, waitRow(wait, wait.place.path === '' ? 0 : wait.place.path.split('/').length));
  }

  // ---- as icons: the things of one folder ----

  // a picture opened large: its address is the host's to say
  const popupAsk = (picture) => {
    const assetUrlGet = config.assetUrlGet ?? config.liveConfig?.assetUrlGet;
    assetUrlResolve(assetUrlGet, picture.src).then((url) => { if (url) popupSet({ url, alt: pictureNameOf(picture) }); }, () => {});
  };

  // another folder shown: what was typed is left first (nothing stays open in a folder that is left)
  const atGo = (path) => {
    const key = foldKeyByPath[path] ?? null;
    if (isEdit) flushSync(leave);
    editSet(null);
    atKeySet(key);
    isFoldedByKeySet((now) => ({ ...now, [foldKeyByPath[iconRoot]]: false }));
  };
  const isBodyFolded = isIcons && isFolded(iconRoot);
  const tileTools = (path) => (isEditable ? (
    <span className="lv-folder-tools">
      <RowButton
        icon="more"
        label="What can be done with it"
        onPress={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          menuSet({ path: leaveFor(path), x: rect.left, y: rect.bottom + 4, el: rootRef.current, isNoteShown: false });
        }}
      />
    </span>
  ) : null);
  const tileClass = (path) => `lv-folder-tile${menu?.path === path || iconPath === path ? ' is-active' : ''}`;

  const folderTile = ({ path, node }) => {
    const countShown = itemCountGet(node.childList);
    return (
      <span
        key={`folder-${path}`}
        className={`${tileClass(path)} is-folder`}
        data-path={path}
        data-hold-item=""
        role="treeitem"
        title={isNameEdited(path) ? undefined : `${node.name || 'Folder'}: ${countShown} thing${countShown === 1 ? '' : 's'}; press to open it`}
        onPointerDown={isEditable && !isNameEdited(path) ? (event) => config.hold?.itemPress(event, path) : undefined}
        onMouseDown={(event) => { if (event.button === 0 && !event.target.closest('input')) event.preventDefault(); }}
        onClick={(event) => {
          if (event.target.closest('input, [data-press-own]')) return;
          // a press beside its own name while that is typed only ends that
          if (isPressLeavingRef.current && !isEdit) return;
          atGo(path);
        }}
        {...rowMenuProps(path)}
      >
        <span className="lv-folder-tile-face"><Icon name={iconShownGet(node.props, 'folder')} /></span>
        {isNameEdited(path) ? <NameField name={node.name || FOLDER_NAME_NEW} caretAt={edit.caretAt} onDone={nameDone(path)} />
          : <span className={`lv-folder-tile-name${node.name ? '' : ' is-empty'}`}>{langTextOf(node.name || 'Folder', config.langNear)}</span>}
        {tileTools(path)}
      </span>
    );
  };

  const itemTile = ({ path, node }) => {
    const isField = isEdit && edit && !edit.isName && edit.path === path;
    const picture = itemPictureGet(node.text);
    const isPlain = lineTextPlainIs(node.text) || !config.ChildrenRender;
    // opened by a press, not typed: a picture, a label
    const isOpened = Boolean(picture) || itemLabelIs(node.text);
    const press = (event) => {
      if (isPressLeavingRef.current || lineTextPressTakenIs(event)) return;
      if (picture) popupAsk(picture);
      else if (isOpened && event.currentTarget.querySelector('.lv-compact-label')) event.currentTarget.querySelector('.lv-compact-label').click();
      else if (isEditable) editOpen({ path, isName: false });
    };
    return (
      <span
        key={`item-${path}`}
        className={`${tileClass(path)} is-item${itemLabelIs(node.text) ? ' is-label' : ''}${picture ? ' is-picture' : ''}${isOpened ? ' is-opened' : ''}`}
        data-path={path}
        data-hold-item=""
        role="treeitem"
        onPointerDown={isEditable && !isField ? (event) => config.hold?.itemPress(event, path) : undefined}
        onMouseDown={(event) => { if (event.button === 0) event.preventDefault(); }}
        onClick={isEditable || isOpened ? press : undefined}
        {...rowMenuProps(path)}
      >
        <span className="lv-folder-tile-face">
          {picture && !iconShownGet(node.props, '') ? <TilePicture picture={picture} config={config} /> : <Icon name={iconShownGet(node.props, itemIconKindGet(node.text))} />}
        </span>
        <span className={`lv-folder-tile-name${isField ? ' is-field' : ''}`}>
          {node.text === '' ? '\u00a0' : picture ? langTextOf(pictureNameOf(picture), config.langNear) : isPlain ? langTextOf(node.text, config.langNear) : <config.ChildrenRender text={node.text} textPlace="line" className="lv-cell" />}
        </span>
        {tileTools(path)}
      </span>
    );
  };

  // a file on its way into the folder shown: at its place, a spinning circle for its icon
  const waitTile = (wait) => (
    <span key={wait.id} className={`lv-folder-tile is-item is-waiting${wait.message ? ' is-failed' : ''}`} aria-busy={!wait.message} title={wait.message || `${wait.name} is being added`}>
      <span className="lv-folder-tile-face"><span className="lv-file-pending-spin" /></span>
      <span className="lv-folder-tile-name">{wait.message ? <span className="lv-folder-why">{wait.message}</span> : wait.name}</span>
    </span>
  );

  const iconsBuild = () => {
    const crumbList = iconCrumbListGet(topList, at);
    const tileElList = rowList.map((row) => (nodeFolderIs(row.node) ? folderTile(row) : itemTile(row)));
    // each at its place, the later of one place after the earlier
    const waitHereList = (config.waitList || []).filter((wait) => wait.place.path === at).map((wait, order) => ({ wait, order, index: Math.max(0, Math.min(waitIndexOf(wait), rowList.length)) }));
    for (const { wait, index } of waitHereList.sort((a, b) => b.index - a.index || b.order - a.order)) tileElList.splice(index, 0, waitTile(wait));
    const countShown = itemCountGet(childListAt(topList, at) || []);
    const hereNode = nodeAt(topList, at);
    return (
      <>
        <span
          className={`lv-folder-row is-head is-path${isBodyFolded ? ' is-folded' : ''}${menu?.path === at && at !== '' ? ' is-active' : ''}`}
          data-path={at}
          {...(at === '' ? {} : rowMenuProps(at))}
        >
          <span
            className="lv-folder-arrow is-button"
            role="button"
            aria-label={isBodyFolded ? 'Show what it holds' : 'Fold it'}
            title={isBodyFolded ? 'Show what it holds' : 'Fold it'}
            aria-expanded={!isBodyFolded}
            data-press-own=""
            onMouseDown={pressOwn(() => {
              if (isEdit) flushSync(leave);
              foldSet(iconRoot, !isBodyFolded);
            })}
          >
            <Icon name="arrow" />
          </span>
          <span className="lv-folder-path">
            {crumbList.map((path, index) => {
              const node = nodeAt(topList, path);
              const isHere = path === at;
              const name = path === '' ? '' : node?.name || 'Folder';
              return (
                <React.Fragment key={`crumb-${path}`}>
                  {index > 0 ? <span className="lv-folder-crumb-gap" aria-hidden="true"><Icon name="arrow" /></span> : null}
                  <span
                    className={`lv-folder-crumb${isHere ? ' is-here' : ''}${path === '' ? ' is-top' : ''}`}
                    data-crumb={path}
                    role="button"
                    aria-current={isHere ? 'location' : undefined}
                    title={isNameEdited(path) ? undefined : isHere ? (path === '' ? 'All the folders' : `${name}: the folder shown`) : `${name || 'All the folders'}: press to go back to it`}
                    onMouseDown={(event) => { if (event.button === 0 && !event.target.closest('input')) event.preventDefault(); }}
                    onClick={(event) => {
                      if (isHere || event.target.closest('input')) return;
                      atGo(path);
                    }}
                    onDoubleClick={isHere && isEditable && path !== '' ? (event) => { if (!event.target.closest('input')) editOpen({ path, isName: true }); } : undefined}
                  >
                    {index === 0 ? <span className="lv-folder-icon"><Icon name={path === '' ? 'folder' : iconShownGet(propsOf(path), isHere && !isBodyFolded ? 'folder-open' : 'folder')} /></span> : null}
                    {path === '' ? null : isNameEdited(path) ? <NameField name={node.name || FOLDER_NAME_NEW} caretAt={edit.caretAt} onDone={nameDone(path)} />
                      : <span className={`lv-folder-name${node?.name ? '' : ' is-empty'}`}>{langTextOf(name, config.langNear)}</span>}
                  </span>
                </React.Fragment>
              );
            })}
          </span>
          <span className="lv-folder-count" title={`${countShown} thing${countShown === 1 ? '' : 's'}`}>{countShown || ''}</span>
          {isEditable ? (
            <span className="lv-folder-tools">
              {hereNode || !isTopFolders ? <RowButton icon="add" label="Add a thing to it" onPress={() => thingAdd(leaveFor(at))} /> : null}
              {hereNode ? (
                <RowButton
                  icon="more"
                  label="What can be done with it"
                  onPress={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    menuSet({ path: leaveFor(at), x: rect.left, y: rect.bottom + 4, el: rootRef.current, isNoteShown: false });
                  }}
                />
              ) : <RowButton icon="add-folder" label="Add a folder" onPress={() => nodeAdd(folderEndPlace(''), folderNew(FOLDER_NAME_NEW))} />}
            </span>
          ) : null}
        </span>
        {isBodyFolded ? null : (
          <span className="lv-folder-tiles">
            {tileElList}
            {tileElList.length === 0 ? (
              <span className="lv-folder-row is-empty-hint" style={{ '--lv-folder-level': 0 }} data-press-own="" onMouseDown={isEditable && (hereNode || !isTopFolders) ? pressOwn(() => thingAdd(at)) : undefined}>
                <span className="lv-folder-icon"><Icon name="add" /></span>
                {isEditable ? (hereNode || !isTopFolders ? 'Drag things here, or press to type one' : 'No folder yet') : 'Nothing in it'}
              </span>
            ) : null}
          </span>
        )}
      </>
    );
  };

  // nothing in it: a row that says so, where its first thing will stand
  const emptyPath = topList.length === 0 ? '' : topList.length === 1 && isTopFolders && topList[0].childList.length === 0 && !isFolded('0') ? '0' : null;
  const isEmptyShown = emptyPath !== null && !(config.waitList?.length > 0);
  const tree = (
    <span ref={rootRef} className={`lv-folder${isIcons ? ' is-icons' : ''}${isEditable ? ' is-editable' : ''}${isEdit ? ' is-edited' : ''}`} role="tree" onMouseDownCapture={pressBegin}>
      {isIcons ? iconsBuild() : rowElList}
      {!isIcons && isEmptyShown ? (
        <span
          className="lv-folder-row is-empty-hint"
          style={{ '--lv-folder-level': emptyPath === '' ? 0 : 1 }}
          data-press-own=""
          onMouseDown={isEditable ? pressOwn(() => nodeAdd({ path: emptyPath, index: 0 }, itemNew())) : undefined}
        >
          <span className="lv-folder-arrow" />
          <span className="lv-folder-icon"><Icon name="add" /></span>
          {isEditable ? 'Drag things here, or press to type one' : 'Nothing in it'}
        </span>
      ) : null}
      {isEdit && edit && !edit.isName ? (
        <LineField
          key={edit.path}
          data={{ text: nodeAt(topList, edit.path).text }}
          config={{
            anchorGet: () => rowElGet(edit.path)?.querySelector('.lv-folder-content, .lv-folder-tile-name'),
            ChildrenEdit: config.ChildrenEdit,
            keyEventByKey: ITEM_KEY_EVENT,
            edgeKeyByKey: ARROW_NAME_BY_KEY,
            caretAt: edit.caretAt,
            className: 'lv-folder-field',
            placeholder: 'A link, a file, words…',
            isTextSelected: false,
            // a row breaks its line; under an icon it grows as it is typed
            isWidthKept: !isIcons,
          }}
          onEvent={(eventType, eventData) => {
            if (eventType === 'key') return itemKeyHandle(eventData);
            if (eventType === 'leave') return leave();
            write(nodeSet(topList, edit.path, { text: eventData.text }));
            return undefined;
          }}
        />
      ) : null}
      {menu && isEditable ? (
        <ContextMenu
          key={`${menu.path}/${menu.x}/${menu.y}`}
          data={{ x: menu.x, y: menu.y, el: menu.el, entryList: entryListGet(menu.path) }}
          config={{ widthMin: menu.isNoteShown ? 290 : 210, isNoteShown: menu.isNoteShown }}
          onEvent={(eventType, eventData) => {
            menuSet(null);
            if (eventType === 'entryChoose') entryListGet(menu.path).find((one) => one.name === eventData.name)?.run();
          }}
        />
      ) : null}
      {popup ? <PicturePopup url={popup.url} alt={popup.alt} onClose={() => popupSet(null)} /> : null}
      {iconPath !== null && isEditable && nodeAt(topList, iconPath) ? (
        <IconPicker
          key={`icon-${iconPath}`}
          data={{ value: iconShownGet(propsOf(iconPath), ''), nameDefault: iconKindOf(iconPath) }}
          config={{ anchorRef: { get current() { return rowElGet(iconPath)?.querySelector('.lv-folder-icon, .lv-folder-tile-face') ?? null; } } }}
          onEvent={(eventType, eventData) => {
            if (eventType === 'iconChoose') iconSet(iconPath, eventData.name);
            iconPathSet(null);
          }}
        />
      ) : null}
    </span>
  );

  if (!isLabel) return tree;
  return (
    <>
      <CompactLabel
        ref={labelRef}
        mark={<Icon name={iconShownGet(topList.length === 1 ? topList[0].props : null, 'folder')} />}
        name={nameShown}
        isNameEmpty={nameList.length === 0}
        sub={count ? String(count) : ''}
        isOpen={isPanelOpen}
        hint={`${nameShown}: press to see what it holds`}
        onPress={() => {
          if (isPanelOpen && isEdit) leave();
          isPanelOpenSet((value) => !value);
        }}
      />
      {isPanelOpen ? (
        <FloatPanel
          config={{ anchorRef: labelRef, className: 'lv-folder-panel lv-root', widthMin: 320, isToTextEnd: true, label: nameShown }}
          onEvent={() => {
            if (isEdit) leave();
            isPanelOpenSet(false);
          }}
        >
          {tree}
        </FloatPanel>
      ) : null}
    </>
  );
}
