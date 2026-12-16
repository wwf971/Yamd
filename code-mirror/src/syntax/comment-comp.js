// The marker comment of a component, in a Markdown document:
//
//   <!--renderComp=StockTable,layout=compact-->
//   ```yaml
//   …the data of the block…
//   ```
//
// A comment naming a component, directly before a block (or, in a line,
// before inline code), marks that block as the data of the component. A
// renderer that knows no components shows the block as it is.

const MARKER = /^<!--\s*renderComp=([A-Za-z_][\w.-]*)((?:,[^,=]+=[^,]*)*)\s*-->$/;

// the marker a comment is: { compName, props }, or undefined
export function commentCompRead(text) {
  const match = MARKER.exec(String(text ?? '').trim());
  if (!match) return undefined;
  const props = {};
  for (const pair of match[2].split(',')) {
    const index = pair.indexOf('=');
    if (index <= 0) continue;
    props[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
  }
  return { compName: match[1], props };
}

export function commentCompWrite(compName, props) {
  const pairList = Object.entries(props || {})
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([name, value]) => `,${name}=${String(value)}`);
  return `<!--renderComp=${compName}${pairList.join('')}-->`;
}

// a block of a component in the marker form, as lines of text
//   { compName, props, lang, raw }
export function commentCompBlockWrite({ compName, props, lang = 'yaml', raw = '' }) {
  const text = String(raw ?? '');
  let fence = '```';
  // longer than any run of backquotes a line of the data starts with
  for (const line of text.split('\n')) {
    const run = /^\s*(`+)/.exec(line)?.[1] || '';
    while (run.length >= fence.length) fence += '`';
  }
  return `${commentCompWrite(compName, props)}\n${fence}${lang}\n${text}\n${fence}`;
}
