// The grid: cells for pictures and lines of text. Design: ./grid.md

import { compDefine } from '../../comp/comp-define.js';
import { GridComp } from './GridComp.jsx';
import { GRID, gridOptions } from './grid-options.js';
import './grid.css';

export const gridCompByName = {
  [GRID]: compDefine(GridComp, gridOptions),
};
