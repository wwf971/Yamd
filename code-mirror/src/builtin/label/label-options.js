// What the components shown as a label or expanded are, without how they are
// drawn (TextPanel.jsx, UrlLink.jsx): their names, views, properties, edit
// modes and the source of a new one, and what their data says. Kept apart
// from React so that it loads in node. Design: ./label.md
//
//   <TextPanel title="Notes">first **point**<br />a second line</TextPanel>
//   <UrlLink title="React docs" url="https://react.dev" view="expanded" />

export const TEXT_PANEL = 'TextPanel';
export const URL_LINK = 'UrlLink';

// the views of both: a label in the line, which opens what it holds in a
// panel floating under it; or expanded, what it holds under a title line
export const LABEL_VIEW_LABEL = 'label';
export const LABEL_VIEW_EXPANDED = 'expanded';

export const labelViewList = Object.freeze([
  { name: LABEL_VIEW_LABEL, label: 'Label', description: 'its title in the line; a press opens it' },
  { name: LABEL_VIEW_EXPANDED, label: 'Expanded', description: 'a title line, what it holds under it' },
]);

// the edit of the title and the address of a link, where they are shown
export const URL_LINK_EDIT_FIELDS = 'fields';

// the edit of the text of a text panel: a field of one line, its line breaks <br />
export const TEXT_PANEL_EDIT_TEXT = 'text';

export const textPanelPropDefineList = Object.freeze([
  { name: 'title', type: 'text', label: 'Title', default: '', description: 'what the panel is about: the label in the line, the title line when expanded' },
]);

export const urlLinkPropDefineList = Object.freeze([
  { name: 'title', type: 'text', label: 'Title', default: '', description: 'what the address leads to; left empty, the name of its site' },
  { name: 'url', type: 'address', label: 'Address', default: '', description: 'where it leads: https://…' },
]);

export const textPanelOptions = Object.freeze({
  label: 'Text panel',
  description: 'a title in the line that opens a short text: styles, formulas, components of one line',
  layout: 'inline',
  viewList: labelViewList,
  propDefineList: textPanelPropDefineList,
  editModeList: [
    { name: TEXT_PANEL_EDIT_TEXT, label: 'Text', description: 'type its text in a field; Enter breaks the line' },
    { name: 'source', label: 'Source' },
  ],
  slashName: 'panel',
  slashAliasList: ['text-panel', 'textpanel'],
  // an element of MDX: written in a line, its text one line between its tags
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: `<${TEXT_PANEL} title="Note">Write the text here.</${TEXT_PANEL}>` } : undefined),
});

export const urlLinkOptions = Object.freeze({
  label: 'URL',
  description: 'an address with a title: a label in the line, or a card with its address',
  layout: 'inline',
  viewList: labelViewList,
  propDefineList: urlLinkPropDefineList,
  editModeList: [
    { name: URL_LINK_EDIT_FIELDS, label: 'Edit', description: 'type its title and its address where they are shown' },
    { name: 'source', label: 'Source' },
  ],
  slashName: 'url',
  slashAliasList: ['link', 'urllink', 'bookmark'],
  isNewEdited: true,
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: `<${URL_LINK} title="" url="" />` } : undefined),
});

// the text a text panel holds: what stands between its tags (or the code its
// marker names, in a Markdown document)
export function textPanelTextGet(data) {
  return String((data?.form === 'comment' ? data.raw : data?.children) ?? '');
}

// what is opened in a new tab of the browser: an address of the web or of
// mail. Anything else (javascript:, a name the page does not know) is shown
// and never followed
export function urlOpenableIs(url) {
  return /^(https?:\/\/|mailto:)\S+$/i.test(String(url ?? '').trim());
}

// what a link without a title is called: the name of its site (without
// www.), or the address as written
export function urlNameGet(url) {
  const text = String(url ?? '').trim();
  const host = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i.exec(text)?.[1];
  if (host) return host.replace(/^www\./i, '');
  return text.replace(/^mailto:/i, '');
}
