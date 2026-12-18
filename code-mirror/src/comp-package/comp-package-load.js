// Packages of components brought into an editor: a published one loaded from
// its files, or one linked into the page, and both merged into the options
// of liveConfigBuild. Design: code-mirror/doc/comp-package.md#loading
//
//   compHostInstall();                                         once (comp-host.js)
//   const loaded = await compPackageLoad({ manifest, fileGet });
//       fileGet(name) -> Promise<text | ArrayBuffer | Uint8Array>     a file of the package, by its name in the manifest
//       -> { name, version, compByName, slashActionList, styleText }
//   const linked = compPackageLinkedGet(packageModule);         a package imported as source
//   compPackageStyleApply(loaded);                              its stylesheet put into the page
//   const liveConfig = liveConfigBuild(compPackageListMerge([loaded, linked], { compByName: own }));
//
// Every file of a published package is compared with the sha256 its manifest
// says before anything of it runs: a page runs the file that was published,
// or nothing.

import { COMP_HOST_KEY } from './comp-api-name.js';
import { compManifestProblemList, COMP_FILE_ROLE_MODULE, COMP_FILE_ROLE_STYLE } from './comp-manifest.js';

const bytesOf = (value) => {
  if (typeof value === 'string') return new TextEncoder().encode(value);
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  throw new Error('a file of a package is a text or its bytes');
};

// the sha256 of a text (as UTF-8) or of bytes, in hex
export async function sha256HexGet(value) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytesOf(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// a module made of a text: imported from a blob in a page, from a data
// address elsewhere (node, for tests)
async function moduleImportDefault(text) {
  if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
    try {
      return await import(/* @vite-ignore */ url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(text, 'utf-8').toString('base64')}`);
}

// what a module of a package answers, brought into one form
function packageRead(name, version, exported) {
  const value = exported?.default ?? exported?.compPackage ?? exported;
  const compByName = value && typeof value === 'object' ? value.compByName : undefined;
  if (!compByName || typeof compByName !== 'object') throw new Error(`the package ${name} answers no components (its module exports { compByName })`);
  for (const [compName, comp] of Object.entries(compByName)) {
    if (!comp || !comp.CompRender) throw new Error(`the component ${compName} of the package ${name} is no definition (compDefine)`);
  }
  return {
    name: String(name || value.name || ''),
    version: String(version || value.version || ''),
    compByName: { ...compByName },
    slashActionList: Array.isArray(value.slashActionList) ? [...value.slashActionList] : [],
  };
}

// a published package loaded:
//   manifest       its manifest (comp-manifest.js)
//   fileGet(name)  a file of it: its text, or its bytes
//   moduleImport   optional: (text) -> Promise<module>, for a host that imports another way
// answers { name, version, manifest, compByName, slashActionList, styleText }, or throws saying why not
export async function compPackageLoad({ manifest, fileGet, moduleImport = moduleImportDefault }) {
  const host = globalThis[COMP_HOST_KEY];
  if (!host) throw new Error('the page offers no host bridge yet: call compHostInstall() before loading a package');
  const problemList = compManifestProblemList(manifest, { hostApiVersion: host.apiVersion });
  if (problemList.length > 0) throw new Error(`the package ${manifest?.name || ''} cannot be loaded: ${problemList.join('; ')}`);
  if (typeof fileGet !== 'function') throw new Error('compPackageLoad: fileGet(name) is not given');
  const textByName = {};
  await Promise.all(manifest.fileList.map(async (file) => {
    const content = await fileGet(file.name);
    const bytes = bytesOf(content);
    const hash = await sha256HexGet(bytes);
    if (hash !== file.hash) throw new Error(`the file ${file.name} of the package ${manifest.name} ${manifest.version} is not the one that was published (its sha256 differs)`);
    textByName[file.name] = typeof content === 'string' ? content : new TextDecoder().decode(bytes);
  }));
  const moduleFile = manifest.fileList.find((file) => file.role === COMP_FILE_ROLE_MODULE);
  const exported = await moduleImport(textByName[moduleFile.name]);
  const loaded = packageRead(manifest.name, manifest.version, exported);
  // a component the manifest does not list is not taken: a page shows what a registry showed
  const listedSet = new Set(manifest.compList.map((comp) => comp.name));
  for (const compName of Object.keys(loaded.compByName)) if (!listedSet.has(compName)) delete loaded.compByName[compName];
  const styleText = manifest.fileList.filter((file) => file.role === COMP_FILE_ROLE_STYLE).map((file) => textByName[file.name]).join('\n');
  return { ...loaded, manifest, styleText };
}

// a package linked into the page: its module imported as source (its
// stylesheet is imported by its own code)
//   import calloutPackage from '…/mdx-comp-packages/callout/index.js';
export function compPackageLinkedGet(packageModule) {
  return { ...packageRead('', '', packageModule), manifest: null, styleText: '' };
}

// the stylesheet of a loaded package put into the page, once a package: a
// package loaded again replaces its own
export function compPackageStyleApply(loaded, doc = globalThis.document) {
  if (!doc || !loaded?.styleText) return null;
  const marker = `comp-package:${loaded.name}`;
  let el = [...doc.head.querySelectorAll('style[data-live-editor]')].find((one) => one.getAttribute('data-live-editor') === marker);
  if (!el) {
    el = doc.createElement('style');
    el.setAttribute('data-live-editor', marker);
    doc.head.appendChild(el);
  }
  if (el.textContent !== loaded.styleText) el.textContent = loaded.styleText;
  return el;
}

// the options of liveConfigBuild with the components of packages in them.
// of two components of one name: one of the host's own options wins, then
// the package later in the list
export function compPackageListMerge(packageList, options = {}) {
  const compByName = {};
  const slashActionList = [];
  for (const loaded of packageList || []) {
    if (!loaded) continue;
    Object.assign(compByName, loaded.compByName);
    slashActionList.push(...(loaded.slashActionList || []));
  }
  return {
    ...options,
    compByName: { ...compByName, ...(options.compByName || {}) },
    slashActionList: [...slashActionList, ...(options.slashActionList || [])],
  };
}
