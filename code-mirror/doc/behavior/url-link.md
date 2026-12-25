# URLs

A URL is a title and an address, written as an element of MDX in a line: `<UrlLink title="React docs" url="https://react.dev" />`. It is shown as a label in the line (its title) or expanded (a title line with Open, its address under it). The editor calls it **URL** wherever it names it (its bar, the slash menu); its tag is `UrlLink`. How the editor does it: [Text panels and links](../../src/builtin/label/label.md#a-link). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise. (A link of Markdown's own, `[text](address)`, is in [Styles](style.md).)

## Drawn

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| url-link-1 | a link in a line of text | | its title in a small frame, in the line among the words around it; its tag never shown. With no title, the name of its site (`react.dev`, no `www.`); with no address, *No address yet* | node, browser |
| url-link-2 | a link with `view="expanded"` | | a frame in the line: its title and Open on a line of their own, its address under it | browser |

## Following it

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| url-link-3 | a label | presses it | a panel under it: its title with Open and its address with Copy, a line each, both starting at one edge, each in a field that is typed there; the address is not followed, and the focus stays in the text until a field is pressed (an address still missing: the caret is in its field) | browser |
| url-link-4 | a label | presses it with Ctrl or Cmd | it is followed at once: a new tab, or what the host does | browser |
| url-link-5 | its panel open, or the link expanded | presses Open | it is followed | browser |
| url-link-6 | an expanded link | presses its address with Ctrl or Cmd; then without | followed with Ctrl or Cmd; without, not followed (the author is writing): it is typed (url-link-11); where the document is only read, followed by a plain press | browser |
| url-link-7 | a link whose address is not of the web or of mail (`javascript:…`), or none | presses Open, or its label with Ctrl or Cmd | nothing followed; Open is greyed and says why | node, browser |
| url-link-12 | a label with an address; its panel; an expanded one | presses Copy | the address is on the clipboard (in the panel: the one typed there); nothing opens or closes, nothing is followed. A label with no address has no Copy; elsewhere it is greyed | browser |

## Setting it, adding one

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| url-link-8 | Properties of a link open | types an address, Enter | the caret of an empty field stands at its left; the tag written anew with the address; the label follows | browser |
| url-link-9 | an MDX document | types `/url` (or `/link`) and Enter | a URL with no title and no address at the caret, in the line, saying *No address yet*, its panel open and the caret in its address; Enter there writes it, the caret after it. A Markdown document does not offer it | node, browser |
| url-link-10 | its panel open | types its title or its address | written once, by Enter (the panel closes) or by leaving it (a press elsewhere), one step of undo; Escape keeps what it was. Open goes where the field says | browser |
| url-link-11 | an expanded one | presses its title or its address | it is typed where it stands, in a field as large as the text; nothing moves | browser |

## Where they came from

- url-link-1, url-link-2: "i also want a url link component. similarly, it has a title, and supports label display mode, and expanded display mode", and "it should be a mdx component that do not require line blocks to write out, so we can put it inline with other text around".
- url-link-3, url-link-10, url-link-11: "i want to also be able to directly edit in-place here", of the panel that said *No address yet: set one in its properties*. Written once, not at every letter: half an address is of no use to anyone.
- url-link-12, and the two lines of url-link-3: "i want that url component can also have one line copy, and i want the dropdown part of url component in label format to be more compact … and i want the line at top and bottom to align well, starting at same horizontal position".
- url-link-8: "the caret should be at left most" (the address field of its properties).
- url-link-9: "for the link component, let us display as url, instead of link (but typing link or url still will be able to trigger this autocomplete item)".
- url-link-5: not asked for: a choice made with url-link-1, as a text panel opens ("the content will be shown as popup when opening it").
- url-link-4, url-link-6: not asked for: a choice made with url-link-3, as a link of the text is followed ([Styles](../style.md#links)): by a click where the document is read, by Ctrl or Cmd + click where it is edited.
- url-link-7: not asked for: an address that runs a script is never followed; a greyed button says why.
- that it has properties and a slash name at all: not asked for: how every component is set and offered.
