// The extensions of a live editor put together: the state of the document
// (text, format, mode), the language of its format, the drawing, the keys.

import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { commonmarkLanguage, deleteMarkupBackward, insertNewlineContinueMarkup, markdown } from '@codemirror/lang-markdown';
import { syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { classHighlighter } from '@lezer/highlight';
import { liveConfigFacet, liveEventEmit, liveEventFacet } from './config.js';
import { docPropField, docPropSet, liveFocusField, liveFocusSet } from './doc-prop.js';
import { liveDrawExtension } from './draw.js';
import { liveSourceExtension } from './source.js';
import { caretExtension } from './caret.js';
import { frameExtension } from './frame.js';
import { unitExtension } from './unit.js';
import { lazyLineExtension, quoteLeaveEnter } from './lazy-line.js';
import { widgetHostFacet } from './widget.js';
import { compProtectExtension } from '../comp/comp-protect.js';
import { compEditExtension } from '../comp/comp-edit.js';
import { compNewPartExtension } from '../kind/kind-comp.js';
import { linkPressHandle } from '../kind/kind-inline.js';
import { listKeymap } from '../list/list-command.js';
import { listContentEnter, listContentExtension } from '../list/list-content.js';
import { codeExtension } from '../builtin/code/code-kind.js';
import { slashExtension } from '../slash/slash-state.js';
import { styleExtension } from '../style/style-command.js';
import { taskInputExtension } from '../list/task-input.js';

const languageCompartment = new Compartment();

// the language of a document format: Markdown with the syntaxes the config
// has for that format
export function liveLanguageBuild(config, format) {
  return markdown({
    base: commonmarkLanguage,
    extensions: config.syntaxListOf(format).map((syntax) => syntax.extension),
    codeLanguages: config.codeLanguageList || [],
    addKeymap: false,
    completeHTMLTags: false,
  });
}

//   config    a live config (liveConfigBuild)
//   host      the widget host of the editor's component, or null
//   onEvent   what the editor reports: (eventType, eventData)
//   docProp   { format, mode } the document starts with
export function liveExtensionBuild({ config, host = null, onEvent = null, docProp }) {
  const readOnlyIs = (prop) => config.modeByName[prop.mode]?.isReadOnly === true;
  return [
    liveConfigFacet.of(config),
    widgetHostFacet.of(host),
    liveEventFacet.of(onEvent),
    docPropField.init(() => ({ format: docProp.format, mode: docProp.mode })),
    languageCompartment.of(liveLanguageBuild(config, docProp.format)),
    // a document that changes its format is read by the language of the new one
    EditorState.transactionExtender.of((transaction) => {
      const formatNow = transaction.startState.field(docPropField).format;
      for (const effect of transaction.effects) {
        if (effect.is(docPropSet) && effect.value?.format && effect.value.format !== formatNow) {
          return { effects: languageCompartment.reconfigure(liveLanguageBuild(config, effect.value.format)) };
        }
      }
      return null;
    }),
    liveFocusField,
    EditorView.focusChangeEffect.of((state, isFocused) => liveFocusSet.of(isFocused)),
    EditorState.readOnly.from(docPropField, readOnlyIs),
    EditorView.editable.from(docPropField, (prop) => !readOnlyIs(prop)),
    history(),
    slashExtension,
    liveSourceExtension,
    liveDrawExtension,
    caretExtension,
    frameExtension,
    compProtectExtension,
    unitExtension,
    lazyLineExtension,
    compEditExtension,
    compNewPartExtension,
    styleExtension,
    taskInputExtension,
    listContentExtension,
    codeExtension,
    keymap.of([
      ...listKeymap,
      // what is written inside an item stays inside it; a table ends at Enter
      { key: 'Enter', run: listContentEnter },
      { key: 'Enter', run: quoteLeaveEnter },
      { key: 'Enter', run: insertNewlineContinueMarkup },
      { key: 'Backspace', run: deleteMarkupBackward },
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    syntaxHighlighting(classHighlighter),
    EditorView.lineWrapping,
    EditorView.domEventHandlers({ click: linkPressHandle }),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) liveEventEmit(update.state, 'textChange', { text: update.state.doc.toString() });
      if (update.selectionSet || update.docChanged) {
        const range = update.state.selection.main;
        liveEventEmit(update.state, 'selectionChange', { anchor: range.anchor, head: range.head });
      }
    }),
  ];
}
