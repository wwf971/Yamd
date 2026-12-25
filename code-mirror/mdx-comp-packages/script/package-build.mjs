// Builds packages of components into what a registry keeps and a page loads:
//
//   node code-mirror/mdx-comp-packages/script/package-build.mjs [name…] [--out DIR] [--no-minify]
//
//   name…        the packages to build (folders of mdx-comp-packages/); none: all of them
//   --out DIR    where: {DIR}/{name}/ ; default mdx-comp-packages/dist
//   --no-minify  the module as readable code
//
// Each package becomes one folder:
//
//   dist/{name}/index.js        one ES module: the code of the package and what it brings of its own.
//                               React, react-dom, the jsx runtime and the editor's api for components
//                               are NOT in it: it takes them from the host bridge of the page that
//                               loads it (src/comp-package/comp-host.js)
//   dist/{name}/index.css       its stylesheet, when it has one
//   dist/{name}/manifest.json   what it is: its components as they define themselves, its files
//                               with their sizes and sha256 (src/comp-package/comp-manifest.js)
//
// Design: code-mirror/doc/comp-package.md#building
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { COMP_API_NAME_LIST, COMP_HOST_API_VERSION, COMP_HOST_KEY } from '../../src/comp-package/comp-api-name.js';
import { compManifestBuild, compManifestProblemList, COMP_FILE_ROLE_MODULE, COMP_FILE_ROLE_STYLE } from '../../src/comp-package/comp-manifest.js';
import { DIR_DIST, DIR_PACKAGES, hostShimPlugin, packageDeclarationRead, packageNameListGet } from './package-lib.mjs';

const require = createRequire(import.meta.url);

// The host bridge of this script: enough of it to load a built module and
// read how its components define themselves. Nothing is drawn here, so what
// only a page has (the bar of a component, a field) is a stand-in.
export async function hostOfNodeInstall() {
  if (globalThis[COMP_HOST_KEY]) return;
  const srcOf = (file) => import(pathToFileURL(path.resolve(DIR_PACKAGES, '../src', file)).href);
  const [define, slash, float, asset, compactDraw, compact, line, lang] = await Promise.all([
    srcOf('comp/comp-define.js'), srcOf('slash/slash-grammar.js'), srcOf('comp/FloatPanel.js'), srcOf('comp/asset-url.js'), srcOf('comp/CompactView.js'), srcOf('comp/compact-view.js'),
    srcOf('comp/line-element.js'), srcOf('comp/LangText.js'),
  ]);
  const api = {
    compDefine: define.compDefine, compViewGet: define.compViewGet, compPropRead: define.compPropRead,
    slashActionDefine: slash.slashActionDefine, slashEffect: slash.slashEffect, slashItemMatchList: slash.slashItemMatchList,
    useCompBarSlot: () => null, SourceField: () => null, FloatPanel: float.FloatPanel,
    useAssetUrl: asset.useAssetUrl, assetUrlResolve: asset.assetUrlResolve,
    CompactLabel: compactDraw.CompactLabel, CompactIcon: compactDraw.CompactIcon, CompactPanel: compactDraw.CompactPanel, CompactButton: compactDraw.CompactButton,
    FileMark: compactDraw.FileMark, COMPACT_MARK: compactDraw.COMPACT_MARK,
    VIEW_DEF: compact.VIEW_DEF, compactViewIs: compact.compactViewIs, fileKindOf: compact.fileKindOf, fileSizeText: compact.fileSizeText, fileNameOf: compact.fileNameOf,
    LineField: () => null, useHoldZone: () => {}, langTextOf: lang.langTextOf,
    lineElementListRead: line.lineElementListRead, lineElementWrite: line.lineElementWrite, lineTextSafe: line.lineTextSafe, lineTextPlainIs: line.lineTextPlainIs, lineTextWordsGet: line.lineTextWordsGet,
  };
  const missing = COMP_API_NAME_LIST.filter((name) => !(name in api));
  if (missing.length > 0) throw new Error(`the host bridge of this script lacks ${missing.join(', ')}`);
  globalThis[COMP_HOST_KEY] = { apiVersion: COMP_HOST_API_VERSION, React: require('react'), ReactDOM: require('react-dom'), jsxRuntime: require('react/jsx-runtime'), api };
}

const fileDescribe = (pathFile, role) => {
  const bytes = fs.readFileSync(pathFile);
  return { name: path.basename(pathFile), role, size: bytes.length, hash: crypto.createHash('sha256').update(bytes).digest('hex') };
};

export async function packageBuild(name, { dirOut = DIR_DIST, isMinified = true } = {}) {
  const declaration = packageDeclarationRead(path.join(DIR_PACKAGES, name));
  const dirTarget = path.join(dirOut, name);
  fs.rmSync(dirTarget, { recursive: true, force: true });
  fs.mkdirSync(dirTarget, { recursive: true });
  const pathModule = path.join(dirTarget, 'index.js');
  await require('esbuild').build({
    entryPoints: [declaration.entry],
    outfile: pathModule,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2020',
    jsx: 'automatic',
    minify: isMinified,
    legalComments: 'none',
    logLevel: 'warning',
    plugins: [hostShimPlugin()],
  });
  const pathStyle = path.join(dirTarget, 'index.css');
  const fileList = [fileDescribe(pathModule, COMP_FILE_ROLE_MODULE), ...(fs.existsSync(pathStyle) ? [fileDescribe(pathStyle, COMP_FILE_ROLE_STYLE)] : [])];
  // the built module loaded: how its components define themselves is what the manifest says of them
  await hostOfNodeInstall();
  const exported = await import(`${pathToFileURL(pathModule).href}?built=${Date.now()}`);
  const compByName = (exported.default ?? exported.compPackage ?? {}).compByName;
  if (!compByName || Object.keys(compByName).length === 0) throw new Error(`the package ${name} answers no components: its entry exports { compByName } as its default`);
  const manifest = compManifestBuild({ declaration, compByName, fileList });
  const problemList = compManifestProblemList(manifest);
  if (problemList.length > 0) throw new Error(`the package ${name} cannot be published: ${problemList.join('; ')}`);
  fs.writeFileSync(path.join(dirTarget, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return { manifest, dirTarget };
}

async function main() {
  const argList = process.argv.slice(2);
  const nameList = [];
  let dirOut = DIR_DIST;
  let isMinified = true;
  for (let index = 0; index < argList.length; index += 1) {
    const arg = argList[index];
    if (arg === '--out') {
      dirOut = path.resolve(argList[index + 1] || '');
      index += 1;
    } else if (arg === '--no-minify') isMinified = false;
    else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}`);
    else nameList.push(arg);
  }
  const known = packageNameListGet();
  const unknown = nameList.filter((name) => !known.includes(name));
  if (unknown.length > 0) throw new Error(`no package called ${unknown.join(', ')} in ${DIR_PACKAGES} (there: ${known.join(', ') || 'none'})`);
  for (const name of nameList.length > 0 ? nameList : known) {
    const { manifest, dirTarget } = await packageBuild(name, { dirOut, isMinified });
    const sizeText = manifest.fileList.map((file) => `${file.name} ${(file.size / 1024).toFixed(1)} KB`).join(', ');
    process.stdout.write(`${manifest.name} ${manifest.version}: ${manifest.compList.map((comp) => comp.name).join(', ')}  (${sizeText})  -> ${dirTarget}\n`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
