// The right-click menu of a thing in the text: what may be done with it, where
// it is pressed. Design: code-mirror/doc/context-menu.md
//
// What is offered comes from the features of the editor, each for the things it
// knows (contextMenuFacet):
//
//   (state, pos, { target }) -> { from, to, entryList, isPart } | null     null: nothing for what stands there
//                   target: the element pressed on (absent: asked by a position alone)
//     from, to      the thing it is about, shown while the menu is open
//     isPart        it is about a thing in the line (a link): its entries come first, a line
//                   after them, then those of the line
//     entryList     [{ name, label, description, icon, whyDisabled, isDanger, isChecked, groupLabel,
//                      isDividerBefore, run(view, menu) }]
//                   icon          the path of an icon of 24 × 24
//                   whyDisabled   it cannot be done here: why, in words, shown in
//                                 place of its description
//
//                   isChecked     one of a few states: true for the one it is in, false for the others
//                   groupLabel    a word over it and those after it
//
// A widget that offers entries of its own says them itself (core/widget.js menuGet).
//
// Where nobody offers anything, and wherever the browser's own menu is the one
// wanted (contextMenuNativeIs), that one comes as it always does.
// The menu is drawn by ContextMenu.jsx, from the state (contextMenuGet).

import { EditorState, Facet, StateEffect, StateField } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import { widgetSpecOf } from '../core/widget.js';

export const contextMenuFacet = Facet.define();

const contextMenuSet = StateEffect.define();

// the menu open: { x, y, from, to, entryList } | null. it is about the text as
// it was when it opened: any change closes it
const contextMenuField = StateField.define({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(contextMenuSet)) return effect.value;
    return transaction.docChanged || transaction.reconfigured ? null : value;
  },
});

export function contextMenuGet(state) {
  return state.field(contextMenuField, false) || null;
}

// the press that asks for the menu moves the caret of the browser, which tells
// so after the menu is open: the caret stays where it was (a press elsewhere
// closes the menu before it moves the caret)
const contextMenuCaretFilter = EditorState.transactionFilter.of((transaction) => {
  if (!contextMenuGet(transaction.startState) || transaction.docChanged || !transaction.isUserEvent('select')) return transaction;
  return { selection: transaction.startState.selection };
});

export function contextMenuClose(view) {
  if (contextMenuGet(view.state)) view.dispatch({ effects: contextMenuSet.of(null) });
}

// a menu opened by what an entry of one has to say
export function contextMenuShow(view, menu) {
  view.dispatch({ effects: contextMenuSet.of(menu) });
}

export function contextMenuChoose(view, name) {
  const menu = contextMenuGet(view.state);
  const entry = menu?.entryList.find((one) => one.name === name);
  contextMenuClose(view);
  if (!entry || entry.whyDisabled) return;
  entry.run(view, menu);
}

// what the features offer for a position: their entries in one list, about the
// thing of the first
export function contextMenuAt(state, pos, { target, partOffer = null } = {}) {
  const offerList = [partOffer, ...state.facet(contextMenuFacet).map((offerGet) => offerGet(state, pos, { target }))].filter((offer) => offer && offer.entryList.length > 0);
  if (offerList.length === 0) return null;
  const partList = offerList.filter((offer) => offer.isPart);
  const wholeList = offerList.filter((offer) => !offer.isPart);
  const { from, to } = wholeList[0] ?? partList[0];
  const entryList = wholeList.flatMap((offer) => offer.entryList);
  if (partList.length > 0 && entryList.length > 0) entryList[0] = { ...entryList[0], isDividerBefore: true };
  return { from, to, entryList: [...partList.flatMap((offer) => offer.entryList), ...entryList] };
}

// the widget pressed on that offers entries of its own: { el, offer }, or null
function widgetOfferGet(view, target) {
  for (let el = target?.closest('.lv-widget'); el && view.contentDOM.contains(el); el = el.parentElement?.closest('.lv-widget')) {
    const spec = widgetSpecOf(el);
    if (!spec?.menuGet) continue;
    const pos = view.posAtDOM(el);
    return { pos, offer: { from: pos, to: pos, isPart: true, entryList: spec.menuGet({ view, el }) } };
  }
  return null;
}

// what has a menu of the browser worth keeping: a picture (save it), a link
// (copy its address), a field; a name typed where it stands is a field once it
// is pressed (comp/TextInPlace.js). Shift asks for that menu anywhere; a finger
// held on the text selects a word
const NAME_AT_REST = '.lv-label-input:not(:focus, .is-open)';
const NATIVE_SELECTOR = `img, video, audio, a[href], input:not(${NAME_AT_REST}), textarea, select`;

