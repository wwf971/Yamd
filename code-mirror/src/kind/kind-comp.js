// The kinds of components, and of what else MDX adds to a document
// (expressions, import and export lines). Design: code-mirror/doc/mdx.md
//
// A component is written in one of three forms:
//
//   <Callout type="info">            the JSX form, in an .mdx document:
//   some **text**                    data = { props, children }
//   </Callout>
//
//   <!--renderComp=StockTable-->     the marker form, in any document: a comment
//   ```yaml                          naming the component, then the block that is
//   rows: 3                          its data. data = { props, lang, raw }
//   ```
//
//   $a^2$                            a Markdown form of its own, that the component
//                                    declares (compDefine({ form })): data = { raw }.
//                                    each such component gets a kind of its own
//                                    (compFormKindListBuild)
//
// Drawn: the component in place of its source, as one unit, as its layout
// says: across its row (block), or as wide as it draws in its line (inline),
// also when it is written alone on a line. Its source is shown when it is
// opened by its Source button (core/source.js), in the room the component
// took; a component that edits itself is told so instead (comp-edit.js). A
// tag that names no component of the config is left as source.
//
// The tags of an element are its frame: of an open element, the props and
// what stands between the tags are typed, the frame is not
// (comp/comp-protect.js). A component is put into a document and taken out
// of it as a whole.

import { syntaxTree } from '@codemirror/language';
import { kindDefine, part, KIND_LAYER_BLOCK, KIND_LAYER_INLINE, REVEAL_SOURCE } from '../core/kind.js';
import { liveSourceIs, liveSourceOpenAt } from '../core/source.js';
import { compactViewIs } from '../comp/compact-view.js';
import { compEditClose, compEditGet, compEditOpen } from '../comp/comp-edit.js';
import { fileWaitListGet, pictureWaitListWithin, waitAsFile } from '../file-take/file-wait.js';
import { blockInsertGet } from '../list/list-command.js';
import { liveBlockThingListGet, liveExtraPartFacet, liveInLineListGet, liveUnitListGet, placeAtGet } from '../core/draw.js';
import { inLineOfWidgetGet, inLineRemoveChangeGet } from '../core/in-line-edit.js';
import { unitInsertSpecGet } from '../core/unit.js';
import { liveConfigGet, liveEventEmit } from '../core/config.js';
import { docPropGet } from '../core/doc-prop.js';
import { boxAloneIs, TEXT_PLACE_BOX, textPlaceGet } from '../core/text-place.js';
import { commentCompRead, commentCompWrite } from '../syntax/comment-comp.js';
import { jsxPropsRead, jsxTagScan, jsxTagWrite, JSX_TAG_CLOSE, JSX_TAG_SELF } from '../syntax/jsx-scan.js';
import { besideWordClassGet, blockPartBuild, changeShrink, inLinePartListBuild, fenceLinePartListGet, fenceRead, placeStyleGet } from './kind-util.js';
import { hiddenWidgetGet } from './kind-block.js';
import { compEditModeOwnList, compSourceIsOffered, compViewDefaultGet, compViewGet, COMP_EDIT_SOURCE, COMP_VIEW_PROP, compWideIs } from '../comp/comp-define.js';
import { compToolListGet, compToolRun } from '../comp/comp-tool.js';

const KIND_COMP = 'comp';
const KIND_COMP_INLINE = 'compInline';
// the kind of a component written in a Markdown form of its own: comp:{name}
const KIND_COMP_FORM_PREFIX = 'comp:';

// ---- reading ----

// the component a tag or a marker names: one written in a Markdown form of
// its own is named by its form only
function tagCompGet(context, name) {
  const comp = context.compGet(name);
  return comp && !comp.form ? comp : undefined;
}

// a block of a component, from the node it starts with
export function compBlockRead(node, context) {
  if (node.name === 'JsxBlock') return compJsxBlockRead(node, context);
  if (node.name === 'CommentBlock') return compMarkerBlockRead(node, node, context);
  if (node.name !== 'Paragraph') return undefined;
  // a paragraph that is one element and nothing else: <Note>a short text</Note>
  const first = node.firstChild;
  const last = node.lastChild;
  if (first?.name === 'JsxOpenTag' && first.from === node.from && last?.name === 'JsxCloseTag' && last.to === node.to) {
    const data = compJsxRead(first, last, context);
    return data && data.comp.layout !== 'inline' ? data : undefined;
  }
  // text ending with the marker of the block under it
  if (last?.name === 'Comment' && last.to === node.to) return compMarkerBlockRead(last, node, context);
  return undefined;
}

