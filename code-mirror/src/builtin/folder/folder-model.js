// A folder as a tree of things: read from what stands between its tags,
// changed, written back whole and right. Every change of a folder the editor
// makes goes through here. Design: ./folder.md
//
//   <Folder title="Papers">                 the folder of the text
//     <li icon="star">a **line**</li>        a thing it holds: one line of Markdown; icon: the one it was given
//     <Folder title="Old">…</Folder>        a folder in it, the same again
//   </Folder>                               (written without line breaks)
//
// What stands at its top is a list too: one folder, whose name and icon are
// those of the tag; or several, side by side between tags with no name
// (<Folder><Folder title="A">…</Folder><Folder title="B">…</Folder></Folder>).
//
//   node    { kind: 'item', text, props }                text: one line of Markdown; props: of its tag
//           { kind: 'folder', name, props, childList }   props: of its tag, its title left out
//   path    where a node is: the indexes down to it from the top, '0/2/1' ('' the top itself)
//   place   where a node is put: { path (of the folder it goes into), index (among its things) }
//
// Each change answers a new list; the one given is left as it is.

import { lineElementListRead, lineElementWrite, lineTextPlainIs, lineTextWordsGet } from '../../comp/line-element.js';

export const FOLDER = 'Folder';
export const NODE_ITEM = 'item';
export const NODE_FOLDER = 'folder';

export const itemNew = (text = '', props = {}) => ({ kind: NODE_ITEM, text: String(text), props });
export const folderNew = (name = '', childList = [], props = {}) => ({ kind: NODE_FOLDER, name: String(name), props, childList });

