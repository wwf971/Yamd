// The folder as a component of a document. Design: ./folder.md

import { compDefine } from '../../comp/comp-define.js';
import { FolderComp } from './FolderComp.jsx';
import { FOLDER, folderOptions } from './folder-options.js';
import './folder.css';

export const folderCompByName = { [FOLDER]: compDefine(FolderComp, folderOptions) };
