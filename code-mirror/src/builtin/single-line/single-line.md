# The single line

One line of text as a thing of its own: a thing to buy, a sentence heard, the title of a book. It is typed in place, moved, kept and removed as one thing.

```mdx
<SingleLine>buy **milk**, $x^2$ times</SingleLine>
```

- **Its source is one line, whatever is typed in it.** What stands between its tags is one line of Markdown, as in a cell of a table: styles, links, formulas in the line, small components; `- a` and `# a` are the words typed. A line break typed leaves it, one pasted is a space.
- **What is typed cannot reach over its end**: a tag not closed yet, a lone back tick or brace is written escaped (`lineTextSafe`); the editor in it keeps what was typed.
- **It has its row to itself**, as wide as the text it stands in, in a quiet frame. Written in a line, it reads as a block of its own (`isBlockLike`): a feature of a host takes it as one.
- It is an element of MDX: a Markdown document does not offer it. `/line` (also `/single-line`, `/one-line`) puts one at the caret, the caret in it.

## What may be put in it

Its slash menu offers **what is as small as a word**: a formula, a text panel, a URL, a value to copy, the small components a host brings. Not what is as large as a block though it is written in one line (a grid, a folder, a key-value table, a document of its own, the place of an image): an action or a component says that of itself (`slashActionDefine({ isBlockLike })`, `compDefine({ isBlockLike })`), and the editor of a line of words leaves it out (`core/one-line.js` `liveLineWordsExtension`).

## Leaving it

Enter and Escape (that no menu in it takes) go to the text after it; Down on its last row and Up on its first go to the text after it, before it.

## Files

| file | what it holds |
| --- | --- |
| `single-line-options.js` | how it is written and read, what the component is, `/line`; without React |
| `SingleLineComp.jsx`, `single-line-comp.js`, `single-line.css` | the component |

What must hold, rule by rule: [Single lines](../../../doc/behavior/single-line.md).
