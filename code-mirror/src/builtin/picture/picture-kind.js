// The picture: `![alt](src)` drawn as one unit, in its line or on a row of
// its own. Design: picture.md
//
//   kindPicture          the kind (named "image": a host's kind of that name replaces it)
//   pictureExtension     what the editor needs for pictures: the box of a picture on its
//                        way (picture-upload.js), text typed beside a picture on a row of
//                        its own put on a line of its own
//
// A press on the picture puts the caret on the side of it the press was on,
// drawn as tall as the picture (core/unit.js: a unit in a line); its source is
// opened only by its Source button, in the room it took (core/source.js).

import { EditorState, Transaction } from '@codemirror/state';
import { kindDefine, part, KIND_LAYER_INLINE, REVEAL_SOURCE } from '../../core/kind.js';
import { CLASS_SYNTAX, unitSourceOpen } from '../../kind/kind-util.js';
import { pictureIsRow } from './picture-alt.js';
import { pictureAlignSpecGet, pictureFind, pictureRead, pictureRemoveSpecGet, pictureRowTypedSpecGet, pictureSizeSpecGet } from './picture-edit.js';
import { pictureLeadsLine, pictureUploadField } from './picture-upload.js';
import { PictureWidget } from './PictureWidget.js';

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
  if (view.state.readOnly) return { code: -8, message: 'the document is only read' };
  let spec = null;
  if (eventType === 'alignSet') spec = pictureAlignSpecGet(view.state, picture, eventData?.align);
  else if (eventType === 'sizeSet') spec = pictureSizeSpecGet(view.state, picture, eventData?.width ?? null, eventData?.height ?? null);
  else if (eventType === 'remove') spec = pictureRemoveSpecGet(view.state, picture);
  else if (eventType === 'sourceOpen') {
    unitSourceOpen(view, el, ['Image'], (found) => found.from + 2);
    return { code: 0 };
  } else return { code: -1, message: `a picture does not know "${eventType}"` };
  // the editor's own writes: no filter holds them back
  view.dispatch({ ...spec, userEvent: eventType === 'remove' ? 'delete.picture' : 'input.picture', filter: false, scrollIntoView: true });
  view.focus();
  return { code: 0 };
}

export const kindPicture = kindDefine({
  name: 'image',
  layer: KIND_LAYER_INLINE,
  nodeList: ['Image'],
  reveal: REVEAL_SOURCE,
  read(node, context) {
    const picture = pictureRead(node.node, context.state);
    return picture ? { src: picture.src, alt: picture.alt, align: picture.align, width: picture.width, height: picture.height } : undefined;
  },
  draw(thing, context) {
    if (context.isRevealed) return { partList: [part.mark(thing.from, thing.to, { class: CLASS_SYNTAX })], isChildSkipped: true };
    const { src, alt, align, width, height } = thing.data;
    const isRow = pictureIsRow(align);
    // leading its line (alone, or right after a list marker): its top on the bullet's row
    const isLeading = pictureLeadsLine(context.doc, thing.from);
    const isReadOnly = context.modeDef.isReadOnly === true;
    return {
      partList: [part.widget(thing.from, thing.to, {
        type: 'picture',
        key: JSON.stringify([src, alt, align, width, height, isLeading, isReadOnly]),
        className: `lv-picture${isRow ? ` is-row is-${align}` : ''}${isLeading ? ' is-leading' : ''}`,
        attributes: { 'data-unit-inline': '' },
        // a unit in a line: the caret beside it is drawn as tall as it (core/unit.js)
        isUnitInline: true,
        Comp: PictureWidget,
        props: { data: { src, alt, align, width, height }, config: { isReadOnly, mode: context.mode } },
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

export const pictureExtension = [pictureUploadField, pictureRowInputFilter];
