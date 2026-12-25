// The key-value table as a component of a document. Design: ./key-value.md

import { compDefine } from '../../comp/comp-define.js';
import { KeyValueComp } from './KeyValueComp.jsx';
import { KEY_VALUE, keyValueOptions } from './key-value-options.js';
import './key-value.css';

export const keyValueCompByName = { [KEY_VALUE]: compDefine(KeyValueComp, keyValueOptions) };
