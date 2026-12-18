// What the scripts of this folder share: the packages of mdx-comp-packages/
// read, and the modules a published package takes from the host bridge
// written out. Design: code-mirror/doc/comp-package.md#building
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { COMP_API_NAME_LIST, COMP_HOST_MODULE_LIST } from '../../src/comp-package/comp-api-name.js';

const require = createRequire(import.meta.url);

export const DIR_SCRIPT = path.dirname(fileURLToPath(import.meta.url));
export const DIR_PACKAGES = path.resolve(DIR_SCRIPT, '..');
export const DIR_DIST = path.join(DIR_PACKAGES, 'dist');
// the one module of the editor a package imports
export const PATH_COMP_API = path.resolve(DIR_PACKAGES, '../src/comp-package/comp-api.js');
export const DECLARATION_FILE_NAME = 'comp-package.yaml';

const NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/;

// the declaration of a package (comp-package.yaml), checked:
//   name, version, label, says, entry (a module of the package, ./index.js when absent)
export function packageDeclarationRead(dirPackage) {
  const pathDeclaration = path.join(dirPackage, DECLARATION_FILE_NAME);
  if (!fs.existsSync(pathDeclaration)) throw new Error(`${dirPackage} is no package of components: it has no ${DECLARATION_FILE_NAME}`);
  const data = require('js-yaml').load(fs.readFileSync(pathDeclaration, 'utf-8')) || {};
  const keyUnknown = Object.keys(data).filter((key) => !['name', 'version', 'label', 'says', 'entry'].includes(key));
  if (keyUnknown.length > 0) throw new Error(`${pathDeclaration}: unknown ${keyUnknown.length > 1 ? 'keys' : 'key'} ${keyUnknown.join(', ')}`);
  if (!NAME_PATTERN.test(String(data.name || ''))) throw new Error(`${pathDeclaration}: name is lower-case letters, digits and "-" ("${data.name}")`);
  if (data.name !== path.basename(dirPackage)) throw new Error(`${pathDeclaration}: the package ${data.name} lies in the folder ${path.basename(dirPackage)}; a package lies in the folder of its name`);
  if (!VERSION_PATTERN.test(String(data.version || ''))) throw new Error(`${pathDeclaration}: version is three numbers ("${data.version}"; 1.0.0)`);
  const entry = path.resolve(dirPackage, String(data.entry || './index.js'));
  if (!fs.existsSync(entry)) throw new Error(`${pathDeclaration}: its entry ${entry} is not there`);
  return { name: data.name, version: String(data.version), label: String(data.label || data.name), says: String(data.says || ''), entry, dir: dirPackage };
}

// the names of the packages of this folder
export function packageNameListGet() {
  return fs.readdirSync(DIR_PACKAGES, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(DIR_PACKAGES, entry.name, DECLARATION_FILE_NAME)))
    .map((entry) => entry.name)
    .sort();
}

const nameListOf = (moduleValue) => Object.keys(moduleValue).filter((name) => /^[A-Za-z_$][\w$]*$/.test(name) && name !== 'default' && !name.startsWith('__'));

// The text of a module of a published package that stands for one the page
// offers: it reads the host bridge and exports its names again.
//   moduleName   'react' | 'react/jsx-runtime' | 'react-dom' | 'comp-api'
export function hostShimTextGet(moduleName) {
  const head = [
    "const host = globalThis[Symbol.for('live-editor.comp-host')];",
    "if (!host) throw new Error('This package of components takes React and the editor from the page that loads it: the page calls compHostInstall() first.');",
  ];
  const namedLine = (source, nameList) => nameList.map((name) => `export const ${name} = ${source}.${name};`);
  if (moduleName === 'react') return [...head, 'const React = host.React;', 'export default React;', ...namedLine('React', nameListOf(require('react')))].join('\n');
  if (moduleName === 'react-dom') return [...head, 'const ReactDOM = host.ReactDOM;', 'export default ReactDOM;', ...namedLine('ReactDOM', nameListOf(require('react-dom')))].join('\n');
  if (moduleName === 'react/jsx-runtime') return [...head, ...namedLine('host.jsxRuntime', ['jsx', 'jsxs', 'Fragment'])].join('\n');
  if (moduleName === 'comp-api') return [...head, ...namedLine('host.api', COMP_API_NAME_LIST)].join('\n');
  throw new Error(`no module of the host bridge is called ${moduleName}`);
}

// an esbuild plugin: the modules of the host bridge are not bundled
export function hostShimPlugin() {
  const NAMESPACE = 'comp-host';
  return {
    name: 'comp-host-shim',
    setup(build) {
      const filter = new RegExp(`^(?:${COMP_HOST_MODULE_LIST.map((name) => name.replace('/', '\\/')).join('|')})$`);
      build.onResolve({ filter }, (args) => ({ path: args.path, namespace: NAMESPACE }));
      // the editor's api for components, by whatever relative path a file names it
      build.onResolve({ filter: /comp-api\.js$/ }, (args) => (
        path.resolve(args.resolveDir, args.path) === PATH_COMP_API ? { path: 'comp-api', namespace: NAMESPACE } : undefined
      ));
      build.onLoad({ filter: /.*/, namespace: NAMESPACE }, (args) => ({ contents: hostShimTextGet(args.path), loader: 'js' }));
    },
  };
}
