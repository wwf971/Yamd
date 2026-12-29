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
//     viewList,                        the ways it is displayed (below)
//     propDefineList,                  its properties, declared (below)
//     wideViewList,                    of the layout 'inline': its views (viewList) that take the whole
//                                      row, from edge to edge as a block (a tree of folders)
//     isWideGet(props, state),         the same asked of one instance, instead of wideViewList (a grid
//                                      set as wide as its row)
//     isNewEdited: false,              a new one put by the slash menu has its default edit open
//                                      at once (an address to type, the first key of a table)
//     hold,                            it holds things, dragged into it, out of it and inside it:
//                                      { take, put, move, placeAfter? }, pure functions on its data (drag/hold.js)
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
// press on the component opens it). Each is { name, label, description, isInBar }
// (isInBar: false: opened by the component or the slash menu, never offered):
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
// viewList: the ways a component is displayed, the first its default. Each
// is { name, label, description, icon }. A view is how one instance looks to
// whoever reads the document (a callout in full, or as one line; a picture,
// or an icon that opens it), so it is kept in the source of that instance:
// the prop "view" of its tag, "view=" of its marker, a props.view its form
// reads and writes. The component is told (config.view); the editor's bar
// offers the views as one switch, and writes the one chosen (the default is
// written by leaving the prop out). A component with one way of being
// displayed declares none.
// viewInBox: the name of the view that is its default where it has a box to
// itself (a cell of a grid: core/text-place.js); absent, the first.
// isLiveInBox: alone in such a box, it is drawn by what holds the box as the
// component itself, not as the read text of the box: so what it changes of
// itself there (propsChange) is written into the box. For a component that is
// worked where it stands (a document typed in its panel); the others are drawn
// as the text of the box is, read.
//
// editorExtension: what the component adds to the editor beside how it is drawn (CodeMirror
// extensions: an entry of the right-click menu that is about it, a key), or a function
// answering them (core/config.js editorExtensionOf). In the editor only where the component is
// in its config.
//
// isBlockLike: a component written in a line that reads as a block of its own (a folder, a
// grid, a document written in one line). What is about the blocks of a document (a feature of
// a host: core/feature.js) takes it as one, alone on its line or alone in a box.
//
// formListGet(props, { format, compByName }): what an instance may be written
// as instead, [{ name, label, description, text }]: the same thing as another
// component or as Markdown (a file that is a picture, as the picture). Offered
// after its views, under Display; one chosen takes its place in the text.
//
// propDefineList: the properties of a component, declared, so that something
// else than its own code knows them: the editor offers them in a small panel
// of its bar (Properties), a list of components shows them, a package says
// them in its manifest. Each is
//   { name, type, label, description, default, choiceList }
//   type   'text' | 'number' | 'boolean' | 'choice' (one of choiceList:
//          [{ value, label }] or plain values) | 'address' (where something
//          lies: a url, or a name the host resolves, config.assetUrlGet)
//   group  a title over it and those after it of the same group
// and of a number, so that it is dragged and stepped well (NumField.js):
//   min, max, step, unit     its bounds, what one step changes (0.05), a word after it (px)
//   shownGet(el)             what it is now on the page, when it is not written: el the
//                            element the component is drawn in
//   emptyLabel               what it then follows, in words ('as wide as it is')
//   wordList                 words it may be instead of a number, as one switch with it:
//                            [{ value, label, description }], the first of value undefined
//                            what it is when it is not written (Fit; 'full': Full; a number: Fixed)
//   whyDisabledGet(valueByName)   why it does nothing now ('' : it does): another property
//                            decides it
//   noteGet(value, el)       a word under it ('': none): what is drawn differs from what is set
// compPropRead(comp, props) answers the values of an instance by these
// declarations: a prop not written has its default, a written one its type.
// "view" needs no declaration: it is the view.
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
//              editModeList, view, viewList, propDefineList, isNew, place, label,
//              ChildrenRender, ChildrenEdit, liveConfig, assetUrlGet }
//            the document it is drawn in. isInline: it is drawn in a line (its
//            layout). isEditing: an edit of its own is open, editMode its
//            name ('' when none); editModeList: its modes. view: the name of
//            the view this instance is displayed in ('' for a component that
//            declares none); viewList: its views. isNew: it
//            is not in the text yet. ChildrenRender { text } draws Markdown the
//            way the document does (the children of an element); liveConfig is
//            the config of that document, for a component holding an editor of
//            its own
//   onEvent  what it asks of the document: it keeps no copy of its data, it
//            asks the text to change and is drawn again from the text
//              ('propsChange', { props })       its props, merged a key at a time (a
//                                               value undefined takes a prop away)
//              ('viewSet', { view })            the view of this instance, written
//                                               into its source
//              ('rawChange', { raw, props? })   the text of its marked block, or of
//                                               its Markdown form (props: those of the
//                                               form changed with it, one change)
//              ('childrenChange', { children }) what stands between its tags
//              ('sourceReveal')                 its source opened, in the room it took
//              ('remove')                       its source taken out of the text
//              ('sourceSet', { text })          another text in the place of its source, whole (what it
//                                               is written as instead): a text of several lines on lines
//                                               of its own, at its place in a list
//              ('editOpen', { mode? })          an edit opened: its default one, or
//                                               the mode named ('source': its source)
//              ('editEnd', { raw?, side?, isFocusKept? })   its own edit ended: with raw, that
//                                               data written (an empty one takes the
//                                               component away); without, nothing changes. The
//                                               caret goes after it (side 'before': before it);
//                                               isFocusKept: nowhere, the focus stays in it

