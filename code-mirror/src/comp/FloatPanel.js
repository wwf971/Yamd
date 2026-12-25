import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FLOAT_PART_SELECTOR } from './float-part.js';

// A panel floating beside an element, over the page: what a component (or a
// built-in thing) opens without taking room, so that nothing moves when it
// opens. It follows its anchor every frame, so it goes along when the page
// scrolls or the text moves. Design: code-mirror/doc/comp-package.md#what-a-component-may-use
//
//   config   { anchorRef, className, widthMin, widthMax, isToTextEnd, label }
//              anchorRef   the element it stands below (above, where the window
//                          has more room there)
//              isToTextEnd as wide as from its anchor to the right edge of the text
//                          it stands in (a label's panel: its text has room to
//                          read), at least widthMin; started further left where
//                          the anchor stands near that edge. widthMax does not hold
//              besideGet() an element it leaves in sight (what it sets is seen as it is set): it
//                          stands at the right of that and of its anchor, as far as the window
//                          has room, beside the anchor; below the anchor, as ever, where that
//                          would leave next to nothing in sight. said once, as it opens: the
//                          element may grow meanwhile, and the panel does not go from under the hand
//              isWhole     all of it in sight where the window has room for it (a menu at the pointer):
//                          moved up as far as that takes, rather than cut and scrolled
//              label       what a screen reader calls it
//   onEvent  ('close')     Escape (in the panel, or anywhere when nothing took
//                          it: a panel opened by a press leaves the focus in
//                          the text), or a press outside the panel and its anchor
//   children what it shows
//
// Written without JSX, so that the kinds using it load in node.
const SIDE_GAP_PX = 12;
const SIDE_SEEN_PX = 120;

export function FloatPanel({ config, onEvent, children }) {
  // how far from the left of its anchor it stands beside what it leaves in sight; null: below
  const sideRef = useRef(undefined);
  const panelRef = useRef(null);
  const [place, placeSet] = useState(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const besideGetRef = useRef(config.besideGet);
  besideGetRef.current = config.besideGet;
  const { anchorRef, widthMin = 280, widthMax = 760, isToTextEnd = false, isWhole = false } = config;

  useLayoutEffect(() => {
    let frame = 0;
    let keyLast = '';
    const follow = () => {
      const anchor = anchorRef?.current;
      if (anchor) {
        const rect = anchor.getBoundingClientRect();
        const roomBelow = window.innerHeight - rect.bottom - 14;
        const roomAbove = rect.top - 14;
        const isAbove = roomBelow < 220 && roomAbove > roomBelow;
        let width = Math.min(widthMax, Math.max(widthMin, Math.round(rect.width)), window.innerWidth - 16);
        let left = Math.max(8, Math.min(Math.round(rect.left), window.innerWidth - width - 8));
        // to the right edge of the text it stands in (its lines, without their side room)
        const text = isToTextEnd ? anchor.closest('.cm-content') : null;
        if (text) {
          const textRect = text.getBoundingClientRect();
          const textRight = Math.min(Math.round(textRect.right - parseFloat(getComputedStyle(text).paddingRight || '0')), window.innerWidth - 8);
          width = Math.min(Math.max(widthMin, textRight - Math.round(rect.left)), window.innerWidth - 16);
          left = Math.max(8, Math.min(Math.round(rect.left), textRight - width));
        }
        if (sideRef.current === undefined) {
          const beside = besideGetRef.current?.()?.getBoundingClientRect();
          const sideLeft = beside ? Math.min(Math.max(beside.right, rect.right) + SIDE_GAP_PX, window.innerWidth - widthMin - 8) : 0;
          sideRef.current = beside && sideLeft >= beside.left + SIDE_SEEN_PX ? sideLeft - rect.left : null;
        }
        if (sideRef.current !== null) {
          const sideLeft = Math.max(8, Math.min(rect.left + sideRef.current, window.innerWidth - widthMin - 8));
          // over the end of its anchor: under it, so that the anchor is in sight too
          const sideTop = Math.max(8, Math.round(sideLeft < rect.right + 4 ? rect.bottom + 6 : rect.top));
          const sidePlace = { left: Math.round(sideLeft), width: widthMin, top: sideTop, heightMax: Math.max(120, window.innerHeight - sideTop - 8) };
          const sideKey = JSON.stringify(sidePlace);
          if (sideKey !== keyLast) {
            keyLast = sideKey;
            placeSet(sidePlace);
          }
          frame = requestAnimationFrame(follow);
          return;
        }
        const next = {
          left,
          width,
          heightMax: Math.max(120, Math.round(isAbove ? roomAbove : roomBelow)),
          ...(isAbove ? { bottom: Math.round(window.innerHeight - rect.top + 6) } : { top: Math.round(rect.bottom + 6) }),
        };
        const heightWhole = isWhole && panelRef.current ? panelRef.current.scrollHeight + panelRef.current.offsetHeight - panelRef.current.clientHeight : 0;
        if (heightWhole > next.heightMax) {
          const top = Math.max(8, window.innerHeight - 8 - heightWhole);
          Object.assign(next, { top, heightMax: window.innerHeight - 8 - top });
          delete next.bottom;
        }
        const key = JSON.stringify(next);
        if (key !== keyLast) {
          keyLast = key;
          placeSet(next);
        }
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [anchorRef, widthMin, widthMax, isToTextEnd, isWhole]);

  // a press outside the panel and its anchor closes it
  useEffect(() => {
    const pressHandle = (event) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target || panelRef.current?.contains(target) || anchorRef?.current?.contains(target)) return;
      // what was opened from this one (a menu or a field of what it shows) is part of it
      if (target instanceof Element && target.closest(FLOAT_PART_SELECTOR)) return;
      onEventRef.current?.('close', {});
    };
    // Escape outside the panel that nothing took (the text keeps the focus
    // after the press that opened it): the panel closes
    const keyHandle = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (event.target instanceof Node && panelRef.current?.contains(event.target)) return;
      onEventRef.current?.('close', {});
    };
    document.addEventListener('mousedown', pressHandle, true);
    document.addEventListener('keydown', keyHandle);
    return () => {
      document.removeEventListener('mousedown', pressHandle, true);
      document.removeEventListener('keydown', keyHandle);
    };
  }, [anchorRef]);

  return createPortal(
    h('div', {
      ref: panelRef,
      className: `lv-float-panel${config.className ? ` ${config.className}` : ''}`,
      role: 'dialog',
      'aria-label': config.label || undefined,
      style: place
        ? { left: place.left, width: place.width, maxHeight: place.heightMax, ...(place.top !== undefined ? { top: place.top } : { bottom: place.bottom }) }
        : { visibility: 'hidden' },
      onMouseDown: (event) => event.stopPropagation(),
      onKeyDown: (event) => {
        // Escape that nothing inside took closes the panel
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.stopPropagation();
          onEventRef.current?.('close', {});
        }
      },
    }, children),
    document.body,
  );
}
