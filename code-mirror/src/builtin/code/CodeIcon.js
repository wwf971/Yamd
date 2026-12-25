import { createElement as h, useCallback, useMemo, useRef, useState } from 'react';
import { insertNewlineAndIndent } from '@codemirror/commands';
import { EditorSelection, EditorState, Prec } from '@codemirror/state';
import { EditorView, ViewPlugin } from '@codemirror/view';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { COMPACT_MARK, CompactIcon, CompactLabel } from '../../comp/CompactView.js';
import { CodeLabel, CODE_VIEW_ICON } from './CodeLabel.js';

// A code block in its label or icon view (the compact views every thing shares:
// comp/compact-view.js): its label, or a tile, in place of its lines (what it is:
// its title, or its language; how long it is), which opens the code in a
// panel floating under it. Nothing moves when it opens, and the code is
// edited there as a code block of its own: the panel holds an editor of the
// document's kind on one fenced block, and what is typed in it is written
// into the block of the document. Over the code stands the label of the block
// of the document (Display, its language and title, the cross): what that block
// is, set there. The block in the panel has no label of its own, nor a grip, and
// the caret stays in its code. Design: ./code.md#the-icon-view
//
//   data     { lang, title, raw, lineCount, lineNumbers, view }
//              lineNumbers   the option as written, handed on to the block in the panel
//   config   { isReadOnly, isEditing, ChildrenRender, ChildrenEdit }
//              isEditing     the field of its language and title is open
//   onEvent  ('rawChange', { raw })  and what its label reports (CodeLabel.js)
//
// Written without JSX, so that the kind of the code block loads in node.

// the fenced block the panel shows: its fence longer than any run of
// backquotes its lines start with, shown as a card whatever the document says
export function codePanelTextGet({ lang, raw, lineNumbers }) {
  let fence = '```';
  for (const line of String(raw ?? '').split('\n')) {
    const run = /^\s*(`+)/.exec(line)?.[1] || '';
    while (run.length >= fence.length) fence += '`';
  }
  const numbers = lineNumbers === undefined || lineNumbers === false ? '' : lineNumbers === true ? ' lineNumbers' : ` lineNumbers=${lineNumbers}`;
  return `${fence}${lang || ''} view=card${numbers}\n${raw ?? ''}\n${fence}`;
}

// the code and the language of a text that is one fenced block, or undefined
export function codePanelTextRead(text) {
  const lineList = String(text ?? '').split('\n');
  const open = /^(`{3,}|~{3,})\s*(\S*)/.exec(lineList[0] || '');
  if (!open) return undefined;
  for (let index = 1; index < lineList.length; index += 1) {
    const close = /^(`{3,}|~{3,})\s*$/.exec(lineList[index]);
    if (close && close[1][0] === open[1][0] && close[1].length >= open[1].length) {
      return { lang: open[2].includes('=') ? '' : open[2], raw: lineList.slice(1, index).join('\n') };
    }
  }
  return undefined;
}

