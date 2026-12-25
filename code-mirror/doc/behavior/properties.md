# Properties of a component

The panel **Properties** in the bar of a component: one row a property, written into its source. How the editor does it: [Properties](../comp-package.md#properties). The rules hold where the document is edited (the mode edit), for every component that declares properties.

| id | what holds | checked by |
| --- | --- | --- |
| properties-1 | a number is dragged sideways, wherever on it the press began (8 px a step); the component is drawn at it all the while, its source is written once, when it is let go: one undo. Never a browser number field | browser |
| properties-2 | dragging, let go on **Cancel**, which shows under the number meanwhile, or Escape: everything as it was, nothing written | browser |
| properties-3 | a press that does not move types it, all of it selected: Enter or leaving takes it, Escape drops it; − and + a step. Decimals are kept as typed, the bounds of the property hold | node, browser |
| properties-4 | a number that is not set shows what it is now on the page, dimmed; a drag goes on from there. ↺ takes a set one back; one that another property decides is greyed, saying why | node, browser |
| properties-5 | the panel stands beside the component, which stays in sight, wherever the window has the room; it does not move while the component grows or shrinks | browser |

## Where they came from

- properties-1 to properties-4: "the grid properties setting is too humble. you should mimic PropEditor for float / number value setting. i should be able to use mouse dragging horizontally to alter the number/float value." What PropEditor has is taken over: the step of 8 px, the Cancel under it, the press that types. Drawing the component while it is dragged, and the dimmed number of one that is not set, are not asked for: choices made with it.
- properties-5: not asked for: found with it, the panel stood over the grid that was being set.
