// What the two values to copy are, without how they are drawn (ValueChip.jsx):
// their names, edit modes and the source of a new one. Kept apart from React
// so that it loads in node. Design: ./copy-value.md
//
//   <CopyText text="npm install react" />
//   <Password value="correct horse" />

export const COPY_TEXT = 'CopyText';
export const PASSWORD = 'Password';

// the edit of the value, where it is shown
export const VALUE_EDIT = 'value';

// a value not shown: always as long, so its length is not told
export const VALUE_MASK = '••••••••';

const newSourceOf = (text) => ({ docFormat }) => (docFormat === 'mdx' ? { text } : undefined);

export const copyTextOptions = Object.freeze({
  label: 'Text to copy',
  description: 'one line of text with a button that copies it',
  layout: 'inline',
  propDefineList: [{ name: 'text', type: 'text', label: 'Text', default: '', description: 'what is shown, and copied' }],
  editModeList: [
    { name: VALUE_EDIT, label: 'Edit', description: 'type the text where it is shown' },
    { name: 'source', label: 'Source' },
  ],
  slashName: 'copy',
  slashAliasList: ['copy-text', 'copytext', 'string', 'snippet'],
  isNewEdited: true,
  sourceDefaultCreate: newSourceOf(`<${COPY_TEXT} text="" />`),
});

// no property and no source offered: both would show it without Show being pressed
export const passwordOptions = Object.freeze({
  label: 'Password',
  description: 'one line not shown until Show is pressed, with a button that copies it',
  layout: 'inline',
  editModeList: [{ name: VALUE_EDIT, label: 'Edit', description: 'type it where it stands' }],
  slashName: 'password',
  slashAliasList: ['secret', 'pw'],
  isNewEdited: true,
  sourceDefaultCreate: newSourceOf(`<${PASSWORD} value="" />`),
});

// the value a tag holds, a text whatever was written (value={123})
export const valueTextGet = (props, name) => (props?.[name] === undefined || props[name] === null || typeof props[name] === 'object' ? '' : String(props[name]));
