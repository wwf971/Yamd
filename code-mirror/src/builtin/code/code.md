# The code block

A block of code: lines kept as they are, colored by their language. It is Markdown's own fenced block, and it is drawn as **the document's own lines**, so it is typed where it stands, the caret going in and out of it like any line. That is why it is a kind of the editor (`code-kind.js`) and not a React component: a component is drawn in place of its text, and its text would then have to be opened to be typed.

**Its fences are its frame**: never shown, never typed, never deleted on their own. The block is made whole and taken away whole; only its code and its language are changed, the language on its label.

## Written as

````markdown
```js
const total = price * count;
```
````

| part | what it is |
| --- | --- |
| the opening fence | three backquotes or more, then its **info**: the language (`js`, `python`, any word; none for plain lines), and after it options ([Its views](#its-views)) |
| the lines | the code, as it is; in a list item, each at the item's text column (the column is not part of the code) |
| the closing fence | as many backquotes as the opening one, or more |

An indented block of code (four spaces) is read and drawn too, as code with no language; the editor never writes one.

## Its data

What a reader of the text finds in it (`fenceRead` of `kind/kind-util.js`): `{ lang, optionByName, raw }`, `raw` being its lines with the indentation of its place taken off, and `optionByName` the options of its info. A component marked by a comment (`<!--renderComp=StockTable-->` before the block) takes the block as its data instead: the block is then that component's, not a code block ([The marker form](../../../doc/mdx.md#the-marker-form)).

## Its views

A code block is displayed in one of four **views**, and its lines may be numbered. Both are written in its info, after the language, as options:

````markdown
```py view=icon title="area.py" lineNumbers=5
def area(width, height):
    return width * height
```
````

| option | values | what it says |
| --- | --- | --- |
| `view` | `card`, `plain`, `label`, `icon` | how the block is displayed (below) |
| `lineNumbers` | alone, a number, `false` | its lines are numbered; with a number, that is the number of its first line; `lineNumbers=false`: they are not. In the label and icon views: the lines of the panel, switched by `#` on the label over the code. With no language before it, it is written `lineNumbers=true`: a word standing first would be read as the language (a first word `lineNumbers` is read as this option all the same) |
| `title` | a text (in quotes when it has a space) | what the block is: shown on its label, and in the label and icon views |

| view | drawn |
| --- | --- |
| `card` | its lines on a ground of their own, its label at the top right. The default |
| `plain` | its lines alone: no ground, no room around them |
| `label` | its label in place of its lines: its mark, its title (or its language), how many lines it has. A press opens the code ([The label and icon views](#the-icon-view)) |
| `icon` | a tile near square in place of its lines: its mark large, its title (or its language), its language and how many lines it has. A press opens the code |

`label` and `icon` are the compact views every thing shares, drawn as every label and icon is ([The compact views](../../../doc/mdx.md#compact-views)). A block written `view=icon` before there were two was drawn as a small tile in a row; it is the square tile now, and `view=label` is the small one.

**What holds where the info says nothing** is the host's choice, in the config: `codeView` (`card` unless said otherwise) and `codeLineNumbers` (`true` unless said otherwise: **lines are numbered**, and a host that wants them plain says `false`). A block switched to what the config says is written by taking the option away, so documents stay as plain as they can: where lines are numbered, `#` writes `lineNumbers=false` to take the numbers away, and nothing to bring them back.

**Lines are never numbered in the label and icon views**: they show no line. The code it opens is numbered as the block in full would be.

**Its language is the first word of its info.** An option is never read as a language, so `title="main.js"` on a Python block does not color it as JavaScript.

Other options a document may write are kept as they are: the editor reads the three above and writes the rest back unchanged (`fenceInfoRead`, `fenceInfoWrite`).

## Drawn

| mode | drawn |
| --- | --- |
| edit | in the views `card` and `plain`: its lines of code; the fences are not lines of it (hidden with their line breaks), so the first line of code stands where the opening fence stood, beside the bullet when the block is the text of an item; a label at the top right: its title, and its language or *code*. In the view `icon`: its tile |
| view | the same, the label not pressed; a tile still opens its code, which is then not typed in |
| source | the text as written |

Line numbers are drawn at the left of each line, in the room of the longest number of the block. They are no text: they are not selected or copied with the code.

The lines are colored by the language when the config knows it (`codeLanguageList` of the config: `LanguageDescription` of `@codemirror/language`; a page gets the usual ones from `@codemirror/language-data`). A language the config does not know leaves the lines plain.

A block the editor did not make, with no line of code (` ``` ` then ` ``` `) or with no closing fence, is drawn with its fences shown, dimmed, as a document written elsewhere may have it.

## Its frame

What of the block is no code (`frame` of the kind, [The frame of a thing](../../../doc/kind.md#the-frame-of-a-thing)):

<!--renderComp=DiagramText-->
````text
some text⏎                ◄ the line break before the opening fence
- ```js⏎                  ◄ the whole line of the opening fence: a marker before it too
  const a = 1;            ◄ the indentation of the first line of code (an item's text column)
  b();
⏎  ```⏎                   ◄ the closing fence, with the line breaks before and after it
````

- **A change that would touch the frame is made without it.** A selection from the text above into the code, deleted, takes the text and the code it covers and leaves the fences on their lines; it never joins a fence to a line of text, takes the marker of the item the block is the text of, or moves the first line of code out of its item.
- **A change over the whole block takes it.**
- **All of its code deleted**, the block stays, with one empty line (`isEmptyKept`).

The caret never stands on a fence: the opening one leads the first line of code (the caret is kept after it). The end of the closing one is **the place after the block**: the block is a unit drawn as lines (`part.unit`, [Editing beside a unit](../../../doc/kind.md#editing-beside-a-unit)), and the caret there is drawn beside the block, on its right, as tall as it. It is reached by a press beside the block, on its right, by Right at the end of the last line of code, and by Left from the line under the block; a press on the last line, Up, Down, Home and End keep the caret in the code (the closing fence is a hidden range whose end is an end stop, `isEndStop`).

| after the block | does |
| --- | --- |
| text typed | a line of its own under the block, at the indentation of the block: in a list item, more of the item |
| Enter | as at the end of the last line: the next item when the block ends its item, else a line under it |
| Backspace | the block goes, whole |

**Before the block** is the start of its first line (beside a bullet, the start of its fence): a press on its left (in the room of its place in a list, or the room the editor keeps at its sides), Left at the start of its code, and Right from the end of the line above put the caret there, drawn as tall as the block (the opening fence is a hidden range that names that place a stop of its own, `stopList`). Text typed there goes to a line of its own above it; Backspace there takes the block into the list item right above it, or moves the caret to the end of what stands above it.

## Edited

Typed where it stands, as lines. Enter at the end of the block leaves it, as in a list Enter on an empty item leaves the list: what is written after a block is most often not code, and its fences, never shown, cannot be stepped over by hand.

| key | where | does |
| --- | --- | --- |
| Enter | at the end of the last line | out of the block: the caret on a line of its own under it; when the block ends a list item, the next item |
| Enter | elsewhere in the code | a line of code; in a list item at the item's text column, or at the indentation of the line when it is deeper ([Lists](../../../doc/list.md#writing-inside-an-item)) |
| Shift + Enter | anywhere in the code | a line of code, as Enter elsewhere: how a line is added after the last |
| Tab | in the code | two spaces (never a level of a list) |
| Backspace | at the start of a line of code but the first | joins it to the line above (the indentation of an item with it) |
| Backspace | at the start of the first line | nothing; in an empty block, the block goes whole |
| Delete | at the end of a line but the last | joins the next line to it |
| Delete | at the end of the last line | nothing |
| Ctrl + A | in the code | all of the code; again: all of the document |
| Up, Down, Left, Right | at its edges | into the lines around it, over the fences; Right at the end of the last line stops after the block first |

<a id="all-of-the-code"></a>
**Ctrl + A (Cmd + A) in the code selects all of the code** of its block; pressed again, the code selected already, all of the document (`codeSelectAll`). Where the document is only read, no editor has the focus and the key would select the whole page: it is heard on the page (`code-select.js`), and is about the block pressed in last, or the code in the open panel of a label. The selection is the editor's own, so a copy is the whole code, also the lines too far down to be drawn.

**What is copied is the code**: in a list item, the column of the item is left out of every line (`codeCopyFilter`); and lines pasted into code keep the indentation they have (`listPasteTextGet` of `list/list-content.js`), which elsewhere in an item is taken off as far as they share it.

<a id="backquotes-in-the-code"></a>
**A line of backquotes in the code is code.** Markdown ends a fenced block at the first line of its code that is a run of the marks of its fence, alone on the line, as long as the fence or longer: the block would end there, the code after it would be text, and its closing fence the start of another block. So the fences of a block (never shown) are kept longer than any such line of its code: when one is typed, pasted, or left by a deletion, both fences are written longer in the same step (`codeFenceGrowGet`; as a filter of the changes of the author, `codeFenceFilter`, and with the changes the block makes itself: its keys, the code typed in the panel of a label). The marks of its own fence only (backquotes in a block fenced with tildes change nothing), and a line that would not end the block (` ```js `) changes nothing. A fence is only made longer, never shorter: a document keeps the fences it was written with. In its source the text is typed as it is meant.

**A fenced block pasted into the code is its code**, without the fences it came with (`codePasteGet`): a block copied whole from a chat or a document, pasted into a block, would else be a block written inside a block. The text pasted must be one block and nothing else (its fences on its first and its last line, empty lines around them aside); any other text, with blocks in it or not, is pasted as it is, and is code. Into a block of no language whose code it then is alone, its language comes with it.

**The label** (`CodeLabel.js`, drawn by React, written without JSX so the kind loads in node) is where everything of a block that is not its code is set:

| on the label | does |
| --- | --- |
| a press on its name | opens a field below it for the language and the title (Enter writes both, Escape leaves it, an empty language or title takes it away); over the code in the panel of a label or a tile, for the language alone: the title is typed beside it there |
| **Display**, shown while the pointer is on the label | the view, in a list under it: card, plain lines, label, icon, the one it is in marked (`comp/ViewMenu.js`) |
| `#`, shown while the pointer is on the label | numbers its lines, or takes the numbers away |
| the cross, shown while the pointer is on the label | takes the block away whole |

What the pointer brings stands left of the name, and the label is held at its right end: the name does not move from under the pointer.

<a id="the-icon-view"></a>
## The label and icon views

In the views `label` and `icon` the block is its **label**, or a **tile**, in place of its lines (`CodeIcon.js`, drawing `CompactLabel` or `CompactIcon`): a document with long listings stays short, and a reader opens the ones of interest.

- **A press on the label or the tile opens the code in a panel floating under it.** Nothing on the page moves: the panel takes no room. Escape, or a press outside it, closes it.
- **The code is edited in the panel as a code block of its own.** The panel holds an editor of the document's kind on one fenced block, so everything of this document holds there: the keys, the colors, its label. What is typed in it is written into the block of the document as it is typed.
- **Where the document is only read**, the tile still opens the code, which is then not typed in.
- **It stands in the line of the text it is written against**, as a word does; an empty line between in the source keeps it on a row of its own ([A block in the line](../../../doc/kind.md#a-block-in-the-line)).
- **The panel holds that block alone**: no grip shows beside it, there is nowhere to move it, and the caret stands only in its code (Enter at its end is a new line of code).
- **Over the code, at the left, stands its title, typed where it stands** (`NameInPlace` of `comp/TextInPlace.js`, as the name in the panel of a file): one press and it is typed, no field opened first. Enter, leaving it or closing the panel writes it, Escape drops what was typed, an empty one takes the title away. A block with no title shows *Title* there, dimmed.
- **At the right stands the label of the block** of the document: Display (the view it is in, changed from there), its language, the cross. The block in the panel shows no label of its own; while the panel is open the bar of the tile is not shown, the panel may stand over it.
- **The label or the tile is one unit**, like a component: the caret stands before it or after it, Backspace right after it takes the block away whole, and the label of the block (Display, the cross) is shown above it, from its left, while the pointer is on it. It takes no room beside it: the caret after the block stands right at its right edge.

## Adding one

**By typing.** ` ``` ` (or `~~~`) typed at the start of the text of a line, nothing after it, makes a closed block at once: the caret on its empty line and its language field open, so what is typed next is its language and Enter goes into the code (Escape: no language). A fence is therefore never left open while it is typed, swallowing the lines after it, as Markdown would read an unclosed fence. ` ``` ` typed anywhere else (in a line of text, in code) is text.

**By the slash.** `/code` puts a block at the caret (`code-slash.js`):

<!--renderComp=DiagramText-->
```text
/code            Enter: a block with no language, the caret on its first (empty) line
/code ␣          Tab, or a space after the name: its language, chosen
/code ␣pyth      the languages matching "pyth" (Python), and "pyth" as typed
  Enter          ```python  written, the caret inside
```

| | |
| --- | --- |
| names | `/code`, `/fence`, `/pre` |
| parameter | its language, optional: the languages of the config (by name, or the first alias when the name is not one word: `Visual Basic` is written `vb`), and any word as typed; with no config languages, a short list of common names |
| written | `slashEffect.block` with the caret on the empty line between the fences: on lines of its own, a blank line before and after it; in a list item at its text column, no blank line, no line added after it |

## In a list

A code block is an element of the item whose text column its lines stand at ([Lists](../../../doc/list.md)): under the text of the item, or as the whole text of the item (`- ```text` beside the bullet). Tab and Shift + Tab on the item move it with the item.