import { TEXT_PLACE_BOX } from '../core/text-place.js';

export const COMP_LAYOUT_BLOCK = 'block';
export const COMP_LAYOUT_INLINE = 'inline';
// the edit mode that is the editor's own: the source opened
export const COMP_EDIT_SOURCE = 'source';
// the prop of an instance that says its view
export const COMP_VIEW_PROP = 'view';
export const COMP_PROP_TYPE_LIST = Object.freeze(['text', 'number', 'boolean', 'choice', 'address']);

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
    viewList: viewListCheck(options.viewList),
    viewInBox: (options.viewList || []).some((view) => view?.name === options.viewInBox) ? options.viewInBox : '',
    isLiveInBox: options.isLiveInBox === true,
    isBlockLike: options.isBlockLike === true,
    editorExtension: options.editorExtension || undefined,
    formListGet: typeof options.formListGet === 'function' ? options.formListGet : undefined,
    propDefineList: propDefineListCheck(options.propDefineList),
    isNewEdited: options.isNewEdited === true,
    wideViewList: Array.isArray(options.wideViewList) ? options.wideViewList.map(String) : [],
    isWideGet: typeof options.isWideGet === 'function' ? options.isWideGet : undefined,
    hold: options.hold ? holdCheck(options.hold) : undefined,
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

function holdCheck(hold) {
  for (const name of ['take', 'put', 'move']) if (typeof hold[name] !== 'function') throw new Error(`compDefine: what holds things needs take, put and move ("${name}" is missing)`);
  if (hold.placeAfter !== undefined && typeof hold.placeAfter !== 'function') throw new Error('compDefine: placeAfter of what holds things is a function');
  return Object.freeze({ take: hold.take, put: hold.put, move: hold.move, ...(hold.placeAfter ? { placeAfter: hold.placeAfter } : {}) });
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
    return Object.freeze({ name, label: String(mode.label || name), description: String(mode.description || ''), isInBar: mode.isInBar !== false });
  }));
}

function viewListCheck(viewList) {
  if (!Array.isArray(viewList) || viewList.length === 0) return Object.freeze([]);
  const nameSet = new Set();
  return Object.freeze(viewList.map((view) => {
    const name = String(view?.name || '');
    if (!/^[\w-]+$/.test(name) || nameSet.has(name)) throw new Error(`compDefine: a view needs a name of its own, one word ("${name}")`);
    nameSet.add(name);
    return Object.freeze({ name, label: String(view.label || name), description: String(view.description || ''), icon: view.icon });
  }));
}

