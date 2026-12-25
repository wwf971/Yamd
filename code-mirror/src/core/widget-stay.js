// What is typed in, or pointed at, stays on the page while its line is drawn again.
//
// A component in a line (a block beside a bullet, a key-value table) may hold a
// field, or a whole document, with the focus in it. What is typed there is
// written into the text, so its line is drawn again, at every letter. The
// editor keeps the element of the component for that, but puts its spacers (an
// empty image on each side of an element in a line) back in another order than
// they stood in, and takes what stands between them off the page for it. An
// element taken off the page loses the focus, and a word an input method was
// composing in it; and the pointer: its bar, floating over it, goes under the
// press that changed it. (The pointer's alone where a component changed itself:
// the caret of the text may stand right at a spacer, and goes astray without it.)
//
// So the spacers of that line are set aside before it is drawn again: then they
// are put where they belong one by one, and nothing else is touched.
// Design: code-mirror/doc/mdx.md#a-component-typed-in-in-a-line

const SPACER_CLASS = 'cm-widgetBuffer';

// the line an element of a view stands in, and the element of that line that
// holds it: { line, held }, or null
function lineHolding(view, el) {
  if (!el || el === view.contentDOM || !view.contentDOM.contains(el)) return null;
  let held = null;
  let line = el;
  while (line.parentElement !== view.contentDOM) {
    held = line;
    line = line.parentElement;
  }
  return held && line.classList.contains('cm-line') ? { line, held } : null;
}

// the lines whose component holds the focus, or (isOwnWrite) is under the pointer
function lineHeldListGet(view, isOwnWrite) {
  const list = [];
  for (const el of [view.dom.ownerDocument.activeElement, isOwnWrite ? view.contentDOM.querySelector('.cm-line > .lv-widget:hover') : null]) {
    const found = lineHolding(view, el?.matches('.lv-widget') && el.parentElement?.parentElement === view.contentDOM ? el.firstElementChild : el);
    if (!found || list.some((one) => one.line === found.line)) continue;
    const spacerList = [...found.line.children].filter((one) => one.classList.contains(SPACER_CLASS));
    if (spacerList.length > 0) list.push({ ...found, placeList: spacerList.map((one) => ({ el: one, next: one.nextSibling })) });
  }
  return list;
}

// an update of a view (update: () => void), what holds the focus or the pointer staying in its place
//   isOwnWrite   a component changes its own source by it
export function updateInPlace(view, update, { isOwnWrite = false } = {}) {
  const heldList = lineHeldListGet(view, isOwnWrite);
  if (heldList.length === 0) {
    update();
    return;
  }
  // the editor reads every change of its elements as typing, but for those made so
  const ownChange = (change) => (view.observer?.ignore ? view.observer.ignore(change) : change());
  ownChange(() => { for (const { placeList } of heldList) for (const { el } of placeList) el.remove(); });
  try {
    update();
  } finally {
    // a line that was not drawn again has them back as they were; one whose
    // component is gone (the host gave another text) is another line now
    for (const { line, held, placeList } of heldList) {
      if (!line.isConnected || held.parentElement !== line || [...line.children].some((el) => el.classList.contains(SPACER_CLASS))) continue;
      ownChange(() => { for (const { el, next } of placeList.reverse()) line.insertBefore(el, next); });
    }
  }
}
