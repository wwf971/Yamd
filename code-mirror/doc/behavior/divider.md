# Dividers

A divider is a line of three or more `-`, `*` or `_` with nothing else on it (Markdown's thematic break), drawn as a horizontal line. How the editor does it: [Editing beside a unit](../kind.md#editing-beside-a-unit), [A line typed under a quote or an item](../kind.md#a-line-typed-under-a-quote-or-an-item). The rules hold where the document is edited (the mode edit); see divider-17 for its source.

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| divider-1 | a line is read as a divider | | it is drawn as a line on a row of its own, never as its dashes, also with the caret beside it | node, browser |
| divider-2 | dashes stand right under a line of text, however they got there: typed on an empty line, `text---` cut in two by Enter, pasted, the empty line between deleted | | the text stays as it is, never a heading underlined by the dashes; the source gets an empty line before the dashes | node |
| divider-3 | the empty line of divider-2, also while the dashes are being typed (`-`, `--`) | | is never a line on the page: the line typed stays where it was typed, the divider stands right under the text | node, browser |
| divider-4 | the caret at the end of the text right above a divider | presses Enter | one new empty line shows under the text, the divider under it; the empty line the source has before the divider never shows | node, browser |

## The caret

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| divider-5 | | clicks on a divider | the caret stands on its left or its right, never on its dashes, drawn as tall as its row | browser |
| divider-6 | the caret at the end of the line above a divider | presses Right, Right again | the caret on the left of the divider, then on its right; Left goes back the same way | browser |
| divider-7 | the caret at the start of the line under a divider | presses Up | the caret on the left of the divider; Up again: the line above it. Down from above the same way | browser |

## Typing

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| divider-8 | the caret on the right of a divider | types text | the text on a new line under the divider | node |
| divider-9 | the caret on the left of a divider | types text | the text on a new line above the divider (the source has an empty line between, divider-3) | node |
| divider-10 | the caret on the right of a divider | types its own mark (`-` for `---`) | the divider gets longer, still a divider | node |
| divider-11 | the caret on the right of a divider | presses Enter | a new empty line under the divider, the caret on it | browser |

## Deleting and selecting

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| divider-12 | the caret on the right of a divider | presses Backspace | the divider goes, whole, with its line | node, browser |
| divider-13 | the caret on the left of a divider | presses Backspace | nothing is deleted: the caret goes to the end of what stands above | browser |
| divider-14 | the caret on the left of a divider (on its right) | presses Shift + Right (Shift + Left) | the divider is selected whole, shown framed, the caret drawn on its other side; Backspace or Delete then takes it away with its line, leaving no two empty lines in a row | node, browser |

## Lists, dragging, the source

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| divider-15 | a divider under a list | presses Backspace on its left, or types `- ` above it | it stays a divider, never an element of the list | node |
| divider-16 | | drags a divider by its grip | it goes between blocks outside lists only | node |
| divider-17 | the document in its source (the mode source) | types | as typed: dashes under text there make a heading, as the author means it | node |
| divider-18 | a heading underlined by dashes or `=` in the text as given | edits elsewhere | it stays a heading | node |

## Where they came from

The author's words when the rules were made (2026-12-17 and 2026-12-18):

- divider-2: "why directly typing '----' under another non-empty line, will change its style?", then "the live editor should avoid this behavior. and make divider line parsed as divider line. in the source we can make there be one additional empty line", and "if i press enter and make the '---..' move to next line, the style above still changes".
- divider-3: "when i type the first -, it becomes like this, with one additional empty line above in live editor".
- divider-4: "when caret is at last of previous line, and i press Enter … the additional empty line should not be shown".
- divider-1, divider-5, divider-8 to divider-12: "once parsed as divider line, we no longer display as '---'. it can only be deleted as a whole. we allow caret to be placed to the left or right of it, but even if typing anything there, the divider line will always occupy one individual row."
- divider-7, divider-14: "if pressing up arrow in this situation, i should have the caret go to the left of the divider", "if pressing shift+right when caret is left of a divider, or pressing shift+left when caret is right of a divider, i should be able to select the divider", and "the caret should be at right/left of divider, not somewhere else".
- divider-17: not asked for: a choice made with divider-2 (the source is where the text is written as meant), told to the author then.
