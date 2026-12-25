# Values to copy

A text to copy and a password are elements of MDX in a line: `<CopyText text="npm install" />`, `<Password value="…" />`. How the editor does it: [A text to copy, a password](../../src/builtin/copy-value/copy-value.md). The rules hold where an MDX document is edited (the mode edit), unless a rule says otherwise.

| id | when | the author | then | checked by |
| --- | --- | --- | --- | --- |
| copy-value-1 | a text to copy in a line | presses Copy at its end | the text is on the clipboard, a check shows for a moment; nothing opens, nothing moves, the document is as it was | browser |
| copy-value-2 | a password in a line | | eight dots, whatever its length; the password nowhere in what is drawn, its tips included | browser |
| copy-value-3 | a password | presses Show, then Hide | it is shown, then dots again; the document is as it was; the caret beside it goes along with its edge | browser |
| copy-value-4 | a password not shown | presses Copy | the password is on the clipboard, still not shown | browser |
| copy-value-5 | either | presses its value and types | typed where it stands; Enter writes it, Escape puts back what it was, a press elsewhere writes it; a password not shown is typed as dots, its frame as wide as before | browser |
| copy-value-6 | the bar of a password | | no Properties and no Source: neither shows it | node, browser |
| copy-value-7 | an MDX document | types `/copy` or `/password` and Enter | one in the line, the caret in it; a Markdown document does not offer it | node, browser |
| copy-value-8 | the document only read | presses a value; Copy; Show | not typed; copied; shown | browser |

## Where they came from

- copy-value-1: "one component is a one-line string that can be copied by pressing a copy button".
- copy-value-2, copy-value-3, copy-value-4: "another component is a password component, which will be marked is not pressing the show button, and also support copying".
- copy-value-5 to copy-value-8: not asked for: how every component of a line is typed, set and offered.
