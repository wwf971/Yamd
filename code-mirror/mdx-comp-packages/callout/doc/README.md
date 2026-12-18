# callout

One component, `Callout`: a framed note that stands out of the text. Use it for something the reader should not miss: something to know, something that is done, something to be careful with, something that is wrong. Its text is Markdown, so it may hold bold text, links, lists and other components.

## Written as

In an `.mdx` document it is an element, and what stands between its tags is its text:

```mdx
<Callout kind="warning" title="Before you start">
Back up the folder **first**.
</Callout>
```

In a Markdown document it is a marked block of Markdown (the marker form: a renderer that knows no components shows the block as it is):

````markdown
<!--renderComp=Callout,kind=warning,title=Before you start-->
```markdown
Back up the folder **first**.
```
````

## Its properties

| prop | type | default | what it says |
| --- | --- | --- | --- |
| `kind` | `info`, `success`, `warning`, `error` | `info` | what the note is about. It decides the color and the icon |
| `title` | text | the name of its kind (Note, Done, Careful, Problem) | its heading |
| `fold` | `none`, `open`, `closed` | `none` | whether its text can be folded away under its title, and how it starts |
| `view` | `full`, `compact` | `full` | how it is displayed (below) |

All of them are set in the **Properties** panel of its bar, or typed in its source.

## Its views

| view | drawn |
| --- | --- |
| `full` | a frame with its icon and its title on a row, and its text under it |
| `compact` | one tight block: the icon, then its title (only when one is written) and its text. For a short remark that should not take three lines |

## Folding

A callout with `fold="open"` or `fold="closed"` has a small arrow at the right of its title. A press on the title folds its text away or shows it again.

- **The document says how it starts.** `closed` is for something most readers skip: a long derivation, an answer to a question above it.
- **What a reader does with it is not written anywhere.** It is forgotten when the page is closed, and it works where the document is only read.
- The compact view has no title row and does not fold.

## In the slash menu

`/callout` (also `/note`, `/warning`) puts one at the caret: an element in an `.mdx` document, a marked block in a Markdown one.

## What it asks of the host

Nothing. Its text is drawn by the editor it stands in (`config.ChildrenRender`).