// the marker form: the comment, then the block it marks
//   comment   the comment node; anchor: the node whose next sibling is the block
function compMarkerBlockRead(comment, anchor, context) {
  const marker = commentCompRead(context.textGet(comment.from, comment.to));
  if (!marker) return undefined;
  const comp = tagCompGet(context, marker.compName);
  if (!comp) return undefined;
  const block = anchor.nextSibling;
  if (!block || (block.name !== 'FencedCode' && block.name !== 'Table')) return undefined;
  if (context.textGet(comment.to, block.from).trim() !== '') return undefined;
  const fence = block.name === 'FencedCode' ? fenceRead(block, context) : undefined;
  return {
    from: comment.from,
    to: block.to,
    form: 'comment',
    compName: marker.compName,
    comp,
    props: marker.props,
    lang: fence ? fence.lang : 'table',
    raw: fence ? fence.raw : context.textGet(block.from, block.to),
    markerFrom: comment.from,
    markerTo: comment.to,
    blockFrom: block.from,
    fence,
  };
}

export function compJsxBlockRead(node, context) {
  const tagNode = node.firstChild;
  if (!tagNode) return undefined;
  if (tagNode.name === 'JsxSelfTag') return compJsxRead(tagNode, undefined, context);
  if (tagNode.name !== 'JsxOpenTag') return undefined;
  const close = node.nextSibling?.name === 'JsxCloseTag' ? node.nextSibling : undefined;
  const data = compJsxRead(tagNode, close, context);
  if (!data) return undefined;
  if (!close) return { ...data, to: node.to, isBroken: true };
  return data;
}

// the JSX form: a tag alone, or an opening tag with its closing tag
function compJsxRead(tagNode, closeNode, context) {
  const tag = jsxTagScan(context.textGet(tagNode.from, tagNode.to), 0);
  if (!tag || tag.isIncomplete) return undefined;
  const comp = tagCompGet(context, tag.name);
  if (!comp) return undefined;
  const isSelf = tag.type === JSX_TAG_SELF;
  const data = {
    from: tagNode.from,
    to: closeNode ? closeNode.to : tagNode.to,
    form: 'jsx',
    compName: tag.name,
    comp,
    props: jsxPropsRead(tag.propList),
    tagFrom: tagNode.from,
    tagTo: tagNode.to,
    isSelf,
  };
  if (isSelf || !closeNode) return data;
  const line = context.doc.lineAt(tagNode.from);
  return {
    ...data,
    closeFrom: closeNode.from,
    closeTo: closeNode.to,
    indent: tagNode.from - line.from,
    children: childrenTextRead(context.textGet(tagNode.to, closeNode.from), tagNode.from - line.from),
  };
}

// what stands between two tags, as the text it is: on lines of its own, the
// indentation of the element taken off its lines
function childrenTextRead(text, indent) {
  if (!text.includes('\n')) return text.trim();
  const lineList = text.split('\n');
  if (lineList[0].trim() === '') lineList.shift();
  if (lineList.length > 0 && lineList[lineList.length - 1].trim() === '') lineList.pop();
  return lineList.map((line) => {
    let cut = 0;
    while (cut < indent && cut < line.length && (line[cut] === ' ' || line[cut] === '\t')) cut += 1;
    return line.slice(cut);
  }).join('\n');
}

// a component in a line, from the node it starts with
export function compInlineRead(node, context) {
  if (node.name === 'Comment') {
    const marker = commentCompRead(context.textGet(node.from, node.to));
    if (!marker) return undefined;
    const comp = tagCompGet(context, marker.compName);
    const code = node.nextSibling;
    if (!comp || !code || code.name !== 'InlineCode' || code.from !== node.to) return undefined;
    const markList = code.getChildren('CodeMark');
    if (markList.length < 2) return undefined;
    const codeFrom = markList[0].to;
    const codeTo = markList[markList.length - 1].from;
    return {
      from: node.from,
      to: code.to,
      form: 'comment',
      compName: marker.compName,
      comp,
      props: marker.props,
      lang: '',
      raw: context.textGet(codeFrom, codeTo),
      markerFrom: node.from,
      markerTo: node.to,
      codeFrom,
      codeTo,
    };
  }
  // the tags of an element on lines of its own are the block's
  if (node.parent?.name === 'JsxBlock') return undefined;
  if (node.name === 'JsxSelfTag') return compJsxRead(node, undefined, context);
  if (node.name !== 'JsxOpenTag') return undefined;
  let depth = 0;
  for (let sibling = node.nextSibling; sibling; sibling = sibling.nextSibling) {
    if (sibling.name === 'JsxOpenTag') depth += 1;
    else if (sibling.name === 'JsxCloseTag') {
      if (depth === 0) return compJsxRead(node, sibling, context);
      depth -= 1;
    }
  }
  return undefined;
}

// what it may be written as instead (compDefine formListGet): of a tag in a line alone
function compFormListGet(comp, form, props, { format, config }) {
  return form === 'jsx' && comp.layout === 'inline' && comp.formListGet ? comp.formListGet(props, { format, compByName: config.compByName }) : [];
}

// ---- drawing ----

