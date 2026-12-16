# The formula

A formula in LaTeX, drawn by KaTeX: **in the line** among words (`MathInline`), or **on a row** of its own, centered (`MathBlock`). Both are components written in Markdown's own forms of math, and both edit themselves: the formula stays drawn where it is read, and its LaTeX is typed in a field below it, so nothing moves when it is edited.

| file | |
| --- | --- |
| `math-form.js` | the forms (read and written), the action `/math`: no React, tested in node |
| `MathFormula.jsx` | the component: the formula drawn, its field while it is edited |
| `math-comp.js` | the two definitions (`mathCompByName`), brought by `live-config-full.js` |
| `math-kind.js` | the plain kinds of math, for a config with no formula components: the source opened in the room the formula took |
| `katex-load.js` | KaTeX, loaded with the first formula drawn |

## Written as

| component | form | layout |
| --- | --- | --- |
| `MathInline` | `$a^2$` in a line (`$$a^2$$` in a line too, kept as written) | inline: as wide as it draws |
| `MathBlock` | `$$` on a line, the LaTeX on the lines after it, `$$` closing it | block: on a row of its own |

```markdown
The area is $\pi r^2$, and

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$
```

A formula in a line starts and ends on a character (`$5 and $6` is text), and is written on one line: a line break typed in its field is written as a space. A renderer with math (remark-math, GitHub) draws both forms; one without shows the LaTeX between its dollars.

## Its data and its contract

```text
data     { raw }                  its LaTeX (props.mark: "$" or "$$", for one in a line)
config   { isInline, isEditing, isNew, isReadOnly, label }
onEvent  ('editOpen')             a press on it, while the document is edited
         ('editEnd', { raw })     Enter, or its field left: the LaTeX written; empty, the formula goes
         ('editEnd', {})          Escape: nothing changes
```

It is a component like any other of the editor ([Components](../../../doc/mdx.md#components)), with a Markdown form of its own and an edit of its own ([A component that edits itself](../../../doc/mdx.md#a-component-that-edits-itself)). A host's component of the same name replaces it; `isBuiltinCompIncluded: false` leaves both out, and then `$…$` is drawn by the plain kinds.

## Edited

<!--renderComp=DiagramText-->
```text
The area is  πr²  here.
            ┌───────────────────────────────────────────────┐
            │ Formula  [\pi r^2              ]  Enter · Esc │   the field, floating below it
            └───────────────────────────────────────────────┘
```

- **A press on the formula opens its field** below it; the formula keeps its place and follows what is typed, drawn anew at every letter (a mistake shows as KaTeX shows one, in red).
- **Enter, or leaving the field, writes it** in one change: one step of undo. **Escape** leaves it as it was.
- **Emptied, it goes**: a formula with no LaTeX is no formula.
- **The field follows the formula** every frame, so it goes along when the page scrolls; it is in the face of the page, not monospace: a source typed in a field is a value.
- **Its source is never shown** in the text, and the caret steps over the formula as one thing; Backspace after it takes it away whole.
- Where the document is only read (view), a press does nothing.

## Adding one

`/math` puts a new formula at the caret with its field open (`slashEffect.compEdit`). Nothing is written until its field ends with LaTeX: Escape, or Enter on an empty field, leaves the text as it was.

| | |
| --- | --- |
| names | `/math`, `/latex`, `/tex`, `/formula` |
| parameter | where it stands, optional: **In the line** (the default: Enter) or **On a row** (Tab, then choose, or type `row`) |
| written | in the line: at the caret; on a row: on lines of its own, in a list item at its text column |
| offered | where the config has the formula components |

## In a list

A formula in the line is a word of the item's text. A formula on a row is an element of its item like any block: written at the item's text column, it moves with the item, and it is centered in the width of the item.
