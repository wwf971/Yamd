# Dragging things

A thing of a document is pressed, moved and let go somewhere else: in the text, or in a component that holds things (a folder, a key-value table). It is one mechanism for all of them (`src/drag/`): a component that takes things says only what that does to its data, and never sees the pointer, the mark or the text.

```text
pressed and moved                     a piece                        let go over
a thing in a line (a label,    ─┐                              ┌─►  a component that holds things
  a picture, a folder)          │     { text, name,            │      its zone says where, its hold
a thing a component holds      ─┼──►    childList?, why? }  ───┤      what becomes of its data
  (a row of a folder)           │                              └─►  the text: the caret's place under
a list item, a block, by its   ─┘                                     the pointer (a thing in a line)
  grip (list.md)                                                      a place between rows (a grip)

                          one change of the text, one step of undo
```

## What is carried

**A piece** (`piece.js`) is a thing as whoever takes it needs it, with no word of where it came from:

| | |
| --- | --- |
| `text` | it as it is written in a line: one line of Markdown |
| `name` | its words, shown beside the pointer; under them, why it does not go there, or what it becomes there (*out of the list*) |
| `icon` | the icon it was given where it was (a thing of a folder), for what shows its things with icons |
| `childList` | the pieces it holds: the items under a list item |
| `why` | it cannot be written in a line (*A table takes lines of its own*); `text` is then empty |

A component may put more on the pieces it gives (the key-value table: `row`), for another of its own kind to find.

## A component that holds things

```js
compDefine(Folder, {
  hold: {                                       // pure: no page, no editor (node tests)
    take(data, key)         // -> { piece, change }            a thing of it taken out
    put(data, place, piece) // -> { change } | { why }         a thing put into it
    move(data, key, place)  // -> { change } | { why }         a thing of it put elsewhere in it
    placeAfter(place)       // -> place   optional: where the next of several things given at once goes
                            //            (files dropped together keep their order); absent: the same place
  },
})
```

| | |
| --- | --- |
| `data` | `{ children, props, raw }`, as its source says them now |
| `key` | which of its things: the component's own word (a path, a number) |
| `place` | where in it: its own too, as its zone answered it |
| `change` | what becomes of its data: `{ children }`, `{ props }` or `{ raw }` |
| `why` | it does not go there: the words said beside the pointer |

In its drawing it does two things, with `config.hold` (null where the document is only read):

```jsx
// a thing of it: data-hold-item on its element, and the press handed over
<span data-hold-item="" onPointerDown={(event) => config.hold?.itemPress(event, path)}>

// the element that takes things, and where in it a point is
useHoldZone(config, rootRef, ({ x, y, piece, key }) => ({ place, mark }))
```

- **A press stays a press.** Only once the pointer has moved 5 px is it a drag; then no click follows it, so what the press would have done (a label opened, a folder folded) is not done. What opens by a press therefore answers the click, not the press itself (`CompactLabel`).
- <a id="a-zone"></a>**The zone** answers `{ place, mark }`, `{ why }`, or null. `key` is the thing dragged, when it is one of its own. It is asked every frame, so a folder may open under a pointer that stays. The innermost zone under the pointer is asked.
- **The mark** is drawn by the editor, the same for every component: `line` (between two things), `box` (into one), `caret` (in a line of text).
- **`put` and `move` are asked before the drop**, so what is refused is said while the pointer is there, and nothing is dropped where it does not go.
- What in a component takes a press as its own (a cell that is typed) carries `data-press-own`; the whole component is then dragged by its name in its bar.

## The text

`text-place.js`, pure:

- **Out of a line**: the thing, and the space it would leave double. Alone on its line, the line goes with it; alone in a list item, the item does, and the list is counted again.
- **A block shown as a label or an icon** (a code block, an MDX block) goes with its lines: into a line, they stand right against the text before it and after it there; what stood beside it is one line ([A block in the line](kind.md#a-block-in-the-line)).
- **Into a line**: where the caret under the pointer is, apart from the words beside it by a space (none beside Chinese, Japanese or a bracket). Never into what is content: code, a tag, the address of a link. Beside a block, on a line of its own; under the last line, on a new one.

## Limits

- A thing stays in its document: the move is one change of one text. A piece is not carried to another editor of the page.
- With a finger only grips drag: a finger on a label scrolls the page.
- A formula takes every press as its own, so it is not dragged by itself; the line or the item it stands in is, by its grip.

What must hold, rule by rule: [Dragging](behavior/drag.md).
