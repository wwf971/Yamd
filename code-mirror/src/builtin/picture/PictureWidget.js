import { createElement as h, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAssetUrl } from '../../comp/asset-url.js';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { PICTURE_ALIGN_CENTER, PICTURE_ALIGN_INLINE, PICTURE_ALIGN_LEFT, PICTURE_ALIGN_RIGHT } from './picture-alt.js';

// A picture of a document, drawn as one unit. Design: picture.md
//
//   data     { src, alt, align, width, height }       what its Markdown says
//   config   { isReadOnly, liveConfig, assetUrlGet }   the document it is drawn in
//   onEvent  ('caretPut', { side: 'before' | 'after' })   a press on it: the caret beside it
//            ('alignSet', { align }) ('sizeSet', { width })  its display options written
//            ('sourceOpen')                               its source opened, in the room it took
//            ('remove')                                   its text taken away (asked first)
//
// While the pointer is on it, a bar floats over it: Open (the picture large, in a
// window over the page), and where the document is edited its alignment, its size,
// Source and Remove. The bar takes no room: nothing moves when it shows.
//
// Written without JSX, so that the kind using it loads in node.

export const PICTURE_SIZE_LIST = Object.freeze([
  { name: 'small', label: 'S', width: 240, description: 'small: 240 px wide' },
  { name: 'medium', label: 'M', width: 480, description: 'medium: 480 px wide' },
  { name: 'large', label: 'L', width: 720, description: 'large: 720 px wide' },
  { name: 'original', label: 'Original', width: null, description: 'as large as it is, no wider than its line' },
]);

const ALIGN_ITEM_LIST = [
  { name: PICTURE_ALIGN_INLINE, label: 'Inline', description: 'in the line, among the text' },
  { name: PICTURE_ALIGN_LEFT, label: 'Left', description: 'on a row of its own, at the left' },
  { name: PICTURE_ALIGN_CENTER, label: 'Center', description: 'on a row of its own, in the middle' },
  { name: PICTURE_ALIGN_RIGHT, label: 'Right', description: 'on a row of its own, at the right' },
];

// a press on the bar is the bar's: the text keeps its selection, the editor its focus
const pressOwn = (act) => (event) => {
  event.preventDefault();
  event.stopPropagation();
  act(event);
};

function Segment({ label, itemList, valueSelected, onChoose }) {
  return h('span', { className: 'lv-comp-bar-seg', role: 'radiogroup', 'aria-label': label, title: label },
    itemList.map((item) => h('span', {
      key: item.name,
      className: `lv-comp-bar-seg-item${item.name === valueSelected ? ' is-selected' : ''}`,
      role: 'radio',
      'aria-checked': item.name === valueSelected,
      title: item.description,
      onMouseDown: pressOwn(() => { if (item.name !== valueSelected) onChoose(item); }),
    }, item.label)));
}

// the picture large, in a window over the page: Escape, a press outside it or its × close it
function PicturePopup({ url, alt, onClose }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);
  return createPortal(h('div', {
    className: 'lv-picture-popup',
    role: 'dialog',
    'aria-label': alt || 'The picture',
    onMouseDown: (event) => { if (event.target === event.currentTarget) onClose(); },
  },
  h('figure', { className: 'lv-picture-popup-body' },
    h('img', { src: url, alt, draggable: false }),
    alt ? h('figcaption', null, alt) : null),
  h('span', { className: 'lv-picture-popup-close', role: 'button', 'aria-label': 'Close', title: 'Close (Escape)', onMouseDown: pressOwn(onClose) }, '×')),
  document.body);
}

