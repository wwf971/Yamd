import * as React from 'react';
import * as ReactDOM from 'react-dom';
import * as jsxRuntime from 'react/jsx-runtime';
import * as api from './comp-api.js';
import { COMP_HOST_API_VERSION, COMP_HOST_KEY } from './comp-api-name.js';

// The host bridge: what a page offers the published packages it loads, at
// one known place (globalThis[COMP_HOST_KEY]): its React, its react-dom, its
// jsx runtime, and the editor's api for components. A page calls this once
// before it loads a package (compPackageLoad); calling it again changes nothing.
// Design: code-mirror/doc/comp-package.md#a-published-package
export function compHostInstall() {
  const held = globalThis[COMP_HOST_KEY];
  if (held && held.apiVersion >= COMP_HOST_API_VERSION) return held;
  const host = Object.freeze({
    apiVersion: COMP_HOST_API_VERSION,
    // the default export where a module has one, else the module: both forms are read
    React: React.default || React,
    ReactDOM: ReactDOM.default || ReactDOM,
    jsxRuntime,
    api,
  });
  globalThis[COMP_HOST_KEY] = host;
  return host;
}
