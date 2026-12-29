# The right-click menu

A right click on a thing in the text opens a menu of what may be done with it (`src/menu/`). What has one:

| pressed | offered | by |
| --- | --- | --- |
| a list element | turned into an MDX panel, and back ([A list element as a panel](../src/builtin/mdx-doc/mdx-doc.md#a-list-element-as-a-panel)) | `builtin/mdx-doc/mdx-doc-list.js` |
| a link | **Go to this link**, its address copied; while editing, changed, or the link removed with its words left. Before the entries of the line it stands in | `menu/link-menu.js` |
| what a host draws as one thing in the line (a link of its own) | what the host says (`menuGet` of its widget) | `core/widget.js` |
| any text: an empty line, a paragraph, a heading, a quote, a list element | **Paste** there; **Delete** it, with its lines. Of a paragraph of several lines: the line, or all of it | `menu/text-menu.js` |

A block drawn as one (a table, a code block, a component) is taken away from its own bar, and what a feature of the editor offers for it stands there too, as a switch ([A switch of a feature](mdx.md#a-switch-of-a-feature)). Where nothing is offered, the browser's own menu comes, as always.

## What offers it

The menu knows no thing of the text. A feature offers entries for the things it knows, as an extension of the editor:

```js
contextMenuFacet.of((state, pos, { target }) => ({    // target: the element pressed on
  from, to,                 // the thing it is about: its lines are shaded while the menu is open
  isPart: false,            // true: a thing in the line (a link); its entries come first, a line after them
  entryList: [{
    name: 'mdxPanel',
    label: 'Turn into an MDX panel',
    description: 'A panel titled “aaa”, what is under it inside',   // what it does here, in words
    icon: 'M4 5h16…',       // the path of an icon of 24 × 24
    isChecked: undefined,   // true, false: one of a few states, the one it is in marked
    groupLabel, isDividerBefore,   // a word, a line over it
    whyDisabled: '',        // not possible here: why, shown in place of the description
    run: (view) => {},
  }],
}));                        // or null: nothing for what stands there
```

A component with a menu of its own for its things (a folder for its rows) marks them `data-menu-own` and draws the same `ContextMenu`: the menu of the text leaves them alone. The entries of all features for one place stand in one menu. An entry that cannot be used here is shown all the same, and says why.

## Where the browser's menu stays

The browser's menu has things a page cannot give (save a picture, copy an address), so it is kept where it is the one wanted:

| pressed | |
| --- | --- |
| on selected text | to copy it |
| on a picture, a field being typed in | theirs |
| with Shift | anywhere; the menu says so at its foot |
| a finger held on the text | it selects a word |
| where the document is only read (but on a link), and in its source | nothing can be done there |

**Paste** reads the clipboard, for which a browser asks the author once, or which it refuses; then the menu says so and names the keys. What is read goes the way of any paste: text, a picture as a file.

## What it leaves alone

- **The caret and the selection** stay where they were. A browser selects the word under the pointer before it asks for the menu; that is taken back.
- **The focus** stays in the text. The menu takes its keys from the page while it is open: Up, Down, Home, End, Enter; Escape or any other key closes it, and so do a press outside, scrolling, and a change of the text.
- **A document inside the document** (an MDX block, a cell) has the menu for its own things. One with nothing to offer shows the browser's, never the menu of the document around it.

The grip of a thing opens the menu of the thing. It is drawn by `ContextMenu.jsx`, a floating panel (`comp/FloatPanel.js`) with the entries of the menu of the views.

**Where it stands while the page scrolls.** The menu of a line of text closes. The menu a component draws for one of its own things is given the element the point lies on (`data.el`): it goes along with that element, and stays on the side it opened on (`isPlaceHeld` of the panel).

What must hold, rule by rule: [The right-click menu](behavior/context-menu.md).
