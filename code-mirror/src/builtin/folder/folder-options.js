// What a folder is, without how it is drawn (FolderComp.jsx): its views, its
// properties, the source of a new one, and what becomes of its things when
// they are dragged. Kept apart from React so that it loads in node.
// Design: ./folder.md

import { VIEW_DEF } from '../../comp/compact-view.js';
import {
  FOLDER, NODE_FOLDER, folderTopRead, folderTopWrite, moveProblemGet, nodeMove, nodeOfPiece, nodePut, nodeTake, pieceOfNode,
} from './folder-model.js';

export { FOLDER };

export const FOLDER_VIEW_TREE = 'tree';
// its things as icons side by side, one folder at a time
export const FOLDER_VIEW_ICONS = 'icons';
// the edit of its things, in place
export const FOLDER_EDIT_ITEMS = 'items';
export const FOLDER_NAME_NEW = 'New folder';

export const folderPropDefineList = Object.freeze([
  { name: 'title', type: 'text', label: 'Name', default: '', description: 'what the folder is called; without one, the folders in it stand side by side' },
  { name: 'fold', type: 'boolean', label: 'Folded at first', default: false, description: 'it shows its name alone until it is opened' },
]);

// its things, dragged (drag/hold.js): the key of a thing is its path, a
// place the folder it goes into and the number there (folder-model.js)
export const folderHold = Object.freeze({
  take(data, path) {
    const taken = nodeTake(folderTopRead(data), path);
    return taken ? { piece: pieceOfNode(taken.node), change: folderTopWrite(data, taken.childList) } : undefined;
  },
  put(data, place, piece) {
    if (piece.why) return { why: `${piece.why}: a folder holds what is written in a line.` };
    return { change: folderTopWrite(data, nodePut(folderTopRead(data), place, nodeOfPiece(piece)).childList) };
  },
  // several given at once stand one after another
  placeAfter: (place) => ({ ...place, index: place.index + 1 }),
  move(data, path, place) {
    const childList = folderTopRead(data);
    const why = moveProblemGet(path, place);
    if (why) return { why };
    const moved = nodeMove(childList, path, place);
    return moved ? { change: folderTopWrite(data, moved.childList) } : undefined;
  },
});

export const folderOptions = Object.freeze({
  label: 'Folder',
  description: 'things gathered as a tree: links, files, notes, folders; dragged into it and out of it',
  layout: 'inline',
  wideViewList: [FOLDER_VIEW_TREE, FOLDER_VIEW_ICONS],
  // written in a line, it reads as a block of its own
  isBlockLike: true,
  viewList: [
    { name: FOLDER_VIEW_TREE, label: 'Tree', description: 'its things under it, folder by folder' },
    { name: FOLDER_VIEW_ICONS, label: 'Icons', description: 'its things as icons side by side; a folder in it is opened in its place' },
    VIEW_DEF.label,
  ],
  propDefineList: folderPropDefineList,
  // no source mode: it stays a tree whatever is typed
  editModeList: [{ name: FOLDER_EDIT_ITEMS, label: 'Items', description: 'type its things and its names, in place' }],
  hold: folderHold,
  slashName: 'folder',
  slashAliasList: ['tree', 'collection'],
  isNewEdited: true,
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: `<${FOLDER} title="${FOLDER_NAME_NEW}"></${FOLDER}>` } : undefined),
});

export const nodeFolderIs = (node) => node?.kind === NODE_FOLDER;
