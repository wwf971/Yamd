// The table component: a GFM table drawn and edited as a table, never as
// its text. Design: ./table.md

import { compDefine } from '../../comp/comp-define.js';
import { TableComp, TABLE_EDIT_CELLS, TABLE_EDIT_GRID } from './TableComp.jsx';
import { tableForm, TABLE } from './table-form.js';
import './table.css';

export const tableCompByName = {
  [TABLE]: compDefine(TableComp, {
    label: 'Table',
    description: 'rows and columns, written as a GFM table',
    layout: 'block',
    form: tableForm,
    // no source mode: a table edited as text may stop being one
    editModeList: [
      { name: TABLE_EDIT_CELLS, label: 'Cells', description: 'type in the cells, in place' },
      { name: TABLE_EDIT_GRID, label: 'Grid', description: 'rows and columns put and taken away, the alignment of a column' },
    ],
  }),
};
