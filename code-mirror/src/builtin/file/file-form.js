// A picture as a file, and a file that is a picture as the picture: the same thing
// written the other way. A picture written as a file is drawn as any file is, by its
// mark and its name: nothing of the picture is read or drawn. Design: ./file.md#a-picture-as-a-file
//
//   ![a field](asset:curl)   <->   <FileLink title="a field" src="asset:curl" type="image/png" />
//
// Pure: it loads in node.

import { fileExtOf, fileKindOf, fileNameOf } from '../../comp/compact-view.js';
import { nameAltGet, srcWrite } from '../picture/picture-edit.js';
import { FILE_LINK, fileLinkTextBuild } from './file-options.js';

export const FORM_FILE = 'file';
export const FORM_PICTURE = 'picture';

const FORM_DEF = Object.freeze({
  file: Object.freeze({ name: FORM_FILE, label: 'File', description: 'as any file: its mark and its name, nothing of the picture' }),
  picture: Object.freeze({ name: FORM_PICTURE, label: 'Picture', description: 'the picture itself, where it stands' }),
});

const TYPE_BY_EXT = Object.freeze({ jpg: 'image/jpeg', svg: 'image/svg+xml', tif: 'image/tiff' });
// the type of a picture by its name or its address: enough for its mark
const pictureTypeOf = (nameList) => {
  const ext = nameList.map(fileExtOf).find((one) => fileKindOf({ name: `a.${one}` }).kind === 'image');
  return ext ? TYPE_BY_EXT[ext] ?? `image/${ext}` : 'image/*';
};

// the forms a picture may be written in instead: [{ name, label, description, text }]. none in a document
// that has no file (Markdown, a config without it)
export function pictureFormListGet({ src, alt }, { format, compByName } = {}) {
  if (!src || format !== 'mdx' || !compByName?.[FILE_LINK]) return [];
  const title = alt || fileNameOf(src);
  return [{ ...FORM_DEF.file, text: fileLinkTextBuild({ title, src, type: pictureTypeOf([title, fileNameOf(src)]) }) }];
}

// the forms a file may be written in instead: a picture, when it is one
export function fileFormListGet({ title, src, type }) {
  const address = typeof src === 'string' ? src.trim() : '';
  if (!address || fileKindOf({ name: title || fileNameOf(address), type }).kind !== 'image') return [];
  return [{ ...FORM_DEF.picture, text: `![${nameAltGet(title || '')}](${srcWrite(address)})` }];
}