//   isInline   drawn in a line, as wide as it draws (its layout, or where it is written)
function compWidgetGet(thing, context, { isInline = false } = {}) {
  const { comp, compName, form, props, raw, lang, children, parsed } = thing.data;
  const { mode, format } = context;
  const edit = compEditGet(context.state);
  const isNew = thing.isNew === true;
  const view = compViewGet(comp, props, textPlaceGet(context.state));
  const isEditing = Boolean(edit) && !context.modeDef.isReadOnly && edit.compName === compName && edit.from === thing.from && edit.isNew === isNew;
  const editMode = isEditing ? edit.mode || compEditModeOwnList(comp)[0]?.name || '' : '';
  // files on their way into a component that holds things (file-take/file-take.js)
  const waitList = comp.hold ? fileWaitListGet(context.state, thing.from) : undefined;
  // pictures on their way that stand in it already, as its own text (file-take/picture-arrive.js)
  const pictureWaitList = comp.hold ? pictureWaitListWithin(context.state, thing.from, thing.to) : undefined;
  // the switches the features of the editor offer in its bar (comp/comp-tool.js); none where nothing is changed
  const toolList = isNew || context.modeDef.isReadOnly ? [] : compToolListGet(context.state, { from: thing.from, to: thing.to, type: compName, comp });
  return {
    type: isInline ? KIND_COMP_INLINE : KIND_COMP,
    // the caret beside it (core/unit.js)
    isUnitInline: isInline,
    key: JSON.stringify([compName, form, props, raw, lang, children, mode, format, thing.place?.liDepth, editMode, waitList, pictureWaitList, toolList, boxAloneIs(context.state, thing.from, thing.to)]),
    className: `lv-comp${isInline ? ` lv-comp-inline${compWideIs(comp, props, context.state) ? ' lv-comp-wide' : ''}${besideWordClassGet(context, thing.from, thing.to)}` : ''}${isEditing ? ' is-editing' : ''}`,
    Comp: comp.CompByMode[mode] || comp.CompRender,
    // a component that edits itself has no bar of the editor's: what it draws has its own. Shown as a
    // label or an icon it draws its name alone, so the editor's bar stands above it as above any label
    // (Display: the way back). In a box of its own (a cell of a grid) the box offers what is offered
    isFramed: !comp.isEditOwn || (compactViewIs(view) && textPlaceGet(context.state) !== TEXT_PLACE_BOX),
    // Markdown reads the line under it as more of it: it owns the blank line ending it (core/unit.js)
    isLineAfterTaken: comp.form?.isLineAfterTaken === true,
    props: {
      data: { compName, form, props, raw, lang, children, parsed },
      config: {
        mode, format, isReadOnly: context.modeDef.isReadOnly, isInline, isEditing, editMode, isEditOwn: comp.isEditOwn,
        editModeList: comp.editModeList, isNew,
        // how this instance is displayed: what its source says, among the views of the component
        view, viewList: [...comp.viewList, ...compFormListGet(comp, form, props, context)], propDefineList: comp.propDefineList,
        place: thing.place, label: comp.label || compName, waitList, pictureWaitList, toolList,
        // it is alone in a box of its own (a cell of a grid: core/text-place.js)
        isBoxAlone: boxAloneIs(context.state, thing.from, thing.to),
      },
    },
    eventHandle: compEventHandle,
    textFallback: `<${compName}>`,
  };
}

// whether an instance written in a line takes its whole row, as it is displayed

// a component in a line, drawn. after one that takes its row, spaces that end the
// line would make an empty row of their own: they are hidden
function compInlinePartListGet(thing, context) {
  const partList = [part.widget(thing.from, thing.to, compWidgetGet(thing, context, { isInline: true }))];
  const { comp, props } = thing.data;
  const lineTo = context.doc.lineAt(thing.to).to;
  if (lineTo > thing.to && compWideIs(comp, props, context.state) && context.doc.sliceString(thing.to, lineTo).trim() === '') partList.push(part.hide(thing.to, lineTo));
  return partList;
}

// a component of a block form drawn: as wide as it draws when its layout is
// inline, else across its row
function compBlockPartListGet(thing, context) {
  if (thing.data.comp.layout === 'inline') return compInlinePartListGet(thing, context);
  return [blockPartBuild(context, thing.from, thing.to, compWidgetGet(thing, context)).part];
}

const kindComp = kindDefine({
  name: KIND_COMP,
  layer: KIND_LAYER_BLOCK,
  nodeList: ['JsxBlock', 'CommentBlock', 'Paragraph'],
  reveal: REVEAL_SOURCE,
  read: (node, context) => compBlockRead(node.node, context),
  draw(thing, context) {
    const { data } = thing;
    if (!context.isRevealed && !data.isBroken) return { partList: compBlockPartListGet(thing, context), isChildSkipped: true };
    if (data.form === 'comment') {
      const partList = [part.mark(data.markerFrom, data.markerTo, { class: 'lv-comment' })];
      if (data.fence) partList.push(...fenceLinePartListGet(data.fence, data.blockFrom, thing.to, true));
      else partList.push(part.line(data.blockFrom, thing.to, { class: 'lv-table-source' }));
      return { partList, isChildSkipped: true };
    }
    // the JSX form: its tags are drawn as tags (the inline kind jsxTag), its
    // children as the Markdown they are
    return { partList: [], isChildSkipped: false, isSiblingSkipped: false };
  },
});

