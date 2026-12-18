import { createElement as h, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// A panel floating beside an element, over the page: what a component (or a
// built-in thing) opens without taking room, so that nothing moves when it
// opens. It follows its anchor every frame, so it goes along when the page
// scrolls or the text moves. Design: code-mirror/doc/comp-package.md#what-a-component-may-use
//
//   config   { anchorRef, className, widthMin, widthMax, label }
//              anchorRef   the element it stands below (above, where the window
//                          has more room there)
//              label       what a screen reader calls it
//   onEvent  ('close')     Escape, or a press outside the panel and its anchor
//   children what it shows
//
// Written without JSX, so that the kinds using it load in node.
export function FloatPanel({ config, onEvent, children }) {
  const panelRef = useRef(null);
  const [place, placeSet] = useState(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const { anchorRef, widthMin = 280, widthMax = 760 } = config;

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
        const width = Math.min(widthMax, Math.max(widthMin, Math.round(rect.width)), window.innerWidth - 16);
        const next = {
          left: Math.max(8, Math.min(Math.round(rect.left), window.innerWidth - width - 8)),
          width,
          heightMax: Math.max(120, Math.round(isAbove ? roomAbove : roomBelow)),
          ...(isAbove ? { bottom: Math.round(window.innerHeight - rect.top + 6) } : { top: Math.round(rect.bottom + 6) }),
        };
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
  }, [anchorRef, widthMin, widthMax]);

  // a press outside the panel and its anchor closes it
  useEffect(() => {
    const pressHandle = (event) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target || panelRef.current?.contains(target) || anchorRef?.current?.contains(target)) return;
      // a panel opened from this one (a menu of an editor inside it) is part of it
      if (target instanceof Element && target.closest('.lv-float-panel, .lv-slash, .lv-source-field')) return;
      onEventRef.current?.('close', {});
    };
    document.addEventListener('mousedown', pressHandle, true);
    return () => document.removeEventListener('mousedown', pressHandle, true);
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
