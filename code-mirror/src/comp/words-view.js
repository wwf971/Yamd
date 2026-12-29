// THE EDITOR OF A FEW PLAIN WORDS: what a name or a title is typed in where it stands (TextInPlace.js). One line of
// plain text, nothing of Markdown in it.
//
// Why no <input>: a field of the browser is set in one font, and a title may need three. At rest each run of Chinese,
// Japanese and Korean stands in the fonts of its language (LangText.js); in an <input> the same letters are taken from
// whatever font the browser falls back to, another in shape and width, so the words jumped as the field opened. Here a
// run is marked as it is at rest (core/text-lang-draw.js), so the same letters are drawn of the same fonts at the same
// places, and only the caret is new. Design: code-mirror/doc/README.md#nothing-moves-when-an-edit-opens
//
//   wordsViewBuild({ parent, text, langNear, label, placeholder, onText, onKey, onLeave }) -> EditorView
//       onText(text)       as it is typed (one line: a line break pasted is a space)
//       onKey(key)         'Enter' | 'Escape', never one that ends a word of an input method. false: not taken
//       onLeave()          the focus went elsewhere in the page (not: the window left)
//   wordsPressStart(view, { x, y })     a press that opened it: the caret there, and a drag goes on from it

import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { Annotation, EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap, placeholder as placeholderExtension } from '@codemirror/view';
import { oneLineFilterBuild } from '../core/one-line-filter.js';
import { langAsNameFacet, langNearFacet, textLangExtension } from '../core/text-lang-draw.js';

// a text given from outside (what was typed is dropped): not told back
const givenAnnotation = Annotation.define();

export function wordsViewBuild({ parent, text, langNear = '', label = '', placeholder = '', onText, onKey, onLeave }) {
  return new EditorView({
    parent,
    root: parent.getRootNode(),
    state: EditorState.create({
      doc: String(text ?? ''),
      extensions: [
        oneLineFilterBuild(' '),
        history(),
        langNearFacet.of(langNear),
        langAsNameFacet.of(true),
        textLangExtension,
        ...(placeholder ? [placeholderExtension(placeholder)] : []),
        EditorView.contentAttributes.of({ 'aria-label': label, 'aria-multiline': 'false', spellcheck: 'false', autocomplete: 'off' }),
        Prec.highest(EditorView.domEventHandlers({
          keydown(event, view) {
            if ((event.key !== 'Enter' && event.key !== 'Escape') || event.isComposing || view.composing || event.keyCode === 229) return false;
            if (onKey(event.key) === false) return false;
            event.preventDefault();
            return true;
          },
          blur(event, view) {
            // (the window left: it is typed on when the window is back)
            if (view.root.activeElement !== view.contentDOM) onLeave();
            return false;
          },
        })),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !update.transactions.some((transaction) => transaction.annotation(givenAnnotation))) onText(update.state.doc.toString());
        }),
      ],
    }),
  });
}

export function wordsTextSet(view, text) {
  if (view.state.doc.toString() === text) return;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: text.length }, annotations: givenAnnotation.of(true), filter: false });
}

// the press stands on the words as they were at rest: handed on, so that the caret is where it was pressed and the
// pointer, still down, selects on from there
export function wordsPressStart(view, { x, y }) {
  view.contentDOM.focus({ preventScroll: true });
  view.contentDOM.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window, detail: 1, button: 0, buttons: 1, clientX: x, clientY: y }));
}