const kindCompInline = kindDefine({
  name: KIND_COMP_INLINE,
  layer: KIND_LAYER_INLINE,
  nodeList: ['Comment', 'JsxSelfTag', 'JsxOpenTag'],
  reveal: REVEAL_SOURCE,
  read: (node, context) => compInlineRead(node.node, context),
  draw(thing, context) {
    const { data } = thing;
    if (!context.isRevealed) {
      return { partList: compInlinePartListGet(thing, context), isChildSkipped: true };
    }
    if (data.form === 'comment') return { partList: [part.mark(data.markerFrom, data.markerTo, { class: 'lv-comment' })], isSiblingSkipped: false };
    return { partList: jsxTagPartListGet(context, data.tagFrom, data.tagTo, true), isSiblingSkipped: false };
  },
});

// the parts of a tag that are its frame, not typed: "<Name " (with the
// space before its props), its closing ">" or "/>", and a closing tag
// whole. [[from, to], …]
export function jsxTagFixedListGet(text, from) {
  const tag = jsxTagScan(text, 0);
  if (!tag || tag.isIncomplete) return [];
  if (tag.type === JSX_TAG_CLOSE) return [[from, from + text.length]];
  // the space after the name goes with it: the props are typed after it
  const nameLength = 1 + tag.name.length + (/[ \t]/.test(text[1 + tag.name.length] || '') ? 1 : 0);
  return [[from, from + nameLength], [from + text.length - (tag.type === JSX_TAG_SELF ? 2 : 1), from + text.length]];
}

// a tag drawn as a tag; the frame of a component's tag is drawn fixed, and
// the caret steps over it
function jsxTagPartListGet(context, from, to, isComp) {
  const partList = [part.mark(from, to, { class: 'lv-jsx-tag' })];
  if (!isComp) return partList;
  for (const [fixedFrom, fixedTo] of jsxTagFixedListGet(context.textGet(from, to), from)) {
    partList.push(part.mark(fixedFrom, fixedTo, { class: 'lv-jsx-fixed' }));
    partList.push(part.atom(fixedFrom, fixedTo));
  }
  return partList;
}

// a tag that is no component of the config, or one of an element whose
// source is open: drawn as a tag
const kindJsxTag = kindDefine({
  name: 'jsxTag',
  layer: KIND_LAYER_INLINE,
  nodeList: ['JsxSelfTag', 'JsxOpenTag', 'JsxCloseTag'],
  read(node, context) {
    const tag = jsxTagScan(context.textGet(node.from, node.to), 0);
    return { isComp: Boolean(tag && !tag.isIncomplete && tagCompGet(context, tag.name)) };
  },
  draw: (thing, context) => jsxTagPartListGet(context, thing.from, thing.to, thing.data.isComp),
});

const expressionCommentIs = (text) => /^\{\s*\/\*[\s\S]*\*\/\s*\}$/.test(text);

// {an expression} in a line. {/* a comment */} is a comment: dimmed while
// the document is edited, not there where it is only read
const kindExpression = kindDefine({
  name: 'mdxExpression',
  layer: KIND_LAYER_INLINE,
  nodeList: ['MdxExpression'],
  read: (node, context) => ({ isComment: expressionCommentIs(context.textGet(node.from, node.to)) }),
  draw(thing, context) {
    if (!thing.data.isComment) return { partList: [part.mark(thing.from, thing.to, { class: 'lv-jsx-tag' })], isChildSkipped: true };
    if (context.modeDef.isReadOnly) return { partList: [part.hide(thing.from, thing.to)], isChildSkipped: true };
    return { partList: [part.mark(thing.from, thing.to, { class: 'lv-comment' })], isChildSkipped: true };
  },
});

// {an expression} and import / export on lines of their own: code while the
// document is edited; where it is only read, comments and imports are not there
const kindMdxFlow = kindDefine({
  name: 'mdxFlow',
  layer: KIND_LAYER_BLOCK,
  nodeList: ['MdxFlowExpression', 'MdxEsm'],
  read: (node, context) => ({
    isCode: node.name === 'MdxEsm' || !expressionCommentIs(context.textGet(node.from, node.to)),
    isEsm: node.name === 'MdxEsm',
  }),
  draw(thing, context) {
    const { isCode, isEsm } = thing.data;
    if (context.modeDef.isReadOnly && (isEsm || !isCode)) {
      return { partList: [blockPartBuild(context, thing.from, thing.to, hiddenWidgetGet()).part], isChildSkipped: true };
    }
    return [part.line(thing.from, thing.to, { class: isCode ? 'lv-esm-line' : 'lv-comment-line' })];
  },
});

