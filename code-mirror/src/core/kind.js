// Kinds: what a parsed piece of the text is, and how it is drawn.
// Design: code-mirror/doc/kind.md
//
// The text of a document is parsed into a syntax tree (the syntaxes of the
// config decide its nodes). A kind takes nodes of the tree and says two
// things about each:
//
//   read(node, context) -> data | undefined    what this node is, as a thing of
//                                              this kind (undefined: not one)
//   draw(thing, context) -> parts              how the thing is drawn now
//
// A thing is { kind, from, to, data, place }. Its parts are the vocabulary
// of drawing (the `part` constructors below); the text under them never
// changes because of how it is drawn.
//
//   kindDefine({
//     name: 'heading',
//     layer: 'block',                  'block': a thing of whole lines, read over the
//                                      whole document; 'inline': a thing in a line,
//                                      read where the document is on screen
//     nodeList: ['ATXHeading1', …],    the tree nodes it is read from
//     read(node, context),             optional: default, every such node is one
//     reveal: 'line',                  when its source shows instead of its drawing:
//                                      'never' | 'caret' (the selection touches it)
//                                      | 'line' (the selection is on its lines)
//                                      | 'source' (it was opened: a thing drawn as one
//                                      unit, core/source.js)
//     revealByMode: { view: 'never' }, another policy in a document mode
//     isAtomic: true,                  with 'caret': a selection covering all of it keeps it drawn
//     draw(thing, context),            its parts; context.isRevealed says which state
//     drawByMode: { review: fn },      another drawing in a document mode
//     frame(thing, context),           optional: what of its text is its frame, kept
//                                      whole while it lives (core/frame.js):
//                                      { partList: [[from, to], …], contentFrom, contentTo,
//                                        isEmptyKept }
//     isInLine(data, context),         optional: whether what read answered is drawn in the line of
//                                      the text it stands against, though it has lines of its own in
//                                      the text (a code block shown as a label: core/in-line.js)
//     link(thing) -> { href, hrefFrom, hrefTo, linkKind },   optional: it is a link,
//                                      whose address the bar shows and sets
//     style: { label, mark, key, icon },   optional: it is a style of text that a
//                                      selection is given and taken away
//                                      (style/style-command.js): the bar has a button
//                                      for it, its key toggles it
//     editorExtension,                 optional: what the kind adds to the editor beside its
//                                      drawing (CodeMirror extensions: its keys, its state), or
//                                      a function answering them (core/config.js editorExtensionOf)
//   })

export const KIND_LAYER_BLOCK = 'block';
export const KIND_LAYER_INLINE = 'inline';

export const REVEAL_NEVER = 'never';
export const REVEAL_CARET = 'caret';
export const REVEAL_LINE = 'line';
export const REVEAL_SOURCE = 'source';
export const REVEAL_ALWAYS = 'always';

export function kindDefine(options) {
  const name = String(options?.name || '').trim();
  if (!name) throw new Error('kindDefine: a kind needs a name');
  const layer = options.layer === KIND_LAYER_BLOCK ? KIND_LAYER_BLOCK : KIND_LAYER_INLINE;
  const nodeList = Array.isArray(options.nodeList) ? options.nodeList.map(String) : [];
  if (nodeList.length === 0) throw new Error(`kindDefine: the kind "${name}" names no node`);
  return Object.freeze({
    name,
    layer,
    nodeList,
    read: typeof options.read === 'function' ? options.read : undefined,
    reveal: options.reveal || REVEAL_NEVER,
    revealByMode: options.revealByMode || {},
    isAtomic: options.isAtomic === true,
    draw: typeof options.draw === 'function' ? options.draw : undefined,
    drawByMode: options.drawByMode || {},
    frame: typeof options.frame === 'function' ? options.frame : undefined,
    isInLine: typeof options.isInLine === 'function' ? options.isInLine : undefined,
    link: typeof options.link === 'function' ? options.link : undefined,
    style: options.style ? Object.freeze({ name, ...options.style }) : undefined,
    editorExtension: options.editorExtension || undefined,
  });
}

