# Packages of components

Each folder here is a **package**: a few components that documents may use, with their look and their document. A page links a package into its build, or loads it once it is published. The contract of a component, the format of a package, building and loading are explained in [Components and their packages](../doc/comp-package.md).

| package | components | document |
| --- | --- | --- |
| `callout` | `Callout`: a framed note that stands out of the text | [callout](callout/doc/README.md) |
| `media` | `Picture`, `Video`, `Audio`, `FileCard`: the files of a document | [media](media/doc/README.md) |

```sh
node code-mirror/mdx-comp-packages/script/package-build.mjs            # build every package into dist/
node code-mirror/mdx-comp-packages/script/package-build.mjs callout    # build one
```

`dist/{name}/` then holds what a registry keeps and a page loads: `index.js`, `index.css` and `manifest.json`. It is not kept in git.

## Writing a new package

1. Make a folder named after the package, with `comp-package.yaml` (`name`, `version`, `label`, `says`).
2. Write its components. Each imports React and `../../src/comp-package/comp-api.js`, nothing else of the editor, and ends with a definition (`compDefine`).
3. Export them from `index.js` by the names documents write: `export default { name, compByName: { Callout: calloutDefine } }`.
4. Give its classes a prefix of its own (`lvp-{name}`).
5. Write `doc/README.md`: each component, how it is written, its props, its views.
6. Build it, and open the test **Packages of components** of the test page.
