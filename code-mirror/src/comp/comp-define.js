// Components: what a document names (a tag <Callout>, the marker comment
// <!--renderComp=StockTable-->, or a Markdown form of its own like $a^2$)
// and the editor draws in place of its source.
// Design: code-mirror/doc/mdx.md#components
//
//   compDefine(Callout, {
//     label: 'Callout',                what people read in menus
//     description: '…',
//     layout: 'block',                 how it stands among the text (below)
//     CompByMode: { view: CalloutRead },   another component in a document mode
//     slashName: 'callout',            typing /callout puts one at the caret
//     slashAliasList: ['note'],
//     sourceDefaultCreate(env),        the source of a new one: { text } as written,
//                                      { lang, raw, props } for the marker form;
//                                      undefined: none there. env = { compName, docFormat }
//     form,                            optional: a Markdown form of its own (below)
//     isEditOwn: false,                it edits its data itself, where it stands (below)
//     editModeList,                    the ways it is edited (below)
//   })
//
// layout
//   'block'    it takes the width of its place, on a row of its own (a callout,
//              a table): written on lines of its own, a new one is put there
//   'inline'   it is as wide as it draws, and stands in a line of text (a
//              counter, a badge, a formula): a new one is put at the caret.
//              written alone on a line, it is drawn the same: as wide as it
//              draws, the caret right after it, and text typed there goes on
//              in its line
//
// form: a component may be named by a form of Markdown's own instead of a
// tag, so that a renderer that knows nothing of it still shows its text
// ($a^2$ is a formula everywhere):
//   { nodeList: ['InlineMath'],        the nodes of the syntax tree it is for
//     read(node, context) -> { raw, props?, parsed? } | undefined
//                                      its data, from a node: undefined, not one of it.
//                                      parsed: what is read to draw it (never written)
//     write({ raw, props }) -> text,   the text of the form for its data
//     isLineAfterTaken }               optional: Markdown reads the line right under it
//                                      as more of it (a table takes it as a row): it
//                                      owns the blank line that ends it, and what is
//                                      typed after it goes after that line (core/unit.js)
//
// isEditOwn: the component changes its data itself, in place (a formula
// with its field below it). The editor tells it when it is edited
// (config.isEditing) and writes what it answers; its source is never shown.
// A new one is put at the caret with its edit open and no data, and written
// only when its edit ends with data (slash, and slashEffect.compEdit).
//
// editModeList: the ways a component is edited, the first its default (a
// press on the component opens it). Each is { name, label, description }:
//   'source'   the name of the editor's own: its source opened in the room
//              the component took (core/source.js), where it is typed as
//              text. a component that must stay what it is whatever is typed
//              (a table) does not offer it
//   any other  the component's own: the editor keeps it open
//              (comp/comp-edit.js) and tells the component (config.editMode),
//              and the component draws its edit itself, writing what is done
//              as it asks (rawChange, propsChange, …), so that it is always
//              written whole and right
// default: [{ name: 'edit' }] for a component that edits itself (isEditOwn),
// else [{ name: 'source' }]. The editor's bar offers them, while the pointer
// is over the component: its own ones as one switch of states (View, then
// each), the source as a button.
//
// Opening an edit moves nothing (code-mirror/doc/README.md#nothing-moves-when-an-edit-opens):
// what an edit draws takes the room the component took, or floats over the
// page (a field below it, tools in the bar); only what is typed may change
// the size of a thing. The editor checks it and says so in the console.
//
// The component is given { data, config, onEvent }:
//
//   data     { compName, form: 'jsx' | 'comment' | 'markdown', props, children, raw, lang, parsed }
//            what its source says: the props of its tag (or of its marker),
//            what stands between its tags, the text of its marked block, the
//            raw text its Markdown form holds; parsed: what its form read of
//            the syntax tree to draw it, never written back
//   config   { mode, format, isReadOnly, isInline, isEditing, editMode,
//              editModeList, isNew, place, label, ChildrenRender, liveConfig }
//            the document it is drawn in. isInline: it is drawn in a line (its
//            layout). isEditing: an edit of its own is open, editMode its
//            name ('' when none); editModeList: its modes, isNew: it
//            is not in the text yet. ChildrenRender { text } draws Markdown the
//            way the document does (the children of an element); liveConfig is
//            the config of that document, for a component holding an editor of
//            its own
//   onEvent  what it asks of the document: it keeps no copy of its data, it
//            asks the text to change and is drawn again from the text
//              ('propsChange', { props })       its props, merged a key at a time
//              ('rawChange', { raw })           the text of its marked block, or of
//                                               its Markdown form
//              ('childrenChange', { children }) what stands between its tags
//              ('sourceReveal')                 its source opened, in the room it took
//              ('remove')                       its source taken out of the text
//              ('editOpen', { mode? })          an edit opened: its default one, or
//                                               the mode named ('source': its source)
//              ('editEnd', { raw? })            its own edit ended: with raw, that
//                                               data written (an empty one takes the
//                                               component away); without, nothing changes