// the kind of components comes last: it is asked first for the nodes it
// shares with the plain kinds (a comment, a paragraph)
export const kindListComp = [kindJsxTag, kindExpression, kindMdxFlow, kindComp, kindCompInline];

// ---- components of a Markdown form of their own ----

// a node read as a component of a form: the data a widget draws, or undefined
function compFormRead(compName, comp, node, context) {
  const read = comp.form.read(node, context);
  if (!read) return undefined;
  return {
    from: read.from ?? node.from,
    to: read.to ?? node.to,
    form: 'markdown',
    compName,
    comp,
    props: read.props || {},
    raw: String(read.raw ?? ''),
    lang: read.lang || '',
    parsed: read.parsed,
  };
}

const inLineIs = ({ comp, props, from, to }, context) => compactViewIs(compViewGet(comp, props)) && !liveSourceIs(context.state, from, to);

// the kinds of the components of a config that have a form: each reads the
// nodes of its form, in the layer of its layout. they are put after every
// other kind, so they are asked first: a host's formula component draws "$…$"
// in place of the plain kind of math
export function compFormKindListBuild(compByName) {
  const kindList = [];
  for (const [compName, comp] of Object.entries(compByName || {})) {
    if (!comp || !comp.form) continue;
    const isBlock = comp.layout !== 'inline';
    kindList.push(kindDefine({
      name: `${KIND_COMP_FORM_PREFIX}${compName}`,
      layer: isBlock ? KIND_LAYER_BLOCK : KIND_LAYER_INLINE,
      nodeList: comp.form.nodeList,
      // its source is opened by its Source button; one that does not offer
      // its source (it edits itself, or must stay what it is) never shows it
      reveal: compSourceIsOffered(comp) ? REVEAL_SOURCE : 'never',
      // as a label or an icon, in the line of what it stands against
      isInLine: isBlock ? (data, context) => inLineIs(data, context) : undefined,
      read: (node, context) => compFormRead(compName, comp, node.node, context),
      draw(thing, context) {
        if (context.isRevealed) {
          return {
            partList: [isBlock ? part.line(thing.from, thing.to, { class: 'lv-table-source' }) : part.mark(thing.from, thing.to, { class: 'lv-syntax' })],
            isChildSkipped: true,
          };
        }
        if (!isBlock) return { partList: compInlinePartListGet(thing, context), isChildSkipped: true };
        // a form that takes the line under it as more of it (a table) is
        // apart from what follows by a blank line, which it owns and draws
        // nothing for: what is typed after it stands right under it
        const partListInLine = inLineIs(thing.data, context) ? inLinePartListBuild(context, thing.from, thing.to, compWidgetGet(thing, context, { isInline: true })) : null;
        if (partListInLine) return { partList: partListInLine, isChildSkipped: true };
        const { doc } = context;
        const lineLast = doc.lineAt(thing.to);
        const lineAfter = lineLast.number < doc.lines ? doc.line(lineLast.number + 1) : undefined;
        const unitTo = comp.form.isLineAfterTaken && lineAfter && lineAfter.text.trim() === '' ? lineAfter.to : thing.to;
        return { partList: [blockPartBuild(context, thing.from, unitTo, compWidgetGet(thing, context)).part], isChildSkipped: true };
      },
    }));
  }
  return kindList;
}

// a component put at the caret and not written yet (comp-edit.js, isNew):
// drawn where it will stand, with its edit open
function compNewPartListGet(context, layer) {
  const edit = compEditGet(context.state);
  if (!edit || !edit.isNew || context.modeDef.isReadOnly) return [];
  const comp = context.compGet(edit.compName);
  if (!comp) return [];
  const isBlock = edit.isBlock === true;
  if ((layer === KIND_LAYER_BLOCK) !== isBlock) return [];
  const thing = {
    from: edit.from,
    to: edit.from,
    isNew: true,
    place: placeAtGet(context.state, edit.from),
    data: { comp, compName: edit.compName, form: comp.form ? 'markdown' : 'jsx', props: {}, raw: '', lang: '' },
  };
  if (!isBlock) return [part.widget(edit.from, edit.from, compWidgetGet(thing, context, { isInline: true }), { side: 1 })];
  const widget = compWidgetGet(thing, context);
  return [part.blockInsert(edit.from, { ...widget, className: `${widget.className} lv-block`, style: placeStyleGet(thing.place) })];
}

export const compNewPartExtension = liveExtraPartFacet.of(compNewPartListGet);

// ---- what a component asks of the document ----

function contextOfState(state) {
  const config = liveConfigGet(state);
  const { doc } = state;
  return { state, doc, config, textGet: (from, to) => doc.sliceString(from, to), compGet: (name) => config.compByName[name] };
}

// the component drawn in an element, read again from the text as it is now:
// { from, to, isBlock, data }, or undefined when it is no longer there
export function compThingFind(view, el) {
  return view.contentDOM.contains(el) ? compThingFindAt(view.state, view.posAtDOM(el)) : undefined;
}