function propDefineListCheck(propDefineList) {
  if (!Array.isArray(propDefineList) || propDefineList.length === 0) return Object.freeze([]);
  const nameSet = new Set();
  return Object.freeze(propDefineList.map((define) => {
    const name = String(define?.name || '');
    if (!/^[A-Za-z_][\w-]*$/.test(name) || nameSet.has(name) || name === COMP_VIEW_PROP) throw new Error(`compDefine: a property needs a name of its own, not "view" ("${name}")`);
    nameSet.add(name);
    const type = COMP_PROP_TYPE_LIST.includes(define.type) ? define.type : 'text';
    const choiceList = type === 'choice'
      ? Object.freeze((define.choiceList || []).map((choice) => (choice && typeof choice === 'object'
        ? Object.freeze({ value: choice.value, label: String(choice.label ?? choice.value) })
        : Object.freeze({ value: choice, label: String(choice) }))))
      : undefined;
    if (type === 'choice' && choiceList.length === 0) throw new Error(`compDefine: the property "${name}" is a choice of nothing`);
    return Object.freeze({
      name, type, label: String(define.label || name), description: String(define.description || ''),
      default: define.default,
      ...Object.fromEntries(['group', 'unit', 'emptyLabel'].filter((key) => define[key]).map((key) => [key, String(define[key])])),
      ...Object.fromEntries(['min', 'max', 'step'].filter((key) => type === 'number' && Number.isFinite(define[key])).map((key) => [key, define[key]])),
      ...(type === 'number' && Array.isArray(define.wordList) ? { wordList: Object.freeze(define.wordList.map((word) => Object.freeze({ value: word.value, label: String(word.label), description: String(word.description || '') }))) } : {}),
      ...Object.fromEntries(['shownGet', 'whyDisabledGet', 'noteGet'].filter((key) => typeof define[key] === 'function').map((key) => [key, define[key]])),
      ...(choiceList ? { choiceList } : {}),
    });
  }));
}

// the view an instance is displayed in: what its props say when that is one
// of the views of the component, else the first; '' for a component with none
// textPlace: where it stands (core/text-place.js); in a box of its own (a cell of a grid) a component
// may have another default (viewInBox)
export function compViewGet(comp, props, textPlace = '') {
  const viewList = comp?.viewList || [];
  if (viewList.length === 0) return '';
  const written = props ? props[COMP_VIEW_PROP] : undefined;
  return viewList.some((view) => view.name === written) ? written : compViewDefaultGet(comp, textPlace);
}

export const compViewDefaultGet = (comp, textPlace = '') => (textPlace === TEXT_PLACE_BOX && comp.viewInBox ? comp.viewInBox : comp.viewList[0]?.name ?? '');

// whether an instance of the layout 'inline' takes the whole row
//   state   the editor's, for a component whose props do not say it alone: what it shows is kept elsewhere, and
//           may take a row or be as small as a word (absent: asked of no document)
export const compWideIs = (comp, props, state) => (comp.isWideGet ? comp.isWideGet(props || {}, state) === true : comp.wideViewList.includes(compViewGet(comp, props)));

// one value as a declaration of a property reads it: what is not written, or
// not of its type, is its default
function propValueRead(define, value) {
  if (value === undefined || value === null) return define.default;
  if (define.type === 'boolean') {
    if (value === true || value === '' || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return define.default;
  }
  if (define.type === 'number') {
    if (define.wordList?.some((word) => word.value === value)) return value;
    const number = typeof value === 'number' ? value : Number(String(value).trim());
    return String(value).trim() !== '' && Number.isFinite(number) ? number : define.default;
  }
  if (define.type === 'choice') {
    const choice = define.choiceList.find((one) => one.value === value || String(one.value) === String(value));
    return choice ? choice.value : define.default;
  }
  // a text or an address; an expression of the source is not a value the editor knows
  if (typeof value === 'object') return define.default;
  return String(value);
}

// the properties of an instance by the declarations of its component:
// { name: value }, each written one of its type, each other one its default.
// props not declared are left out (data.props still has them)
export function compPropRead(comp, props) {
  const result = {};
  for (const define of comp?.propDefineList || []) result[define.name] = propValueRead(define, props ? props[define.name] : undefined);
  return result;
}

// the edit modes a component draws itself (all but the source)
export const compEditModeOwnList = (comp) => (comp?.editModeList || []).filter((mode) => mode.name !== COMP_EDIT_SOURCE);
// whether it offers its source to be typed
export const compSourceIsOffered = (comp) => (comp?.editModeList || []).some((mode) => mode.name === COMP_EDIT_SOURCE);
