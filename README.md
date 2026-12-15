# Yamd

A React-based package renderer and live editor of markdown-like documents based that intentionally omits the process of parsing from raw text to markdown, and represents documents using JSON objects.

### Design focus:

- Support for infinitely nested lists (inspired by the design ideas of [RemNote](https://www.remnote.com/))

- Allowing custom React.js components that manage their own data and render logic.

## Versions and folders

Each version lives in its own folder, with its code in `src/` and its documents in `doc/`:

- `jotai/`: the version using jotai for global state management. Being gradually deprecated. The package entry (`main` in `package.json`) points to `jotai/src/index.js`.
- `mobx/`: the version using mobx. Under active development; start from `mobx/doc/doc-mobx.md`.
- `code-mirror/`: a version based on CodeMirror. Planned.
- `common/`: what the jotai and mobx versions share. Currently tests of plain browser behavior (contenteditable, selection) both are built on.
- `tester/`: the test page that shows the tests of every version in one tree. Each version exports its test items; `tester/main.jsx` gathers them.

`package.json`, `vite.config.js`, `tsconfig.json` and `index.html` stay at the root and serve every version.

## Test page

```bash
pnpm install
pnpm dev
```

The page opens at http://localhost:5179/home/ and shows the tests of every version. To show one version only, name it when starting:

```bash
YAMD_VERSION=mobx pnpm dev
```
