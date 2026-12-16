import { createElement, Fragment } from 'react';
import { compDefine, compIconDefine } from '@wwf971/react-doc';
import { TesterPortal } from './TesterPortal.jsx';

// The portal of a part of Yamd (../.doc-page/type.yaml: portalList of yamd.tester): the tests of
// that part in the whole window. One component draws every part; which part is the parameter of
// the portal (param.partId).

// a flask: something tried
const TesterPortalIcon = compIconDefine(createElement(Fragment, null,
  createElement('path', { d: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3' }),
  createElement('path', { d: 'M7.5 15h9' }),
));

export const YamdTesterPortalDefine = compDefine(TesterPortal, {
  placementList: ['portal'],
  expose: {
    meta: {
      label: 'Yamd: the tests of a part',
      description: 'The tests of one version of Yamd (CodeMirror, MobX or Jotai) in the whole window: the tree of its tests, and the test chosen.',
      isNotInDoc: true,
    },
    icon: TesterPortalIcon,
    portal: { deviceList: ['browser', 'desktop'], switcherPlace: 'own' },
  },
});
