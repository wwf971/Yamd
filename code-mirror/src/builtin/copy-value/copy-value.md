# A text to copy, a password

Two components that stand **in a line of text**: one value of one line, with a button that copies it.

```mdx
Run <CopyText text="npm install react" /> first, then sign in with <Password value="correct horse" />.
```

| component | prop | drawn |
| --- | --- | --- |
| `CopyText` | `text` | the text in the frame of a label ([The compact views](../../../doc/mdx.md#compact-views)), **Copy** at its end |
| `Password` | `value` | eight dots, whatever its length; **Show** (then **Hide**) and **Copy** at its end |

They are elements of MDX: `/copy` and `/password` put one in an MDX document, the caret in it.

- **Copy** puts the value on the clipboard, also while a password is not shown. Its mark turns into a check for a moment; nothing moves. Where the browser refuses, it says so.
- **A press on the value types it where it stands** (its edit mode `value`). Enter, a press elsewhere, or leaving it writes it; Escape puts back what it was. A password not shown is typed as dots, in the room the eight dots take, so its length is not told.
- **Where the document is only read**, it is copied and shown, never typed.

## What a password is here, and is not

**It is kept as plain text in the document**: whoever reads the source of the document reads it, and so does everyone the document is shared with. The component keeps it off the screen, no more. So what would show it unasked is left out:

- it has no **Properties** and no **Source** in its bar (the whole document in the mode *source* shows it);
- that it is shown is of the moment: it is written nowhere, and gone when the page is drawn anew;
- the field is no password field of the browser, which would offer to keep it.

Beside the pointer while it is dragged, or as the name of a folder, it is called *Password* (`lineTextWordsGet`).

## Files

| file | what it holds |
| --- | --- |
| `copy-value-options.js` | their names, edit modes, slash names, the source of a new one (no React, so it loads in node) |
| `ValueChip.jsx` | both components |
| `copy-value-comp.js` | their definitions (`compDefine`), as `live-config-full.js` takes them |
| `../../comp/CopyButton.js` | the buttons: Copy, and a small button at the end of a label; a URL has them too |

What must hold, rule by rule: [Values to copy](../../../doc/behavior/copy-value.md).
