// The modes of a cell of a grid: what a cell may hold, each by a name, so that a cell says what it is and an
// empty one is made one of them by choosing it. Pure: a config in, a list out. Design: ./grid.md#the-modes-of-a-cell
//
// A cell is what it holds (grid-cell-view.js): its mode is read from its text, never kept beside it. The list
// is what an empty cell is offered, in this order:
//
//   text       a line of words                                 the cell is typed in
//   picture    an image that fits the cell                     files are chosen (images), where the host takes files
//   file       a file as its tile                              files are chosen, where the host takes files
//   folder     a folder of the computer, whole, as one thing   a folder is chosen, where the host takes one (folderTake)
//   link       a link as a tile                                the cell is typed in, with what opens the links of the
//                                                              config already typed (a trigger of its slash grammar
//                                                              for the action "link"); none: the marks of a link
//   document   an MDX block that opens from the cell           the block is written, in an MDX document that has it
//
// and what the FEATURES OF A HOST add (featureDefine({ boxModeList })): things only the host has. A mode of a name
// the list has already takes its place (a host that makes something of its own of a folder says so).
//
//   mode   { name, label, description,
//            pick?       'picture' | 'file' | 'folder': what is chosen in the dialog of the browser
//            typeText?   what is typed for the person in the cell opened (it may open a list of the host)
//            text?       what the cell holds at once
//            compName?   a cell that holds this component alone is of this mode
//            isOffered?(liveConfig, { format }) -> boolean }
//
//   cellModeListGet(liveConfig, { format, isFilesTaken, isFolderTaken }) -> [mode]
//   cellModeOf({ text, thing, picture, isEmpty }, modeList) -> { name, label }   what a cell is now

import { FILE_LINK } from '../file/file-options.js';
import { MDX_BLOCK, mdxBlockTextBuild } from '../mdx-doc/mdx-doc-options.js';

export const CELL_MODE_EMPTY = 'empty';
export const CELL_MODE_TEXT = 'text';
export const CELL_MODE_PICTURE = 'picture';
export const CELL_MODE_FILE = 'file';
export const CELL_MODE_FOLDER = 'folder';
export const CELL_MODE_LINK = 'link';
export const CELL_MODE_DOCUMENT = 'document';
export const CELL_PICK_PICTURE = 'picture';
export const CELL_PICK_FILE = 'file';
export const CELL_PICK_FOLDER = 'folder';

const LINK_ACTION = 'link';
// the marks of a link, where the config has nothing that opens a list of links: its words, then its address
const LINK_TYPED = '[words](https://)';

// what opens the links of a config, typed: the trigger of its action "link"
function linkTypeTextGet(liveConfig) {
  const trigger = (liveConfig?.slashTriggerList || []).find((one) => one?.action === LINK_ACTION && typeof one.text === 'string' && one.text);
  return trigger ? trigger.text : LINK_TYPED;
}

export function cellModeListGet(liveConfig, { format = 'mdx', isFilesTaken = false, isFolderTaken = false } = {}) {
  const list = [
    { name: CELL_MODE_TEXT, label: 'Text', description: 'a line of words, typed in the cell' },
    ...(isFilesTaken ? [
      { name: CELL_MODE_PICTURE, label: 'Picture', description: 'an image, as large as fits the cell; chosen here, pasted or dropped', pick: CELL_PICK_PICTURE },
      { name: CELL_MODE_FILE, label: 'File', description: 'a file of any kind, as its tile; a press opens it', pick: CELL_PICK_FILE, compName: FILE_LINK },
    ] : []),
    ...(isFolderTaken ? [{ name: CELL_MODE_FOLDER, label: 'Folder', description: 'a folder of this computer, whole: one tile', pick: CELL_PICK_FOLDER }] : []),
    { name: CELL_MODE_LINK, label: 'Link', description: 'a link as a tile: its words, where it leads; a press goes there', typeText: linkTypeTextGet(liveConfig) },
    ...(format === 'mdx' && liveConfig?.compByName?.[MDX_BLOCK] ? [{ name: CELL_MODE_DOCUMENT, label: 'Document', description: 'a document of its own, opened from the cell', text: mdxBlockTextBuild({ title: 'Document' }), compName: MDX_BLOCK }] : []),
  ];
  for (const mode of liveConfig?.boxModeList || []) {
    if (!mode?.name || (typeof mode.isOffered === 'function' && !mode.isOffered(liveConfig, { format }))) continue;
    const at = list.findIndex((one) => one.name === mode.name);
    // (a host that names one the editor has: what the editor does for it stays where the host says nothing)
    if (at >= 0) list[at] = { ...list[at], ...mode };
    // (one that only names what the editor does, where the editor does not offer it now, has nothing to start with)
    else if (mode.pick || mode.typeText || typeof mode.text === 'string') list.push(mode);
  }
  return list;
}

// what a cell is now: the mode it is of, with the word for it. One that holds a component no mode names is called
// by the label of that component
export function cellModeOf({ thing = null, picture = null, isEmpty = false } = {}, modeList = []) {
  const named = (name, label) => ({ name, label: modeList.find((one) => one.name === name)?.label ?? label });
  if (isEmpty) return { name: CELL_MODE_EMPTY, label: 'Empty' };
  if (picture) return named(CELL_MODE_PICTURE, 'Picture');
  if (thing?.link) return named(CELL_MODE_LINK, 'Link');
  if (thing?.compName) {
    const mode = modeList.find((one) => one.compName === thing.compName);
    return mode ? { name: mode.name, label: mode.label } : { name: '', label: String(thing.comp?.label || thing.compName) };
  }
  return named(CELL_MODE_TEXT, 'Text');
}

// the entries of the list of a cell: every mode, the one it is of marked; one that is not what the cell holds can
// be chosen only where the cell is empty, and says so; Empty, last, empties it
export function cellModeEntryListGet(modeList, now) {
  const isEmpty = now.name === CELL_MODE_EMPTY;
  const why = isEmpty ? '' : `The cell holds ${/^[aeiou]/i.test(now.label) ? 'an' : 'a'} ${now.label.toLowerCase()}: empty it first.`;
  return [
    ...modeList.map((mode) => ({ name: mode.name, label: mode.label, description: mode.description, whyDisabled: mode.name === now.name ? '' : why })),
    // (a cell of a component no mode names: said first, as what it is)
    ...(now.name === '' ? [{ name: '', label: now.label, description: 'what the cell holds' }] : []),
    { name: CELL_MODE_EMPTY, label: 'Empty', description: isEmpty ? 'nothing in it' : 'what it holds is taken out of it' },
  ];
}
