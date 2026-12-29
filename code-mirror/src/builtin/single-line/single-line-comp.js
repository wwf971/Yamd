// The single line as a component of a document. Design: ./single-line.md

import { compDefine } from '../../comp/comp-define.js';
import { SingleLineComp } from './SingleLineComp.jsx';
import { SINGLE_LINE, singleLineOptions } from './single-line-options.js';
import './single-line.css';

export const singleLineCompByName = { [SINGLE_LINE]: compDefine(SingleLineComp, singleLineOptions) };
