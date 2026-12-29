// The extensions of a live editor put together: the state of the document
// (text, format, mode), the language of its format, the drawing, the keys.

import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { commonmarkLanguage, deleteMarkupBackward, markdown } from '@codemirror/lang-markdown';
import { LanguageDescription, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { classHighlighter } from '@lezer/highlight';
import { editorExtensionOf, liveConfigFacet, liveEventEmit, liveEventFacet } from './config.js';
import { docPropField, docPropSet, liveFocusField, liveFocusSet } from './doc-prop.js';
import { liveDrawExtension } from './draw.js';
import { liveSourceExtension } from './source.js';
import { caretExtension } from './caret.js';
import { frameExtension } from './frame.js';
import { unitComposeExtension } from './unit-compose.js';
import { unitExtension } from './unit.js';
import { fencePasteExtension } from './fence-paste.js';
import { lazyLineExtension, quoteLeaveEnter } from './lazy-line.js';
import { blankHoldExtension } from './blank-keep.js';
import { inLineExtension } from './in-line-keep.js';
import { widgetHostFacet } from './widget.js';
import { textLangExtension } from './text-lang-draw.js';
import { compProtectExtension } from '../comp/comp-protect.js';
import { compEditExtension } from '../comp/comp-edit.js';
import { compNewPartExtension } from '../kind/kind-comp.js';
import { linkPressHandle } from '../kind/kind-inline.js';
import { fenceInfoRead } from '../kind/kind-util.js';
import { listKeymap, listLiftExtension } from '../list/list-command.js';
import { listContentEnter, listContentExtension, listLineBreak, markupContinueEnter } from '../list/list-content.js';
import { blockDragExtension } from '../list/block-drag.js';
import { unitDragExtension } from '../drag/drag-session.js';
import { fileTakeExtension } from '../file-take/file-take.js';
import { fileArriveAnnotation } from '../file-take/picture-arrive.js';
import { slashExtension } from '../slash/slash-state.js';
import { styleExtension } from '../style/style-command.js';
import { styleEnter } from '../style/style-enter.js';
import { taskInputExtension } from '../list/task-input.js';
import { contextMenuExtension } from '../menu/context-menu.js';
import { linkMenuExtension } from '../menu/link-menu.js';
import { textMenuExtension } from '../menu/text-menu.js';
import { pressBelowExtension } from './press-below.js';
import { lineRemoveKeymap } from '../list/line-remove.js';
import { readAsNewSyntax } from '../syntax/syntax-item.js';
import { oneLineSyntax, textPlaceFacet } from './text-place.js';

const languageCompartment = new Compartment();

// the language of a document format: Markdown with the syntaxes the config
// has for that format
// what a text edited is read by, as the same text opened anew is (syntax/syntax-item.js). of the
// base, not one of the extensions: it has to come to the parser before all that wraps it
const BASE = { parser: commonmarkLanguage.parser.configure(readAsNewSyntax) };

// textPlace: a line in a component is read without the blocks of Markdown (text-place.js)
export function liveLanguageBuild(config, format, textPlace = '') {
  const codeLanguageList = config.codeLanguageList || [];
  return markdown({
    base: BASE,
    extensions: [...config.syntaxListOf(format).map((syntax) => syntax.extension), ...(textPlace ? [oneLineSyntax] : [])],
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
//   textPlace where its text stands, when it is a line in a component (text-place.js)
export function liveExtensionBuild({ config, host = null, onEvent = null, docProp, textPlace = '' }) {
  const readOnlyIs = (prop) => config.modeByName[prop.mode]?.isReadOnly === true;
  return [
    liveConfigFacet.of(config),
    widgetHostFacet.of(host),
    liveEventFacet.of(onEvent),
    textPlaceFacet.of(textPlace),
    docPropField.init(() => ({ format: docProp.format, mode: docProp.mode })),
    languageCompartment.of(liveLanguageBuild(config, docProp.format, textPlace)),
    // a document that changes its format is read by the language of the new one
    EditorState.transactionExtender.of((transaction) => {
      const formatNow = transaction.startState.field(docPropField).format;
      for (const effect of transaction.effects) {
        if (effect.is(docPropSet) && effect.value?.format && effect.value.format !== formatNow) {
          return { effects: languageCompartment.reconfigure(liveLanguageBuild(config, effect.value.format, textPlace)) };
        }
      }
      // a change that makes a syntax read the start of the text another way
      // (the closing line of a block of properties typed, far below its
      // first): the parser would keep the start as it read it, so the
      // document is parsed anew
      if (transaction.docChanged && config.syntaxList.some((syntax) => syntax.reparseKeyGet)
        && reparseKeyGet(config, formatNow, transaction.startState.doc) !== reparseKeyGet(config, formatNow, transaction.newDoc)) {
        return { effects: languageCompartment.reconfigure(liveLanguageBuild(config, formatNow, textPlace)) };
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
    unitComposeExtension,
    lazyLineExtension,
    inLineExtension,
    blankHoldExtension,
    compEditExtension,
    compNewPartExtension,
    styleExtension,
    taskInputExtension,
    listLiftExtension,
    listContentExtension,
    // (asked before the filters above: the last one put in comes first)
    fencePasteExtension,
    blockDragExtension,
    unitDragExtension,
    fileTakeExtension,
    textLangExtension,
    // what the kinds of the config add (the keys of a code block, a picture on its way): the
    // editor is put together from its config, and names none of the things it is given
    config.kindList.map(editorExtensionOf),
    contextMenuExtension,
    linkMenuExtension,
    pressBelowExtension,
    // what the components of the config add (an entry of the right-click menu that is about one),
    // then what its features add (core/feature.js)
    Object.values(config.compByName).map(editorExtensionOf),
    (config.featureList || []).map(editorExtensionOf),
    textMenuExtension,
    Prec.highest(keymap.of(lineRemoveKeymap)),
    // what the syntaxes of the config bring for the editor (a key of their own)
    config.syntaxList.map(editorExtensionOf),
    keymap.of([
      ...listKeymap,
      // what is written inside an item stays inside it; a table ends at Enter
      { key: 'Enter', run: listContentEnter },
      // Shift + Enter in an item: a line of the same item, at its text
      { key: 'Shift-Enter', run: listLineBreak },
      { key: 'Enter', run: quoteLeaveEnter },
      // in styled text: the style closed before the line break
      { key: 'Enter', run: styleEnter },
      { key: 'Enter', run: markupContinueEnter },
      { key: 'Backspace', run: deleteMarkupBackward },
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    syntaxHighlighting(classHighlighter),
    EditorView.lineWrapping,
    EditorView.domEventHandlers({ click: linkPressHandle }),
    EditorView.updateListener.of((update) => {
      // isFileArrived: the editor wrote the address of a file that was on its way (file-take/picture-arrive.js),
      // nobody typed: a host that shows the text to be read by then keeps it all the same
      if (update.docChanged) liveEventEmit(update.state, 'textChange', { text: update.state.doc.toString(), isFileArrived: update.transactions.some((transaction) => transaction.docChanged && transaction.annotation(fileArriveAnnotation) === true) });
      if (update.selectionSet || update.docChanged) {
        const range = update.state.selection.main;
        liveEventEmit(update.state, 'selectionChange', { anchor: range.anchor, head: range.head });
      }
    }),
  ];
}
