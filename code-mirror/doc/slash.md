# Slash: creating things by typing

While a document is edited, typing `/` asks the editor for help instead of typing everything by hand. A menu opens under the `/` and lists **slash actions**; typing narrows it. Choosing a component puts its source at the caret, written as the place asks.

```text
see /            the menu lists every action            /callout  Callout  a framed note …
see /ca          narrowed to the actions matching "ca"
  Enter          the slash text is gone, the block of the component is there:

see

<Callout type="info" title="Note">
Write the note here.
</Callout>
```

## The grammar

The slash text is ordinary text of the document the whole time, on one line, from the `/` to the caret. **The mode follows from the text** (`slash/slash-grammar.js`): the state keeps only where the `/` was typed, and after every change of the text or the selection the slash text is read again. Typing, deleting, pasting and undoing therefore all lead to the right state.

```text
/            action mode, query ''         every action is listed
/ca          action mode, query 'ca'
/callout␣    param mode of 'callout'       (a space after a known name, for an action with a parameter)
/cal␣x       ended: no action is named 'cal'
/link␣a␣b    still param mode: one space is part of a parameter
/link␣a␣␣    ended: two spaces in a row
```

**A direct trigger** is a text of the host that opens the items of one action at once, with no `/` and no name. The trigger text then stands where `/name␣` stands:

```text
[[           param mode of the trigger's action, the parameter empty
[[max        the parameter is "max"
[[max]       ended: a character of the trigger's endList, two spaces in a row, a line break
```

A host names its triggers in the config, each with the action it opens (by its name) and the characters that end it:

```js
liveConfigBuild({
  slashActionList: [linkAction],                                           // an action named "link", with a parameter
  slashTriggerList: [{ text: '[[', action: 'link', endList: [']'] }],
});
```

- The longest trigger wins: with `[[` and `[[#`, typing `[[#` is the second.
- A trigger whose action is not offered at that place (an action that does not stand in a line, in a field of one line) opens nothing.
- `[[` at the start of a line, or of the text of a list item, opens the trigger. It makes no task box: the rule of tasks reads one bracket alone (`[]`, `[ ]`, `[x]`), and `[[` followed by `]` is not one.
- Choosing an item replaces everything from the first character of the trigger (`slashEffect.replace('[[Maxwell]] ')`).

- **Where a `/` opens it**: where no word goes on after it, at the end of its line or before a space, as the page shows it: the closing marks of styled text are not shown, so a `/` typed at the end of bold text opens it (what it puts there stands inside the bold text, without the space a piece in a line is otherwise followed by: a space before the closing marks would close nothing). A `/` typed into a word (`and/or`) opens nothing, and neither does one in code, in a url, in a tag or in a formula, where a `/` is content.
- **Where a trigger opens it**: wherever its text is typed, except where the text is content: in code, in a url, in a tag, in a formula, in frontmatter.
- **What ends it, the text kept as typed**: Escape (only the menu closes), two spaces in a row, a space after an unknown name, a character of a trigger's `endList`, the caret leaving the slash text, the `/` (or a character of the trigger) deleted. A query that matches no action shows no menu: the author is writing text that starts with `/`.
- **The keys** of the menu come before every other key of the editor, and only while the menu lists something or waits for its list: ↑ ↓ move, Enter chooses, Tab chooses (and on an action that both runs and takes a parameter, enters its parameter), Escape closes. A press on an item chooses it without taking the focus from the text.

## A list that arrives later

The items of a parameter may have to be asked of somewhere else: a search on a server, an index kept at home. `itemListGet` then answers a **Promise** of the list instead of the list:

```js
param: {
  itemListGet: (param, context) => fetch(`/search?q=${encodeURIComponent(param)}`, { signal: context.signal })
    .then((answer) => answer.json())
    .then((noteList) => noteList.map((note) => ({ id: note.id, label: note.title, detail: note.path }))),
  itemChoose: (item) => slashEffect.replace(`[[${item.label}]] `),
}
```

