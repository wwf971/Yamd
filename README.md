# Yamd

A React-based package renderer and live editor of markdown-like documents based that intentionally omits the process of parsing from raw text to markdown, and represents documents using JSON objects.

### Design focus:

- Support for infinitely nested lists (inspired by the design ideas of [RemNote](https://www.remnote.com/))

- Allowing custom React.js components that manage their own data and render logic.

## Versions and folders

Each version lives in its own folder, with its code in `src/` and its documents in `doc/`:

- `code-mirror/`: a live editor of Markdown and MDX **text** on CodeMirror 6: the text is the only thing a document keeps, and it is drawn while it is edited. What is parsed as what, how each parsed thing is drawn, the document modes and the components are a config of the host. Under active development; start from `code-mirror/doc/README.md`. Its components can be gathered into packages (`code-mirror/mdx-comp-packages/`) that a page links in or loads once they are published: `code-mirror/doc/comp-package.md`. It is an editor of text and nothing else: a concept of an application never goes into it ([What belongs in the editor, and what does not](code-mirror/doc/boundary.md)).
- `mobx/`: the version using mobx, documents as JSON objects. Start from `mobx/doc/doc-mobx.md`.
- `jotai/`: the version using jotai for global state management. Being gradually deprecated. The package entry (`main` in `package.json`) points to `jotai/src/index.js`.
- `common/`: what the jotai and mobx versions share. Currently tests of plain browser behavior (contenteditable, selection) both are built on.
- `tester/`: the test page, as components of the doc page below. `TesterShell.jsx` shows the tests of one version in a tree (each version exports its test items, loaded only when shown); `TesterPortal.jsx` makes it a portal of the doc page. A test draws its own UI (panels, buttons, fields, logs) with the shared classes of `tester/test-kit.css`, so every test looks alike; its own stylesheet keeps only what is its own.
- `.doc-page/`: what makes this folder a doc page of react-doc: its entry, which files are its documents, its side panel, the type of the test page and the object providing its portals.

## Test page

The folder is a **doc page of react-doc**, and its test page is that doc page shown through its **portals**, one per version: **CodeMirror**, **MobX**, **Jotai**. There is one test page; the versions are switched at its top left, where the documents of every version (`*/doc/`) are one more choice.

```bash
launch-dev yamd                # the page; its address opens the CodeMirror tests
launch-dev yamd mobx           # the same page, opened on the MobX tests (also: jotai, code-mirror)
```

`launch-dev yamd <version>` opens the same page on that version. When the page is already served it is only opened there, never served twice. Without launch-dev: `react-doc dev <this folder> --port 45471`.

- The address says what is shown: `?portal=mobx` a version, `&at=mobx-text-style` a test of it. So a test is a link, a reload opens it again, and Back goes to the test before.
- With no portal named, the page opens the CodeMirror tests (`PortalDefault` in `.doc-page/entry.yaml`).
- A new version is a portal in `.doc-page/type.yaml` and a part in `tester/TesterShell.jsx`.

The pure parts of the CodeMirror version have node tests:

```bash
pnpm test
```
