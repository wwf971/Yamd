import { createElement as h } from 'react';
import { iconGet } from './icon-set.js';

// An icon of the set (comp/icon-set.js), in the color of the text around it:
// 16 px (comp/icon.css). Written without JSX, so that what uses it loads in node.
export function Icon({ name }) {
  const icon = iconGet(name);
  return icon ? h('svg', { className: 'lv-icon', viewBox: '0 0 24 24', 'aria-hidden': true }, h('path', { d: icon.path })) : null;
}
