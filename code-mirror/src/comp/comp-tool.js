// A state of a thing that a feature of the editor offers in the thing's own bar: beside
// what the thing offers itself (its views, its edits, Remove), one switch a feature, on or
// off, pressed to change it. Design: code-mirror/doc/mdx.md#how-a-component-is-drawn
//
// A block drawn as one (a table, a block of a component, a code block) has no right-click
// menu of the editor's: what can be done with it stands in its bar (doc/context-menu.md).
// So a feature that is about such things says its switch here, and the bar of every thing
// it is about shows it: the bar of a component (comp/CompFrame.jsx), the label of a code
// block (builtin/code/CodeLabel.js).
//
// A feature (core/feature.js) says it in what it adds to the editor (editorExtension):
//
//   compToolFacet.of({
//     name,               a word for the switch
//     get(state, thing) -> { label, description, isOn, whyDisabled } | null
//                         asked while the thing is drawn: worked out of the text and the
//                         config alone (what is drawn of the document is not there yet)
//     run(view, thing)    pressed
//   })
//   thing   { from, to, type, comp? }   where it stands; type: the name of its component,
//                                       or 'code' for a fenced code block

import { Facet } from '@codemirror/state';

export const compToolFacet = Facet.define();

// the switches of a thing, as they are drawn: [{ name, label, description, isOn, whyDisabled }]
export function compToolListGet(state, thing) {
  const toolList = [];
  for (const provider of state.facet(compToolFacet)) {
    let tool = null;
    try {
      tool = provider.get(state, thing);
    } catch (error) {
      console.error(`[live-editor] the switch "${provider.name}" of a bar failed`, error);
    }
    if (tool) toolList.push({ name: provider.name, label: String(tool.label || provider.name), description: String(tool.description || ''), isOn: tool.isOn === true, whyDisabled: String(tool.whyDisabled || '') });
  }
  return toolList;
}

// one of them pressed
export function compToolRun(view, thing, name) {
  const provider = view.state.facet(compToolFacet).find((one) => one.name === name);
  if (!provider) return { code: -1, message: `no switch "${name}" is offered` };
  const tool = provider.get(view.state, thing);
  if (!tool) return { code: -1, message: 'it is not offered here' };
  if (tool.whyDisabled) return { code: -8, message: tool.whyDisabled };
  provider.run(view, thing);
  return { code: 0 };
}
