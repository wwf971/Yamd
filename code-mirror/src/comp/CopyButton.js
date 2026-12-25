import { createElement as h, useEffect, useRef, useState } from 'react';

// Copying a short text by a press: what a URL, a text to copy and a password
// share. Design: code-mirror/doc/mdx.md#a-button-in-a-label
//
//   textCopy(text) -> Promise<boolean>   the text on the clipboard; false: the browser refused
//   ToolButton   a small button at the end of a label, its mark alone
//                { mark, label, isDisabled?, disabledWhy?, onPress }
//   CopyButton   { text, what, isWordShown?, className?, isDisabled?, disabledWhy? }
//                what: what it copies, in words ("the address"). isWordShown: with the
//                word Copy, as a button of a panel. That it was copied is said by its
//                mark (a check) for a moment, in the same room: nothing moves
//
// A press is the button's own: it opens nothing under it, and the focus and the
// selection of the text stay where they are.
//
// Written without JSX, so that the kinds using it load in node.

const SAID_MS = 1600;

const svg = (...pathList) => h('svg', {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
}, ...pathList.map((d) => h('path', { key: d, d })));

export const TOOL_MARK = Object.freeze({
  copy: () => svg('M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1Z', 'M16 5V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1'),
  copied: () => svg('m5 12.5 4.5 4.5L19 7.5'),
  refused: () => svg('M7 7l10 10', 'M17 7 7 17'),
  show: () => svg('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z', 'M12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6Z'),
  hide: () => svg('M9.9 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.6', 'M6.4 7.3A16.6 16.6 0 0 0 2.5 12S6 18.5 12 18.5a9.5 9.5 0 0 0 4.8-1.3', 'M4 4l16 16'),
});

export async function textCopy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // a page not served over https has no clipboard of its own
  }
  const focused = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(field);
  field.select();
  let isCopied = false;
  try {
    isCopied = document.execCommand('copy');
  } catch {
    // refused
  }
  field.remove();
  focused?.focus?.({ preventScroll: true });
  return isCopied;
}

export function ToolButton({ mark, label, className = '', word = '', isDisabled = false, disabledWhy = '', onPress }) {
  return h('span', {
    className: `${word ? 'lv-label-button' : 'lv-tool-button'}${isDisabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`,
    role: 'button',
    'data-press-own': '',
    'aria-label': label,
    'aria-disabled': isDisabled,
    title: isDisabled ? disabledWhy : label,
    onMouseDown: (event) => {
      event.preventDefault();
      event.stopPropagation();
    },
    onClick: (event) => {
      event.stopPropagation();
      if (!isDisabled) onPress(event);
    },
  }, mark, word ? h('span', null, word) : null);
}

export function CopyButton({ text, what, isWordShown = false, className = '', isDisabled = false, disabledWhy = '' }) {
  // what the last press came to: '' | 'copied' | 'refused'
  const [said, saidSet] = useState('');
  const timerRef = useRef(0);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  const press = async () => {
    const isCopied = await textCopy(text);
    saidSet(isCopied ? 'copied' : 'refused');
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => saidSet(''), SAID_MS);
  };
  return h(ToolButton, {
    mark: TOOL_MARK[said || 'copy'](),
    word: isWordShown ? 'Copy' : '',
    label: said === 'copied' ? 'Copied' : said === 'refused' ? 'The browser did not let it be copied' : `Copy ${what}`,
    className: `${className}${said ? ` is-${said}` : ''}`,
    isDisabled,
    disabledWhy,
    onPress: press,
  });
}