// The parts a drawing is made of. Positions are positions of the text.
export const part = Object.freeze({
  // a class (and attributes) on a range of text
  mark: (from, to, spec = {}) => ({ type: 'mark', from, to, spec }),
  // a range of text not shown. it takes no room, so the caret at its start
  // and at its end stand at one place on the screen; caret says which of the
  // two the caret is put at (core/caret.js):
  //   'before'   before it: the marks of a style (what is typed at the end of
  //              bold text is bold, at its start is not)
  //   'after'    after it: what leads a line (the indentation of an item, the
  //              # of a heading); the caret never stands before it
  // isRemovable: Backspace right after it takes it away whole (the # of a heading)
  // isIndent: it is the indentation of a line of an item: Backspace right after
  // it joins the line to the one above, never takes the line out of the item
  // isEndStop: its end is a place of its own, though drawn at the same place:
  // after a unit drawn as lines (a code block, its closing fence hidden), after a
  // thing in a line drawn with an edge (inline code: the caret is drawn past the
  // edge, core/caret.js). the arrow keys stop there; a press, Up, Down, Home and
  // End do not
  // stopList: other positions of its chain that are places of their own for
  // the arrow keys (before a code block: the start of its line)
  // isBlankLine: an empty line the text needs, no line on the page; isBeforeDash:
  // it is needed only as long as the line under it is dashes (core/blank-keep.js)
  hide: (from, to, { caret = 'before', isRemovable = false, isIndent = false, isEndStop = false, isBlankLine = false, isBeforeDash = false, stopList = [] } = {}) => ({ type: 'hide', from, to, caret, isRemovable, isIndent, isEndStop, isBlankLine, isBeforeDash, stopList }),
  // a widget in place of a range of text; from === to puts it at a position
  // (side: before or after what stands there). caret 'after': it leads its
  // line, the caret never stands before it (the bullet of an item, the box of
  // a task); isRemovable as for hide
  widget: (from, to, widget, { side = 1, caret, isRemovable = false } = {}) => ({ type: 'widget', from, to, widget, side, caret, isRemovable }),
  // a class (and attributes) on every line the range touches
  line: (from, to, spec = {}) => ({ type: 'line', from, to, spec }),
  // a widget in place of whole lines
  block: (from, to, widget) => ({ type: 'block', from, to, widget }),
  // a range the caret steps over as one, drawn as it is (the fixed parts of a tag)
  atom: (from, to) => ({ type: 'atom', from, to }),
  // a widget between lines: before the line of the position, or after it
  blockInsert: (pos, widget, { side = 1 } = {}) => ({ type: 'blockInsert', from: pos, to: pos, widget, side }),
  // a unit drawn as lines (a code block): nothing drawn, the range edited as
  // one, as a widget on a row of its own is (core/unit.js); to is where the
  // caret stands after it
  unit: (from, to, { type = '' } = {}) => ({ type: 'unit', from, to, unitType: type }),
});

// the kinds of a config indexed by layer and node name; among the kinds of a
// node, the one defined last is asked first, so a host's kind comes before a
// default one of the same node
export function kindIndexBuild(kindList) {
  const index = { [KIND_LAYER_BLOCK]: {}, [KIND_LAYER_INLINE]: {} };
  const kindByName = {};
  for (const kind of kindList || []) kindByName[kind.name] = kind;
  // a kind defined again under a name replaces the earlier one
  const kindListUnique = (kindList || []).filter((kind) => kindByName[kind.name] === kind);
  for (const kind of kindListUnique) {
    for (const nodeName of kind.nodeList) {
      const list = index[kind.layer][nodeName] || (index[kind.layer][nodeName] = []);
      list.unshift(kind);
    }
  }
  return { kindByNode: index, kindByName };
}
