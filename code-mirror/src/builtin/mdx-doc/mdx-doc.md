# The MDX block

A document of its own inside the document: a draft, a template, the notes of one meeting inside the notes of a week. Everything a document holds, it holds: headings, lists, code, components, files, another MDX block.

````markdown
```mdx doc title="Meeting 12/19"
## Decisions

- ship the **editor**
```
````

It is a fenced block whose info says **`doc`** after its language (`mdx`, or `md` for plain Markdown). Without that word it is a code block that shows its source. Another renderer, which knows nothing of the word, shows a code block.

**Why a fence, and not a tag with children**: what is typed in it must stay in it. Half a tag, a closing tag alone, an open comment between the tags of an element would take the lines after it; inside a fence they are text. The fence is written longer than any run of back ticks a line of the block starts with, so its own code blocks stay inside too.

| option | what it says |
| --- | --- |
| `title` | its title line: a line of its own at the top, a rule under it; the name of its label. Without one there is no such line; `title=""` is a line with no words in it yet |
| `untitled` | no title line, though it has a title: the words are kept, and name it as a label ([Its title](#its-title)) |
| `view` | `label` (its title in the line) or `icon` (a tile: its title, how many lines it holds): a press opens the document in a panel under it, typed there. Both stand in the line of the text beside it ([A block in the line](../../../doc/kind.md#a-block-in-the-line)). In full is the default |

It stands in Markdown documents too. The slash puts one at the caret, the caret in it: `/mdx`, also `/doc`, `/embed`. In a list item it is an element of the item, at its text.

<a id="its-title"></a>
## Its title

A panel stands with a title line over its text, or without one. **A new one has none.** The switch **Title** of its bar says which it is and changes it:

- **On**: the line is there, its words typed at once. It stays while it is empty (*Title*, dimmed, in its place; nothing of it where the document is only read).
- **Off**: the line goes. Its words are kept (`untitled`): they name the panel as a label or an icon, and are there again when the line is.

Who has the text of a panel and no editor of it reads and changes the same with `mdxDocTextRead`, `mdxDocTitleShownIs`, `mdxDocTextTitleShown(text, isShown)`.

**Typed, its letters stay where they are.** A title may hold digits, Japanese and Chinese, each in fonts of its own ([The fonts of Chinese, Japanese and Korean](../../../doc/text-lang.md)). A field of the browser is set in one font, so the letters of the others were drawn wider, narrower or heavier the moment it opened. A title, as every name typed where it stands (`comp/TextInPlace.js`), is typed in a small editor of plain words (`comp/words-view.js`), which marks the runs as the text at rest does and breaks its rows at the same places.

<a id="written-in-one-line"></a>
## Written in one line

Where a fenced block cannot stand, because what holds it is written in one line (a cell of a [grid](../grid/grid.md#a-block-cell), a value of a table, a thing of a folder), the same document is written as a tag:

```mdx
<MdxBlock title="Meeting 12/19" text={"## Decisions\n\n- ship the **editor**"} />
```

- **Its text is one prop, a string of JSON**: its line breaks are `\n`, its quotes `\"`. So it is one line whatever it holds, and **what is typed in it stays in it**, as it stays in a fence: a tag, a brace, back ticks, a code block of its own are letters of that string, read by nothing around it. (A text without quotes or line breaks is written plainly, `text="words"`.)
- **Shown as a label** in the line, **or as an icon** where it has a box to itself (a cell of a grid: there it is the default). A press opens the document in a panel, typed there; what is typed is written into the prop as it is typed. It has no full view: in a line there is no room for one.
- **Never typed as source**: it has no Source to open. Its text is typed in its panel, its title at the top of the panel.
- **`/mdx` in a field of one line** puts one there, its panel open, the caret in it. In a document, `/mdx` is the fenced block: one action says both (`mdx-doc-options.js` `mdxBlockSlashAction`).
- It is an element of MDX: a Markdown document does not offer it.

It is one component with two written forms: `MdxDocComp` draws both, and `MdxBlockComp` hands it the text of the prop in the place of the lines of the fence.

## How it looks

A thin frame; the title line; the text. Title and text start at the same small distance from the left edge. **No room is kept for the grips** of its lines: the grip of the line under the pointer stands over the left edge while it is shown, and its editor reaches to that edge, so the pointer gets from the line to its grip without leaving it. In the panel of its label, which shows nothing past its edge, the grips stand right inside it (`--lv-grip-gap`). The word in its corner (`mdx`, `md`) gives way to the bar. A bullet beside the block stands at its first line.

## Typing in it

It is typed where it stands, always: it is an editor of the same config (`config.ChildrenEdit`), with no edit to open. What is typed is written into the block as it is typed.

| key | |
| --- | --- |
| Escape (that no menu or field in it takes) | out of it, the caret after it; in the panel of a label or an icon, the panel closes too |
| Down on its last row, Up on its first | to the text after it, before it |

- **Files** pasted or dropped on it, and things dragged in it, stay in it. A thing is not dragged from it into the text around it: a drag is one change of one text ([Dragging things](../../../doc/drag.md#limits)).
- **A link** followed in it is told to the host of the document around it.
- **Undo** in it takes back what was typed in it; undo in the text around it takes back the same changes, seen from there.
- **[Its title](#its-title)** is typed where it stands, as the name at the top of a panel is: press it, the caret is where it was pressed; Enter or leaving it gives it, Escape drops it. A press beside its words, on the same row, puts the caret at the start of the text.
- The block is moved by its grip, and taken away whole: **Remove**, or Backspace right after it.

## A list element as a panel

A right click on a list element offers **Turn into an MDX panel** ([the right-click menu](../../../doc/context-menu.md)): its text becomes the title of a block beside its bullet, all it held stands in the block.

````markdown
- aaa                 - ```mdx doc title=aaa
  - bbb                 - bbb
    - ccc                 - ccc
                        ```
````

It stays an element of its list, at its place, with its bullet or its number. It is one change, one step of undo.

| the element | becomes |
| --- | --- |
| its text in styles (`**aaa**`) | the title in plain words |
| its text with what a title cannot show (a link, a picture, a formula, a component) | the title in words, and the text itself as the first line of the block: nothing is lost |
| text of several lines, more paragraphs, code, a table | the title is its first line; the rest is in the block |
| nothing under it | an empty panel, the caret in it |
| a task | its box and its text stay, to be ticked; what is under it goes into a panel under them |
| one in a quote | not offered, and the menu says so: a block in a quote would hold the marks of the quote |

In a Markdown document the block is one of Markdown (```` ```md doc ````): its text is read as it was.

**And back**: on such an element the menu offers **Turn back into a list element**. The title is its text again (a text kept as the first line of the block, with its links, is taken in its place), what the block holds stands under it. Only styles are gone, and quotes where the title held both kinds.

## Files

| file | what it holds |
| --- | --- |
| `mdx-doc-form.js` | how it is written: its names, its properties, the fence read and written; its title line, shown or not |
| `mdx-doc-options.js` | the same block written in one line (its tag), the definitions of both and `/mdx`, without React; the definition brings the entry of the right-click menu to the editor (`editorExtension`) |
| `MdxDocComp.jsx`, `mdx-doc.css` | the component |
| `mdx-doc-list.js` | a list element turned into one, and back; its entry of the right-click menu, in the editor where the component is in its config |

What must hold, rule by rule: [MDX blocks](../../../doc/behavior/mdx-doc.md).
