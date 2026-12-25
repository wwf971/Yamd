// Columns of a line. Markdown decides what belongs to an item by columns, and
// a tab goes on to the next multiple of 4: "\t- a" stands at column 4, one
// character from the start of its line. So whatever compares or moves an
// indentation counts columns, never characters. Design:
// code-mirror/doc/list.md#tabs

export const TAB_SIZE = 4;

// how many spaces and tabs a text starts with
export const leadLengthGet = (text) => /^[ \t]*/.exec(text)[0].length;

// the column after the first characters of a line (all of them)
export function columnGet(text, length = text.length) {
  let column = 0;
  for (let index = 0; index < length; index += 1) column += text[index] === '\t' ? TAB_SIZE - (column % TAB_SIZE) : 1;
  return column;
}

// the column the text of a line starts at
export const leadColumnGet = (text) => columnGet(text, leadLengthGet(text));

// how many characters of the indentation of a line stand before a column (a
// tab reaching over it counted in), from a character on
export function leadLengthUntil(text, column, from = 0) {
  let length = from;
  while (length < text.length && /[ \t]/.test(text[length]) && columnGet(text, length) < column) length += 1;
  return length;
}

// an indentation as wide as asked: spaces, or as many tabs as fit, then spaces
export const leadWrite = (column, isTab = false) => (isTab ? '\t'.repeat(Math.floor(column / TAB_SIZE)) + ' '.repeat(column % TAB_SIZE) : ' '.repeat(column));

// a line without the first columns of its indentation
export function leadCut(text, column) {
  const length = leadLengthGet(text);
  if (!text.slice(0, length).includes('\t')) return text.slice(Math.min(length, column));
  return leadWrite(Math.max(0, columnGet(text, length) - column)) + text.slice(length);
}

// the change that moves the text of a line by columns, or null when it stays:
// { from, to?, insert? }. A line indented with tabs stays so where the move
// allows it; isTab: one that is not yet is written with them
export function lineShiftGet(line, delta, { isTab = false } = {}) {
  const length = leadLengthGet(line.text);
  const lead = line.text.slice(0, length);
  const column = columnGet(lead);
  const columnNew = Math.max(0, column + delta);
  if (columnNew === column) return null;
  if (!lead.includes('\t') && !isTab) {
    return columnNew > column ? { from: line.from, insert: ' '.repeat(columnNew - column) } : { from: line.from, to: line.from + column - columnNew };
  }
  const tabCount = Math.abs(columnNew - column) / TAB_SIZE;
  if (Number.isInteger(tabCount) && lead.includes('\t')) {
    if (columnNew > column) return { from: line.from, insert: '\t'.repeat(tabCount) };
    if (lead.startsWith('\t'.repeat(tabCount))) return { from: line.from, to: line.from + tabCount };
  }
  return { from: line.from, to: line.from + length, insert: leadWrite(columnNew, isTab || lead.startsWith('\t')) };
}