const oneLine = (text) => String(text ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();

// ---- reading and writing ----

// the things between the tags of a folder. what is neither an item nor a
// folder (a link put there by hand, words) is an item too: nothing is lost
export function folderChildListRead(source) {
  const childList = [];
  let loose = '';
  const looseEnd = () => {
    const text = oneLine(loose);
    if (text) childList.push(itemNew(text));
    loose = '';
  };
  for (const part of lineElementListRead(source)) {
    if (part.type === 'element' && part.name === 'li') {
      looseEnd();
      childList.push(itemNew(oneLine(part.inner), part.props));
    } else if (part.type === 'element' && part.name === FOLDER) {
      looseEnd();
      const { title, ...props } = part.props;
      childList.push(folderNew(typeof title === 'string' ? title : '', folderChildListRead(part.inner), props));
    } else {
      loose += part.type === 'element' ? part.source : part.text;
    }
  }
  looseEnd();
  return childList;
}

const nodeWrite = (node) => (node.kind === NODE_FOLDER
  ? lineElementWrite(FOLDER, { title: node.name, ...node.props }, { innerSource: folderChildListWrite(node.childList) })
  : lineElementWrite('li', node.props, { inner: node.text }));

export function folderChildListWrite(childList) {
  return childList.map(nodeWrite).join('');
}

// what stands at the top of a folder of the text
//   data   { props: { title, icon }, children }
export function folderTopRead({ props, children }) {
  const childList = folderChildListRead(children);
  if (props?.title === undefined) return childList;
  return [folderNew(typeof props.title === 'string' ? props.title : '', childList, props.icon === undefined ? {} : { icon: props.icon })];
}

// the same written back: the change of its data, { children, props? } (props:
// only when its name or its icon changes with it)
export function folderTopWrite(data, topList) {
  const one = topList.length === 1 && topList[0].kind === NODE_FOLDER ? topList[0] : null;
  // a folder whose tag says more than that keeps its tag
  const isPlain = one && Object.entries(one.props || {}).every(([name, value]) => name === 'icon' || value === undefined);
  const props = isPlain ? { title: one.name, icon: one.props?.icon } : { title: undefined, icon: undefined };
  const isSame = props.title === data.props?.title && props.icon === data.props?.icon;
  return { children: folderChildListWrite(isPlain ? one.childList : topList), ...(isSame ? {} : { props }) };
}

// the name of a folder a thing would be, or '' where its line says more than
// words (a link, a style, code): a name cannot
export function folderNameOfText(text) {
  const line = oneLine(text);
  return /[`$<>{}\\]|\*\S|\S\*|__|~~|==|\[[^\]]*\]\(|\[\[|https?:\/\//.test(line) ? '' : line;
}

// ---- where things are ----

export const pathOf = (parentPath, index) => (parentPath === '' ? String(index) : `${parentPath}/${index}`);
const indexListOf = (path) => (path === '' ? [] : path.split('/').map(Number));
export const pathParent = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
export const pathIndex = (path) => Number(path.slice(path.lastIndexOf('/') + 1));
// whether a path is another one, or inside it
export const pathInsideIs = (path, outer) => outer === '' || path === outer || path.startsWith(`${outer}/`);

// the things of the folder at a path, or undefined (no folder there)
export function childListAt(childList, path) {
  let list = childList;
  for (const index of indexListOf(path)) {
    const node = list[index];
    if (!node || node.kind !== NODE_FOLDER) return undefined;
    list = node.childList;
  }
  return list;
}

export function nodeAt(childList, path) {
  return path === '' ? undefined : childListAt(childList, pathParent(path))?.[pathIndex(path)];
}

// every node in the order it is drawn: [{ path, node, level, count }]
//   isFolded(path, node)   a folder whose things are not listed
export function rowListGet(childList, isFolded = () => false, parentPath = '', level = 0) {
  return childList.flatMap((node, index) => {
    const path = pathOf(parentPath, index);
    const row = { path, node, level };
    if (node.kind !== NODE_FOLDER || isFolded(path, node)) return [row];
    return [row, ...rowListGet(node.childList, isFolded, path, level + 1)];
  });
}

// how many things a folder holds, at any depth (folders are not counted)
export const itemCountGet = (childList) => childList.reduce((count, node) => count + (node.kind === NODE_FOLDER ? itemCountGet(node.childList) : 1), 0);

// ---- changes ----

// the list of a folder at a path changed: change(list) answers the new one
function listChange(childList, path, change) {
  const indexList = indexListOf(path);
  if (indexList.length === 0) return change([...childList]);
  const [index, ...rest] = indexList;
  return childList.map((node, at) => (at === index ? { ...node, childList: listChange(node.childList, rest.join('/'), change) } : node));
}

export function nodeTake(childList, path) {
  const node = nodeAt(childList, path);
  if (!node) return undefined;
  return { node, childList: listChange(childList, pathParent(path), (list) => list.filter((one, index) => index !== pathIndex(path))) };
}

// the path of a node once another, before it or not, is taken out
export function pathAfterTake(path, pathTaken) {
  const parent = pathParent(pathTaken);
  if (pathTaken === '' || path === pathTaken || !pathInsideIs(path, parent)) return path;
  const list = path.split('/');
  const depth = pathTaken.split('/').length - 1;
  if (Number(list[depth]) > pathIndex(pathTaken)) list[depth] = String(Number(list[depth]) - 1);
  return list.join('/');
}

// a node put at a place: { childList, path (where it is now) }
export function nodePut(childList, place, node) {
  const list = childListAt(childList, place.path);
  // the folder is gone meanwhile: at the end of the whole
  if (!list) return nodePut(childList, { path: '', index: childList.length }, node);
  const index = Math.max(0, Math.min(place.index, list.length));
  return {
    childList: listChange(childList, place.path, (one) => [...one.slice(0, index), node, ...one.slice(index)]),
    path: pathOf(place.path, index),
  };
}

export function nodeSet(childList, path, patch) {
  return listChange(childList, pathParent(path), (list) => list.map((node, index) => (index === pathIndex(path) ? { ...node, ...patch } : node)));
}

// whether a node may go to a place: a folder never goes into itself
export const moveProblemGet = (path, place) => (pathInsideIs(place.path, path) && path !== '' ? 'A folder does not go into itself.' : '');

// a thing made a folder of its name, with nothing in it yet: its icon stays
export function nodeToFolder(childList, path) {
  const node = nodeAt(childList, path);
  const name = node?.kind === NODE_ITEM ? folderNameOfText(node.text) : '';
  return name ? listChange(childList, pathParent(path), (list) => list.map((one, index) => (index === pathIndex(path) ? folderNew(name, [], node.props) : one))) : undefined;
}

// a node moved to a place, the place said as things stand before the move:
// { childList, path (where it is now) }, or undefined where it may not go
export function nodeMove(childList, path, place) {
  if (moveProblemGet(path, place)) return undefined;
  const taken = nodeTake(childList, path);
  if (!taken) return undefined;
  // what stood after it in its list stands one earlier once it is out
  const indexList = indexListOf(place.path);
  const pathList = indexListOf(path);
  const depth = pathList.length - 1;
  const parent = pathParent(path);
  let { index } = place;
  if (place.path === parent) {
    if (index > pathIndex(path)) index -= 1;
  } else if (pathInsideIs(place.path, parent) && indexList[depth] > pathIndex(path)) {
    indexList[depth] -= 1;
  }
  return nodePut(taken.childList, { path: indexList.join('/'), index }, taken.node);
}

// a level in: into the folder right above it, at its end; a level out: after
// the folder it is in. { childList, path }, or undefined where there is none
export function nodeLevelMove(childList, path, isIn) {
  const parent = pathParent(path);
  const index = pathIndex(path);
  if (isIn) {
    const above = index > 0 ? childListAt(childList, parent)[index - 1] : undefined;
    return above?.kind === NODE_FOLDER ? nodeMove(childList, path, { path: pathOf(parent, index - 1), index: above.childList.length }) : undefined;
  }
  return parent === '' ? undefined : nodeMove(childList, path, { path: pathParent(parent), index: pathIndex(parent) + 1 });
}

// things left empty (an item with no text) taken out, but for one being typed in
export function emptyTake(childList, pathKept = null, parentPath = '') {
  return childList.flatMap((node, index) => {
    const path = pathOf(parentPath, index);
    if (node.kind === NODE_FOLDER) return [{ ...node, childList: emptyTake(node.childList, pathKept, path) }];
    return node.text.trim() === '' && path !== pathKept ? [] : [node];
  });
}

// ---- what is dragged into it and out of it (drag/piece.js) ----

// a thing dragged, as a node: a folder stays a folder; a list item holding
// items becomes a folder named by its text; anything else is an item
export function nodeOfPiece(piece) {
  const props = piece.icon ? { icon: piece.icon } : {};
  const childList = (piece.childList || []).map(nodeOfPiece);
  if (childList.length > 0) {
    const name = lineTextWordsGet(piece.text);
    // a text that is more than its words (a link, bold) is kept, as the first thing of the folder
    const isWordsOnly = lineTextPlainIs(piece.text);
    return folderNew(name, isWordsOnly || !piece.text ? childList : [itemNew(piece.text), ...childList], props);
  }
  const read = folderChildListRead(piece.text);
  return read.length === 1 && read[0].kind === NODE_FOLDER ? read[0] : itemNew(oneLine(piece.text), props);
}

// a node taken out of it, as a thing of the text: what it is written as in a line
export function pieceOfNode(node) {
  if (node.kind === NODE_FOLDER) return { text: nodeWrite(node), name: node.name || 'Folder' };
  return { text: node.text, name: lineTextWordsGet(node.text) || 'An empty line', ...(node.props?.icon ? { icon: node.props.icon } : {}) };
}

// ---- folded or not ----

// each folder by a name that stays while things around it move: the names
// down to it, a number after one that has a brother of its name before it.
// { [path]: name }
export function folderFoldKeyByPath(childList, parentPath = '', parentKey = '') {
  const keyByPath = {};
  const countByName = new Map();
  childList.forEach((node, index) => {
    if (node.kind !== NODE_FOLDER) return;
    const count = countByName.get(node.name) || 0;
    countByName.set(node.name, count + 1);
    const path = pathOf(parentPath, index);
    const key = `${parentKey}/${node.name}${count > 0 ? `#${count}` : ''}`;
    keyByPath[path] = key;
    Object.assign(keyByPath, folderFoldKeyByPath(node.childList, path, key));
  });
  return keyByPath;
}

// ---- where a thing dragged over the rows goes ----

// the place a point of the rows says, from the boxes of the rows drawn:
//   rowList    [{ path, node, level, top, bottom }] as drawn, the folder's own row left out
//   y, x       the point; leftGet(level): where the rows of a level start
//   isFolded(path)
//   isTopTaken              false: not beside the folders of the top, only into them
// { place, at: 'before' | 'after' | 'into', path, level }: between two rows
// (the line at the upper or lower edge of the row of path, from where level
// starts), or into the folder of path. below the last thing of a folder the
// place may be in it, or after it, or further out: x chooses, as in a list
export function dropPlaceGet({ rowList, x, y, leftGet, isFolded, isTopTaken = true }) {
  if (rowList.length === 0) return { place: { path: '', index: 0 }, at: 'into', path: '', level: 0 };
  let row = rowList.find((one) => y < one.bottom);
  if (!row) row = rowList[rowList.length - 1];
  const part = (y - row.top) / Math.max(1, row.bottom - row.top);
  const parent = pathParent(row.path);
  const index = pathIndex(row.path);
  const isFolder = row.node.kind === NODE_FOLDER;
  // a folder of the top with no place beside it: whatever is over its row goes into it
  const isOnlyInto = !isTopTaken && row.level === 0;
  if (!isOnlyInto && part < (isFolder ? 0.28 : 0.5)) return { place: { path: parent, index }, at: 'before', path: row.path, level: row.level };
  if (isFolder) {
    const isOpen = !isFolded(row.path) && row.node.childList.length > 0;
    if (part <= 0.72 || (!isOpen && (isOnlyInto || (isFolded(row.path) && part <= 0.85)))) return { place: { path: row.path, index: row.node.childList.length }, at: 'into', path: row.path, level: row.level };
    if (isOpen) return { place: { path: row.path, index: 0 }, at: 'after', path: row.path, level: row.level + 1 };
  }
  // after it: at its level, or further out where nothing of its folder follows
  let place = { path: parent, index: index + 1 };
  let { level } = row;
  let at = row.path;
  const rowAfter = rowList[rowList.indexOf(row) + 1];
  const levelMin = Math.max(rowAfter ? rowAfter.level : 0, isTopTaken ? 0 : 1);
  while (level > levelMin && x < leftGet(level)) {
    at = pathParent(at);
    place = { path: pathParent(at), index: pathIndex(at) + 1 };
    level -= 1;
  }
  return { place, at: 'after', path: row.path, level };
}

// ---- shown as icons: one folder at a time (FolderComp.jsx, the view icons) ----

// where a view of icons starts, and does not leave upwards: the one folder there is ('0'), or the
// top, where several stand side by side ('')
export const iconRootGet = (topList) => (topList.length === 1 && topList[0].kind === NODE_FOLDER ? '0' : '');

// the folder shown, of a path asked for: itself while it is a folder there, else the nearest one above it
export function iconAtGet(topList, path) {
  const root = iconRootGet(topList);
  let at = typeof path === 'string' ? path : root;
  while (at !== '' && nodeAt(topList, at)?.kind !== NODE_FOLDER) at = pathParent(at);
  return pathInsideIs(at, root) ? at : root;
}

// the folders from where the view starts down to the one shown: their paths
export function iconCrumbListGet(topList, at) {
  const root = iconRootGet(topList);
  const list = [at];
  while (list[0] !== root && list[0] !== '') list.unshift(pathParent(list[0]));
  return list;
}

// the things of the folder shown, as the rows of a tree are said: [{ path, node, level: 0 }]
export const iconRowListGet = (topList, at) => (childListAt(topList, at) || []).map((node, index) => ({ path: pathOf(at, index), node, level: 0 }));

// the place a point over the icons says, from the boxes of the tiles drawn:
//   tileList   [{ path, node, left, right, top, bottom }] in their order, row after row
//   x, y       the point; at: the folder shown
//   isTopTaken   false: not beside the folders of the top, only into them
// { place, at: 'before' | 'after' | 'into', path }: at the left or the right edge of the tile of
// path, or into the folder of path (the middle half of its tile). below every row: after the last
export function iconDropPlaceGet({ tileList, x, y, at, isTopTaken = true }) {
  if (tileList.length === 0) return { place: { path: at, index: 0 }, at: 'into', path: at };
  const rowTop = (tileList.find((one) => y < one.bottom) || tileList[tileList.length - 1]).top;
  const rowList = tileList.filter((one) => Math.abs(one.top - rowTop) < 2);
  const tile = rowList.find((one) => x < one.right) || rowList[rowList.length - 1];
  const part = (x - tile.left) / Math.max(1, tile.right - tile.left);
  const isFolder = tile.node.kind === NODE_FOLDER;
  const isOnlyInto = !isTopTaken && at === '' && isFolder;
  if (isOnlyInto || (isFolder && part > 0.25 && part < 0.75)) return { place: { path: tile.path, index: tile.node.childList.length }, at: 'into', path: tile.path };
  const isBefore = part < 0.5;
  return { place: { path: pathParent(tile.path), index: pathIndex(tile.path) + (isBefore ? 0 : 1) }, at: isBefore ? 'before' : 'after', path: tile.path };
}
