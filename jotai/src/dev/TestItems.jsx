import TestRender from './TestRender.jsx';
import TestEdit from './TestEdit.jsx';
import TestCustom from './TestCustom.jsx';

// Test items of the jotai version, shown by the tester page (tester/main.jsx).
// An item without parentKey is placed under the jotai group by the tester.
export const jotaiTestItems = [
  { key: 'group-document-renderer', label: 'Doc Renderer', description: '' },
  {
    key: 'main-renderer',
    label: 'Main Renderer',
    description: 'Pipeline from YAML to render output.',
    parentKey: 'group-document-renderer',
    Comp: TestRender,
  },
  { key: 'group-document-editor', label: 'Doc Editor', description: '' },
  {
    key: 'main-editor',
    label: 'Main Editor',
    description: 'Editable document with live flattened data.',
    parentKey: 'group-document-editor',
    Comp: TestEdit,
  },
  { key: 'group-custom-nodes', label: 'Custom Nodes', description: '' },
  {
    key: 'custom-node-test',
    label: 'Custom Node Test',
    description: 'Custom node registration and rendering checks.',
    parentKey: 'group-custom-nodes',
    Comp: TestCustom,
  },
];