// the component that stands at a position of the text (where its widget starts)
export function compThingFindAt(state, posGiven) {
  const place = inLineOfWidgetGet(state, posGiven);
  const pos = place ? place.openFrom : posGiven;
  for (const thing of liveBlockThingListGet(state)) {
    if (!thing.data || !thing.data.comp) continue;
    const lineFrom = state.doc.lineAt(thing.from).from;
    const lineTo = state.doc.lineAt(thing.to).to;
    if (pos === thing.from || pos === lineFrom || pos === thing.to || pos === lineTo) {
      return { from: thing.from, to: thing.to, isBlock: thing.data.comp.layout !== 'inline' || thing.data.form !== 'markdown', data: thing.data };
    }
  }
  const context = contextOfState(state);
  const formList = Object.entries(context.config.compByName).filter(([, comp]) => comp && comp.form);
  for (let node = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent) {
    for (const [compName, comp] of formList) {
      if (!comp.form.nodeList.includes(node.name)) continue;
      const data = compFormRead(compName, comp, node, context);
      if (data) return { from: data.from, to: data.to, isBlock: comp.layout !== 'inline', data };
    }
    if (node.name !== 'Comment' && node.name !== 'JsxSelfTag' && node.name !== 'JsxOpenTag') continue;
    const data = compInlineRead(node, context);
    if (data) return { from: data.from, to: data.to, isBlock: false, data };
  }
  return undefined;
}

function compEventHandle(eventType, eventData, { view, el }) {
  const { state } = view;
  const edit = compEditGet(state);
  // a component not in the text yet: written when its edit ends with data
  if (edit && edit.isNew && el.closest('.lv-comp.is-editing')) return compNewEventHandle(view, edit, eventType, eventData || {});
  const found = compThingFind(view, el);
  if (!found) return { code: -1, message: 'the component is no longer in the text' };
  const { data } = found;
  if (eventType === 'editOpen') {
    if (state.readOnly) return { code: -1, message: 'the document is read only' };
    const modeList = data.comp.editModeList || [];
    const mode = eventData?.mode ? modeList.find((one) => one.name === eventData.mode) : modeList[0];
    if (!mode) return { code: -1, message: `the component has no edit mode "${eventData?.mode}"` };
    if (mode.name === COMP_EDIT_SOURCE) return compEventHandle('sourceReveal', {}, { view, el });
    view.dispatch({ effects: compEditOpen.of({ from: found.from, compName: data.compName, mode: mode.name, isNew: false, isBlock: data.comp.layout !== 'inline' }) });
    return { code: 0 };
  }
  if (eventType === 'editEnd') {
    if (eventData?.isFocusKept) {
      view.dispatch({ effects: compEditClose.of(null) });
      return { code: 0 };
    }
    const raw = eventData?.raw;
    const spec = { effects: compEditClose.of(null), userEvent: 'input.comp', filter: false };
    // the caret on the right of the component: the end of the lines it takes
    // (a table takes the empty line under it), where what is typed goes on a
    // line of its own
    const unit = liveUnitListGet(state).find((one) => one.from <= found.from && one.to >= found.to);
    const afterGap = unit ? unit.to - found.to : 0;
    if (raw === undefined || state.readOnly) {
      view.dispatch({ ...spec, selection: { anchor: eventData?.side === 'before' ? unit?.from ?? found.from : found.to + afterGap } });
    } else if (String(raw).trim() === '') {
      const change = compChangeGet(state, found, 'remove', {});
      view.dispatch({ ...spec, changes: change, selection: { anchor: change.from } });
    } else {
      const change = compChangeGet(state, found, 'rawChange', { raw });
      const changes = state.changes(change);
      view.dispatch({ ...spec, changes, selection: { anchor: changes.mapPos(found.to, 1) + afterGap } });
    }
    view.focus();
    return { code: 0 };
  }
  if (eventType === 'sourceReveal') {
    if (!(data.comp.editModeList || []).some((one) => one.name === COMP_EDIT_SOURCE)) return { code: -1, message: 'the component does not offer its source to be typed' };
    let anchor = found.from;
    if (data.form === 'comment' && data.fence) anchor = data.fence.hasContent ? data.fence.contentFrom + data.fence.indent : data.fence.infoTo;
    else if (data.form === 'comment' && data.codeFrom !== undefined) anchor = data.codeFrom;
    else if (data.form === 'jsx') anchor = jsxAnchorGet(state, data);
    liveSourceOpenAt(view, el, { from: found.from, to: found.to, anchor });
    return { code: 0 };
  }
  // an address it leads to, followed: the host decides (onEvent linkOpen);
  // a host that answers nothing gets a new tab of the browser, for an
  // address of the web or of mail. Also where the document is only read
  if (eventType === 'linkOpen') {
    const href = String(eventData?.href ?? '').trim();
    if (!href) return { code: -1, message: 'no address to follow' };
    const answer = liveEventEmit(state, 'linkOpen', { href, linkKind: 'url', isNewTab: true });
    if (answer === undefined && /^(https?:|mailto:)/i.test(href)) window.open(href, '_blank', 'noopener');
    return { code: 0 };
  }
  if (state.readOnly) return { code: -1, message: 'the document is read only' };
  // a picture of it on its way is to be a file once it is there, or a picture again
  if (eventType === 'waitAsFile') {
    view.dispatch({ effects: waitAsFile.of({ id: String(eventData?.id ?? ''), isAsFile: eventData?.isAsFile === true }) });
    return { code: 0 };
  }
  // a switch of its bar pressed: the feature that offers it does what it is (comp/comp-tool.js)
  if (eventType === 'toolRun') return compToolRun(view, { from: found.from, to: found.to, type: data.compName, comp: data.comp }, String(eventData?.name ?? ''));
  // its view is a prop of its source; the default one is written by leaving the prop out
  if (eventType === 'viewSet') {
    const viewList = data.comp.viewList || [];
    const viewChosen = viewList.find((one) => one.name === eventData?.view);
    if (!viewChosen) {
      const formChosen = compFormListGet(data.comp, data.form, data.props, { format: docPropGet(state).format, config: liveConfigGet(state) }).find((one) => one.name === eventData?.view);
      if (!formChosen) return { code: -1, message: `the component has no view "${eventData?.view}"` };
      view.dispatch({ changes: { from: found.from, to: found.to, insert: formChosen.text }, userEvent: 'input.comp', filter: false });
      return { code: 0 };
    }
    return compEventHandle('propsChange', { props: { [COMP_VIEW_PROP]: viewChosen.name === compViewDefaultGet(data.comp, textPlaceGet(state)) ? undefined : viewChosen.name } }, { view, el });
  }
  // another text in the place of its source, whole: one of several lines as a block is put where
  // it stands (on lines of its own, in a list item at its text)
  if (eventType === 'sourceSet') {
    const text = String(eventData?.text ?? '');
    const spec = text.includes('\n') || eventData?.isBlock === true
      ? blockInsertGet(state, found.from, found.to, text, undefined, { isLineAfterTaken: eventData?.isLineAfterTaken === true })
      : { changes: { from: found.from, to: found.to, insert: text }, selection: { anchor: found.from + text.length } };
    view.dispatch({ ...spec, userEvent: 'input.comp', filter: false });
    return { code: 0 };
  }
  const change = compChangeGet(state, found, eventType, eventData || {});
  if (!change) return { code: -1, message: `a component in the ${data.form} form takes no "${eventType}"` };
  // the request of a component writes its own frame anew: nothing of it is
  // held back. written as the smallest change, so that what stands around it
  // (an edit open on it, the caret) stays where it is
  // an edit open on it stays, also where what it starts with is written anew or goes (the comment
  // over a table): it is the same component, and starts where it did
  const isEditKept = Boolean(edit) && edit.from === found.from && edit.compName === data.compName && eventType !== 'remove';
  view.dispatch({ changes: changeShrink(state, change), effects: isEditKept ? compEditOpen.of({ ...edit }) : [], userEvent: 'input.comp', filter: false });
  return { code: 0 };
}

