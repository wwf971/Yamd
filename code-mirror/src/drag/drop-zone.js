// The places of the page things can be dropped into, beside the text: each
// component that holds things registers the element that takes them, and
// says where in it a point is. And what is drawn while a thing is dragged:
// the mark where it would go, its name beside the pointer. One pointer drags
// one thing, so these are the page's, not an editor's.
// Design: code-mirror/doc/drag.md#a-zone
//
//   zone   { el, view, compEl, placeGet({ x, y, piece, key }) }
//            placeGet answers { place, mark } (where it would go, and how that is
//            shown), { why } (not here: the words said beside the pointer), or
//            null (nothing here). key: the thing dragged, when it is one of this
//            component's own
//   mark   { type: 'line', left, top, width }           between two things
//          { type: 'box', left, top, width, height }    into one
//          { type: 'caret', left, top, height }         in a line of text

const zoneSet = new Set();

export function dropZoneAdd(zone) {
  zoneSet.add(zone);
  return () => { zoneSet.delete(zone); };
}

// the innermost zone under a point, of one editor: what is dragged in a
// document stays in it (it is one change of one text)
export function dropZoneAt(x, y, view) {
  const under = document.elementFromPoint(x, y);
  if (!under) return null;
  let found = null;
  for (const zone of zoneSet) {
    if (zone.view !== view || !zone.el.contains(under)) continue;
    if (!found || found.el.contains(zone.el)) found = zone;
  }
  return found;
}

// ---- what is drawn while a thing is dragged ----

let markEl = null;
let ghostEl = null;

const elMake = (className) => {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  return el;
};

export function dropMarkShow(mark) {
  if (!mark) {
    markEl?.remove();
    markEl = null;
    return;
  }
  if (!markEl) markEl = elMake('lv-drop-mark');
  markEl.className = `lv-drop-mark is-${mark.type}`;
  const { style } = markEl;
  style.left = `${mark.left}px`;
  style.top = `${mark.top}px`;
  style.width = mark.width === undefined ? '' : `${mark.width}px`;
  style.height = mark.height === undefined ? '' : `${mark.height}px`;
}

// its name beside the pointer, and why it does not go where the pointer is
export function dragGhostShow(ghost) {
  if (!ghost) {
    ghostEl?.remove();
    ghostEl = null;
    return;
  }
  if (!ghostEl) {
    ghostEl = elMake('lv-drag-ghost');
    ghostEl.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
    ghostEl.firstChild.className = 'lv-drag-ghost-name';
    ghostEl.children[1].className = 'lv-drag-ghost-why';
    ghostEl.lastChild.className = 'lv-drag-ghost-note';
  }
  const [nameEl, whyEl, noteEl] = ghostEl.children;
  if (nameEl.textContent !== ghost.name) nameEl.textContent = ghost.name;
  if (whyEl.textContent !== (ghost.why || '')) whyEl.textContent = ghost.why || '';
  if (noteEl.textContent !== (ghost.note || '')) noteEl.textContent = ghost.note || '';
  ghostEl.classList.toggle('is-refused', Boolean(ghost.why));
  // beside the pointer, within the window
  const { offsetWidth, offsetHeight } = ghostEl;
  ghostEl.style.left = `${Math.max(4, Math.min(ghost.x + 14, window.innerWidth - offsetWidth - 4))}px`;
  ghostEl.style.top = `${Math.max(4, Math.min(ghost.y + 16, window.innerHeight - offsetHeight - 4))}px`;
}
