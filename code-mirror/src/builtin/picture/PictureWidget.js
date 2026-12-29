import { createElement as h, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAssetUrl } from '../../comp/asset-url.js';
import { hostFileOf, isOpenOffered } from '../../comp/host-file.js';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { SourceField } from '../../comp/SourceField.js';
import { ViewMenu } from '../../comp/ViewMenu.js';
import { COMPACT_MARK, CompactButton, CompactIcon, CompactLabel, CompactPanel } from '../../comp/CompactView.js';
import { FORM_FILE } from '../file/file-form.js';
import { VIEW_ICON, compactViewIs, fileNameOf } from '../../comp/compact-view.js';
import { PICTURE_ALIGN_CENTER, PICTURE_ALIGN_INLINE, PICTURE_ALIGN_LEFT, PICTURE_ALIGN_RIGHT, PICTURE_VIEW_FULL, pictureSourceRead, pictureViewList } from './picture-alt.js';
import { filePick } from '../../file-take/file-pick.js';
import { PictureSizePanel } from './PictureSizePanel.js';
import { pictureHandoverDone, pictureHandoverGet } from './picture-pending.js';

// A picture of a document, drawn as one unit. Design: picture.md
//
//   data     { src, alt, align, width, height, view }   what its Markdown says
//   config   { isReadOnly, liveConfig, assetUrlGet }   the document it is drawn in
//   onEvent  ('caretPut', { side: 'before' | 'after' })   a press on it: the caret beside it
//            ('alignSet', { align }) ('sizeSet', { width, height }) ('viewSet', { view })  its display options written
//            ('sourceGet') -> { code, data: { text } }   its Markdown, for its Source field
//            ('sourceSet', { text })                      its Markdown typed there, put in its place
//            ('remove')                                   its text taken away (asked first)
//            ('srcClear')                                 its image taken out, the picture left as a place for one
//            ('fileTake', { file })                       an image chosen for it
//
// With no image (src ''), or one that is not found, it is a place for one: a box as large as the
// picture will be, saying how one is put there (data-picture-holder: what a file is dropped on).
// data.wait: an image on its way into it ({ id, previewUrl, name, type, message, isAsFile }), its preview shown
// under a spinning circle, or why not. Everything is offered for it that is for one that is there: how it is
// shown (File: it is written as one once it is there), its size, its name, its panel, taken away; what is open
// (a menu, a field, its panel) stays open as it arrives.
//
// While the pointer is on it, a bar floats over it: Open (the picture large, in a
// window over the page), and where the document is edited its view, its alignment,
// its size, Source and Remove. The bar takes no room: nothing moves when it shows.
// Source opens its Markdown in a field floating under it (comp/SourceField.js): the picture
// stays where it is and is drawn from what is typed as it is typed; Enter or leaving the field
// writes it, Escape drops it.
// The last item of its size, ▾ (or the size it has when it is none of the others), opens
// its size in detail (PictureSizePanel.js): the picture is drawn at what is set there until
// it is applied or dropped.
//
// Its views: full (the picture where it stands, the default), label and icon (the
// compact views every thing shares: comp/compact-view.js). A press on its label or
// its icon opens the picture in a panel floating under it; the bar floats above it.
//
// A picture that ends a pending one (picture-pending.js) is drawn from the preview its box showed, at
// once and at the same size. Its own image is loaded in an element laid over the preview, unseen;
// once that element has loaded and decoded it, it takes the preview's place in the line (the same
// element, the same pixels). Nothing jumps, nothing goes blank; the dimmed preview and its spinning
// circle fade into the picture.
//
// A picture the host keeps (comp/host-file.js) has the host's ⋯ in its bar and in the panel of its
// label or icon, whose head says its name as the host does.
//
// Its frame carries its address and its name (data-src, data-name), so that a host may mark what it
// knows of the picture there (one in the trash: dimmed, its name struck through) by rules of its own.
//
// Written without JSX, so that the kind using it loads in node.

// how long the preview a picture took over fades into it (LiveEditor.css: lv-picture-arrive)
const ARRIVE_MS = 400;
// a picture narrower than its bar: the bar floats above it, on one row, covering none of it
const BAR_ROOM_PX = 660;
// the place of an image whose size nothing says yet
const HOLDER_WIDTH_PX = 240;
const HOLDER_HEIGHT_RATIO = 2 / 3;
// narrower than this it says less
const HOLDER_TEXT_PX = 170;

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

