// The values to copy: a text, and a password. Design: ./copy-value.md

import { compDefine } from '../../comp/comp-define.js';
import { CopyText, Password } from './ValueChip.jsx';
import { COPY_TEXT, PASSWORD, copyTextOptions, passwordOptions } from './copy-value-options.js';
import './copy-value.css';

export const copyValueCompByName = {
  [COPY_TEXT]: compDefine(CopyText, copyTextOptions),
  [PASSWORD]: compDefine(Password, passwordOptions),
};
