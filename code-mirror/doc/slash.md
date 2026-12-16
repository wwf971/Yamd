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

- **Where a `/` opens it**: where no word goes on after it, at the end of its line or before a space, as the page shows it: the closing marks of styled text are not shown, so a `/` typed at the end of bold text opens it (what it puts there stands inside the bold text, without the space a piece in a line is otherwise followed by: a space before the closing marks would close nothing). A `/` typed into a word (`and/or`) opens nothing, and neither does one in code, in a url, in a tag or in a formula, where a `/` is content.
- **What ends it, the text kept as typed**: Escape (only the menu closes), two spaces in a row, a space after an unknown name, the caret leaving the slash text, the `/` deleted. A query that matches no action shows no menu: the author is writing text that starts with `/`.
- **The keys** of the menu come before every other key of the editor, and only while the menu lists something: ↑ ↓ move, Enter chooses, Tab chooses (and on an action that both runs and takes a parameter, enters its parameter), Escape closes. A press on an item chooses it without taking the focus from the text.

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
    itemListGet(param, context) -> [{ id, label, detail }],
    itemChoose(item, param, context) -> effect,
  },
});

context = { format, mode, place, config, isOneLine }
                                          // the document; place: undefined, or 'inListItem';
                                          // config: the config of the editor (its languages, its
                                          // components); isOneLine: a field of one line
```

An action decides only what it means; it never sees the editor. It answers with an **effect**, and the effects are the whole vocabulary of what an action does to the text:

| effect | does |
| --- | --- |
| `slashEffect.replace(text, { caretOffset })` | the slash text is replaced by text |
| `slashEffect.block(source, { caretOffset, isEditOpened })` | a block at the caret, on lines of its own, as the place asks; `isEditOpened`: the component it is drawn as opens its default edit (a new table, its first cell) |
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
- **Elsewhere** the block gets a blank line before and after it; the text after the caret goes on below.
- **The caret goes to the line after the block**, so the block is drawn at once and typing goes on under it. An action may ask for the caret inside the source instead (`caretOffset`).

## The actions the editor brings

| action | names | does | defined in |
| --- | --- | --- | --- |
| a code block | `/code`, `/fence`, `/pre` | a fenced block at the caret, the caret on its first line; its language an optional parameter (Tab), chosen from the languages of the config or written as typed | [the code block](../src/builtin/code/code.md#adding-one) |
| a table | `/table`, `/grid` | a table of two columns and two rows at the caret, its first cell open to be typed; its size an optional parameter (Tab): `3x4`, three columns and four rows | [the table](../src/builtin/table/table.md#adding-one) |
| a formula | `/math`, `/latex`, `/tex`, `/formula` | a formula at the caret with its field open; where it stands an optional parameter: in the line (the default) or on a row | [the formula](../src/builtin/math/math.md#adding-one) |

`/code` and `/table` are in every config (`slashActionListDefault`, left out by `isSlashActionDefaultIncluded: false`); `/math` comes with the formula components (`live-config-full.js`, `isBuiltinCompIncluded`), and is not offered where the config has none.

## Components in the menu

A component is in the menu when it names itself for it: `slashName` (and `slashAliasList`) of its definition ([Components](mdx.md#components)). Typing the name puts what its `sourceDefaultCreate({ compName, docFormat })` answers:

| the factory answers | written |
| --- | --- |
| `{ text }` | as it is: an element of JSX |
| `{ lang, raw, props }` | the marker form: the comment naming the component, then the fenced block |
| `undefined` | nothing: the component is not offered in this document |

A component of layout `inline` is put in the line, followed by a space; a `block` one on lines of its own. A component that edits itself and has a form is put at the caret with its edit open (`slashEffect.compEdit`) and needs no default source.

So a component of JSX alone answers a source for `.mdx` documents only and is listed only there; one with a marker form is listed in every format. The actions of the components and the actions of the config (`slashActionList`) are one list; of two of one name, the config's wins.

## Limits

The grammar is the one a documentation page built on this would share, kept to what an editor of text needs: actions, parameters, effects. Scopes (`/outer/inner`), direct triggers (a text opening the param mode of one action) and atoms are not part of this version.
