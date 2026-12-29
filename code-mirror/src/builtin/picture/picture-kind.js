// The picture: `![alt](src)` drawn as one unit, in its line or on a row of
// its own. Design: picture.md
//
//   kindPicture          the kind (named "image": a host's kind of that name replaces it)
//   pictureExtension     what the editor needs for pictures: the box of a picture on its
//                        way (picture-pending.js), text typed beside a picture on a row of
//                        its own put on a line of its own
//
// A picture with no image, `![alt]()`, is drawn as a place for one; an image is put into it by a
// paste beside it, a drop on it, or its button (file-take/file-take.js pictureFill).
//
// A press on the picture puts the caret on the side of it the press was on,
// drawn as tall as the picture (core/unit.js: a unit in a line); its source is
// opened only by its Source button, in a field floating under the picture, the
// picture staying where it is (PictureWidget.js, comp/SourceField.js).

import { EditorState, Transaction } from '@codemirror/state';
import { kindDefine, part, KIND_LAYER_INLINE, REVEAL_SOURCE } from '../../core/kind.js';
import { besideWordClassGet, CLASS_SYNTAX } from '../../kind/kind-util.js';
import { VIEW_ICON, VIEW_LABEL } from '../../comp/compact-view.js';
import { pictureIsRow } from './picture-alt.js';
import { pictureAlignSpecGet, pictureFind, pictureRead, pictureRemoveSpecGet, pictureRowTypedSpecGet, pictureSizeSpecGet, pictureSourceSpecGet, pictureSrcSpecGet, pictureViewSpecGet, pictureNameSpecGet } from './picture-edit.js';
import { pictureLeadsLine, picturePendingField } from './picture-pending.js';
import { WAIT_PLACE_PICTURE, fileTakeGet, fileWaitListGet, waitAsFile, waitDrop } from '../../file-take/file-wait.js';
import { pictureFill } from '../../file-take/file-take.js';
import { FORM_FILE, pictureFormListGet } from '../file/file-form.js';
import { docPropGet } from '../../core/doc-prop.js';
import { liveConfigGet } from '../../core/config.js';
import { PictureWidget } from './PictureWidget.js';

// an image on its way into the picture that stands at a position
const pictureWaitGet = (state, pos) => fileWaitListGet(state, pos).filter((one) => one.place === WAIT_PLACE_PICTURE).at(-1);

// what the picture's component asks of the document
function pictureEventHandle(eventType, eventData, { view, el }) {
  let pos;
  try {
    pos = view.posAtDOM(el);
  } catch {
    return { code: -1, message: 'the picture is not in the document' };
  }
  const picture = pictureFind(view.state, pos);
  if (!picture) return { code: -3, message: 'the picture is not in the text any more' };
  if (eventType === 'caretPut') {
    view.dispatch({ selection: { anchor: eventData?.side === 'after' ? picture.to : picture.from }, userEvent: 'select.canonical', scrollIntoView: true });
    view.focus();
    return { code: 0 };
  }
  // its Markdown, for its Source field
  if (eventType === 'sourceGet') return { code: 0, data: { text: view.state.doc.sliceString(picture.from, picture.to) } };
  if (view.state.readOnly) return { code: -8, message: 'the document is only read' };
  // an image chosen for it
  if (eventType === 'fileTake') {
    void pictureFill(view, picture.from, eventData?.file);
    return { code: 0 };
  }
  let spec = null;
  if (eventType === 'alignSet') spec = pictureAlignSpecGet(view.state, picture, eventData?.align);
  else if (eventType === 'sizeSet') spec = pictureSizeSpecGet(view.state, picture, eventData?.width ?? null, eventData?.height ?? null);
  else if (eventType === 'viewSet') {
    // on its way: File is kept in mind, and it is written as one once it is there
    const wait = pictureWaitGet(view.state, picture.from);
    if (wait && !picture.src) {
      const isAsFile = eventData?.view === FORM_FILE;
      if (isAsFile || wait.isAsFile) view.dispatch({ effects: waitAsFile.of({ id: wait.id, isAsFile }) });
      if (isAsFile || picture.view === eventData?.view) return { code: 0 };
    }
    // as a file: another thing in its place (file/file-form.js)
    const form = pictureFormListGet(picture, { format: docPropGet(view.state).format, compByName: liveConfigGet(view.state).compByName }).find((one) => one.name === eventData?.view);
    spec = form ? { changes: { from: picture.from, to: picture.to, insert: form.text } } : pictureViewSpecGet(view.state, picture, eventData?.view);
  }
  else if (eventType === 'srcClear') {
    // on its way: it is not waited for any more
    const wait = picture.src ? undefined : pictureWaitGet(view.state, picture.from);
    spec = wait ? { effects: waitDrop.of(wait.id) } : pictureSrcSpecGet(view.state, picture, '');
  }
  else if (eventType === 'remove') spec = pictureRemoveSpecGet(view.state, picture);
  else if (eventType === 'nameSet') {
    spec = pictureNameSpecGet(view.state, picture, eventData?.name);
    if (!spec) return { code: 0 };
    // named in its panel, which stays: the focus is not taken from it
    view.dispatch({ ...spec, userEvent: 'input.picture', filter: false });
    return { code: 0 };
  }
  else if (eventType === 'sourceSet') {
    spec = pictureSourceSpecGet(view.state, picture, eventData?.text);
    // the same text: nothing written; the caret stays where it was
    if (!spec) return { code: 0 };
  } else return { code: -1, message: `a picture does not know "${eventType}"` };
  // the editor's own writes: no filter holds them back
  view.dispatch({ ...spec, userEvent: eventType === 'remove' ? 'delete.picture' : 'input.picture', filter: false, scrollIntoView: true });
  view.focus();
  return { code: 0 };
}

