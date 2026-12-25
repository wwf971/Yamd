// Where what a component draws in a line has an edge that is seen: a border, a
// ground, a picture. Text beside such an edge, and the caret, stand a little
// apart from it; beside a component that is text itself (a formula) they stand
// as beside any word. Asked of the page, so it holds for whatever a component
// draws, those of packages too. Design: code-mirror/doc/mdx.md#beside-a-component-in-a-line

const ELEMENT_COUNT_MAX = 40;
const MEDIA = /^(?:IMG|VIDEO|CANVAS|IFRAME)$/;

const clearIs = (color) => color === 'transparent' || /[,/]\s*0\)$/.test(color);
const borderIs = (style, side) => parseFloat(style[`border${side}Width`]) > 0 && !clearIs(style[`border${side}Color`]);

// whether an element of the flow shows an edge (what floats over a component, its bar, is none of it)
const inFlowIs = (style) => style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed';
const edgedIs = (el, style) => MEDIA.test(el.tagName) || borderIs(style, 'Left') || borderIs(style, 'Right') || !clearIs(style.backgroundColor) || style.backgroundImage !== 'none' || style.boxShadow !== 'none';

// the outermost element a widget draws that shows an edge, or null. of several
// side by side (the cells of a grid) it is what holds them: the edge of one is
// not that of the component
export function edgeElGet(widgetEl) {
  const queue = [...widgetEl.children];
  for (let count = 0; queue.length > 0 && count < ELEMENT_COUNT_MAX; count += 1) {
    const el = queue.shift();
    const style = getComputedStyle(el);
    if (!inFlowIs(style)) continue;
    if (edgedIs(el, style)) {
      const { parentElement } = el;
      const isOfSeveral = parentElement !== widgetEl && [...parentElement.children].some((one) => {
        if (one === el) return false;
        const styleOne = getComputedStyle(one);
        return inFlowIs(styleOne) && edgedIs(one, styleOne);
      });
      return isOfSeveral ? parentElement : el;
    }
    queue.push(...el.children);
  }
  return null;
}

// a widget in a line marked as having such an edge (data-edged: LiveEditor.css
// keeps text apart from it). many are drawn at once: all are read, then all are marked
const waitingSet = new Set();

export function edgeMark(widgetEl) {
  if (waitingSet.size === 0) {
    queueMicrotask(() => {
      const list = [...waitingSet].filter((el) => el.isConnected).map((el) => ({ el, isEdged: Boolean(edgeElGet(el)) }));
      waitingSet.clear();
      for (const { el, isEdged } of list) if (el.hasAttribute('data-edged') !== isEdged) el.toggleAttribute('data-edged', isEdged);
    });
  }
  waitingSet.add(widgetEl);
}
