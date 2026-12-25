# Text panels and URLs

Two components that stand **in a line of text**, each shown in one of two views: as a **label** (its title, like a word of the sentence), or **expanded** (its title on a line of its own, what it holds under it).

- **A text panel** is a title and a short text. As a label, a press opens its text in a panel floating under it.
- **A URL** is a title and an address (the tag `UrlLink`). As a label, a press opens a panel where both are typed; expanded, the address stands under its title.

They are elements of MDX, written in a line, so they stand among the words around them. They are built in (`label-comp.js`), and the slash puts them in an MDX document: `/panel` and `/url` (found by `/link` too).

## Written as

```mdx
See <TextPanel title="Notes">first **point**<br />a second line, $x^2$</TextPanel> for details.

A link to the <UrlLink title="React docs" url="https://react.dev" />.

<TextPanel title="Meeting notes" view="expanded">Decide the date<br />Book the room</TextPanel>
```

| component | props | what stands between its tags |
| --- | --- | --- |
| `TextPanel` | `title`; `view` | its text: Markdown on **one line** |
| `UrlLink` | `title`, `url`; `view` | nothing: it is written `<UrlLink … />` |

**The text of a text panel is one line**, so that the panel can stand in a sentence: an element in a line of MDX holds what a line holds. It may have styles, links, formulas (`$…$`) and components that are written in one line (`<Kbd>Ctrl</Kbd>`, `<UrlLink … />`, another text panel). It never holds a block: a code block, a table, a callout, a list.

**A line break in its text is written `<br />`**, the way a line is broken where Markdown must stay one line (the cell of a table). It is drawn as a line break, and Enter in the text writes one ([A line break in a line](../../../doc/style.md#a-line-break-in-a-line)).

A text panel written by hand on lines of its own, its text on the lines between its tags, is read too: its text keeps its lines. The editor writes it in a line.

They are elements of MDX only: a Markdown document does not offer them in the slash menu.

## The props

| prop | of | what it says |
| --- | --- | --- |
| `title` | both | what it is: the label, and the title line when expanded. A text panel with no title is shown *Untitled*; a link with no title is named by its site (`react.dev`, without `www.`) |
| `url` | `UrlLink` | where it leads |
| `view` | both | `expanded`; the label is the default, written by leaving the prop out |

Both are set in **Properties** of the bar of the component; the view in the switch of the bar (Label, Expanded).

## The views

| view | drawn | a press |
| --- | --- | --- |
| label (default) | its icon and its title, in a small frame in the line, as wide as its title: the label every thing has (`CompactLabel`, [The compact views](../../../doc/mdx.md#compact-views)) | opens what it holds in a panel floating under it ([below](#a-text-panel), [below](#a-url)) |
| expanded | a frame in the line, as wide as what it holds and at most the line: its title on a line of its own, what it holds under it | a text panel: its text is typed; a link: see below |

Nothing on the page moves when a panel or a field opens: they float over the page ([Nothing moves when an edit opens](../../../doc/README.md#nothing-moves-when-an-edit-opens)).

## A text panel

Its text is typed in a field: an editor of the document's own (`config.ChildrenEdit`) of one line whose line breaks are `<br />` (`liveOneLineBreakExtension` of `core/one-line.js`). Everything of the document holds in it: styles by their keys and the style bar, formulas, the slash menu with what stands in a line.

| where | opens the field | the field |
| --- | --- | --- |
| label | a press on the label, or **Text** in its bar | in the panel under the label, under its title line |
| expanded | a press on the panel, or **Text** in its bar | over its text, as large as the text and in its face |

- **What is typed is written as it is typed**, between its tags, so the document and its source follow the field.
- **Enter** (and Shift + Enter) writes `<br />`: a line break. A text pasted with line breaks gets `<br />` for each.
- **The slash menu** offers what stands in a line: `/url`, `/panel`, `/math` in the line, components of the inline layout.
- **Escape** (when no menu of the field takes it), a press outside the panel, or the caret put elsewhere in the document closes it. The caret goes after the text panel.

Where the document is only read, a press on the label opens its text, shown, not typed. A press on an expanded panel does nothing.

Its edit modes are **Text** (its own, the default) and **Source**: its tag and its text typed as they are.

## A URL

| where | a press | Ctrl or Cmd + press |
| --- | --- | --- |
| label | opens a panel under it, two lines close together: its title with **Open**, its address with **Copy**, both starting at one edge | follows it at once |
| expanded: its title, its address | types it where it stands | its address: follows it |
| **Open** (in the panel, in the title line when expanded) | follows it | follows it |
| **Copy** (at the end of the label, beside the address in the panel, in the title line when expanded) | the address is on the clipboard ([CopyButton](../copy-value/copy-value.md)) | the same |

**Both are typed where they are shown** (its edit mode `fields`). What is typed is a draft: the label does not change at every letter. Enter writes both and closes the panel; leaving the field (a press elsewhere, **Open**) writes them; Escape drops them. A field is as large as the text it stands for, so nothing moves. A new one (`/url`) opens with the caret in its address (`isNewEdited`).

Where the document is only read, a press on the label opens the panel with both as text, and a press on the address follows it.

**Following** is asked of the document (`onEvent('linkOpen', { href })`): the editor tells the host (`onEvent('linkOpen', { href, linkKind: 'url', isNewTab: true })` of the editor), and a host that answers nothing gets a new tab of the browser. Only addresses of the web (`http://`, `https://`) and of mail (`mailto:`) are followed: any other is shown and never followed, and **Open** is greyed with why. One with no address says *No address yet*, and its **Open** is greyed.

Its title and address may be set in **Properties** too; **Source** is its tag typed as it is.

## Files

| file | what it holds |
| --- | --- |
| `label-options.js` | their names, views, properties, edit modes, slash names, the source of a new one; what their data says (no React, so it loads in node) |
| `LabelView.jsx` | what both draw: the label, the title line, the expanded frame, a button, the field over an element, the field of a text panel |
| `TextPanel.jsx`, `UrlLink.jsx` | the components |
| `label-comp.js` | their definitions (`compDefine`), as `live-config-full.js` takes them |
| `label.css` | their look |

What must hold, rule by rule: [Text panels](../../../doc/behavior/text-panel.md), [URLs](../../../doc/behavior/url-link.md), [Line breaks](../../../doc/behavior/line-break.md).
