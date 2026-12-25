import { createElement as h, useEffect, useRef, useState } from 'react';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { NumField } from '../../comp/NumField.js';
import { PropChoice } from '../../comp/PropRow.js';
import {
  PICTURE_PART_LIST, PICTURE_SIZE_MAX, PICTURE_SIZE_MIN,
  pictureSizeDraftBegin, pictureSizeDraftHeightSet, pictureSizeDraftIsChanged, pictureSizeDraftKeptSet,
  pictureSizeDraftPartGet, pictureSizeDraftPartSet, pictureSizeDraftWidthSet, pictureSizeDraftWrite,
} from './picture-size.js';

// The size of a picture set in detail: the panel its bar's ▾ opens. Design: picture.md#its-size
//
//   config   { anchorRef, width, height, own, shown }
//              anchorRef   the bar it floats under
//              width, height   what its Markdown says
//              own, shown  { width, height } of the image itself, and as it is on the page now
//              room        the width of its line (it is drawn no wider), or null
//   onEvent  ('draft', { width, height })   the size to draw it at while the panel is open
//            ('apply', { width, height })   the size to write (height null: its proportions kept)
//            ('close')                      closed; nothing written
//
// What is set is a draft: the picture is drawn at it, nothing is written until Apply (Enter,
// ⌘Enter) or a press outside the panel; Cancel or Escape drops it, the picture as it was.
//
// Written without JSX, so that the kind using it loads in node.

const pressOwn = (act) => (event) => {
  event.preventDefault();
  event.stopPropagation();
  act(event);
};

const RATIO_ITEM_LIST = [
  { name: 'kept', label: 'Kept', description: 'its height follows its width, as in the image itself' },
  { name: 'free', label: 'Free', description: 'its width and its height set each on its own' },
];

export function PictureSizePanel({ config, onEvent }) {
  const { anchorRef, width = null, height = null, own = null, shown = null, room = null } = config;
  const [begin] = useState(() => pictureSizeDraftBegin({ width, height }, { own, shown }));
  const [draft, draftSet] = useState(begin);
  const isChanged = pictureSizeDraftIsChanged(draft, begin);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const stateRef = useRef({ draft, isChanged });
  stateRef.current = { draft, isChanged };

  const draftChange = (next) => {
    draftSet(next);
    const { width: widthDrawn, height: heightDrawn } = pictureSizeDraftWrite(next);
    onEventRef.current('draft', { width: widthDrawn, height: heightDrawn });
  };
  const apply = () => {
    const { draft: draftNow, isChanged: isChangedNow } = stateRef.current;
    if (isChangedNow) onEventRef.current('apply', pictureSizeDraftWrite(draftNow));
    else onEventRef.current('close');
  };
  const cancel = () => onEventRef.current('close');

  // Escape, wherever the focus is (a press on the bar leaves it in the text): the draft dropped.
  // Enter or ⌘Enter outside a number being typed: applied
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('.lv-num-field.is-editing')) return;
      const isInPanel = event.target instanceof Element && event.target.closest('.lv-picture-size-panel');
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      } else if (event.key === 'Enter' && (isInPanel || event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        event.stopPropagation();
        apply();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const partNow = pictureSizeDraftPartGet(draft);
  const ownWhy = 'its own size is not known yet: the image has not loaded';
  const ratioWhy = 'its proportions are not known yet: the image has not loaded';
  const numCommon = { step: 10, min: PICTURE_SIZE_MIN, max: PICTURE_SIZE_MAX, unit: 'px' };
  const row = (label, value) => h('div', { className: 'lv-prop-row' },
    h('span', { className: 'lv-prop-label' }, label),
    h('span', { className: 'lv-prop-value' }, value));

  return h(FloatPanel, {
    config: { anchorRef, widthMin: 300, widthMax: 300, label: 'The size of the picture', className: 'lv-prop-panel lv-picture-size-panel' },
    // a press outside the panel: leaving it, what was set is written
    onEvent: (eventType) => { if (eventType === 'close') apply(); },
  },
  h('div', { className: 'lv-prop-head lv-picture-size-head' },
    h('span', null, 'Size'),
    h('span', { className: 'lv-picture-size-own' }, draft.own ? `its own ${draft.own.width} × ${draft.own.height} px` : 'its own size not known yet')),
  row('Width', h(NumField, { ...numCommon, label: 'Width', value: draft.width, onChange: (value) => draftChange(pictureSizeDraftWidthSet(draft, value)) })),
  row('Height', h(NumField, {
    ...numCommon, label: 'Height', value: draft.height, emptyText: 'auto',
    isDisabled: draft.isRatioKept && !draft.ratio, disabledWhy: ratioWhy,
    onChange: (value) => draftChange(pictureSizeDraftHeightSet(draft, value)),
  })),
  room && draft.width > room ? h('div', { className: 'lv-picture-size-note' }, `Drawn ${room} px wide here: its line is no wider.`) : null,
  row('Proportions', h(PropChoice, {
    label: 'Its proportions', itemList: RATIO_ITEM_LIST, valueSelected: draft.isRatioKept ? 'kept' : 'free',
    onChoose: (item) => draftChange(pictureSizeDraftKeptSet(draft, item.name === 'kept')),
  })),
  row('Own size', h(PropChoice, {
    label: 'A part of its own size',
    itemList: PICTURE_PART_LIST.map((percent) => ({ name: String(percent), label: `${percent}%`, description: draft.own ? `${Math.round(draft.own.width * percent / 100)} × ${Math.round(draft.own.height * percent / 100)} px` : '' })),
    valueSelected: partNow === null ? '' : String(partNow),
    isDisabled: !draft.own, disabledWhy: ownWhy,
    onChoose: (item) => draftChange(pictureSizeDraftPartSet(draft, Number(item.name))),
  })),
  h('div', { className: 'lv-picture-size-foot' },
    h('span', { className: `lv-picture-size-state${isChanged ? ' is-changed' : ''}` }, isChanged ? 'Not applied' : 'No changes'),
    h('span', { className: 'lv-picture-ask-button', role: 'button', title: 'The picture as it was (Escape)', onMouseDown: pressOwn(cancel) }, 'Cancel'),
    h('span', {
      className: `lv-picture-ask-button is-primary${isChanged ? '' : ' is-disabled'}`,
      role: 'button',
      'aria-disabled': !isChanged,
      title: isChanged ? 'Write this size (Enter)' : 'Nothing set differs from what it is',
      onMouseDown: pressOwn(() => { if (isChanged) apply(); }),
    }, 'Apply')));
}
