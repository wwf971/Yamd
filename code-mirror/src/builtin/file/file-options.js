// What a file in a document is, without how it is drawn (FileLink.jsx): its name, views,
// properties, and what its data says. Kept apart from React so that it loads in node.
// Design: ./file.md
//
//   <FileLink title="Report 2026.pdf" src="asset:w7q3k2b6c5n" type="application/pdf" size={52310} />
//   <FileLink title="Budget.xlsx" src="https://example.org/budget.xlsx" view="icon" />

import { VIEW_DEF, fileNameOf } from '../../comp/compact-view.js';

export const FILE_LINK = 'FileLink';

// its views: the compact views every thing shares (comp/compact-view.js), the label the default
export const fileLinkViewList = Object.freeze([VIEW_DEF.label, VIEW_DEF.icon]);

export const fileLinkPropDefineList = Object.freeze([
  { name: 'title', type: 'text', label: 'Name', default: '', description: 'how it is called; left empty, the name of the file in its address' },
  { name: 'src', type: 'address', label: 'Address', default: '', description: 'where the file lies: a url, or a name the page resolves (asset:…)' },
  { name: 'type', type: 'text', label: 'Type', default: '', description: 'what kind of file it is, as application/pdf: its mark follows it (and its name)' },
  { name: 'size', type: 'number', label: 'Size', min: 0, step: 1, unit: 'bytes', description: 'how large it is, in bytes' },
]);

export const fileLinkOptions = Object.freeze({
  label: 'File',
  description: 'a file of any kind, in the line: its label or its icon; a press opens what it is, and Open',
  layout: 'inline',
  viewList: fileLinkViewList,
  // in a cell of a grid: a tile that fits it
  viewInBox: VIEW_DEF.icon.name,
  propDefineList: fileLinkPropDefineList,
});

// what a file is called: its name as written, else the name of the file of its address
export function fileLinkNameGet({ title, src } = {}) {
  return String(title ?? '').trim() || fileNameOf(String(src ?? '').trim());
}

// the text of a file in an MDX document: what a host writes when a file is given to it (pasted,
// dropped, picked) and taken by the host. quotes in the name are written as their entity
export function fileLinkTextBuild({ title = '', src = '', type = '', size = null, view = '' } = {}) {
  const quoted = (value) => `"${String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`;
  const propList = [`title=${quoted(title)}`, `src=${quoted(src)}`];
  if (type) propList.push(`type=${quoted(type)}`);
  if (Number.isFinite(Number(size)) && size !== null && size !== '') propList.push(`size={${Math.round(Number(size))}}`);
  if (view && view !== fileLinkViewList[0].name) propList.push(`view=${quoted(view)}`);
  return `<${FILE_LINK} ${propList.join(' ')} />`;
}
