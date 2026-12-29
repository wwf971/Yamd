// A feature: a part of the editor that is not of its core nor one of its built-in components,
// added whole by the config of a host. The core knows features only as this shape, never one by
// its name: what a feature needs of the editor it takes through the places below, and nothing of
// the editor imports a feature. Design: code-mirror/doc/README.md#features
//
// A FEATURE LIVES IN ITS HOST'S CODE, NEVER IN THIS PACKAGE. What a feature is about (what it
// keeps, what its words mean) is its host's: the editor holds no meaning of an application.
// Before adding one here, or a place only one host would use: code-mirror/doc/boundary.md
//
//   featureDefine({
//     name,               a word for it; one given again under a name replaces the earlier one
//     compByName,         the components it brings (compDefine); a component the host gives
//                         under the same name replaces one
//     slashActionList,    its slash actions (slashActionDefine)
//     editorExtension,    what it adds to the editor (CodeMirror extensions): its state, its
//                         switch in the bar of a thing (comp/comp-tool.js compToolFacet)
//     boxToolList,        its buttons on a thing that stands alone in a box, a cell of a grid
//                         (comp/box-tool.js)
//     boxModeList,        what it adds to the things an empty box is offered to hold, each by a name
//                         (builtin/grid/grid-cell-mode.js)
//     data,               what it keeps for itself (what its host gave it): read back by its
//                         own code with featureDataGet(liveConfig, name)
//   })
//
//   liveConfigBuild({ featureList: [aFeatureBuild({ … })] })

export function featureDefine(options) {
  const name = String(options?.name || '').trim();
  if (!name) throw new Error('featureDefine: a feature needs a name');
  return Object.freeze({
    name,
    compByName: Object.freeze({ ...(options.compByName || {}) }),
    slashActionList: Object.freeze([...(options.slashActionList || [])]),
    editorExtension: options.editorExtension || [],
    boxToolList: Object.freeze([...(options.boxToolList || [])]),
    boxModeList: Object.freeze([...(options.boxModeList || [])]),
    data: options.data ?? null,
  });
}

// the features of a config, each name once: the one given last under a name
export function featureListNormalize(featureList) {
  const featureByName = new Map();
  for (const feature of featureList || []) if (feature?.name) featureByName.set(feature.name, feature);
  return [...featureByName.values()];
}

// what a feature keeps for itself in a config; null where the config has no such feature
export function featureDataGet(liveConfig, name) {
  return liveConfig?.featureByName?.[name]?.data ?? null;
}
