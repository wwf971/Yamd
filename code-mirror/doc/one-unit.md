# A document that is one thing

A component that holds an editor of its own may keep a text that is a single thing: a table, a code block, a block of a component. The editor it shows that text in holds the thing and nothing else, and it stays so (`core/one-unit.js`, `liveOneUnitExtension`). The holder puts it in the extensions of its editor (`LiveEditor` `config.extensionList`):

```js
liveOneUnitExtension({ onLeave(side), … })
```

- **What would make it more than its thing, or none, is not made**: a letter typed beside it, the whole of it deleted. What is typed *in* the thing (the lines of a code block, a cell of a table, a source opened) is taken as ever.
- **It has no place beside its thing.** A press beside it, an arrow key that leaves it (Right at its end, Left at its start; Down on its last row, Up on its first: there is no row to go to), Enter at the end of a code block, Escape: the holder is told the side (`onLeave`), and puts the caret of the document around it there. So what is typed there is of that document, never of what is kept.
- **Where the caret stands once a key is done is what counts.** End on the last line of a code block reaches the place after its closing fence, which is drawn in that line, and the caret is then put back to the end of the code (`core/caret.js`): that is no leaving, so the holder is asked only once the update is over, with the place the caret has then.
- What the editor writes itself is never held back: a component writing its data, the text of the host.
- A text of the host that is more than one thing is left alone: it is typed as a small document.

The holder may say more of itself than `onLeave`, any key of its own: a feature that is about such a document reads it from the state (`liveOneUnitFacet`), as the switch it has in the bar of the thing does ([A switch of a feature](mdx.md#a-switch-of-a-feature)).

**In a panel**, as what a label opens, it takes the class `lv-bar-row` too (`config.className`): the bar of its thing is then a row of its own over it, always there, as high with an edit open as without. Floating, as a bar in a document is, it would cover the head of the panel, and be cut at the panel's edge.

Who uses it: a part of a host that shows a thing it keeps elsewhere, typed where it is shown. The rules it must hold: [A document that is one thing](behavior/one-unit.md), checked with a component of the test page that holds a thing in its tag (`Held`, `src/test/DemoComp.jsx`).
