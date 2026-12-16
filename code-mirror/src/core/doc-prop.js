// The document-level properties: what a document is besides its text.
// Design: code-mirror/doc/README.md#the-document
//
//   format   'md' | 'mdx': which syntaxes read its text
//   mode     'edit' | 'view' | 'source' | a mode of the host: how it is shown
//            and whether it is changed
//
// They are kept in the state of the editor, with the text: a transaction
// changes them (docPropSet), everything that draws reads them from the state
// (docPropGet), and an undo never touches them.

import { StateEffect, StateField } from '@codemirror/state';
import { REVEAL_ALWAYS, REVEAL_NEVER } from './kind.js';

export const DOC_FORMAT_MD = 'md';
export const DOC_FORMAT_MDX = 'mdx';

export const DOC_MODE_EDIT = 'edit';
export const DOC_MODE_VIEW = 'view';
export const DOC_MODE_SOURCE = 'source';

// a document mode:
//   isReadOnly    the text is not changed in it
//   revealForce   'never': nothing shows its source, whatever its kind says;
//                 'always': everything does. absent: each kind decides
//   isDrawn       false: no kind draws at all, the text is shown as written
export function modeDefine(options) {
  const name = String(options?.name || '').trim();
  if (!name) throw new Error('modeDefine: a mode needs a name');
  return Object.freeze({
    name,
    label: options.label || name,
    description: options.description || '',
    isReadOnly: options.isReadOnly === true,
    revealForce: options.revealForce === REVEAL_NEVER || options.revealForce === REVEAL_ALWAYS ? options.revealForce : undefined,
    isDrawn: options.isDrawn !== false,
  });
}

export const modeListDefault = Object.freeze([
  modeDefine({
    name: DOC_MODE_EDIT,
    label: 'Edit',
    description: 'everything drawn, the source of a thing shown while the caret is on it',
  }),
  modeDefine({
    name: DOC_MODE_VIEW,
    label: 'View',
    description: 'everything drawn, nothing changed',
    isReadOnly: true,
    revealForce: REVEAL_NEVER,
  }),
  modeDefine({
    name: DOC_MODE_SOURCE,
    label: 'Source',
    description: 'the text as written',
    isDrawn: false,
  }),
]);

// a change of the properties: any of { format, mode }
export const docPropSet = StateEffect.define();

export const docPropField = StateField.define({
  create: () => ({ format: DOC_FORMAT_MD, mode: DOC_MODE_EDIT }),
  update(value, transaction) {
    let valueNext = value;
    for (const effect of transaction.effects) {
      if (!effect.is(docPropSet)) continue;
      const { format = valueNext.format, mode = valueNext.mode } = effect.value || {};
      if (format !== valueNext.format || mode !== valueNext.mode) valueNext = { format, mode };
    }
    return valueNext;
  },
});

// whether the editor has the focus: a thing shows its source only while
// the document is being worked on. told to the state by the view
// (liveFocusExtension), so that what is drawn follows from the state alone
export const liveFocusSet = StateEffect.define();

export const liveFocusField = StateField.define({
  create: () => false,
  update(value, transaction) {
    let valueNext = value;
    for (const effect of transaction.effects) if (effect.is(liveFocusSet)) valueNext = effect.value === true;
    return valueNext;
  },
});

export function docPropGet(state) {
  return state.field(docPropField, false) || { format: DOC_FORMAT_MD, mode: DOC_MODE_EDIT };
}
