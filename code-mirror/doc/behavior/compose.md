# Words composed by an input method

Chinese, Japanese and Korean are typed through an input method: the word is composed in the page, then chosen. Beside a thing drawn as one unit (a code block, a table, a formula, a divider, a component) it must end as plain typing does. How the editor does it: [Editing beside a unit](../kind.md#editing-beside-a-unit), `core/unit-compose.js`. The rules hold where the document is edited (the mode edit).

| id | what holds | checked by |
| --- | --- | --- |
| compose-1 | a word composed with the caret right before or after a thing stands where it would when typed letter by letter (on a line of its own over it or under it, in its item; beside a picture, in its line), the caret after it. The thing stays whole, and is drawn as the same text opened anew. One undo takes the word back | node, browser |
| compose-2 | a word given up (Escape): the text and the caret as they were | browser |
| compose-4 | two words, begun by no key, one right after the other (faster than the editor reads the first): both stand where they were composed | browser |
| compose-3 | a word that no key began (dictation, handwriting): the same once it is done; while it is composed it may stand elsewhere for a moment | browser |

## Where they came from

- compose-1: "i find serious ui behavior degradation now. typing something before or after a code in label display mode, induces strange display. things become even worse if i try to use ime to type characters." The word went before the bullet of the item, which broke the opening fence: the closing one then took every line after it as code. Only letters typed plainly had been looked after; it was the same beside every thing but a picture.
  Again, the same day: "are you sure you deployed?", with a picture of a code block whose lines after its first empty one were drawn as text. The text was right by then; what was drawn was not (code-block-22). The check had one line of code and looked at the text alone: it has empty lines now, and compares what is drawn.
- compose-2, compose-3: not asked for: found with it.
- compose-4: found in Firefox, where a word typed is composed: the first of two words right before a code label was lost ("the code block … still get broken sometimes if i type and delete some characters before it").