export const kindPicture = kindDefine({
  name: 'image',
  // a picture on its way, a row of pictures typed in (below): in the editor where the kind is in its config
  editorExtension: () => pictureExtension,
  layer: KIND_LAYER_INLINE,
  nodeList: ['Image'],
  reveal: REVEAL_SOURCE,
  read(node, context) {
    const picture = pictureRead(node.node, context.state);
    return picture ? { src: picture.src, alt: picture.alt, align: picture.align, width: picture.width, height: picture.height, view: picture.view } : undefined;
  },
  draw(thing, context) {
    if (context.isRevealed) return { partList: [part.mark(thing.from, thing.to, { class: CLASS_SYNTAX })], isChildSkipped: true };
    const { src, alt, align, width, height, view } = thing.data;
    const isRow = pictureIsRow(align);
    // a compact view: its label stands in the line as a word does, its icon as a picture does
    const viewClass = view === VIEW_LABEL ? ' is-label' : view === VIEW_ICON ? ' is-icon' : '';
    // leading its line (alone, or right after a list marker): its top on the bullet's row
    const isLeading = pictureLeadsLine(context.doc, thing.from);
    const isReadOnly = context.modeDef.isReadOnly === true;
    // an image on its way into it: { id, previewUrl, name, type, message, isAsFile }. what may be done with a
    // picture may be done with it already
    const waiting = pictureWaitGet(context.state, thing.from);
    const wait = waiting ? { id: waiting.id, previewUrl: waiting.previewUrl, name: waiting.name, type: waiting.type, message: waiting.message, isAsFile: waiting.isAsFile === true } : undefined;
    const isFileTaken = Boolean(fileTakeGet(context.state));
    const formList = isReadOnly ? [] : pictureFormListGet({ src: src || (wait && !wait.message ? 'waiting' : ''), alt }, { format: context.format, compByName: context.config.compByName });
    // the spaces that end its line (one is written after a picture pasted) take no
    // room: after a picture as wide as its line they would be an empty row under it
    const lineTo = context.doc.lineAt(thing.to).to;
    const isTail = !isRow && lineTo > thing.to && context.doc.sliceString(thing.to, lineTo).trim() === '';
    return {
      partList: [...(isTail ? [part.mark(thing.to, lineTo, { class: 'lv-picture-tail' })] : []), part.widget(thing.from, thing.to, {
        type: 'picture',
        key: JSON.stringify([src, alt, align, width, height, view, isLeading, isReadOnly, isFileTaken, formList.length, wait]),
        className: `lv-picture${isRow ? ` is-row is-${align}` : ''}${isLeading ? ' is-leading' : ''}${viewClass}${isRow ? '' : besideWordClassGet(context, thing.from, thing.to)}`,
        attributes: { 'data-unit-inline': '' },
        // a unit in a line: the caret beside it is drawn as tall as it (core/unit.js)
        isUnitInline: true,
        Comp: PictureWidget,
        props: { data: { src, alt, align, width, height, view, wait }, config: { isReadOnly, isFileTaken, formList, mode: context.mode } },
        eventHandle: pictureEventHandle,
        textFallback: alt || 'picture',
      })],
      isChildSkipped: true,
    };
  },
});

// text typed right before or after a picture on a row of its own goes to a
// line of its own (picture-edit.js)
const pictureRowInputFilter = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !transaction.isUserEvent('input.type')) return transaction;
  let change;
  let count = 0;
  transaction.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    count += 1;
    change = { from: fromA, to: toA, text: inserted.toString() };
  });
  if (count !== 1 || change.from !== change.to || change.text === '') return transaction;
  const spec = pictureRowTypedSpecGet(transaction.startState, change.from, change.text);
  if (!spec) return transaction;
  return [{ ...spec, userEvent: transaction.annotation(Transaction.userEvent), scrollIntoView: true, filter: false }];
});

export const pictureExtension = [picturePendingField, pictureRowInputFilter];