// where the caret goes in the open source of an element: into what stands
// between its tags when it has any, else to where its props are typed
function jsxAnchorGet(state, data) {
  if (!data.isSelf && data.closeFrom !== undefined) {
    const lineNext = state.doc.lineAt(data.tagTo).number + 1;
    if (lineNext <= state.doc.lines && state.doc.line(lineNext).from < data.closeFrom) {
      const line = state.doc.line(lineNext);
      return line.from + Math.min(/^\s*/.exec(line.text)[0].length, data.indent || 0);
    }
    return data.tagTo;
  }
  return data.tagFrom + 1 + data.compName.length;
}

// the change of the text a request of a component is
export function compChangeGet(state, found, eventType, eventData) {
  const { data } = found;
  const { doc } = state;
  if (eventType === 'propsChange') {
    const props = { ...data.props, ...(eventData.props || {}) };
    if (data.form === 'jsx') return { from: data.tagFrom, to: data.tagTo, insert: jsxTagWrite(data.compName, jsxPropsOut(data.comp, props), { isSelf: data.isSelf }) };
    // a form of its own writes its props as it reads them
    if (data.form === 'markdown') return { from: found.from, to: found.to, insert: formTextIndent(state, found.from, data.comp.form.write({ raw: data.raw, props }), data.comp.layout !== 'inline') };
    return { from: data.markerFrom, to: data.markerTo, insert: commentCompWrite(data.compName, props) };
  }
  if (eventType === 'rawChange') {
    const raw = String(eventData.raw ?? '');
    if (data.form === 'markdown') return { from: found.from, to: found.to, insert: formTextIndent(state, found.from, data.comp.form.write({ raw, props: { ...data.props, ...(eventData.props || {}) } }), data.comp.layout !== 'inline') };
    if (data.form !== 'comment') return undefined;
    if (data.codeFrom !== undefined) return { from: data.codeFrom, to: data.codeTo, insert: raw.replace(/\n/g, ' ') };
    if (!data.fence) return undefined;
    const pad = ' '.repeat(data.fence.indent);
    const text = raw.split('\n').map((line) => (line === '' ? '' : pad + line)).join('\n');
    if (data.fence.hasContent) return { from: data.fence.contentFrom, to: data.fence.contentTo, insert: text };
    return { from: data.fence.infoTo, to: data.fence.infoTo, insert: `\n${text}` };
  }
  if (eventType === 'childrenChange') {
    if (data.form !== 'jsx') return undefined;
    const children = String(eventData.children ?? '');
    // its props with them, when they change too: one change of the text
    const tagGet = () => jsxTagWrite(data.compName, jsxPropsOut(data.comp, { ...data.props, ...(eventData.props || {}) }), { isSelf: false });
    // a tag alone (<Folder title="x" />) is given a closing one
    if (data.isSelf) return { from: data.tagFrom, to: data.tagTo, insert: `${tagGet()}${children.replace(/\n/g, ' ')}</${data.compName}>` };
    if (data.closeFrom === undefined) return undefined;
    const [from, tag] = eventData.props ? [data.tagFrom, tagGet()] : [data.tagTo, ''];
    if (!found.isBlock) return { from, to: data.closeFrom, insert: tag + children.replace(/\n/g, ' ') };
    const pad = ' '.repeat(data.indent || 0);
    const text = children.split('\n').map((line) => (line === '' ? '' : pad + line)).join('\n');
    return { from, to: data.closeFrom, insert: `${tag}\n${text}\n${pad}` };
  }
  if (eventType === 'remove') {
    const place = liveInLineListGet(state).find((one) => one.openFrom === found.from);
    if (place) return { ...inLineRemoveChangeGet(state, place), insert: '' };
    if (!found.isBlock || data.comp.layout === 'inline') return { from: found.from, to: found.to, insert: '' };
    const lineFrom = doc.lineAt(found.from);
    const lineTo = doc.lineAt(found.to);
    // a block on lines of its own goes with its lines
    if (doc.sliceString(lineFrom.from, found.from).trim() === '') {
      const to = Math.min(doc.length, lineTo.to + 1);
      return { from: lineFrom.from, to, insert: '' };
    }
    return { from: found.from, to: found.to, insert: '' };
  }
  return undefined;
}