| while | the menu |
| --- | --- |
| the list is waited for | says **Searching…**, and keeps the list it had, dimmed |
| it arrives, and the parameter is still the one it was asked for | shows it, its first item marked |
| it arrives after the parameter changed | drops it: the list of what is typed now is the one waited for |
| it fails | says that the list could not be read |

- **It is asked once for a parameter**, however often the editor reads the menu. How soon after a key it asks (a short wait, so that not every letter is a request) is the action's own business.
- **`context.signal`** is an `AbortSignal`, aborted as soon as the answer is no longer waited for (the parameter changed, the menu closed). An action hands it to `fetch`, or listens to it.
- **Enter pressed while the list is waited for** is kept, and chooses the first item of the list when it arrives: what was typed is what is searched, so nobody has to wait before pressing Enter.
- A list answered at once (an array) works as before, with no waiting.

The test **Triggers and searches** of the test page shows both: `[[` opens the notes of a made-up vault that answers a third of a second later.

## An action

```js
slashActionDefine({
  name: 'link', aliasList: ['ln'],        // typed after "/": one word each
  label: 'Link', description: '…',
  isOffered: (context) => true,           // optional: listed here at all?
  isInLine: false,                        // what it puts stands in a line: offered in a field
                                          // of one line too (mdx.md#a-field-of-one-line)
  run(context) -> effect,                 // chosen with no parameter
  param: {                                // or with a parameter typed after its name
    placeholder, emptyText,
    itemListGet(param, context) -> [{ id, label, detail }],   // or a Promise of it (below)
    itemChoose(item, param, context) -> effect,
  },
});

context = { format, mode, place, config, isOneLine, signal }
                                          // the document; place: undefined, or 'inListItem';
                                          // config: the config of the editor (its languages, its
                                          // components); isOneLine: a field of one line; signal
                                          // (itemListGet only): aborted when its answer is no
                                          // longer waited for
```

An action decides only what it means; it never sees the editor. It answers with an **effect**, and the effects are the whole vocabulary of what an action does to the text:

