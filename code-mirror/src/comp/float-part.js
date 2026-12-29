// What a component, or a field of one, draws over the page, at the end of the
// body: panels, fields, menus. A press in one of them is a press in what opened
// it, not outside of it. data-lv-float-part: what a host draws over the page from
// within one (its menu of a file: host-file.js).
export const FLOAT_PART_SELECTOR = '.lv-float-panel, .lv-slash, .lv-source-field, .lv-line-field, .lv-label-field-over, .lv-view-menu, [data-lv-float-part]';

// The panel class every FloatPanel carries, and where each one was opened from: its anchor. A panel
// opened from within another (the menu of a bar that stands in a panel) is part of that one; the
// one it was opened from is not part of it: a press there is a press outside of it.
export const FLOAT_PANEL_SELECTOR = '.lv-float-panel';
const anchorByPanel = new WeakMap();

export function floatPanelAnchorSet(panel, anchor) {
  if (!panel) return;
  if (anchor) anchorByPanel.set(panel, anchor);
  else anchorByPanel.delete(panel);
}

// whether a panel was opened from within `from` (a panel), at any depth
export function floatPanelIsFrom(panel, from) {
  const seen = new Set();
  for (let one = panel; one && !seen.has(one);) {
    seen.add(one);
    const holder = anchorByPanel.get(one)?.closest?.(FLOAT_PANEL_SELECTOR) ?? null;
    if (!holder) return false;
    if (holder === from) return true;
    one = holder;
  }
  return false;
}