// the code of the one block of a text: { from, to }, from the start of its first line of code to
// the end of its last
export function codePanelCodeRange(doc) {
  if (doc.lines < 3) return { from: doc.length, to: doc.length };
  let last = doc.lines;
  while (last > 2 && !/^\s*(`{3,}|~{3,})\s*$/.test(doc.line(last).text)) last -= 1;
  return { from: doc.line(2).from, to: doc.line(Math.max(2, last - 1)).to };
}

// what the editor of the panel is given: the caret never before or after the block,
// only in its code; Enter is a line of code, also at its end (there is nowhere to leave to)
// the selection of a state kept in the code, or null where it is
function selectionInCode(state) {
  const { from, to } = codePanelCodeRange(state.doc);
  const { selection } = state;
  const clamp = (pos) => Math.max(from, Math.min(to, pos));
  if (selection.ranges.every((range) => clamp(range.anchor) === range.anchor && clamp(range.head) === range.head)) return null;
  return EditorSelection.create(selection.ranges.map((range) => EditorSelection.range(clamp(range.anchor), clamp(range.head))), selection.mainIndex);
}

const panelExtensionList = [
  EditorState.transactionFilter.of((transaction) => {
    if (!transaction.selection && !transaction.docChanged) return transaction;
    const selection = selectionInCode(transaction.state);
    return selection ? [transaction, { selection, sequential: true }] : transaction;
  }),
  // (what the editor writes itself passes the filters by)
  ViewPlugin.fromClass(class {
    update(update) {
      if (!update.selectionSet && !update.docChanged) return;
      const { view } = update;
      queueMicrotask(() => {
        const selection = view.dom.isConnected ? selectionInCode(view.state) : null;
        if (selection) view.dispatch({ selection, userEvent: 'select.canonical' });
      });
    }
  }),
  // before the keys of the editor, which would leave the block at the end of its code
  Prec.highest(EditorView.domEventHandlers({
    keydown(event, view) {
      if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return false;
      event.preventDefault();
      return insertNewlineAndIndent(view);
    },
  })),
];

export function CodeIcon({ data, config, onEvent }) {
  const [isOpen, isOpenSet] = useState(false);
  const tileRef = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const text = useMemo(() => codePanelTextGet(data), [data.lang, data.raw, data.lineNumbers]);
  // what is typed in the panel is written into the block of the document
  const panelEventHandle = useCallback((eventType, eventData) => {
    if (eventType !== 'textChange') return;
    const read = codePanelTextRead(eventData.text);
    if (!read) return;
    if (read.raw !== dataRef.current.raw) onEvent('rawChange', { raw: read.raw });
    if (read.lang !== (dataRef.current.lang || '')) onEvent('infoSet', { lang: read.lang, title: dataRef.current.title || '' });
  }, [onEvent]);
  const { ChildrenRender, ChildrenEdit } = config;
  const isNumbered = data.lineNumbers !== undefined && data.lineNumbers !== false && data.lineNumbers !== 'false';
  const name = data.title || data.lang || 'code';
  const isIconView = data.view === CODE_VIEW_ICON;
  const count = `${data.lineCount} ${data.lineCount === 1 ? 'line' : 'lines'}`;
  const tileProps = {
    ref: tileRef,
    mark: COMPACT_MARK.code(),
    name,
    isOpen,
    hint: isOpen ? 'Close the code' : 'Open the code',
    onPress: (event) => {
      event.preventDefault();
      event.stopPropagation();
      isOpenSet((value) => !value);
    },
  };
  return h('span', { className: `lv-code-icon${isIconView ? ' is-icon' : ' is-label'}${isOpen ? ' is-open' : ''}` },
    isIconView
      ? h(CompactIcon, { ...tileProps, sub: data.title && data.lang ? `${data.lang} · ${count}` : count })
      : h(CompactLabel, { ...tileProps, sub: `${count}${data.title && data.lang ? ` · ${data.lang}` : ''}` }),
    h(CodeLabel, { data: { lang: data.lang, title: '', view: data.view, isNumbered: false, toolList: data.toolList }, config: { isReadOnly: config.isReadOnly, isEditing: config.isEditing }, onEvent }),
    isOpen ? h(FloatPanel, { config: { anchorRef: tileRef, className: 'lv-code-panel', widthMin: 420, isToTextEnd: true, label: `The code of ${name}` }, onEvent: () => isOpenSet(false) },
      // the label of the block of the document: how it is shown, set here too (the panel may
      // stand over the bar of its tile)
      config.isReadOnly ? null : h('div', { className: 'lv-root lv-code-panel-head' },
        h(CodeLabel, { data: { lang: data.lang, title: data.title || '', view: data.view, isNumbered, toolList: data.toolList }, config: { isReadOnly: config.isReadOnly, isEditing: config.isEditing }, onEvent })),
      config.isReadOnly || !ChildrenEdit
        ? (ChildrenRender ? h(ChildrenRender, { text }) : h('pre', null, data.raw))
        : h(ChildrenEdit, { text, extensionList: panelExtensionList, onEvent: panelEventHandle })) : null);
}
