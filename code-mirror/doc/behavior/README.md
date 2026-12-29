# Expected behavior

What the author does in the live editor and what they see, written down as rules, so that a change of the code that breaks one is caught by a check, not found again by the author. The design documents ([Kinds](../kind.md), [Lists](../list.md), [MDX and components](../mdx.md), …) say how the editor does it; these say what must hold, in the author's words.

## A rule

One file per thing the author works with (dividers, tables, code blocks, lists, …). A rule is one row:

| id | when | the author | then |
| --- | --- | --- | --- |
| divider-4 | the caret at the end of the text right above a divider | presses Enter | one new empty line shows under the text, the divider under it |

- **The id** is `<thing>-<number>`, never renumbered and never given to another rule. A rule changed keeps its id; a rule given up is marked so, its id left unused.
- **It says what is seen**, never how the code does it: what the text becomes, where the caret stands, what is drawn, what moves.
- **A shorter table** (id, what holds, checked by) where a rule reads better as one sentence: the same otherwise.
- **Where it came from**: each file keeps, under its rules, what the author asked when the rule was made. A rule that looks odd is a choice, not an accident to tidy away.

## Held by checks

Every rule names the checks that hold it, and every check names its rule:

| check | where | what it holds | run |
| --- | --- | --- | --- |
| node tests | `code-mirror/test/behavior/<thing>.test.js`, a test per rule, its name starting with the id | what the text becomes, where the caret goes | `pnpm test` |
| browser checks | `code-mirror/test/ui/<thing>.ui.mjs`, a check per rule, by its id | what is drawn where, what moves, on the test page | `pnpm check:ui` |
| checks as it runs | the editor itself (`[live-editor] …` in the console) | what holds everywhere: [nothing moves when an edit opens](../README.md#nothing-moves-when-an-edit-opens) | always; the browser checks fail on such a message |

`pnpm check:ui` runs the browser checks on the test page as it is served (`launch-dev yamd`; another address by `YAMD_UI_URL`), each check on the page opened anew; `pnpm check:ui divider` runs the checks of one file, `pnpm check:ui divider-4` one rule. It needs Playwright with its Chromium. **That Chromium can be years older than the browser people use** (131 of 2024, while Chrome was at 159 at the end of 2026): `YAMD_UI_CHANNEL=chrome pnpm check:ui` (or `msedge`) runs the same checks in the browser installed on the desk, headless too, and says its version first. Run them there as well when a change touches where the caret goes or what a press does.

## Changing the editor

- Read the rules of what a change touches first, and run `pnpm test` and `pnpm check:ui` before the change is done.
- A rule changes only with the author's agreement: the rule, where it came from and its checks change together.
- A new behavior comes with its rule and its checks.
- **A behavior that is about a host's concept is not the editor's**: it goes into the host, with its rules and its checks, and the editor gets at most a general place for it ([What belongs in the editor, and what does not](../boundary.md)). A host's checks run with this runner on a bench of its own: `YAMD_UI_DIR` (its folder of `*.ui.mjs`) and `YAMD_UI_URL` (its page, which shows the bench of `src/test-kit.js`).

## The rules

- [Dividers](divider.md)
- [Tables](table.md)
- [Code blocks](code-block.md)
- [A block in the line](in-line.md)
- [Lists](list.md)
- [The right-click menu](context-menu.md)
- [Empty lines](blank-line.md)
- [Quotes](quote.md)
- [Styles](style.md)
- [Line breaks in a line](line-break.md)
- [Words composed by an input method](compose.md)
- [Text panels](text-panel.md)
- [URLs](url-link.md)
- [Values to copy](copy-value.md)
- [Folders](folder.md)
- [Key-value tables](key-value.md)
- [Grids](grid.md)
- [MDX blocks](mdx-doc.md)
- [Single lines](single-line.md)
- [A document that is one thing](one-unit.md)
- [What a feature of a host offers](feature.md)
- [Dragging](drag.md)
- [Files](file-take.md)
- [Fonts of Chinese, Japanese and Korean](text-lang.md)
- [Display](display.md)
- [Properties of a component](properties.md)
- [Pictures](picture.md)
