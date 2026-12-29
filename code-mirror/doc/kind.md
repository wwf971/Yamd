# Kinds: what is parsed as what, and how it is drawn

Two things are configured apart, because they change for different reasons: **what the text means** (syntaxes) and **how a meaning looks** (kinds). A host that wants `[[wiki links]]` adds a syntax and a kind; one that wants headings to look different replaces a kind and touches no syntax.

## A syntax

A syntax is an extension of the Markdown parser (`@lezer/markdown`): it reads some text into **nodes** of the syntax tree. The parser is CodeMirror's own, so parsing is incremental: after a keystroke only what changed is parsed again.

```js
const mentionSyntax = syntaxDefine({
  name: 'mention',
  formatList: ['md', 'mdx'],        // absent: every format
  extension: {                      // a MarkdownConfig of @lezer/markdown
    defineNodes: [{ name: 'Mention' }],
    parseInline: [{
      name: 'Mention',
      parse(cx, next, pos) {        // "@name" at pos? add a node, answer where it ends
        if (next !== 64) return -1;
        const match = /^@[A-Za-z][\w-]*/.exec(cx.slice(pos, cx.end));
        return match ? cx.addElement(cx.elt('Mention', pos, pos + match[0].length)) : -1;
      },
    }],
  },
});
```

| syntax | reads | nodes |
| --- | --- | --- |
| `syntaxGfm` | tables, task lists (also a box with no text yet), `~~struck~~`, bare urls | `Table`, `Task`, `Strikethrough`, `URL` … |
| `syntaxHighlight` | `==marked==` | `Highlight`, `HighlightMark` |
| `syntaxUnderline` | `<u>underlined</u>` | `Underline`, `UnderlineMark` |
| `syntaxMath` | `$a^2$`, `$$ … $$` on lines of its own | `InlineMath`, `BlockMath` |
| `syntaxWikiLink` | `[[target\|alias]]` (not on by default) | `WikiLink`, `WikiLinkTarget`, `WikiLinkAlias` |
| `syntaxFrontmatter` | the block of properties a document starts with (not on by default, [Frontmatter](#frontmatter)) | `Frontmatter`, `FrontmatterMark`, `FrontmatterContent` |
| `syntaxMdxBuild()` | JSX, `{expressions}`, import / export, in `.mdx` only ([MDX](mdx.md)) | `JsxBlock`, `JsxOpenTag`, `MdxExpression` … |

A syntax given again under a name replaces the earlier one. One whose block nodes hold other blocks (a JSX element holds paragraphs) names them in `compositeNodeList`, so the blocks inside are read too.

Two more things a syntax may say, for the rare one that needs them:

| option | what it says |
| --- | --- |
| `reparseKeyGet(doc)` | for a syntax that reads the start of a text by what stands further down. The parser keeps what it read of a part of the text that did not change, so such a start would stay as it was first read. When the text this function answers changes, the whole document is parsed anew |
| `editorExtension` | CodeMirror extensions an editor reading this syntax needs (a key of its own) |

## A kind

A kind takes nodes of the tree and answers two questions about each.

```js
const kindMention = kindDefine({
  name: 'mention',
  layer: 'inline',                  // 'inline': in a line; 'block': whole lines
  nodeList: ['Mention'],            // the nodes it is read from
  read(node, context) {             // what this node is: data, or undefined (not one)
    return { name: context.textGet(node.from + 1, node.to) };
  },
  draw(thing, context) {            // its parts, now
    return [part.mark(thing.from, thing.to, { class: 'mention' })];
  },
});
```

Beside `read` and `draw` a kind may say:

| option | what it says | its section |
| --- | --- | --- |
| `reveal`, `revealByMode` | when its source shows instead of its drawing (default `never`) | [When a thing shows its source](#when-a-thing-shows-its-source) |
| `drawByMode` | another drawing in a document mode | [Drawing by mode](#drawing-by-mode) |
| `frame(thing)` | what of its text is its frame, kept whole | [The frame of a thing](#the-frame-of-a-thing) |
| `style: { label, mark, key, icon }` | it is a style of text: a button of the bar, a key | [Styles](style.md) |
| `editorExtension` | what the kind adds to the editor beside its drawing: its keys, its state (CodeMirror extensions, or a function answering them). In the editor where the kind is in its config | [What a thing of the config adds to the editor](README.md#what-a-thing-of-the-config-adds-to-the-editor) |
| `link(thing)` | it is a link: where its address is | [Styles](style.md#links) |

- **`read`** turns a node into a **thing**: `{ kind, from, to, data, place }`. It may answer `undefined` (this node is not one of mine), and it may reach beyond its node by answering `from` / `to`: the marker comment of a component reads the block after it as its own, and that block is then not read again.
- **Several kinds may name one node.** The kind defined last is asked first, and the first that answers data has the node. So a host's kind comes before a default one, and the kind of components comes before the plain kind of comments.
- **A kind of the name of another replaces it.** `kindDefine({ name: 'heading', … })` in the host's list is the heading kind from then on.
- **A kind that throws draws nothing** and is named once in the console; it never takes the editor with it.

`context` is the same for `read` and `draw`: `{ state, doc, config, format, mode, modeDef, place, isRevealed, textGet(from, to), compGet(name) }`. `place` says how deep in lists and quotes a block stands (`{ liDepth, quoteDepth }`).

## The parts of a drawing

`draw` answers a list of parts. They are the whole vocabulary, so a drawing is data, and the text under it never changes because of it.

| part | does |
| --- | --- |
| `part.mark(from, to, { class, attributes })` | a class on a range of text |
| `part.hide(from, to)` | a range of text not shown |
| `part.widget(from, to, widget)` | a widget in place of a range; `from === to` puts it at a position |
| `part.line(from, to, { class, attributes })` | a class on every line the range touches |
| `part.block(from, to, widget)` | a widget in place of whole lines |
| `part.atom(from, to)` | a range the caret steps over as one, drawn as it is |
| `part.blockInsert(pos, widget, { side })` | a widget between lines |

A **widget** is a plain description too (`core/widget.js`): a `type` and a `key` (two widgets of the same type and key are one: nothing is drawn again), and either `domBuild(el, view)` for plain DOM or `Comp` + `props` for a React component. React widgets are drawn through **one React tree** for the editor and everything in it (portals into the elements CodeMirror places), so the components of a document share the contexts of the page; and a widget whose data changed keeps its element, so a component keeps its state while its source is typed.

`draw` may also answer `{ partList, isChildSkipped, isSiblingSkipped }`: `isChildSkipped` says the nodes inside the thing are not read (it drew them itself, as one widget); `isSiblingSkipped: false` says the nodes it reached over are read after all (a component whose source is shown lets its children be drawn as the Markdown they are).

**One text, one widget.** Of the parts that take text away, the outermost stay and what lies inside one of them is left out. A list item hides the indentation of its lines and a component in the item takes the same lines whole: the component stays. Kinds therefore need not know of each other.

## When a thing shows its source

**The marks of a thing are never shown because the caret comes.** Showing them would move the text: `**bold**` is four characters wider than **bold**, and the words after it would jump, or the line would break elsewhere. So the marks of bold text, of a link, of a heading, of a quote, the brackets of a task stay hidden whatever the caret does; their text is the thing's frame ([below](#the-frame-of-a-thing)), a style is given and taken away in the style bar ([Styles](style.md)), the address of a link is set there, the level of a heading too.

`reveal` is the policy of a kind for what is left; the mode may overrule it.

| `reveal` | the source shows | default kinds |
| --- | --- | --- |
| `never` | never (the default) | styles, links, headings, quotes, list markers, task boxes |
| `caret` | while the selection touches the thing: the caret in it or at one of its ends | the fences of a code block the editor did not make whole (no line, or no closing fence) |
| `line` | while the selection is on a line of the thing | a rule |
| `source` | when the thing was **opened** | a table, a component, a formula, a picture: things drawn as one unit |

- **Only while the editor has the focus.** A document nobody is typing in is drawn whole.
- **A kind of a host may still reveal by the caret**, as long as what it shows takes the room of what it hides.

## The caret among hidden text

Hidden text takes no room, and neither does the bullet of an item, which stands in the margin: the caret at either end of such a range (a **seam**) stands at one place on the screen. A run of seams that touch is one place, and the caret is kept at one position of it (`core/caret.js`), as a part of a drawing says (`part.hide(from, to, { caret })`, `part.widget(…, { caret })`):

| `caret` | the caret stands | for |
| --- | --- | --- |
| `before` (the default) | before the seam: what is typed is like the letter left of it | the marks of a style: typed at the end of bold text, bold; at its start, not |
| `after` | after it, never before it | what leads a line: the indentation and the bullet of an item, the box of a task, the `#` of a heading, the `>` of a quote |

- **Every press of Left or Right moves the caret on the screen**: one letter, over hidden marks in one step. Shift extends the selection the same way.
- **Stops**: a chain may hold more than one place of its own, places of a thing drawn beside it (before and after a code block, after inline code: `isEndStop`, `stopList` of a hidden range). The arrow keys stop at each, in the way they go, also one met inside a chain they enter; a press, Up, Down, Home and End do not, and keep the caret at the kept position. A selection grown by Shift has no stops: the marks alone show nothing selected.
- **Inline code is drawn with an edge**, its ground, so inside it and beside it are two places on the screen, at its start and at its end (`kindMarkedBuild({ isEdged })`), though a browser draws the caret of both at the edge. The editor draws it there itself (`caretEdgeGet`): inside at the words, beside it past the edge. The arrow keys stop at both, and a press lands on the side of the edge it was on (`edgePressGet`). Other styles have no edge, and one place at each end.
- **Firefox** is held to the side the caret of the text is on (`caretDomKeep`): the library under the editor moves the browser's caret off what is not editable, which the drawing of a hidden mark is, into the nearest text, and there what is typed lands on the other side of the mark. So it is put back once the editor has drawn; between two such drawings, where Firefox may show none, the caret is drawn by the editor. A change here is checked in Firefox too (`YAMD_UI_BROWSER=firefox`).
- **A press, Up, Down, Home and End** put the caret at the kept position of the place they land on. So a click at the start of an item's text never puts the caret before its bullet, where typing would break the item.
- **A selection holds what it shows**: its start is kept after the marks before it, its end before the marks after it. A word of bold text selected is the bold text, its marks outside. **A selection that holds only hidden text shows nothing, and is a caret** at the kept position of that place (`rangeCanonicalGet`): a press can give one, where its place is read twice and two positions are that one place (the end of the code of a block and the place after its hidden closing fence); typed over, it would be the hidden text typed over.
- **Typing leaves the caret where it typed.** After typing the closing `**` of bold text by hand, the caret is after them, and what is typed next is not bold.
- **Backspace and Delete take the letter on the screen**, never a hidden mark on its own. A seam marked removable (`isRemovable`: the box of a task, the `#` of a heading) is taken away whole by Backspace right after it; after the bullet of an item, Backspace is the list's own command.

**What is drawn follows from the text alone**, however the text came to be: what the parser keeps while a text is edited must be what it reads of that text anew. Where the library fails that, the editor puts it right (`syntax/syntax-item.js`), and a test of random edits holds it (`syntax-item.test.js`).

**Where a line has no text left** (an empty item: its marker drawn in place of its text; an empty heading, an empty line of a quote: their marks hidden) a browser has no letter to stand its caret beside, and stands it where it sees fit, Firefox above the line. The editor draws the caret itself there, where the text of the line starts, as tall as the line, as it does beside a unit (`caretMarksOnlyGet`); the browser's own is not shown meanwhile.

## The frame of a thing

What of a thing is hidden is its **frame**: the marks of a style, the brackets and the address of a link, the box of a task, the `#` of a heading, the fences of a code block ([the code block](../src/builtin/code/code.md#its-frame)). A kind says what it is (`frame(thing) -> { partList, contentFrom, contentTo, isEmptyKept, isLineLead }`), and the frame is kept whole (`core/frame.js`):

- **Only the parts a change would alter are held back**: text put right against a part (between the end of a tag and the marks of bold text after it) alters nothing of it, and is typed.
- **A change that would touch the frame is made without that part.** A selection from inside bold text to beyond it, deleted, keeps the closing marks: `**bo**` is left, never `**bo`.
- **A change that takes the whole thing is free**, and so is a frame that leads a line (`isLineLead`: the `#` of a heading) for a change coming into the line from before it: two lines joined, the second takes the style of the first.
- **A thing left empty goes with its frame**: deleting the last letter of bold text deletes its marks, and with them those of a style around it left empty in turn. A heading is kept (`isEmptyKept`): an empty heading line is still a heading, until Backspace.
- **What the editor writes itself is not held back**: a style toggled, an address set, the text of the host, undo (`filter: false`).

So a thing is added and taken away whole, as a component is ([A component is added and removed as a whole](mdx.md#a-component-is-added-and-removed-as-a-whole)), and only what it holds is typed.

## The source of a unit

A table, a component, a formula and a picture are each drawn as **one unit**, and their source looks nothing like them. So their source never shows because the selection passes over them: a selection dragged across a component leaves it drawn, and so do the arrow keys, which step over it as one thing. Its source is **opened** by an act on the unit itself (`core/source.js`; a picture's in a field of its own, below):

| unit | opened by |
| --- | --- |
| a component | its **Source** button, in the bar shown while the pointer is over it |
| a table drawn by the kind `table` (a config without the table component) | a press on a cell: the caret goes into that cell. Where the table is a component it has no source to open: its cells and its grid are edited as a table ([the table](../src/builtin/table/table.md)) |
| a formula | a press on it |
| a picture | its **Source** button, in the bar shown while the pointer is over it: its Markdown opens in a field floating under it, and **the picture stays**, drawn from what is typed (`comp/SourceField.js`, as a formula's). A press on the picture puts the caret beside it ([the picture](../src/builtin/picture/picture.md#edited)) |

The open source is closed when the caret leaves it, when the editor loses the focus, and by Escape; the unit is then drawn from what was typed. One source is open at a time, and an element stays open while the source of something among its children is.

**Opening a source moves nothing** (the geometry lock), the first rule of the editor ([Nothing moves when an edit opens](README.md#nothing-moves-when-an-edit-opens)). The lines of the open source take exactly the room the drawn unit took, measured the moment it is opened; the source holds every line the unit drew (the blank line a table owns too). Once the lock stands, it checks that what follows stands where it stood, and says so in the console when it does not:

<!--renderComp=DiagramText-->
````text
drawn                     its source, shorter           its source, taller
┌───────────────┐         | a | b |                     <!--renderComp=FileTree-->
│  a  │  b      │         | - | - |                     ```text
├───────────────┤         | 1 | 2 |                     src/
│  1  │  2      │                        ◄ the room       index.js
└───────────────┘                          is kept      ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ◄ the room ends here
the next line             the next line                 README.md     ◄ painted over
                                                        ```             what follows
                                                        the next line (under it)
````

- **Source that needs less room** leaves the room as it was: what follows stays where it is.
- **Source that needs more room** goes on downward **over** what follows, on the ground of the page (`--lv-bg`), with a soft edge under its last line; it is covered again when the source is closed.
- **What is typed may change the unit**, and the unit drawn again takes the room of its new content. That is the document changing, not the editing.

The lock is a matter of the lines' own boxes (`liveLockPlugin`): a line beyond the room is given the height it takes in the flow (none) and moved to where it stands, so the editor still measures what is there. A press on such a line and the Up and Down keys among such lines are answered from where the lines are painted.

### A unit of a host's own

A host draws a unit of its own the way the editor draws a table: a kind with `reveal: REVEAL_SOURCE`, whose `draw` answers a widget while the thing is not revealed and its source (classes on its lines, or one mark) while it is. The helpers the default kinds use are handed out for it:

| helper | does |
| --- | --- |
| `blockPartBuild(context, from, to, widget) -> { part, offset }` | the part of a widget in place of a block: on lines of its own it takes those lines, moved right as deep as the block stands in lists and quotes; after something on its first line (right after a list marker) it takes a row of that line |
| `unitSourceOpen(view, el, nodeNameList, anchorGet?)` | the source of the unit drawn in the element `el` opened, in the room it took. Called from the widget when it is pressed (its `domBuild`, or the `eventHandle` of a React widget); its node is found again in the text as it is now, by one of the names |
| `lineListGet(doc, from, to, excludeList?)` | the lines a block touches, for a class on each (the source of a quote-like unit) |
| `placeStyleGet(place)` | the style that tells a line or a widget how deep in lists and quotes it stands |
| `hiddenWidgetGet()` | a widget that shows nothing, for lines that are no part of what is read |

A unit is opened only in a document that is edited: `unitSourceOpen` is asked when `view.state.readOnly` is false.

## Editing beside a unit

A rule (`---`, `***`, `___`) is a unit too, once it is one: drawn as a line on a row of its own, never its marks. The caret stands before it or after it; text typed after it goes to a line of its own under it, text typed before it to a line above it apart by a blank line (the dashes would otherwise underline that text as a heading). The blank line right before a rule is never a line on the page, whatever stands above it: Enter at the end of the text above a rule shows the one new line it makes; the marks of its own kind typed at its end lengthen it; Backspace right after it takes it away whole. It is no element of a list: Backspace before it and `- ` typed above it leave it as it is, and it is dragged between blocks only.

A unit stands on a row of its own, and the caret stands before it or after it, never in it. (A picture is a unit that stands in its line: what is typed beside it is typed in the line, and only its caret, as tall as it, is drawn the same way: [the picture](../src/builtin/picture/picture.md#edited). So does a block shown as a label or an icon: [A block in the line](#a-block-in-the-line).) There it is drawn beside what the unit draws, as tall as it (a layer of the editor, `lv-unit-caret`); the browser's own caret, which has no place beside a block and would stand on the next line, is not shown. Typed text beside it would join its source and break it, so what is typed and deleted at its edges keeps it whole and keeps it what it is (`core/unit.js`):

| where | what | does |
| --- | --- | --- |
| beside it (the rest of its row, the room of its place in a list, or the room the editor keeps at its sides, `--lv-side-room`, out in the margin of its host) | a press | on its right: the caret right after it; on its left: right before it |
| right after it | text typed | a line of its own under it, at its indentation |
| right before it, right after it | a word composed by an input method | the same: the line is made first, the word composed in it ([Words composed](behavior/compose.md), `core/unit-compose.js`) |
| right before it | text typed | a line of its own above it |
| right after it | Backspace | it goes, whole: its lines (after a list marker, itself) |
| on the row above or under it | Up, Down | the caret stops beside it, on the side it came from (left of its middle: before it; else after it); Up or Down again goes on past it |
| right before it, right after it | Shift + Right, Shift + Left | it is selected whole, never a part of it, and shown framed, the caret drawn beside it on the side the key went to; Backspace or Delete then takes it away with its lines (a blank line it would leave double goes with it) |
| right before it | Backspace | right under a list: it goes into the item above it ([Lists](list.md#writing-inside-an-item)); else the caret goes to the end of what stands above it, the unit kept. After a list marker: the list's own Backspace, the marker goes |
| at the start of the line under it | Backspace | an empty line goes; else the caret goes right after the unit |
| the line breaks around it | a deletion | never deleted alone: no line joins a unit |
| right after it | Enter | at the end of an item: the next item, under it ([Lists](list.md#writing-inside-an-item)); else a line of its own under it, at its indentation (a table: after a blank line; a code block: its own Enter, [the code block](../src/builtin/code/code.md#edited)) |
| right before it | Enter | a line above it, the caret kept before it; beside a bullet, an empty item above it (numbered: it takes the number, the rest counted again); after text on its line, the text and the unit on lines of their own |

**A unit drawn as lines.** A code block is drawn as the document's own lines, so its code is typed in place, and it is still edited as one ([the code block](../src/builtin/code/code.md#its-frame)): its kind says so with `part.unit(from, to)`, which draws nothing. `to` is the end of its closing fence, the place after it; its box is the ground of its lines.

**A table owns the blank line under it.** Markdown reads a line right under a table as a row of it: a table ends at a blank line. The drawing of a table covers that blank line, drawn as nothing, and "right after the table" is the end of it. Text typed there stands right under the table on the page, and in the source after the blank line, never a row; a table with no blank line under it is given one when text is typed after it. Taken away, the table takes its blank line with it.

## A block in the line

A block shown as a label or an icon is as small as a word, and a word does not take a row. A kind says that its thing is drawn so now (`isInLine(data, context)`: the code block, the components of a fenced form, in their compact views), and draws it with `inLinePartListBuild` (`kind/kind-util.js`) in place of `blockPartBuild`.

**The text is what Markdown asks for, the line is drawn.** A fence has lines of its own in the text, so what is in one line on the page stands on lines right against each other:

````markdown
see
```js view=label title="a.js"
const a = 1;
```
for the rest
````

is drawn `see [a.js] for the rest`. The widget takes the place of the block, of the line breaks to the text it is joined with, and of the indentation after them (`core/in-line.js`, `inLinePlaceGet`: the one place that says what is joined). It is joined with a paragraph, the text of a task, a component of a line that stands alone on its line, the line of a marker with nothing after it, another such block; not with a heading, a list, a quote, a table, nor in a quote. **An empty line between keeps it on a row of its own** and is no line on the page (`blankBefore`, `blankAfter`).

It is then a unit in its line, as a picture is: the caret steps over it and is drawn as tall as it, it is pressed and dragged. What differs is what the keys write (`core/in-line-edit.js`), since what is beside it on the page is above it or under it in the text:

| beside it | writes |
| --- | --- |
| text typed, nothing there yet | a line above it, or under it; what would start a block there (`- `, `#`, `>`) gets a backslash |
| text typed, text there | that text, as anywhere |
| Enter | the empty line between; in the first row of an item, the next item |
| Backspace, Delete between two rows | the empty line between goes |
| Backspace after it, Delete before it | the block goes with its line breaks: the text beside it is one line |

**The rows stay rows** (`core/in-line-keep.js`). Whether two lines are one on the page follows from the text, so after each change of the author's the line breaks around such blocks are compared, as drawn before and after. One that ended a row and no longer does gets its empty line (a letter typed on the empty row under a label; a heading made a paragraph; a card shown as a label from now on). One that did not and now does is mended: a line emptied goes, the block beside the marker of its item goes there, into an item when the text before it became one. A command that means to join says so (`inLineMeant`). What is put in by the change is read as it is written, but rows dragged by their grip stay rows.

While a word is composed the text is not touched, as for [an empty line that is no line on the page](#an-empty-line-that-is-no-line-on-the-page): the line breaks are held as they look (`inLineHoldField`), and the text is put right once the word is there.

What must hold: [A block in the line](behavior/in-line.md).

<a id="a-link-alone-in-a-box"></a>
## A link alone in a box

A line that has a box to itself (a cell of a [grid](../src/builtin/grid/grid.md#a-link-cell): `core/text-place.js`, `'box'`) may hold one link and nothing else. Where the text is read, the kind of the link then draws **a tile that fills the box** in the place of words: its mark, the words of the link, the site it leads to (`kind/LinkTile.js`, drawn with `CompactIcon` as a file's icon is). A press goes there. Where the text is typed, it is words as anywhere.

A kind asks `boxAloneIs(state, from, to)` whether its thing is alone in a box. It is exported, so the kind of a host that draws its own links (a link to a note) does the same with its own mark and the name it knows; a component says the same by its definition (`viewInBox`).

## A line typed under a quote or an item

Markdown reads a line of text right under the paragraph of a quote or of a list item as more of that paragraph (a *lazy* line), even with no `>` and at no indentation. On the page, the author typed on an empty line under the quote, at its left edge: the line jumping into the quote is not what was meant. So it stays apart (`core/lazy-line.js`):

| typed | becomes |
| --- | --- |
| text on an empty line right under the paragraph of a quote or an item, where it is not theirs (no `>`; left of the item's text column) | the text after a blank line written before it: a paragraph of its own |
| Enter on the last line of a quote that holds only its mark (`> `) | the quote ends: a blank line, then the caret on a line of its own (as Enter on an empty item at the top of a list) |
| a line of dashes (or `=`) right under a paragraph, however it got there: typed on an empty line, a line `text---` cut in two by Enter, pasted, the blank line between deleted | a blank line written before the dashes: `---` is a rule under the paragraph, never the underline that makes the paragraph a heading (Markdown's setext heading). Checked after each change of the author's, from the text as parsed; a heading underlined in the text as given is kept. The blank line is no line on the page, also while the dashes are on their way to a rule (`-`, `--`): the line typed stays where it was typed, and the rule stands right under the paragraph |

These rules hold where the document is drawn (the mode edit): in its source (the mode source) the text is written as it is typed, a setext heading or a lazy line too, as the author means it there.

What may start a block of its own is let be: a line starting with `>` (more of the quote), a list marker or a digit (the next item), `#`, a fence, `<`, `|`. An empty line inside an item (more of the item after it) is the item's, and is not touched.

**The blank line that ends a quote or a list is no line on the page** (`kind-util.js`, `blankAfterPartGet`): it is needed in the text, so that what follows is not read as more of the quote or the list, but on the page what follows stands right under it, apart from it by its own look (the bar of the quote, the bullets of the list). It is hidden from the end of the block's last line over the blank line: the caret at the end of the block stays the block's, Delete there joins what follows to the block, the arrow keys step over it. It is shown where it says something: before another block of the same kind (two quotes, two lists stay two), after a block that ends with no text of its own (a code block, a table, a component: their own edges stay), and on the last line of the text, where the caret stands. How typing beside it keeps the page still: [An empty line that is no line on the page](#an-empty-line-that-is-no-line-on-the-page).

## An empty line that is no line on the page

Three empty lines are needed in the text and drawn as nothing (a hidden range, `isBlankLine`): the one that ends a quote, the one that ends a list (both also while their last line is still empty), and the one before a line of dashes right under a paragraph. In a quote such a line is the marks of the quote alone (`blankLineIs`, `kind-util.js`). Whether one is hidden follows from the text around it, so a letter typed beside it could show it, or hide one the author sees, and the page would jump by a row.

**So no change of the author's does that** (`core/blank-keep.js`). Every transaction of an editor goes through `blankKept` (`LiveEditor.jsx`, `dispatchTransactions`), after all filters, the commands that pass the filters by included. It compares the empty lines around the change as drawn before and after:

| | done, in the same change |
| --- | --- |
| hidden, and now shown | it goes, where the text means the same without it: an empty line still beside it; the dashes under it have become an item; what stands under a list or a quote has joined it |
| a row that was seen, and is hidden now | one more empty line is written before it |
| the caret on a hidden line (Enter after a `-` alone) | the same: the caret's line is a row |

The text may so get an empty line more or less than was typed; the page never does, and one step of undo takes all of it back. Undo itself and a text the host gives are taken as they are.

**While an input method composes** the text is not touched: that would take the word from it. The lines are held as they look (`core/blank-hold.js`), and the text is put right once the word is there.

What must hold: [Empty lines](behavior/blank-line.md).

## Frontmatter

**Frontmatter** is a block of properties at the very top of a document, written as YAML between two lines of three hyphens. Many tools write it, and Markdown itself does not know it: it reads the first line as a rule and the last line as a heading of the line above it. A host whose documents have frontmatter turns the syntax on:

```js
liveConfigBuild({ syntaxList: [syntaxFrontmatter] });
```

```markdown
---
title: Maxwell's equations
tags: [physics, field theory]
---

# Maxwell's equations
```

- **It is frontmatter only at the very start of the text, and only once its closing line is there.** Without a closing line the text is what Markdown reads. The closing line is three hyphens, or three dots.
- **It is drawn as the document's own lines**, like a code block: a name and its value a line, on a framed ground with the caption *Properties*, the name of each property dimmed. So a property is typed where it stands, and nothing moves when the caret comes.
- **The two lines of hyphens are its frame**: never shown, never typed, never deleted on their own. The block is taken away whole (Backspace right after it), and made whole: three hyphens typed on the first line, then Enter, make a closed block with the caret on its empty line.
- **Where the document is only read** it is drawn the same way, or not at all: `frontmatterView: 'hidden'` in the config, for a host that shows the properties of a document in a place of its own.
- A block with no line between its two lines of hyphens is drawn as written, dimmed.

A host reads the properties of a text without an editor:

```js
frontmatterRead(text)
// -> { from, to, raw, data, contentFrom, contentTo, closeFrom }   or undefined
//    raw: what stands between the two lines; data: raw read as properties, or undefined
```

`data` is read by a small reader that knows the YAML properties are written in: texts, numbers, true and false, lists in a line (`[a, b]`) or on lines of their own, texts of several lines (`|`, `>`), and properties inside a property. Anything else (anchors, a list of properties) answers `data: undefined`, never a wrong reading; a host that needs all of YAML reads `raw` with a library of its own.

## Drawing by mode

The mode reaches a kind three ways, from the most common to the most special:

1. **The mode's own rule.** A mode says `revealForce: 'never'` (nothing shows its source and nothing is opened: `view`) or `isDrawn: false` (no kind draws: `source`). Kinds do nothing for these.
2. **`context.mode` in `draw`.** A comment is dimmed where the document is edited and not there where it is read (`context.modeDef.isReadOnly`).
3. **`drawByMode: { review: fn }`** and `revealByMode`: another drawing, another policy, for one mode.

```js
const modeReview = modeDefine({ name: 'review', label: 'Review', isReadOnly: true, revealForce: 'never' });

kindDefine({
  name: 'note',
  …
  draw: (thing, context) => …,                      // edit, view
  drawByMode: { review: (thing) => [ …a slip… ] },  // review
});
```

A component gets the mode as `config.mode`, and may hand another component for a mode (`CompByMode`, [Components](mdx.md#components)). The test **Modes** of the test page shows all three.

## How a document is drawn

Two layers, by what a kind draws (`core/draw.js`):

```text
block layer    kinds of whole lines: a heading, a list item, a code block, a component.
               read over the whole document, kept in the state of the editor.
inline layer   kinds in a line: bold, a link, a formula.
               read only where the document is on screen.
```

- **Why two.** CodeMirror takes decorations that change which lines exist (a widget in place of lines) only from its state, and such things are few: one pass over the blocks of a document is cheap. What stands in lines is many times more, so it is read only for the lines on screen, and a long document costs what its visible part costs.
- **What draws again.** A change of the text, of the tree (the parser works on in the background on a long document), of the format, the mode or the config draws again. A move of the caret draws again **only when it changes which things show their source**: each layer keeps the things that can be revealed and compares. Each layer also keeps its seams, for the caret. A kind that draws by a state of its own (the code block whose language field is open) names that state (`liveDrawDependFacet`), and both layers draw again when it changes.
- **Where a line stands is worked out of depth, not of indentation.** A kind tells a line (or a block widget) how deep in lists and quotes it is, and the stylesheet turns the depth into its left edge (`--lv-edge`). This is what lets anything be an element of a list ([Lists](list.md)).

## The look

Everything is drawn from a few CSS variables on `.lv-root` (`LiveEditor.css`): the colors (the text `--lv-fg`, `--lv-muted`, `--lv-faint`, the lines `--lv-border`, the grounds `--lv-bg`, `--lv-code-bg`, `--lv-fm-bg`, `--lv-mark-bg`, the accent `--lv-accent`, the words of code `--lv-tok-keyword`, `--lv-tok-string`, `--lv-tok-number`, `--lv-tok-name`, `--lv-tok-define`), the face of code, the width of a level of a list (`--lv-li-step`, and for a number `--lv-li-digit`, `--lv-li-num-pad`: [Lists](list.md#how-an-item-is-drawn)). The text itself has the face and size of where the editor stands. A host restyles by setting the variables, or by classes of its own in its kinds. A host with a dark ground gives the colors on `.lv-root` and is followed by all that stands in the text: the text, the code, a table, the bars (the bar of a selection, of a component, the label of a code block) and the compact views of a component (its label, its icon, the head of a text panel), which are painted on `--lv-bg` with greys that are this ground with a little of `--lv-fg` in it. What opens over the page (a field over a cell, a menu, a panel) is mounted outside the root and keeps colors of its own, light.