// the props of a tag as they are written: a tag says "true" by the name of a
// prop alone and "false" by leaving it out, so a property declared true by
// default is written {false} to be false
function jsxPropsOut(comp, props) {
  const result = { ...props };
  for (const define of comp.propDefineList || []) {
    if (define.type === 'boolean' && define.default === true && result[define.name] === false) result[define.name] = { expression: 'false' };
  }
  return result;
}

// the text of a form written where a component stands: its lines after the
// first at the column it starts at, so that in a list item it stays the
// item's (a block written right after the marker of an item too). an inline
// one after text on its line is one line
function formTextIndent(state, from, text, isBlock) {
  const line = state.doc.lineAt(from);
  const pad = ' '.repeat(from - line.from);
  if (!isBlock && state.doc.sliceString(line.from, from).trim() !== '') return text.replace(/\n/g, ' ');
  return text.split('\n').map((lineText, index) => (index === 0 || lineText === '' ? lineText : pad + lineText)).join('\n');
}

// what a component not in the text yet asks: its edit ended with data is
// it written where it stands, else nothing
function compNewEventHandle(view, edit, eventType, eventData) {
  const { state } = view;
  if (eventType !== 'editEnd') return { code: -1, message: 'the component is not in the text yet' };
  const comp = liveConfigGet(state).compByName[edit.compName];
  const raw = eventData.raw === undefined ? '' : String(eventData.raw);
  const close = compEditClose.of(null);
  if (!comp || !comp.form || raw.trim() === '' || state.readOnly) {
    view.dispatch({ effects: close, selection: { anchor: edit.from } });
    view.focus();
    return { code: 0 };
  }
  const text = comp.form.write({ raw, props: {} });
  if (edit.isBlock) {
    view.dispatch({ ...blockInsertGet(state, edit.from, edit.from, text), effects: close, userEvent: 'input.comp', filter: false, scrollIntoView: true });
  } else {
    // beside a unit (a code block shown as a label): where a letter typed there goes
    const beside = unitInsertSpecGet(state, edit.from, text);
    view.dispatch({ ...(beside || { changes: { from: edit.from, insert: text }, selection: { anchor: edit.from + text.length } }), effects: close, userEvent: 'input.comp', filter: false });
  }
  view.focus();
  return { code: 0 };
}
