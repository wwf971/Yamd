// Widgets: what a kind draws in place of text. A widget is described by a
// plain spec, so a drawing stays data:
//
//   {
//     type,             what it is ('comp', 'bullet', …): two widgets are one
//                       when their type and key are equal
//     key,              what it shows, as a string. equal: the element stays
//                       as it is, nothing is drawn again
//     className, style, attributes     of its element
//     isRow,            its element is a block (a div): a widget of whole
//                       lines, or one that takes the width of its line
//     Comp, props,      a React component drawing it, or
//     domBuild(el, view), domUpdate(el, view) -> boolean    plain DOM
//     eventHandle(eventType, eventData, { view, el, posGet })
//                       what the component reports through onEvent
//     menuGet({ view, el }) -> entryList     what a right click on it offers, before what the
//                       text around it does (menu/context-menu.js)
//     isEventOwn,       default true: the events inside it are its own, the
//                       editor does not read them (a click, typing in a field)
//   }
//
// A React widget is drawn through the host of the editor (widgetHostCreate):
// one React tree for the editor and everything in it, so the components of
// widgets share the contexts of the page. The widget registers its element
// there and the editor's component renders a portal into it.

import { Facet, StateEffect } from '@codemirror/state';
import { WidgetType } from '@codemirror/view';
import { edgeMark } from './widget-edge.js';

export const widgetHostFacet = Facet.define({ combine: (valueList) => valueList[0] || null });

const widgetStateByEl = new WeakMap();

export class LiveWidget extends WidgetType {
  constructor(spec) {
    super();
    this.spec = spec;
  }

  // the same widget: of the same key, and drawn at the same place (its class
  // and its style say where: a row of its own or a row of a line, how deep in
  // a list). else its element is updated (updateDOM), not kept as it was
  eq(other) {
    const { spec } = this;
    return other.spec.type === spec.type && other.spec.key === spec.key
      && other.spec.className === spec.className && other.spec.style === spec.style && Boolean(other.spec.isRow) === Boolean(spec.isRow);
  }

  toDOM(view) {
    const { spec } = this;
    const el = document.createElement(spec.isRow ? 'div' : 'span');
    elSpecApply(el, spec);
    const state = { type: spec.type, Comp: spec.Comp, spec, hostId: 0, host: null };
    widgetStateByEl.set(el, state);
    if (spec.Comp) {
      state.host = view.state.facet(widgetHostFacet);
      if (state.host) state.hostId = state.host.mount(el, spec, view);
      else el.textContent = spec.textFallback || '';
    } else if (spec.domBuild) {
      spec.domBuild(el, view, spec);
    }
    return el;
  }

  // the element of a widget of another key taken over: a component keeps its
  // state (a tab chosen, a field with the focus) while its data changes
  updateDOM(el, view) {
    const { spec } = this;
    const state = widgetStateByEl.get(el);
    if (!state || state.type !== spec.type) return false;
    if ((el.tagName === 'DIV') !== Boolean(spec.isRow)) return false;
    if (spec.Comp) {
      if (state.Comp !== spec.Comp || !state.host) return false;
      elSpecApply(el, spec);
      state.host.update(state.hostId, spec);
      state.spec = spec;
      return true;
    }
    if (!spec.domUpdate) return false;
    elSpecApply(el, spec);
    state.spec = spec;
    return spec.domUpdate(el, view, spec) === true;
  }

  destroy(el) {
    const state = widgetStateByEl.get(el);
    if (state?.host && state.hostId) state.host.unmount(state.hostId);
  }

  ignoreEvent() {
    return this.spec.isEventOwn !== false;
  }

  get estimatedHeight() {
    return this.spec.heightEstimated ?? -1;
  }
}

// what an element of a widget draws, or undefined for any other element
export const widgetSpecOf = (el) => widgetStateByEl.get(el)?.spec;

function elSpecApply(el, spec) {
  el.className = `lv-widget${spec.className ? ` ${spec.className}` : ''}`;
  if (spec.style) el.setAttribute('style', spec.style);
  else el.removeAttribute('style');
  for (const [name, value] of Object.entries(spec.attributes || {})) el.setAttribute(name, value);
}

// the widgets of one editor that a React component draws:
//   mount / update / unmount     called by the widgets
//   subscribe / entryListGet     read by the editor's component (useSyncExternalStore)
// said of a component of a line that changed its size by itself (a password shown): what
// stands beside it is placed again (the caret at its edge, core/unit.js). its line may be
// as high as before, so the editor does not see it
export const widgetResizedEffect = StateEffect.define();

export function widgetHostCreate() {
  let idLast = 0;
  let entryList = [];
  const entryById = new Map();
  const listenerSet = new Set();
  const observerById = new Map();
  const emit = () => {
    entryList = [...entryById.values()];
    for (const listener of listenerSet) listener();
  };
  return {
    mount(el, spec, view) {
      idLast += 1;
      const id = idLast;
      entryById.set(id, { id, el, spec, view });
      // a component draws after its element is in the text, and may change
      // its height any time later: the editor measures again
      if (typeof ResizeObserver !== 'undefined') {
        let widthLast;
        const observer = new ResizeObserver(() => {
          const isInline = el.classList.contains('lv-comp-inline');
          if (isInline) edgeMark(el);
          const width = el.offsetWidth;
          if (isInline && widthLast !== undefined && width !== widthLast && view.hasFocus) view.dispatch({ effects: widgetResizedEffect.of(null) });
          else view.requestMeasure();
          widthLast = width;
        });
        observer.observe(el);
        observerById.set(id, observer);
      }
      emit();
      return id;
    },
    update(id, spec) {
      const entry = entryById.get(id);
      if (!entry) return;
      entryById.set(id, { ...entry, spec });
      emit();
    },
    unmount(id) {
      if (!entryById.delete(id)) return;
      observerById.get(id)?.disconnect();
      observerById.delete(id);
      emit();
    },
    subscribe(listener) {
      listenerSet.add(listener);
      return () => listenerSet.delete(listener);
    },
    entryListGet: () => entryList,
  };
}
