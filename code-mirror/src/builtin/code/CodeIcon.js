import { createElement as h, useCallback, useMemo, useRef, useState } from 'react';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { CodeLabel } from './CodeLabel.js';

// A code block in its icon view: a tile in place of its lines (what it is:
// its title, or its language; how long it is), which opens the code in a
// panel floating under it. Nothing moves when it opens, and the code is
// edited there as a code block of its own: the panel holds an editor of the
// document's kind on one fenced block, and what is typed in it is written
// into the block of the document. Design: ./code.md#the-icon-view
//
//   data     { lang, title, raw, lineCount, lineNumbers }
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

const iconCode = () => h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
  h('path', { d: 'm8 8-4 4 4 4' }), h('path', { d: 'm16 8 4 4-4 4' }), h('path', { d: 'm13.5 5-3 14' }));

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
  const name = data.title || data.lang || 'code';
  return h('span', { className: `lv-code-icon${isOpen ? ' is-open' : ''}` },
    h('span', {
      ref: tileRef,
      className: 'lv-code-icon-tile',
      role: 'button',
      'aria-expanded': isOpen,
      title: isOpen ? 'Close the code' : 'Open the code',
      onMouseDown: (event) => {
        event.preventDefault();
        event.stopPropagation();
        isOpenSet((value) => !value);
      },
    },
    h('span', { className: 'lv-code-icon-glyph' }, iconCode()),
    h('span', { className: 'lv-code-icon-name' }, name),
    h('span', { className: 'lv-code-icon-count' }, `${data.lineCount} ${data.lineCount === 1 ? 'line' : 'lines'}${data.title && data.lang ? ` · ${data.lang}` : ''}`)),
    h(CodeLabel, { data: { lang: data.lang, title: '', view: 'icon', isNumbered: false }, config: { isReadOnly: config.isReadOnly, isEditing: config.isEditing }, onEvent }),
    isOpen ? h(FloatPanel, { config: { anchorRef: tileRef, className: 'lv-code-panel', widthMin: 420, label: `The code of ${name}` }, onEvent: () => isOpenSet(false) },
      config.isReadOnly || !ChildrenEdit
        ? (ChildrenRender ? h(ChildrenRender, { text }) : h('pre', null, data.raw))
        : h(ChildrenEdit, { text, onEvent: panelEventHandle })) : null);
}
