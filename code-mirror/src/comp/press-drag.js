// A handle of a component pressed, and moved or not: the pointer followed to
// its release, wherever it goes. What is drawn meanwhile, and what the move
// does, are the handle's own. For what a component moves in itself (a column,
// an edge); what goes from one place of a document to another is drag/.
//
//   pressDrag(event, { onStart, onMove, onDrop, onCancel, onPress, bodyClass, scrollerX, scrollerY })
//     event        the pointerdown
//     onStart()    the press has become a drag (moved 4 px)
//     onMove({ x, y, dx, dy })   where the pointer is, and how far from the press;
//                  told again when the page has scrolled under it
//     onDrop()     let go; onCancel(): Escape, or the press taken by the browser
//     onPress()    let go without having moved
//     bodyClass    on the body while it is dragged (its cursor, everywhere)
//     scrollerX, scrollerY   scrolled while the pointer is near their edges
//   -> stop()      given up, when the component goes

const PRESS_MOVE_PX = 4;
const SCROLL_EDGE_PX = 32;
const SCROLL_STEP_PX = 9;

const stepGet = (at, from, to) => (at < from + SCROLL_EDGE_PX ? -SCROLL_STEP_PX : at > to - SCROLL_EDGE_PX ? SCROLL_STEP_PX : 0);

export function pressDrag(event, { onStart, onMove, onDrop, onCancel, onPress, bodyClass = '', scrollerX = null, scrollerY = null }) {
  if (event.button !== 0) return () => {};
  const start = { x: event.clientX, y: event.clientY };
  let at = start;
  let isDragging = false;
  let frame = 0;
  const tell = () => onMove?.({ ...at, dx: at.x - start.x, dy: at.y - start.y });
  const scrollRun = () => {
    const pageEl = document.scrollingElement || document.documentElement;
    const rectX = scrollerX?.getBoundingClientRect();
    const rectY = !scrollerY || scrollerY === pageEl ? { top: 0, bottom: window.innerHeight } : scrollerY.getBoundingClientRect();
    const before = [scrollerX?.scrollLeft, scrollerY?.scrollTop];
    if (scrollerX) scrollerX.scrollLeft += stepGet(at.x, rectX.left, rectX.right);
    if (scrollerY) scrollerY.scrollTop += stepGet(at.y, rectY.top, rectY.bottom);
    if (before[0] !== scrollerX?.scrollLeft || before[1] !== scrollerY?.scrollTop) tell();
    frame = requestAnimationFrame(scrollRun);
  };
  const end = () => {
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('keydown', key, true);
    cancelAnimationFrame(frame);
    document.body.classList.remove('lv-dragging', ...(bodyClass ? [bodyClass] : []));
  };
  const move = (moved) => {
    at = { x: moved.clientX, y: moved.clientY };
    if (!isDragging) {
      if (Math.hypot(at.x - start.x, at.y - start.y) < PRESS_MOVE_PX) return;
      isDragging = true;
      document.body.classList.add('lv-dragging', ...(bodyClass ? [bodyClass] : []));
      onStart?.();
      if (scrollerX || scrollerY) frame = requestAnimationFrame(scrollRun);
    }
    moved.preventDefault();
    tell();
  };
  const up = () => {
    end();
    if (isDragging) onDrop?.();
    else onPress?.();
  };
  const cancel = () => {
    end();
    if (isDragging) onCancel?.();
  };
  const key = (pressed) => {
    if (pressed.key !== 'Escape' || !isDragging) return;
    pressed.preventDefault();
    pressed.stopPropagation();
    cancel();
  };
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('keydown', key, true);
  return cancel;
}
