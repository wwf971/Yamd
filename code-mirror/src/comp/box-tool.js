// A button a feature of the editor offers on a thing that stands alone in a box (a cell of a
// grid): beside what the box offers itself (open large, how the thing is shown), one button a
// feature. What holds the box draws the button and writes what the feature answers; it knows
// nothing of what the feature does. Design: code-mirror/doc/mdx.md#a-button-of-a-feature-in-a-box
//
// The same idea as the switch of a feature in the bar of a block (comp-tool.js), for a thing
// that is no block of the document: it is the text of a box, written by what holds the box.
//
//   featureDefine({ boxToolList: [{
//     name,
//     get(liveConfig, thing) -> { label, icon, whyDisabled, pendingClassName, pendingWords, busyWords } | null
//                         asked while the box is drawn; null: not offered on this thing
//                           label              what a press does, in words
//                           icon               the path of its mark (a 24 × 24 outline)
//                           whyDisabled        why it cannot be pressed now ('': it can)
//                           pendingClassName   a class of the box while it runs
//                           pendingWords       said on the button of the box it runs on
//                           busyWords          said on the buttons of the other boxes meanwhile
//     run({ liveConfig, thing, text, textNowGet }) -> Promise of { code, message, data: { text } }
//                         pressed. text: the text of the box. It may take a while (a host
//                         asked): textNowGet() answers the text of the box as it is then, or
//                         null when the thing is no longer the one in the box. data.text: what
//                         is written into the box in the place of the thing
//   }] })
//   thing   { comp, compName, name?, … }   what the box holds: one component and nothing else

// the buttons offered on a thing: [{ name, label, icon, whyDisabled, pendingClassName, pendingWords, busyWords, run }]
export function boxToolListGet(liveConfig, thing) {
  const toolList = [];
  if (!thing) return toolList;
  for (const provider of liveConfig?.boxToolList || []) {
    let tool = null;
    try {
      tool = provider.get(liveConfig, thing);
    } catch (error) {
      console.error(`[live-editor] the button "${provider.name}" of a box failed`, error);
    }
    if (!tool) continue;
    toolList.push({
      name: provider.name,
      label: String(tool.label || provider.name),
      icon: String(tool.icon || ''),
      whyDisabled: String(tool.whyDisabled || ''),
      pendingClassName: String(tool.pendingClassName || ''),
      pendingWords: String(tool.pendingWords || ''),
      busyWords: String(tool.busyWords || ''),
      run: (context) => boxToolRun(provider, { ...context, liveConfig, thing }),
    });
  }
  return toolList;
}

// one of them pressed: what it answers, never thrown
async function boxToolRun(provider, context) {
  try {
    const answer = await provider.run(context);
    return answer && typeof answer.code === 'number' ? answer : { code: -1, message: `the button "${provider.name}" answered nothing that reads` };
  } catch (error) {
    return { code: -1, message: String(error?.message ?? error) };
  }
}