| effect | does |
| --- | --- |
| `slashEffect.replace(text, { caretOffset, compEdited })` | the slash text is replaced by text; `compEdited`: the name of the component the text starts with, whose default edit opens at once (an address to type) |
| `slashEffect.block(source, { caretOffset, isEditOpened, isLineAfterTaken })` | a block at the caret, on lines of its own, as the place asks; `isEditOpened`: the component it is drawn as opens its default edit (a new table, its first cell) |
| `slashEffect.paramSet(text)` | the parameter is rewritten, the menu stays (a folder chosen: going on inside it) |
| `slashEffect.actionSet(name, param)` | the param mode of another action goes on |
| `slashEffect.compEdit(compName)` | a component that edits itself put at the caret with its edit open and no data: written only when its edit ends with data ([A component that edits itself](mdx.md#a-component-that-edits-itself)) |
| `slashEffect.cancel()` | the menu closes, the text stays |

An action that throws lists nothing and is named in the console; it never breaks the editor.

## A block at the caret

`slashEffect.block(source)` hands the source of a block to the editor, which knows what a block is where the caret is (`blockInsertGet`, `list/list-command.js`):

```text
in a list item                              elsewhere
- some text /callout                        some text /callout and more
  becomes                                     becomes
- some text                                 some text
  <Callout type="info" title="Note">
  Write the note here.                      <Callout type="info" title="Note">
  </Callout>                                Write the note here.
                                            </Callout>

                                            and more
```

- **In a list item** every line of the block is written at the item's text column, with no blank line: the block is an element of the item ([Lists](list.md)), and the text before the caret stays the text of the item.
- **On an empty line** the block takes that line: none is added over it or under it, and the rows around it stay as they were.
- **After words** a blank line comes between them and the block, and another between the block and the text after the caret.
- **In a quote** it stands under the quote, in place of the empty line it was asked for on: a quote draws no block in it. The quote goes on under it as a second one.
- **A block that Markdown reads the next line as more of** (a table: `isLineAfterTaken`) brings the empty line that ends it, which is no line on the page; not where a block starts right under it (the next item, a heading), which ends it as well.
- **The caret goes right after the block**, on its right, so the block is drawn at once; what is typed there goes to a line of its own ([Editing beside a unit](kind.md#editing-beside-a-unit)). An action may ask for the caret inside the source instead (`caretOffset`).

## The actions the editor brings

| action | names | does | defined in |
| --- | --- | --- | --- |
| a code block | `/code`, `/fence`, `/pre` | a fenced block at the caret, the caret on its first line; its language an optional parameter (Tab), chosen from the languages of the config or written as typed | [the code block](../src/builtin/code/code.md#adding-one) |
| an image | `/image`, `/picture`, `/img`, `/photo` | a place for an image in the line, the caret after it: an image pasted next goes into it | [the picture](../src/builtin/picture/picture.md#a-picture-with-no-image) |
| a grid | `/grid`, `/gallery` | a grid of three columns and two rows in the line, its first cell open; its size an optional parameter (Tab): `5x6`, five columns and six rows | [the grid](../src/builtin/grid/grid.md) |
| a table | `/table` | a table of two columns and two rows at the caret, its first cell open to be typed; its size an optional parameter (Tab): `3x4`, three columns and four rows | [the table](../src/builtin/table/table.md#adding-one) |
| a formula | `/math`, `/latex`, `/tex`, `/formula` | a formula at the caret with its field open; where it stands an optional parameter: in the line (the default) or on a row | [the formula](../src/builtin/math/math.md#adding-one) |

`/code`, `/image` and `/table` are in every config (`slashActionListDefault`, left out by `isSlashActionDefaultIncluded: false`); `/math` and `/grid` come with their components (`live-config-full.js`, `isBuiltinCompIncluded`), and are not offered where the config has none (`/grid`: in an MDX document alone).

## Components in the menu

A component is in the menu when it names itself for it: `slashName` (and `slashAliasList`) of its definition ([Components](mdx.md#components)). Typing the name puts what its `sourceDefaultCreate({ compName, docFormat })` answers:

| the factory answers | written |
| --- | --- |
| `{ text }` | as it is: an element of JSX |
| `{ lang, raw, props }` | the marker form: the comment naming the component, then the fenced block |
| `undefined` | nothing: the component is not offered in this document |

**In a line that holds words alone** (a [single line](../src/builtin/single-line/single-line.md): `core/one-line.js` `liveLineWordsExtension`) what is as large as a block though it is written in a line is not offered: an action says so of itself (`slashActionDefine({ isBlockLike: true })`: the grid, the place of an image), a component by `compDefine({ isBlockLike })`. The context says `isLineOfWords`.

A component of layout `inline` is put in the line, followed by a space (none after one that takes the row, [wideViewList](mdx.md#a-component-in-a-line-that-takes-the-row)); a `block` one on lines of its own. A component that edits itself and has a form is put at the caret with its edit open (`slashEffect.compEdit`) and needs no default source. One that says `isNewEdited` is written with its default source and opened for typing at once: a URL in its address, a key-value table in its first key, a folder in its name, an MDX block (`/mdx`) in its text.

**Components written in one line** (`/url`, `/panel`, `/key-value`, `/folder`) put no line break into the text, so they are offered in a list item, a sentence, the cell of a table alike.

So a component of JSX alone answers a source for `.mdx` documents only and is listed only there; one with a marker form is listed in every format. The actions of the components and the actions of the config (`slashActionList`) are one list; of two of one name, the config's wins.

## Limits

The grammar is the one a documentation page built on this would share, kept to what an editor of text needs: actions, parameters, effects, direct triggers. Scopes (`/outer/inner`) and atoms are not part of this version.
