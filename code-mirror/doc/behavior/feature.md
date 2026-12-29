# What a feature of a host offers

A host adds a part of its own to the editor as a feature of its config ([Features](../README.md#features)). The editor names none: it gives every feature the same places, and draws what one puts there. The rules are about those places; the checks run with a feature of the test page that means nothing (it marks things: `src/test/test-feature.js`). What the places answer without a page is tested beside their code (`src/comp/comp-tool.test.js`, `src/core/feature.test.js`).

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| feature-1 | a block a feature offers a switch for (a code block: in its label; a component: in its bar) | moves the pointer on it, presses the switch | the switch stands there with the feature's word, on or off as the feature reads it from the text; pressed, the feature runs. Where the config has no such feature, there is no switch | browser |
| feature-2 | a cell of a grid holding one thing a feature offers a button for | presses the button among the buttons of the cell | while the feature runs the cell says so (the feature's class) and nothing is written; then the cell holds what the feature answered. A cell holding something else has no such button | browser |
| feature-3 | an empty cell of a grid, a config whose feature adds a thing a cell may hold | opens the list of the cell (the word at its top right), chooses the feature's entry | the entry stands in the list after the editor's own, with its line; chosen, the cell is opened and what the feature types for the person is typed there, so a list of the feature opens. A config without the feature has no such entry | node, browser |

## Where they came from

- feature-1, feature-2: asked on 2026-12-25 and 2026-12-26: the editor is "just a live editor", and "i don't like semantic contamination": what a part of a host means is "application layer semantics". So the editor keeps only the places such a part is put in, which mean nothing by themselves, and its own checks try them with a part that means nothing.
- feature-3: asked on 2026-12-28 with grid-19 ("i should be able to very clearly select from one of the supported modes"): some of the modes are things only a host has, so the list is one more place a feature adds to.