export const COMP_LAYOUT_BLOCK = 'block';
export const COMP_LAYOUT_INLINE = 'inline';
// the edit mode that is the editor's own: the source opened
export const COMP_EDIT_SOURCE = 'source';

export function compDefine(CompRender, options = {}) {
  if (typeof CompRender !== 'function' && typeof CompRender !== 'object') throw new Error('compDefine: a component needs something to draw it');
  const form = options.form ? compFormCheck(options.form) : undefined;
  const layout = options.layout === COMP_LAYOUT_INLINE || options.isInline === true ? COMP_LAYOUT_INLINE : COMP_LAYOUT_BLOCK;
  return Object.freeze({
    CompRender,
    CompByMode: options.CompByMode || {},
    label: options.label || '',
    description: options.description || '',
    layout,
    // what layout says for the code that asks it this way
    isInline: layout === COMP_LAYOUT_INLINE,
    form,
    isEditOwn: options.isEditOwn === true,
    editModeList: editModeListCheck(options),
    slashName: options.slashName ? String(options.slashName) : '',
    slashAliasList: Array.isArray(options.slashAliasList) ? options.slashAliasList.map(String) : [],
    sourceDefaultCreate: typeof options.sourceDefaultCreate === 'function' ? options.sourceDefaultCreate : undefined,
    icon: options.icon,
  });
}

function compFormCheck(form) {
  const nodeList = Array.isArray(form.nodeList) ? form.nodeList.map(String) : [];
  if (nodeList.length === 0 || typeof form.read !== 'function' || typeof form.write !== 'function') {
    throw new Error('compDefine: a form needs nodeList, read and write');
  }
  return Object.freeze({ nodeList, read: form.read, write: form.write, isLineAfterTaken: form.isLineAfterTaken === true });
}

function editModeListCheck(options) {
  const list = Array.isArray(options.editModeList) && options.editModeList.length > 0
    ? options.editModeList
    : [options.isEditOwn === true ? { name: 'edit', label: 'Edit' } : { name: COMP_EDIT_SOURCE, label: 'Source' }];
  const nameSet = new Set();
  return Object.freeze(list.map((mode) => {
    const name = String(mode?.name || '');
    if (!name || nameSet.has(name)) throw new Error(`compDefine: an edit mode needs a name of its own ("${name}")`);
    nameSet.add(name);
    return Object.freeze({ name, label: String(mode.label || name), description: String(mode.description || '') });
  }));
}

// the edit modes a component draws itself (all but the source)
export const compEditModeOwnList = (comp) => (comp?.editModeList || []).filter((mode) => mode.name !== COMP_EDIT_SOURCE);
// whether it offers its source to be typed
export const compSourceIsOffered = (comp) => (comp?.editModeList || []).some((mode) => mode.name === COMP_EDIT_SOURCE);
