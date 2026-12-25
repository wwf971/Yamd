// The file: a file of any kind in the line, shown as a label or an icon. Design: ./file.md

import { compDefine } from '../../comp/comp-define.js';
import { FileLink } from './FileLink.jsx';
import { fileFormListGet } from './file-form.js';
import { FILE_LINK, fileLinkOptions } from './file-options.js';

export const fileCompByName = {
  [FILE_LINK]: compDefine(FileLink, { ...fileLinkOptions, formListGet: fileFormListGet }),
};
