import { createElement as h, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// A number that is dragged, typed or stepped, never a browser number field (no two chevrons):
//
//   drag sideways on it   a step per 8 px moved, wherever on it the press began. Let go on Cancel,
//                         which shows under it meanwhile, or Escape: back to where it was
//   a press on it         typed: all of it selected, Enter or leaving takes it, Escape drops it
//   − and +               a step down, a step up
//
//   value       the number shown (null: none set, emptyValue or emptyText shown dimmed)
//   emptyValue  what it is now though none is set: a drag and a step begin from there
//   step        what a drag of 8 px or − / + changes (default 1; 0.05: a number with decimals)
//   digitCount  how many decimals are kept of what is typed (default: those of step)
//   min, max    the bounds a value is kept in
//   unit        a word after it (px)
//   label       what a screen reader calls it
//   emptyText   shown while it has no value
//   minWhy      said on −, greyed, at the lower bound: why it goes no lower
//   isDisabled  greyed; disabledWhy says why (its title)
//   onChange(value)   a new value in the bounds: once, at the end of a drag
//   onDraft(value)    where a drag is now, to draw what it changes; null: the drag is over
//
// Written without JSX, so that the kinds using it load in node.

const DRAG_STEP_PX = 8;
const DRAG_BEGIN_PX = 2;
const CANCEL_WIDTH_PX = 76;

export const digitCountOf = (step) => String(step ?? 1).split('.')[1]?.length ?? 0;

export function numFieldClamp(valueRaw, { min = -Infinity, max = Infinity, digitCount = 0 } = {}) {
  const value = Number(Number(valueRaw).toFixed(digitCount));
  if (!Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}

export function NumField({ value, emptyValue = null, step = 1, digitCount, min, max, unit = '', label = '', emptyText = '', isDisabled = false, disabledWhy = '', minWhy = '', onChange, onDraft }) {
  const [isEditing, isEditingSet] = useState(false);
  const [dragValue, dragValueSet] = useState(null);
  // the place of Cancel while it is dragged: { left, top, isHere }
  const [cancel, cancelSet] = useState(null);
  const rootRef = useRef(null);
  const editRef = useRef(null);
  const movedRef = useRef(false);
  const dragStopRef = useRef(null);
  const bounds = { min, max, digitCount: digitCount ?? digitCountOf(step) };
  const isEmpty = value === null || value === undefined;
  const valueNow = isEmpty ? emptyValue : value;
  const valueShown = dragValue ?? valueNow;
  const valueBegin = Number.isFinite(valueNow) ? valueNow : (min ?? 0);

  // given up when it goes away in the middle of a drag
  useEffect(() => () => dragStopRef.current?.(), []);

  // typing: all of it selected
  useEffect(() => {
    const edit = editRef.current;
    if (!isEditing || !edit) return;
    edit.textContent = valueNow === null || valueNow === undefined ? '' : String(valueNow);
    edit.focus();
    const range = document.createRange();
    range.selectNodeContents(edit);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }, [isEditing]); // eslint-disable-line react-hooks/exhaustive-deps

  const valueSend = (valueRaw) => {
    const next = numFieldClamp(valueRaw, bounds);
    if (next === null || next === value) return;
    onChange?.(next);
  };

  const editEnd = (isTaken) => {
    if (!isEditing) return;
    const text = (editRef.current?.textContent ?? '').replace(/[^\d.-]/g, '');
    isEditingSet(false);
    // left as it was shown, nothing set: nothing is set by that
    if (isTaken && text !== '' && !(isEmpty && Number(text) === emptyValue)) valueSend(text);
  };

  const dragBegin = (event) => {
    if (isDisabled || isEditing || event.button !== 0) return;
    const { pointerId, clientX: xStart, currentTarget: root } = event;
    const isOnStep = event.target instanceof Element && Boolean(event.target.closest('.lv-num-field-step'));
    event.preventDefault();
    let valueCurrent = valueBegin;
    movedRef.current = false;
    const cancelIs = ({ clientX, clientY }) => Boolean(document.elementFromPoint(clientX, clientY)?.closest('.lv-num-field-cancel'));
    const move = (moveEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - xStart;
      if (!movedRef.current) {
        if (Math.abs(dx) <= DRAG_BEGIN_PX) return;
        movedRef.current = true;
        // the pointer stays its own: what shows while it is pointed at (a bar) stays
        try { root.setPointerCapture(pointerId); } catch { /* a pointer that is gone */ }
        document.body.classList.add('lv-num-dragging');
      }
      moveEvent.preventDefault();
      const rect = root.getBoundingClientRect();
      cancelSet({ left: rect.left + (rect.width - CANCEL_WIDTH_PX) / 2, top: rect.bottom + 5, isHere: cancelIs(moveEvent) });
      const next = numFieldClamp(valueBegin + Math.round(dx / DRAG_STEP_PX) * step, bounds);
      if (next === valueCurrent) return;
      valueCurrent = next;
      dragValueSet(next);
      onDraft?.(next);
    };
    const stop = () => {
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', end, true);
      window.removeEventListener('keydown', key, true);
      document.body.classList.remove('lv-num-dragging');
      dragStopRef.current = null;
      if (movedRef.current) onDraft?.(null);
    };
    const end = () => {
      stop();
      dragValueSet(null);
      cancelSet(null);
    };
    const up = (upEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      // what is written comes first: what was drawn meanwhile is never seen to go back
      if (!movedRef.current) {
        if (!isOnStep) isEditingSet(true);
      } else if (!cancelIs(upEvent)) valueSend(valueCurrent);
      end();
    };
    const key = (keyEvent) => {
      if (keyEvent.key !== 'Escape' || !movedRef.current) return;
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
      end();
    };
    dragStopRef.current = stop;
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', end, true);
    window.addEventListener('keydown', key, true);
  };

  const isAtMin = Boolean(minWhy) && value <= min;
  const stepButton = (sign) => h('span', {
    className: `lv-num-field-step${isDisabled || (sign < 0 && isAtMin) ? ' is-disabled' : ''}`,
    role: 'button',
    'aria-label': `${sign < 0 ? 'Less' : 'More'}${label ? `: ${label}` : ''}`,
    title: isDisabled ? disabledWhy : sign < 0 && isAtMin ? minWhy : `${sign < 0 ? '−' : '+'}${step}${unit ? ` ${unit}` : ''}`,
    onMouseDown: (event) => event.preventDefault(),
    // (a drag that began and ended on it is no press on it)
    onClick: () => { if (!isDisabled && !movedRef.current) valueSend(valueBegin + sign * step); },
  }, sign < 0 ? '−' : '+');

  const isTextShown = valueShown === null || valueShown === undefined;
  return h('span', {
    ref: rootRef,
    className: `lv-num-field${isEditing ? ' is-editing' : ''}${dragValue !== null ? ' is-dragging' : ''}${isDisabled ? ' is-disabled' : ''}`,
    title: isDisabled ? disabledWhy : undefined,
    onPointerDown: dragBegin,
  },
  stepButton(-1),
  h('span', {
    ref: editRef,
    className: `lv-num-field-value${isEmpty && dragValue === null && !isEditing ? ' is-empty' : ''}`,
    role: 'textbox',
    'aria-label': label || undefined,
    'aria-disabled': isDisabled || undefined,
    title: isDisabled ? disabledWhy : (isEditing ? undefined : 'Drag sideways, or press to type'),
    contentEditable: isEditing && !isDisabled,
    suppressContentEditableWarning: true,
    spellCheck: false,
    inputMode: bounds.digitCount > 0 ? 'decimal' : 'numeric',
    onBlur: () => editEnd(true),
    onKeyDown: (event) => {
      if (!isEditing) return;
      if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        editEnd(true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        editEnd(false);
      }
    },
  }, isEditing ? null : (isTextShown ? emptyText : String(valueShown))),
  stepButton(1),
  unit ? h('span', { className: 'lv-num-field-unit' }, unit) : null,
  cancel ? createPortal(h('span', { className: `lv-num-field-cancel${cancel.isHere ? ' is-here' : ''}`, 'data-lv-float-part': '', style: { left: cancel.left, top: cancel.top, width: CANCEL_WIDTH_PX } }, 'Cancel'), document.body) : null);
}