function contextMenuNativeIs(view, event, selection, pos) {
  if (event.shiftKey || event.pointerType === 'touch') return true;
  const target = event.target instanceof Element ? event.target : null;
  if (!target || target.closest(NATIVE_SELECTOR)) return true;
  // selected text pressed on: to copy it
  return selection.ranges.some((range) => !range.empty && pos >= range.from && pos <= range.to);
}

const contextMenuPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.selectionPressed = null;
    this.shade = document.createElement('div');
    this.shade.className = 'lv-menu-shade';
    this.onDown = (event) => {
      // a browser may select the word pressed on before it asks for the menu
      const isMenuAsked = event.button === 2 || event.ctrlKey;
      this.selectionPressed = isMenuAsked ? view.state.selection : null;
      if (isMenuAsked && event.target instanceof Element && event.target.matches(NAME_AT_REST)) event.preventDefault();
    };
    this.onMenu = (event) => this.open(event);
    this.onScroll = (event) => {
      if (event.target instanceof Node && event.target.contains(view.dom)) contextMenuClose(view);
    };
    // on the editor's own element: what is drawn by a component passes no
    // event on to the handlers of the text
    view.dom.addEventListener('mousedown', this.onDown, true);
    view.dom.addEventListener('contextmenu', this.onMenu);
  }

  open(event) {
    const { view } = this;
    const selection = this.selectionPressed || view.state.selection;
    this.selectionPressed = null;
    // a document in this one has a menu of its own, or none. the grip of a thing
    // stands beside the editor's element, in no other editor
    const editorEl = event.target instanceof Element ? event.target.closest('.cm-editor') : null;
    // a component may have a menu of its own for its things (a folder)
    if (event.target instanceof Element && view.dom.contains(event.target.closest('[data-menu-own]'))) return;
    if (event.defaultPrevented || (editorEl && view.dom.contains(editorEl) && editorEl !== view.dom)) return;
    const block = view.lineBlockAtHeight(event.clientY - view.documentTop);
    if (event.clientY - view.documentTop > block.bottom) return;
    const target = event.target instanceof Element ? event.target : null;
    const widget = widgetOfferGet(view, target);
    const pos = widget?.pos ?? view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
    if (contextMenuNativeIs(view, event, selection, pos)) return;
    const menu = contextMenuAt(view.state, pos, { target, partOffer: widget?.offer });
    if (!menu) return;
    event.preventDefault();
    event.stopPropagation();
    view.dispatch({ selection, effects: contextMenuSet.of({ ...menu, x: event.clientX, y: event.clientY }) });
  }

  // the thing the menu is about, shaded as long as it is open
  update(update) {
    const menu = contextMenuGet(update.state);
    if (menu === contextMenuGet(update.startState)) return;
    if (!menu) {
      this.shade.remove();
      window.removeEventListener('scroll', this.onScroll, true);
      return;
    }
    window.addEventListener('scroll', this.onScroll, true);
    this.view.requestMeasure({
      key: this,
      read: (view) => {
        const root = view.dom.closest('.lv-root') || view.dom.parentElement;
        const rootRect = root.getBoundingClientRect();
        const contentRect = view.contentDOM.getBoundingClientRect();
        const top = view.lineBlockAt(menu.from).top + view.documentTop;
        const bottom = view.lineBlockAt(menu.to).bottom + view.documentTop;
        return { root, left: contentRect.left - rootRect.left, width: contentRect.width, top: top - rootRect.top, height: bottom - top };
      },
      write: ({ root, ...box }) => {
        if (contextMenuGet(this.view.state) !== menu) return;
        for (const [name, value] of Object.entries(box)) this.shade.style[name] = `${value}px`;
        root.appendChild(this.shade);
      },
    });
  }

  destroy() {
    const { view } = this;
    view.dom.removeEventListener('mousedown', this.onDown, true);
    view.dom.removeEventListener('contextmenu', this.onMenu);
    window.removeEventListener('scroll', this.onScroll, true);
    this.shade.remove();
  }
});

// the menu asked for beside the text (on the grip of a thing)
export function contextMenuOpenAt(view, event) {
  view.plugin(contextMenuPlugin)?.open(event);
}

export const contextMenuExtension = [contextMenuField, contextMenuCaretFilter, contextMenuPlugin];
