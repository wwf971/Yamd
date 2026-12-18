// The extensions of a live editor put together: the state of the document
// (text, format, mode), the language of its format, the drawing, the keys.

import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { commonmarkLanguage, deleteMarkupBackward, insertNewlineContinueMarkup, markdown } from '@codemirror/lang-markdown';
import { LanguageDescription, syntaxHighlighting } from '@codemirror/language';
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
import { fenceInfoRead } from '../kind/kind-util.js';
import { listKeymap } from '../list/list-command.js';
import { listContentEnter, listContentExtension } from '../list/list-content.js';
import { blockDragExtension } from '../list/block-drag.js';
import { codeExtension } from '../builtin/code/code-kind.js';
import { pictureExtension } from '../builtin/picture/picture-kind.js';
import { slashExtension } from '../slash/slash-state.js';
import { styleExtension } from '../style/style-command.js';
import { taskInputExtension } from '../list/task-input.js';

const languageCompartment = new Compartment();

// the language of a document format: Markdown with the syntaxes the config
// has for that format
export function liveLanguageBuild(config, format) {
  const codeLanguageList = config.codeLanguageList || [];
  return markdown({
    base: commonmarkLanguage,
    extensions: config.syntaxListOf(format).map((syntax) => syntax.extension),
    // the language of a fenced block is the first word of its info; what
    // follows it are options (view=icon title="a.js"), never a language
    codeLanguages: (info) => {
      const { lang } = fenceInfoRead(info);
      return lang ? LanguageDescription.matchLanguageName(codeLanguageList, lang, true) : null;
    },
    addKeymap: false,
    completeHTMLTags: false,
  });
}

// what of a whole text decides how the syntaxes of a format read its start
// (syntaxDefine({ reparseKeyGet })): one text for all of them
function reparseKeyGet(config, format, doc) {
  let key = '';
  for (const syntax of config.syntaxListOf(format)) if (syntax.reparseKeyGet) key += `${syntax.name}=${syntax.reparseKeyGet(doc)}\n`;
  return key;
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
      // a change that makes a syntax read the start of the text another way
      // (the closing line of a block of properties typed, far below its
      // first): the parser would keep the start as it read it, so the
      // document is parsed anew
      if (transaction.docChanged && config.syntaxList.some((syntax) => syntax.reparseKeyGet)
        && reparseKeyGet(config, formatNow, transaction.startState.doc) !== reparseKeyGet(config, formatNow, transaction.newDoc)) {
        return { effects: languageCompartment.reconfigure(liveLanguageBuild(config, formatNow)) };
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
    blockDragExtension,
    codeExtension,
    pictureExtension,
    // what the syntaxes of the config bring for the editor (a key of their own)
    config.syntaxList.map((syntax) => syntax.editorExtension),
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
