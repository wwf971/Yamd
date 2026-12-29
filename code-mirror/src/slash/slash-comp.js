// The slash actions of components: a component that names itself for the
// menu (slashName) is put at the caret by typing its name, with the source
// its sourceDefaultCreate answers for the document: in the line when its
// layout is inline, on lines of its own when it is block. A component that
// edits itself is put there with its edit open and no data
// (slashEffect.compEdit).
// Design: code-mirror/doc/slash.md#components-in-the-menu

import { compWideIs } from '../comp/comp-define.js';
import { commentCompBlockWrite, commentCompWrite } from '../syntax/comment-comp.js';
import { slashActionDefine, slashEffect } from './slash-grammar.js';

// the source of a new block (or inline piece) of a component, as text:
// what its factory answers, in the form it answers it
//   { text, caretOffset? }       as written
//   { lang, raw, props }         the marker form
export function compSourceTextGet(compName, comp, env) {
  if (!comp.sourceDefaultCreate) return undefined;
  let source;
  try {
    source = comp.sourceDefaultCreate({ compName, ...env });
  } catch (error) {
    console.warn(`[live-editor] the component "${compName}" failed to make its default source`, error);
    return undefined;
  }
  if (!source) return undefined;
  if (typeof source.text === 'string') return { text: source.text, caretOffset: source.caretOffset };
  if (typeof source.raw === 'string') {
    if (comp.layout === 'inline') return { text: `${commentCompWrite(compName, source.props)}\`${source.raw}\`` };
    return { text: commentCompBlockWrite({ compName, props: source.props, lang: source.lang, raw: source.raw }) };
  }
  return undefined;
}

export function slashActionListOfCompGet(compByName) {
  const actionList = [];
  for (const [compName, comp] of Object.entries(compByName || {})) {
    if (!comp.slashName) continue;
    actionList.push(slashActionDefine({
      name: comp.slashName,
      aliasList: comp.slashAliasList,
      label: comp.label || compName,
      description: comp.description,
      icon: comp.icon,
      isInLine: comp.layout === 'inline',
      isBlockLike: comp.isBlockLike === true,
      // offered where it has a source to start with (an element of JSX only in
      // an .mdx document); one that edits itself starts with no data, its edit open
      isOffered: (context) => (comp.isEditOwn && comp.form) || Boolean(compSourceTextGet(compName, comp, { docFormat: context.format })),
      run(context) {
        if (comp.isEditOwn && comp.form) return slashEffect.compEdit(compName);
        const source = compSourceTextGet(compName, comp, { docFormat: context.format });
        if (!source) return slashEffect.cancel();
        // a piece in a line is followed by a space, so the caret stands apart
        // from it and it is drawn at once; one that takes the row has no word after it
        const isWide = compWideIs(comp, {});
        return comp.layout === 'inline'
          ? slashEffect.replace(isWide ? source.text : `${source.text} `, { caretOffset: source.caretOffset, compEdited: comp.isNewEdited ? compName : '' })
          : slashEffect.block(source.text, { caretOffset: source.caretOffset, isEditOpened: comp.isNewEdited, isLineAfterTaken: comp.form?.isLineAfterTaken === true });
      },
    }));
  }
  return actionList;
}