function Segment({ label, itemList, valueSelected, onChoose, tail = null }) {
  return h('span', { className: 'lv-comp-bar-seg', role: 'radiogroup', 'aria-label': label, title: label },
    itemList.map((item) => h('span', {
      key: item.name,
      className: `lv-comp-bar-seg-item${item.name === valueSelected ? ' is-selected' : ''}`,
      role: 'radio',
      'aria-checked': item.name === valueSelected,
      title: item.description,
      onMouseDown: pressOwn(() => { if (item.name !== valueSelected) onChoose(item); }),
    }, item.label)),
    tail);
}

const CHEVRON_SVG = () => h('svg', { className: 'lv-picture-size-chevron', viewBox: '0 0 12 12', width: 10, height: 10, 'aria-hidden': true },
  h('path', { d: 'M2.5 4.5 6 8l3.5-3.5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }));

// the picture large, in a window over the page: Escape, a press outside it or its × close it
export function PicturePopup({ url, alt, onClose }) {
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

// the place of an image: a box, what it is a place for, and the button that chooses one
//   missing   the name of an image that is not found; '' when there is none
function PictureHolder({ width, height, missing = '', isReadOnly, isFileTaken, onFile }) {
  const isNarrow = Boolean(width) && width < HOLDER_TEXT_PX;
  const widthDrawn = width || HOLDER_WIDTH_PX;
  const isOffered = !isReadOnly && isFileTaken;
  const says = missing ? `${missing} (not found)` : isOffered ? 'Paste or drop an image here' : 'No image';
  return h('span', {
    className: `lv-picture-holder${isNarrow ? ' is-narrow' : ''}${missing ? ' is-missing' : ''}`,
    ...(isOffered ? { 'data-picture-holder': '' } : {}),
    title: says,
    style: { width: `${widthDrawn}px`, aspectRatio: `${widthDrawn} / ${height || Math.round(widthDrawn * HOLDER_HEIGHT_RATIO)}` },
  },
  COMPACT_MARK.picture(),
  isNarrow ? null : h('span', { className: 'lv-picture-holder-says' }, says),
  isOffered ? h('span', {
    className: 'lv-picture-holder-choose', role: 'button', 'data-press-own': '', title: 'Choose an image of this computer',
    onMouseDown: pressOwn(() => {}),
    onClick: () => filePick(([file]) => onFile(file), { accept: 'image/*' }),
  }, isNarrow ? 'Choose…' : 'Choose an image…') : null);
}

// one image, one drawing: another image put into the picture starts anew (its preview handed over). One that was
// on its way and is there now is the same image: its drawing goes on, with what is open of it
export function PictureWidget(props) {
  const { src, wait } = props.data;
  const drawnRef = useRef({ src, key: src || 'empty', waitId: '' });
  const drawn = drawnRef.current;
  if (drawn.src !== src) {
    if (drawn.src !== '' || !drawn.waitId || pictureHandoverGet(src)?.id !== drawn.waitId) drawn.key = src || 'empty';
    drawn.src = src;
  }
  if (wait) drawn.waitId = wait.id;
  return h(PictureDrawn, { key: drawn.key, ...props });
}

function PictureDrawn({ data, config, onEvent }) {
  // its Markdown being typed in its Source field (null: closed): the picture is drawn from it
  const [sourceDraft, sourceDraftSet] = useState(null);
  // while what is typed is no picture (a parenthesis on its way), the last one it was stays drawn
  const sourceShownLastRef = useRef(null);
  const sourceRead = sourceDraft === null ? null : pictureSourceRead(sourceDraft);
  if (sourceDraft === null) sourceShownLastRef.current = null;
  else if (sourceRead) sourceShownLastRef.current = sourceRead;
  const sourceShown = sourceDraft === null ? null : sourceShownLastRef.current;
  const { src, alt = '', align = PICTURE_ALIGN_INLINE, width = null, height = null, view = PICTURE_VIEW_FULL } = sourceShown ?? data;
  const isCompact = compactViewIs(view);
  // its label or icon opened: the picture in a panel under it
  const [isCompactOpen, isCompactOpenSet] = useState(false);
  const compactRef = useRef(null);
  const isReadOnly = config?.isReadOnly === true;
  // no image: nothing to ask the host for
  const asset = useAssetUrl(src, src ? config : null);
  const wait = data.wait || null;
  const isWaiting = Boolean(wait) && !wait.message && !src;
  const isAsFile = isWaiting && wait.isAsFile === true;
  const isFileTaken = config?.isFileTaken === true;
  // the preview a box handed over, kept until the picture's own image is loaded and decoded in the
  // element that then shows it
  const handoverRef = useRef({ src: null, held: null });
  if (handoverRef.current.src !== src) handoverRef.current = { src, held: src ? pictureHandoverGet(src) : null };
  const handover = handoverRef.current.held;
  // (of which address: the picture may be drawn from before it has one)
  const [srcDecoded, srcDecodedSet] = useState(null);
  const isOwnDecoded = srcDecoded === src;
  // the fade of the preview is let finish first: the picture never steps from half dim to clear
  const [srcFaded, srcFadedSet] = useState(null);
  const isFadeDone = !handover || srcFaded === src;
  useEffect(() => {
    if (isFadeDone) return undefined;
    const timer = setTimeout(() => srcFadedSet(src), ARRIVE_MS);
    return () => clearTimeout(timer);
  }, [isFadeDone, src]);
  const isOwnShown = !handover || (isOwnDecoded && isFadeDone);
  useEffect(() => { if (handover && isOwnShown) pictureHandoverDone(src); }, [handover, isOwnShown, src]);
  const onOwnLoad = (event) => {
    if (isOwnDecoded) return;
    const decoded = () => srcDecodedSet(src);
    const image = event.currentTarget;
    (typeof image.decode === 'function' ? image.decode() : Promise.resolve()).then(decoded, decoded);
  };
  const [isPopupOpen, isPopupOpenSet] = useState(false);
  const [isAsking, isAskingSet] = useState(false);
  // the list of its views open (Display): the bar stays while it is
  const [isViewMenuOpen, isViewMenuOpenSet] = useState(false);
  const [isHostMenuOpen, isHostMenuOpenSet] = useState(false);
  const frameRef = useRef(null);
  const removeRef = useRef(null);
  const barRef = useRef(null);
  // whether the bar floats above the picture (narrower than it) or over its top left corner;
  // decided as the pointer comes onto it
  const [isBarAbove, isBarAboveSet] = useState(false);
  const onFrameEnter = () => {
    const frameWidth = frameRef.current?.getBoundingClientRect().width ?? 0;
    isBarAboveSet(!isReadOnly && frameWidth < BAR_ROOM_PX);
  };
  // its size in detail: open with what the picture is drawn at meanwhile ({ width, height } or
  // null: as its Markdown says), and the sizes it opened with
  const [sizeOpen, sizeOpenSet] = useState(null);
  const [sizeDraft, sizeDraftSet] = useState(null);
  const sizePanelClose = () => {
    sizeOpenSet(null);
    sizeDraftSet(null);
  };
  const sizePanelToggle = () => {
    if (sizeOpen) {
      sizePanelClose();
      return;
    }
    const image = frameRef.current?.querySelector('img:not(.lv-picture-own-wait)');
    const rect = image?.getBoundingClientRect();
    // the width of its line: it is drawn no wider
    const line = frameRef.current?.closest('.cm-line');
    const lineStyle = line ? getComputedStyle(line) : null;
    const room = line ? Math.floor(line.clientWidth - parseFloat(lineStyle.paddingLeft) - parseFloat(lineStyle.paddingRight)) : null;
    sizeOpenSet({
      own: image?.naturalWidth ? { width: image.naturalWidth, height: image.naturalHeight } : null,
      shown: rect?.width ? { width: Math.round(rect.width), height: Math.round(rect.height) } : null,
      room: room > 0 ? room : null,
    });
  };
  // its Source field: opened with its Markdown; closed, what was typed written (unless dropped)
  const sourceOpen = () => {
    const got = onEvent('sourceGet');
    if (got?.code === 0) sourceDraftSet(got.data.text);
  };
  const sourceClose = (isWritten) => {
    const text = sourceDraft;
    sourceDraftSet(null);
    if (isWritten && text !== null) onEvent('sourceSet', { text });
  };
  // what the bar writes closes the size panel first (its draft dropped) and the Source field
  // (what was typed there written)
  const barEvent = (eventType, eventData) => {
    sizePanelClose();
    if (sourceDraft !== null) sourceClose(true);
    onEvent(eventType, eventData);
  };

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

  const sizeListed = PICTURE_SIZE_LIST.find((one) => one.width === width && !height);
  const sizeSelected = sizeListed?.name ?? (width ? 'set' : 'original');

  // while its size panel is open, drawn at what is set there
  const sizeDrawn = sizeDraft ?? { width, height };
  // a width and a height: the box keeps their proportions where its line is narrower, and the
  // picture is drawn in it without being stretched (a host's img { height: auto } changes nothing)
  const isBoxSet = Boolean(sizeDrawn.width && sizeDrawn.height);
  const sizeProps = {
    ...(sizeDrawn.width ? { width: sizeDrawn.width } : {}),
    ...(isBoxSet ? { height: sizeDrawn.height, style: { aspectRatio: `${sizeDrawn.width} / ${sizeDrawn.height}`, height: 'auto' } } : {}),
  };
  const name = alt || fileNameOf(src) || (src || isWaiting ? 'Picture' : 'No image');
  // what there is of it to look at: its own image, or meanwhile the preview it came with
  const urlShown = asset.url || (isWaiting ? wait.previewUrl : handover?.previewUrl) || '';
  const hostFile = hostFileOf(config?.liveConfig, src);
  const hostData = { src, name: alt, isReadOnly };
  const isOpenShown = Boolean(urlShown) && !isAsFile && (!src || isOpenOffered(hostFile, src));
  let body;
  let compactPanel = null;
  const holder = (option) => h(PictureHolder, { isReadOnly, isFileTaken, missing: src ? alt || src : '', onFile: (file) => onEvent('fileTake', { file }), ...option });
  if (isAsFile) {
    // as the file it will be: its name, a spinning circle for its mark
    body = h(CompactLabel, { mark: h('span', { className: 'lv-file-pending-spin' }), name, hint: `${name} is being added` });
  } else if (isCompact) {
    const press = (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      isCompactOpenSet((value) => !value);
    };
    const common = { ref: compactRef, mark: COMPACT_MARK.picture(), name, isNameEmpty: !src && !alt && !isWaiting, isOpen: isCompactOpen, hint: isCompactOpen ? 'Close the picture' : isWaiting ? `${name} is being added: press to open it` : 'Press to open the picture', onPress: press };
    const says = wait?.message || (asset.message ? 'not found' : src || isWaiting ? 'Picture' : 'No image');
    body = view === VIEW_ICON
      ? [h(CompactIcon, { key: 'icon', ...common, pictureUrl: urlShown, sub: says }), isWaiting ? h('span', { key: 'spin', className: 'lv-picture-spinner' }) : null]
      : h(CompactLabel, { ...common, ...(isWaiting ? { mark: h('span', { className: 'lv-file-pending-spin' }) } : {}), sub: wait?.message || '' });
    if (isCompactOpen) {
      compactPanel = h(CompactPanel, {
        anchorRef: compactRef, mark: COMPACT_MARK.picture(), name, onClose: () => isCompactOpenSet(false),
        // the name it has in this document (its alt text), not the name of its file
        onNameSet: isReadOnly ? undefined : (text) => onEvent('nameSet', { name: text }),
        nameNode: hostFile?.NameComp ? h(hostFile.NameComp, hostData) : null,
        tool: [
          isOpenShown ? h(CompactButton, { key: 'open', label: 'Open', mark: COMPACT_MARK.open(), onPress: () => { isCompactOpenSet(false); isPopupOpenSet(true); } }) : null,
          hostFile?.MenuComp ? h(hostFile.MenuComp, { key: 'menu', ...hostData, place: 'panel', onClose: () => isCompactOpenSet(false) }) : null,
        ],
      },
      urlShown ? h('img', { src: urlShown, alt, draggable: false })
        : !src || asset.message ? holder({}) : h('span', { className: 'lv-compact-fact' }, 'Looking for it…'));
    }
  } else if (wait?.previewUrl && !src) {
    // on its way, or refused: why is said over it a moment
    body = [
      h('img', { key: 'preview', src: wait.previewUrl, alt, draggable: false, className: 'is-on-way', ...sizeProps }),
      isWaiting ? h('span', { key: 'spin', className: 'lv-picture-spinner' }) : null,
    ];
  } else if (handover) {
    // always a list, keyed: the element of its own image stays the same when the preview goes
    body = [
      isOwnShown ? null : h('img', { key: 'preview', src: handover.previewUrl, alt, draggable: false, className: 'is-arriving', ...sizeProps }),
      asset.url ? h('img', {
        key: 'own', src: asset.url, alt, title: alt || undefined, draggable: false, onLoad: onOwnLoad,
        ...(isOwnShown ? {} : { className: 'lv-picture-own-wait', 'aria-hidden': true }), ...sizeProps,
      }) : null,
    ];
  } else if (asset.url) {
    body = h('img', { src: asset.url, alt, title: alt || undefined, draggable: false, ...sizeProps });
  } else if (!src || asset.message) {
    body = holder({ width: sizeDrawn.width, height: sizeDrawn.height });
  } else {
    body = h('span', { className: 'lv-picture-wait', style: { width: `${width || 120}px`, height: `${height || (width ? Math.round(width * 0.6) : 72)}px` } },
      h('span', { className: 'lv-picture-spinner' }));
  }

  // the last item of its size: ▾, or the size it has when it is none of the others
  const sizeSetText = width ? `${width}${height ? ` × ${height}` : ''} px` : '';
  const sizeMore = h('span', {
    key: 'more',
    className: `lv-comp-bar-seg-item lv-picture-size-more${sizeSelected === 'set' ? ' is-selected' : ''}${sizeOpen ? ' is-open' : ''}`,
    role: 'button',
    'aria-haspopup': 'dialog',
    'aria-expanded': Boolean(sizeOpen),
    title: sizeSelected === 'set' ? `Its size: ${sizeSetText}. Set it in detail` : 'Set its size in detail',
    onMouseDown: pressOwn(sizePanelToggle),
  }, sizeSelected === 'set' ? h('span', { className: 'lv-picture-size-set' }, sizeSetText) : null, CHEVRON_SVG());

  // the host's ⋯ of a file it keeps: of a label or an icon it stands in their panel
  const hostMenu = hostFile?.MenuComp && !isCompact
    ? h(hostFile.MenuComp, { key: 'host', ...hostData, place: 'bar', onOpenChange: isHostMenuOpenSet, onClose: () => {} }) : null;

  // above a label, an icon or a picture narrower than it (it would cover it), else over the top
  // left corner of the picture
  const bar = h('span', { ref: barRef, className: `lv-comp-bar lv-picture-bar${isCompact || isAsFile || isBarAbove ? ' is-inline' : ''}${isAsking || sizeOpen || isViewMenuOpen || isHostMenuOpen ? ' is-open' : ''}`, contentEditable: false, onMouseDown: pressOwn(() => {}) },
    isOpenShown ? h('span', { className: 'lv-comp-bar-button', role: 'button', title: 'Open it in a window over the page', onMouseDown: pressOwn(() => { sizePanelClose(); isPopupOpenSet(true); }) }, 'Open') : null,
    isReadOnly ? hostMenu : [
      // how it is shown: one button, its views in a list under it (comp/ViewMenu.js)
      h(ViewMenu, {
        key: 'view',
        // its views, and as a file (file/file-form.js)
        data: { viewList: [...pictureViewList, ...(config?.formList ?? [])], view: isAsFile ? FORM_FILE : view },
        config: { className: 'lv-comp-bar-button' },
        onEvent: (eventType, eventData) => {
          if (eventType === 'openChange') {
            if (eventData.isOpen) sizePanelClose();
            isViewMenuOpenSet(eventData.isOpen);
          } else if (eventType === 'viewChoose') barEvent('viewSet', { view: eventData.view });
        },
      }),
      isAsFile ? null : h(Segment, { key: 'align', label: 'How it stands', itemList: ALIGN_ITEM_LIST, valueSelected: align, onChoose: (item) => barEvent('alignSet', { align: item.name }) }),
      isCompact || isAsFile ? null : h(Segment, { key: 'size', label: width ? `Its size: ${sizeSetText}` : 'Its size', itemList: PICTURE_SIZE_LIST, valueSelected: sizeSelected, onChoose: (item) => barEvent('sizeSet', { width: item.width }), tail: sizeMore }),
      isAsFile ? null : h('span', {
        key: 'source', className: `lv-comp-bar-button${sourceDraft !== null ? ' is-selected' : ''}`, role: 'button', 'aria-pressed': sourceDraft !== null,
        title: sourceDraft !== null ? 'Its Markdown is open under it: Enter or leaving the field writes it, Escape drops it' : 'Its Markdown, in a field under it; the picture stays',
        onMouseDown: pressOwn(() => { sizePanelClose(); if (sourceDraft !== null) sourceClose(true); else sourceOpen(); }),
      }, 'Source'),
      hostMenu,
      src || isWaiting ? h('span', {
        key: 'clear', className: 'lv-comp-bar-button', role: 'button', title: 'Take the image out; its place stays, for another one',
        onMouseDown: pressOwn(() => barEvent('srcClear')),
      }, 'Empty') : null,
      h('span', {
        key: 'remove', ref: removeRef, className: 'lv-comp-bar-button is-danger lv-picture-remove', role: 'button', 'aria-label': 'Remove the picture', title: 'Remove the picture',
        onMouseDown: pressOwn(() => { sizePanelClose(); if (sourceDraft !== null) sourceClose(false); if (src) void removeAsk(); else onEvent('remove'); }),
      }, '×'),
    ]);

  return h('span', { className: `lv-picture-frame${isAsking ? ' is-open' : ''}${isCompactOpen ? ' is-compact-open' : ''}${isWaiting ? ' is-waiting' : ''}`, 'data-unit-box': '', 'data-src': src || undefined, 'data-name': name, 'aria-busy': isWaiting || undefined, ref: frameRef, onMouseDown: onFramePress, onMouseEnter: onFrameEnter, onDoubleClick: () => { if (isOpenShown) isPopupOpenSet(true); } },
    body,
    // the spinning circle of the box it took over, fading with the dimness of the preview
    handover && !isCompact && !isOwnShown ? h('span', { className: 'lv-picture-spinner is-leaving', 'aria-hidden': true }) : null,
    wait?.message && !isCompact ? h('span', { className: 'lv-picture-pending-message' }, wait.message) : null,
    bar,
    compactPanel,
    isAsking ? h(FloatPanel, {
      config: { anchorRef: removeRef, widthMin: 220, widthMax: 260, label: 'Remove the picture?', className: 'lv-picture-ask' },
      onEvent: (eventType) => { if (eventType === 'close') isAskingSet(false); },
    },
    h('div', { className: 'lv-picture-ask-body' },
      h('div', { className: 'lv-picture-ask-text' }, 'Remove this picture from the text?'),
      h('div', { className: 'lv-picture-ask-row' },
        h('span', { className: 'lv-picture-ask-button', role: 'button', onMouseDown: pressOwn(() => isAskingSet(false)) }, 'Keep it'),
        h('span', { className: 'lv-picture-ask-button is-danger', role: 'button', onMouseDown: pressOwn(() => { isAskingSet(false); onEvent('remove'); }) }, 'Remove')))) : null,
    sourceDraft !== null ? h(SourceField, {
      data: { text: sourceDraft },
      config: { anchorRef: compactRef.current ? compactRef : frameRef, label: 'Markdown' },
      onEvent: (eventType, eventData) => {
        if (eventType === 'textChange') sourceDraftSet(eventData.text);
        else if (eventType === 'commit') sourceClose(true);
        else if (eventType === 'cancel') sourceClose(false);
      },
    }) : null,
    sizeOpen && !isCompact ? h(PictureSizePanel, {
      config: { anchorRef: barRef, width, height, own: sizeOpen.own, shown: sizeOpen.shown, room: sizeOpen.room },
      onEvent: (eventType, eventData) => {
        if (eventType === 'draft') sizeDraftSet(eventData);
        else if (eventType === 'apply') barEvent('sizeSet', eventData);
        else if (eventType === 'close') sizePanelClose();
      },
    }) : null,
    isPopupOpen && urlShown ? h(PicturePopup, { url: urlShown, alt, onClose: () => isPopupOpenSet(false) }) : null);
}
