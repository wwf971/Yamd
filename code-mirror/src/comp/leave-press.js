import { useEffect, useRef } from 'react';
import { FLOAT_PART_SELECTOR } from './float-part.js';

// A field standing over an element of a component, left by a press beside it
// (one outside of the component ends its edit anyway: comp-edit.js). What is
// pressed answers first: another cell opens its own field, and this one is
// gone; where nothing did, the field is told to be left.
//
//   fieldRef   its element; onLeave()
export function useLeavePress(fieldRef, onLeave) {
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;
  useEffect(() => {
    let timer = 0;
    const upHandle = () => {
      document.removeEventListener('mouseup', upHandle, true);
      timer = setTimeout(() => onLeaveRef.current());
    };
    const pressHandle = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || fieldRef.current?.contains(target) || target.closest(FLOAT_PART_SELECTOR) || target.closest('.lv-comp-bar')) return;
      document.addEventListener('mouseup', upHandle, true);
    };
    document.addEventListener('mousedown', pressHandle, true);
    return () => {
      // gone before the press is over: what was pressed has taken its place
      document.removeEventListener('mousedown', pressHandle, true);
      document.removeEventListener('mouseup', upHandle, true);
      clearTimeout(timer);
    };
  }, [fieldRef]);
}
