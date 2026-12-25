// The manifest of a published package of components: what a registry keeps
// of one version, and all a page reads before it loads it.
// Design: code-mirror/doc/comp-package.md#the-manifest
//
//   formatVersion    1
//   name, version    callout, 1.0.0
//   label, says      how a list shows the package
//   hostApiVersion   the version of the host bridge it was built against
//   compList         [{ name, label, says, layout, viewList, editModeList, propDefineList, slashName }]
//   fileList         [{ name, role: 'module' | 'style', size, hash }]     hash: sha256 of the file, in hex

import { COMP_HOST_API_VERSION, COMP_PACKAGE_FORMAT_VERSION } from './comp-api-name.js';

export const COMP_FILE_ROLE_MODULE = 'module';
export const COMP_FILE_ROLE_STYLE = 'style';

const NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/;
const COMP_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

// what a list of components says of each, from their definitions (compDefine):
// plain data, as a manifest keeps it
export function compListDescribe(compByName) {
  return Object.entries(compByName || {}).map(([name, comp]) => ({
    name,
    label: comp.label || name,
    says: comp.description || '',
    layout: comp.layout,
    viewList: (comp.viewList || []).map((view) => ({ name: view.name, label: view.label, description: view.description })),
    editModeList: (comp.editModeList || []).map((mode) => ({ name: mode.name, label: mode.label, description: mode.description })),
    propDefineList: (comp.propDefineList || []).map((define) => ({
      name: define.name,
      type: define.type,
      label: define.label,
      description: define.description,
      ...(define.default === undefined ? {} : { default: define.default }),
      ...Object.fromEntries(['group', 'min', 'max', 'step', 'unit', 'emptyLabel'].filter((key) => define[key] !== undefined).map((key) => [key, define[key]])),
      ...(define.wordList ? { wordList: define.wordList.map((word) => ({ ...word })) } : {}),
      ...(define.choiceList ? { choiceList: define.choiceList.map((choice) => ({ value: choice.value, label: choice.label })) } : {}),
    })),
    slashName: comp.slashName || '',
  }));
}

//   declaration   what comp-package.yaml says: { name, version, label, says }
//   compByName    the definitions the built module answers
//   fileList      [{ name, role, size, hash }]
export function compManifestBuild({ declaration, compByName, fileList }) {
  return {
    formatVersion: COMP_PACKAGE_FORMAT_VERSION,
    name: String(declaration.name || ''),
    version: String(declaration.version || ''),
    label: String(declaration.label || declaration.name || ''),
    says: String(declaration.says || ''),
    hostApiVersion: COMP_HOST_API_VERSION,
    compList: compListDescribe(compByName),
    fileList: fileList.map((file) => ({ name: file.name, role: file.role, size: file.size, hash: file.hash })),
  };
}

// what is wrong with a manifest, as sentences; none: it can be loaded here
//   hostApiVersion   of the page that would load it
export function compManifestProblemList(manifest, { hostApiVersion = COMP_HOST_API_VERSION } = {}) {
  const problemList = [];
  if (!manifest || typeof manifest !== 'object') return ['it is no manifest'];
  if (manifest.formatVersion !== COMP_PACKAGE_FORMAT_VERSION) problemList.push(`its format is version ${manifest.formatVersion}; this editor reads version ${COMP_PACKAGE_FORMAT_VERSION}`);
  if (!NAME_PATTERN.test(String(manifest.name || ''))) problemList.push(`"${manifest.name}" is no name of a package (lower-case letters, digits and "-")`);
  if (!VERSION_PATTERN.test(String(manifest.version || ''))) problemList.push(`"${manifest.version}" is no version (1.0.0)`);
  if (!Number.isInteger(manifest.hostApiVersion) || manifest.hostApiVersion < 1) problemList.push('it does not say which version of the host bridge it was built against');
  else if (manifest.hostApiVersion > hostApiVersion) problemList.push(`it was built against version ${manifest.hostApiVersion} of the host bridge; this page offers version ${hostApiVersion}`);
  const compList = Array.isArray(manifest.compList) ? manifest.compList : [];
  if (compList.length === 0) problemList.push('it lists no component');
  const compNameSet = new Set();
  for (const comp of compList) {
    if (!COMP_NAME_PATTERN.test(String(comp?.name || ''))) problemList.push(`"${comp?.name}" is no name of a component (a word starting with a capital)`);
    else if (compNameSet.has(comp.name)) problemList.push(`the component ${comp.name} is listed twice`);
    compNameSet.add(comp?.name);
  }
  const fileList = Array.isArray(manifest.fileList) ? manifest.fileList : [];
  const moduleList = fileList.filter((file) => file?.role === COMP_FILE_ROLE_MODULE);
  if (moduleList.length !== 1) problemList.push(`it has ${moduleList.length} modules; a package is one module`);
  const fileNameSet = new Set();
  for (const file of fileList) {
    const name = String(file?.name || '');
    if (!/^[\w][\w.-]*$/.test(name) || fileNameSet.has(name)) problemList.push(`"${name}" is no name of a file of its own`);
    fileNameSet.add(name);
    if (file?.role !== COMP_FILE_ROLE_MODULE && file?.role !== COMP_FILE_ROLE_STYLE) problemList.push(`the file ${name} is neither a module nor a style`);
    if (!/^[0-9a-f]{64}$/.test(String(file?.hash || ''))) problemList.push(`the file ${name} has no sha256`);
    if (!Number.isInteger(file?.size) || file.size < 0) problemList.push(`the file ${name} does not say its size`);
  }
  return problemList;
}
