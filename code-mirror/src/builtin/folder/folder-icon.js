// The icon of a thing of a folder: the one it was given, else the one of its
// kind, told by what its line is (pure). Design: ./folder.md#icons

import { fileKindOf } from '../../comp/compact-view.js';
import { iconKnownIs } from '../../comp/icon-set.js';
import { lineElementListRead } from '../../comp/line-element.js';

const ICON_PAGE = 'page';
const ICON_BY_FILE_KIND = { pdf: 'pdf', doc: 'text', sheet: 'table', slides: 'slides', archive: 'archive', image: 'image', audio: 'music', video: 'video', code: 'code', text: 'text' };
const ICON_BY_ELEMENT = { UrlLink: 'link', TextPanel: 'note', Folder: 'folder', CopyText: 'text', Password: 'key' };
// a line that is one thing and nothing else
const ICON_BY_LINE = [
  [/^!\[[^\]]*\]\([^)]*\)$/, 'image'],
  [/^\[[^\]]*\]\([^)]*\)$/, 'link'],
  [/^https?:\/\/\S+$/, 'link'],
  [/^`[^`]+`$/, 'code'],
  [/^\$[^$]+\$$/, 'math'],
];

// the element a line is, alone, or undefined
function elementOf(text) {
  const partList = lineElementListRead(text).filter((part) => part.type === 'element' || part.text.trim() !== '');
  return partList.length === 1 && partList[0].type === 'element' ? partList[0] : undefined;
}

// the icon of the kind of a line of Markdown
export function itemIconKindGet(text) {
  const line = String(text ?? '').trim();
  const element = elementOf(line);
  if (element?.name === 'FileLink') return ICON_BY_FILE_KIND[fileKindOf({ name: element.props.name || element.props.title, type: element.props.type }).kind] || ICON_PAGE;
  if (element) return ICON_BY_ELEMENT[element.name] || ICON_PAGE;
  return ICON_BY_LINE.find(([pattern]) => pattern.test(line))?.[1] || ICON_PAGE;
}

// whether a line is a thing shown as a label: its own mark would stand beside the icon of its row
export function itemLabelIs(text) {
  const element = elementOf(String(text ?? '').trim());
  return Boolean(element) && (element.name in ICON_BY_ELEMENT || element.name === 'FileLink');
}

// the icon to draw: the one given, when it is one of the set
export const iconShownGet = (props, nameOfKind) => (iconKnownIs(props?.icon) ? props.icon : nameOfKind);