export function PictureWidget({ data, config, onEvent }) {
  const { src, alt = '', align = PICTURE_ALIGN_INLINE, width = null, height = null } = data;
  const isReadOnly = config?.isReadOnly === true;
  const asset = useAssetUrl(src, config);
  const [isPopupOpen, isPopupOpenSet] = useState(false);
  const [isAsking, isAskingSet] = useState(false);
  const frameRef = useRef(null);
  const removeRef = useRef(null);

  // Escape closes the question (the focus stays in the text, not in the panel)
  useEffect(() => {
    if (!isAsking) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      isAskingSet(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isAsking]);

  // a press on the picture itself: the caret on the side of it the press was on
  const onFramePress = (event) => {
    if (event.button !== 0 || isReadOnly) return;
    event.preventDefault();
    const rect = frameRef.current.getBoundingClientRect();
    onEvent('caretPut', { side: event.clientX < rect.left + rect.width / 2 ? 'before' : 'after' });
  };

  const removeAsk = async () => {
    const confirm = config?.liveConfig?.pictureRemoveConfirm;
    if (typeof confirm !== 'function') {
      isAskingSet(true);
      return;
    }
    let isConfirmed = false;
    try {
      isConfirmed = Boolean(await confirm({ src, alt }));
    } catch {
      isConfirmed = false;
    }
    if (isConfirmed) onEvent('remove');
  };

  const sizeSelected = PICTURE_SIZE_LIST.find((one) => one.width === width)?.name ?? (width ? '' : 'original');

  let body;
  if (asset.url) {
    body = h('img', {
      src: asset.url, alt, title: alt || undefined, draggable: false,
      ...(width ? { width } : {}), ...(height ? { height } : {}),
    });
  } else if (asset.message) {
    body = h('span', { className: 'lv-picture-missing', title: asset.message }, `${alt || src} (not found)`);
  } else {
    body = h('span', { className: 'lv-picture-wait', style: { width: `${width || 120}px`, height: `${height || (width ? Math.round(width * 0.6) : 72)}px` } },
      h('span', { className: 'lv-picture-spinner' }));
  }

  const bar = h('span', { className: `lv-comp-bar lv-picture-bar${isAsking ? ' is-open' : ''}`, contentEditable: false, onMouseDown: pressOwn(() => {}) },
    asset.url ? h('span', { className: 'lv-comp-bar-button', role: 'button', title: 'Open it large', onMouseDown: pressOwn(() => isPopupOpenSet(true)) }, 'Open') : null,
    isReadOnly ? null : [
      h(Segment, { key: 'align', label: 'How it stands', itemList: ALIGN_ITEM_LIST, valueSelected: align, onChoose: (item) => onEvent('alignSet', { align: item.name }) }),
      h(Segment, { key: 'size', label: width ? `Its size: ${width} px wide` : 'Its size', itemList: PICTURE_SIZE_LIST, valueSelected: sizeSelected, onChoose: (item) => onEvent('sizeSet', { width: item.width }) }),
      h('span', { key: 'source', className: 'lv-comp-bar-button', role: 'button', title: 'Show its source', onMouseDown: pressOwn(() => onEvent('sourceOpen')) }, 'Source'),
      h('span', {
        key: 'remove', ref: removeRef, className: 'lv-comp-bar-button is-danger lv-picture-remove', role: 'button', 'aria-label': 'Remove the picture', title: 'Remove the picture',
        onMouseDown: pressOwn(() => { void removeAsk(); }),
      }, '×'),
    ]);

  return h('span', { className: `lv-picture-frame${isAsking ? ' is-open' : ''}`, 'data-unit-box': '', ref: frameRef, onMouseDown: onFramePress, onDoubleClick: () => { if (asset.url) isPopupOpenSet(true); } },
    body,
    bar,
    isAsking ? h(FloatPanel, {
      config: { anchorRef: removeRef, widthMin: 220, widthMax: 260, label: 'Remove the picture?', className: 'lv-picture-ask' },
      onEvent: (eventType) => { if (eventType === 'close') isAskingSet(false); },
    },
    h('div', { className: 'lv-picture-ask-body' },
      h('div', { className: 'lv-picture-ask-text' }, 'Remove this picture from the text?'),
      h('div', { className: 'lv-picture-ask-row' },
        h('span', { className: 'lv-picture-ask-button', role: 'button', onMouseDown: pressOwn(() => isAskingSet(false)) }, 'Keep it'),
        h('span', { className: 'lv-picture-ask-button is-danger', role: 'button', onMouseDown: pressOwn(() => { isAskingSet(false); onEvent('remove'); }) }, 'Remove')))) : null,
    isPopupOpen && asset.url ? h(PicturePopup, { url: asset.url, alt, onClose: () => isPopupOpenSet(false) }) : null);
}
