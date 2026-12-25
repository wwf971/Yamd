# Styles: the bar above the text

The marks of a style are never shown ([When a thing shows its source](kind.md#when-a-thing-shows-its-source)): showing `**` when the caret comes into bold text would move the words. So a style is given and taken away the way a word processor does it, by a **bar** floating above the text and by keys, and the text written is still plain Markdown (`style/style-command.js`, `style/StyleBar.jsx`).

<!--renderComp=DiagramText-->
```text
            ┌───────────────────────────────────────────────────────┐
            │ B  I  U  S  H  <> │ link  https://x.org  open  unlink │   the bar: the styles, and the
            └───────────────────────────────────────────────────────┘   address of the link the caret is in
Text can be bold and a link to CodeMirror here.
                               ▲ the caret
```

## What it acts on

| where | a style button, or its key |
| --- | --- |
| a selection | gives the style to what is selected; when all of it has the style already, takes it away (a run cut where the selection ends inside it) |
| the caret in a word | the same, for the whole word |
| the caret elsewhere | toggles the style of what is typed next (it is **pending**): at the end of a sentence, Ctrl or Cmd + B and typing writes bold text; at the end of bold text, Ctrl or Cmd + B and typing goes on plain |

- **The bar shows what is there**: a button is pressed for a style the text has (all of the selection, or the place of the caret), or that is pending. At the end of bold text, Bold is pressed: what is typed there is bold.
- **A style given to a selection takes in whole any styled text the selection cuts**, so that the marks written nest (`**plain *it al***`), and joins the runs of the same style inside it into one.
- **The spaces at the ends of a selection stay outside the marks**: `** word**` is not bold in Markdown.
- **A run cut in two** gets marks the two halves agree on: the style's own (`**`, not `__`, which cannot close inside a word).
- **Nothing is styled inside code** but code itself; code is written with fences longer than the backquotes it holds.
- **A selection over several blocks** is styled block by block: two paragraphs get two runs.
- **Spaces typed while a style is pending** are typed plain, and the style waits for the first letter.
- **A space typed at the end of bold text** (also italic, struck, marked) goes after its closing marks, and the style stays pending: Markdown reads `**bold **` as two stars, a word and two stars, so the marks would show. The next letter typed takes the marks along, and the bold text goes on (`**bold x**`); the caret moved away instead, the space stays a plain space after it. Underline (`<u>`) and code take a space at their end as it is.
- **Text typed right against the marks, outside them, where it would stop them being marks** goes inside the styled text: Markdown reads `**2/**2` as text (a closing `**` after a `/` closes only before a space or a mark), so `2` typed there gives `**2/2**`; the same before opening marks (`x**(a)**`). Where the marks hold (`**bold**x`), it is typed where it is, plain.

| style | written | key |
| --- | --- | --- |
| Bold | `**…**` | Ctrl or Cmd + B |
| Italic | `*…*` | Ctrl or Cmd + I |
| Underline | `<u>…</u>` | Ctrl or Cmd + U |
| Strikethrough | `~~…~~` | Ctrl or Cmd + Shift + X |
| Highlight | `==…==` | Ctrl or Cmd + Shift + H |
| Code | `` `…` `` | Ctrl or Cmd + E |
| Link | `[…](address)` | Ctrl or Cmd + K |

**Styles stack.** Each is given and taken away on its own: a selection made bold, underlined and italic, then Ctrl or Cmd + B again, is italic and underlined. The marks nest (`<u>***word***</u>`), and taking one style away leaves the others where they are.

**Underline** has no Markdown of its own, so it is written as the HTML element `<u>…</u>`: GitHub renders it in a Markdown document, and in an MDX document it is an element like any other. A renderer that drops HTML from Markdown keeps the words and loses the line.

**The styles are the config's.** A style is a kind that declares one (`kindDefine({ style: { label, mark, key, icon } })`; `kindMarkedBuild` for text between marks): the bar has a button for each, in the order of the kinds, and its key toggles it. A host leaves a style out by leaving its kind out, and adds one the same way.

## Links

**A link takes no style**: with the caret in it, or its words selected, the bar has its address alone, and the keys of the styles do nothing there. (Marks written there by hand are drawn.) A selection that reaches over a link is styled around it.

The caret in the text of a link shows its address in the bar, in a field:

- **Enter writes the address**, Escape leaves it as it was; an empty address takes the link away.
- **Open** follows the link (the host is told, `linkOpen`; a host that answers nothing gets the browser's own opening of a url); **Remove** takes the link away and keeps its text.
- **A right click** on it offers the same, and going there: [The right-click menu](context-menu.md).
- **A selection becomes a link** by the Link button or Ctrl or Cmd + K: the field opens empty, Enter wraps the selection in `[…](address)`. Nothing is written before there is an address.
- A wiki link (`[[target|alias]]`) shows its target, set the same way; a kind says where its address is (`kindDefine({ link })`).

## A line break in a line

`<br />` (also `<br>`, `<br/>`) in a line is **drawn as a line break**: the text after it goes on in the next line of the screen, while the text stays one line. It is how a line is broken where Markdown must stay one line: the cell of a table, the text of a [text panel](../src/builtin/label/label.md). GitHub reads it so in a Markdown document, and in MDX it is an element like any other.

- **Its tag is never shown**: it is one place the caret steps over with one press of an arrow key, and Backspace right after it (Delete right before it) takes it away whole (`kindLineBreak` of `kind/kind-inline.js`).
- **In code it is text**, as everything is there.
- **In the source** (the mode source) it is its tag.
- **In a field of one line that keeps line breaks** (the text of a text panel), Enter writes one, and a line break pasted is written as one ([A field of one line](mdx.md#a-field-of-one-line)).

## Enter in styled text

A style never goes over a line break of the author's: its marks would stand in two items or two paragraphs and close nothing (`style/style-enter.js`). At the end of styled text the break is made after its marks, and the new line is plain; in the middle, every style and link around the caret closes before the break and opens again after it, the spaces at the break gone; at its start the whole goes down. The break itself is the one Enter makes there: the next item, the next line of a quote.

## Headings

The caret on a heading shows its level in the bar: **H1**, **H2**, **H3** (and its own level when deeper), and **¶**, which makes it a paragraph. Its `#` is never shown; typing `## ` at the start of a line makes a heading at once, and Backspace at the start of its text makes it a paragraph again; with an empty line right above it, Backspace first takes that line away, and the heading stays a heading (Markdown needs no empty line before one). Enter at the start of its text puts an empty line above it, the heading moved down as it is; Enter in its text cuts it in two, the part after the caret a paragraph. A `#` with nothing after it, not even a space, is not drawn as a heading yet, so typing `#tag` at the start of a line does not make the line jump.

## The bar

- **It takes no room**: it floats above the text it is for (the run of the caret, the selection, the heading), below it when the window has no room above, and goes along when the page scrolls. Nothing moves when it comes and goes.
- **It shows** while the document is edited and the editor has the focus: over a selection of text, with the caret in styled text, in a link or on a heading, or while a style is pending. Not in plain text with nothing selected, not while the pointer is still selecting, not while the slash menu is open, not in code blocks.
- **A press on a button never takes the focus from the text**; the field of an address does while it is typed in, and gives it back.
