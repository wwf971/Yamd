import React from 'react';
import yaml from 'js-yaml';
import { compDefine } from '../comp/comp-define.js';
import { CompactIcon, CompactLabel } from '../comp/CompactView.js';
import { compactViewIs, VIEW_DEF, VIEW_ICON } from '../comp/compact-view.js';
import { liveOneUnitExtension } from '../core/one-unit.js';

// The components of the test documents. Each is given { data, config,
// onEvent } (comp/comp-define.js) and keeps no copy of its data: a press
// asks the document to change, and the component is drawn again from the text.

const CALLOUT_TYPE_LIST = ['info', 'warn', 'done'];

// <Callout type title>children</Callout>: a framed note; its children are Markdown
function Callout({ data, config, onEvent }) {
  const type = CALLOUT_TYPE_LIST.includes(data.props.type) ? data.props.type : 'info';
  const { ChildrenRender } = config;
  return (
    <div className="cmt-callout" data-type={type}>
      <div className="cmt-callout-head">
        <span className="cmt-callout-title">{data.props.title || type}</span>
        {config.isReadOnly ? null : (
          <span className="cmt-chip-group">
            {CALLOUT_TYPE_LIST.map((item) => (
              <span
                key={item}
                className="cmt-chip"
                role="button"
                aria-pressed={item === type}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onEvent('propsChange', { props: { type: item } });
                }}
              >
                {item}
              </span>
            ))}
          </span>
        )}
      </div>
      <div className="cmt-callout-body">
        <ChildrenRender text={data.children || ''} />
      </div>
    </div>
  );
}

// the same callout as a reviewer sees it (the mode review of the test Modes)
function CalloutReview({ data }) {
  return (
    <div className="cmt-callout cmt-callout-review">
      <div className="cmt-callout-head">
        <span className="cmt-callout-title">To review: {data.props.title || data.props.type || 'callout'}</span>
        <span className="cmt-note">{String(data.children || '').length} characters</span>
      </div>
    </div>
  );
}

// <Counter count={3} />: its count is a prop, so a press writes the tag anew
function Counter({ data, config, onEvent }) {
  const count = Number(data.props.count) || 0;
  const step = (delta) => (event) => {
    event.preventDefault();
    onEvent('propsChange', { props: { count: count + delta } });
  };
  return (
    <span className="cmt-counter">
      {config.isReadOnly ? null : <span className="cmt-chip" role="button" onMouseDown={step(-1)}>−</span>}
      <span className="cmt-counter-value">{count}</span>
      {config.isReadOnly ? null : <span className="cmt-chip" role="button" onMouseDown={step(1)}>+</span>}
    </span>
  );
}

// the marker form: rows of yaml drawn as a table
function StockTable({ data }) {
  let rowList = [];
  let problem = '';
  try {
    const value = yaml.load(data.raw || '');
    rowList = Array.isArray(value) ? value : [];
  } catch (error) {
    problem = String(error?.message || error).split('\n')[0];
  }
  if (problem) return <div className="cmt-problem">{problem}</div>;
  return (
    <table className="cmt-stock">
      <thead>
        <tr><th>Name</th><th>Price</th><th>Change</th></tr>
      </thead>
      <tbody>
        {rowList.map((row, index) => (
          <tr key={index}>
            <td>{String(row?.name ?? '')}</td>
            <td className="cmt-number">{Number(row?.price ?? 0).toFixed(2)}</td>
            <td className="cmt-number" data-tone={Number(row?.change) < 0 ? 'down' : 'up'}>{Number(row?.change ?? 0) > 0 ? '+' : ''}{Number(row?.change ?? 0).toFixed(1)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// the marker form: indented names drawn as a tree of files
function FileTree({ data }) {
  const lineList = String(data.raw || '').split('\n').filter((line) => line.trim() !== '');
  return (
    <div className="cmt-tree">
      {lineList.map((line, index) => {
        const depth = Math.floor((/^\s*/.exec(line)[0].length) / 2);
        const name = line.trim();
        return (
          <div key={index} className="cmt-tree-row" style={{ paddingLeft: depth * 16 }}>
            <span className="cmt-tree-icon" data-kind={name.endsWith('/') ? 'dir' : 'file'} />
            {name}
          </div>
        );
      })}
    </div>
  );
}

// in a line, the marker form: <!--renderComp=Tag-->`guide`
function Tag({ data }) {
  return <span className="cmt-tag">#{data.raw}</span>;
}

// in a line, with children: <Kbd>Ctrl</Kbd>
function Kbd({ data }) {
  return <span className="cmt-kbd">{data.children}</span>;
}

// in a line, with props alone: <Badge text="new" />
function Badge({ data }) {
  return <span className="cmt-badge">{data.props.text}</span>;
}

// <Held text={"…"} />: a thing (a table, a code block) the component holds as a text of its own,
// typed in an editor of its own that is held to that one thing (core/one-unit.js). What is typed
// is written into its prop; the caret that leaves the thing is the document's, beside the tag.
function Held({ data, config, onEvent }) {
  const text = typeof data.props.text === 'string' ? data.props.text : '';
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;
  const extensionList = React.useMemo(() => [liveOneUnitExtension({ onLeave: (side) => onEventRef.current('editEnd', { side }) })], []);
  if (config.isReadOnly || !config.ChildrenEdit) return <span className="cmt-held"><config.ChildrenRender text={text} format={config.format} /></span>;
  return (
    <span className="cmt-held">
      <config.ChildrenEdit
        text={text}
        format={config.format}
        className="cmt-held-editor"
        extensionList={extensionList}
        onEvent={(eventType, eventData) => {
          if (eventType === 'textChange' && eventData.text !== text) onEventRef.current('propsChange', { props: { text: { expression: JSON.stringify(eventData.text) } } });
        }}
      />
    </span>
  );
}

// <Tray />: a part of the page that takes files itself (data-file-own): what is dropped on it is counted
// there and never reaches the document. It means nothing; it is there so that the mark is tried in a page
function Tray() {
  const [nameList, nameListSet] = React.useState([]);
  return (
    <span
      className="cmt-tray"
      data-file-own=""
      contentEditable={false}
      onDragOver={(event) => { if ([...event.dataTransfer.types].includes('Files')) event.preventDefault(); }}
      onDrop={(event) => {
        event.preventDefault();
        nameListSet((now) => [...now, ...[...event.dataTransfer.files].map((file) => file.name)]);
      }}
    >
      {nameList.length === 0 ? 'A tray: drop files here' : `In the tray: ${nameList.join(', ')}`}
    </span>
  );
}

// <Memo title />: one that edits itself (no bar of the editor's in full), with the views of a label and an icon
function Memo({ data, config }) {
  const name = data.props.title || 'Memo';
  if (config.view === VIEW_ICON) return <CompactIcon mark="M" name={name} hint={name} />;
  if (compactViewIs(config.view)) return <CompactLabel mark="M" name={name} hint={name} />;
  return <span className="cmt-memo">{`${name}, in full`}</span>;
}

export const demoCompByName = {
  Callout: compDefine(Callout, {
    label: 'Callout',
    description: 'a framed note; its children are Markdown',
    CompByMode: { review: CalloutReview },
    slashName: 'callout',
    slashAliasList: ['note'],
    sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx'
      ? { text: '<Callout type="info" title="Note">\nWrite the note here.\n</Callout>' }
      : undefined),
  }),
  Counter: compDefine(Counter, {
    label: 'Counter',
    description: 'a number with two buttons',
    // as wide as it draws: in a line of text, or alone in an item, never across the row
    layout: 'inline',
    slashName: 'counter',
    sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Counter count={0} />' } : undefined),
  }),
  StockTable: compDefine(StockTable, {
    label: 'Stock table',
    description: 'rows of yaml drawn as a table',
    slashName: 'stock-table',
    slashAliasList: ['stock'],
    sourceDefaultCreate: () => ({ lang: 'yaml', raw: '- { name: Apple, price: 100, change: 0 }' }),
  }),
  FileTree: compDefine(FileTree, {
    label: 'File tree',
    description: 'indented names drawn as a tree of files',
    slashName: 'file-tree',
    slashAliasList: ['tree'],
    sourceDefaultCreate: () => ({ lang: 'text', raw: 'src/\n  index.js' }),
  }),
  Tag: compDefine(Tag, {
    label: 'Tag',
    description: 'a tag in a line',
    layout: 'inline',
    slashName: 'tag',
    sourceDefaultCreate: () => ({ raw: 'guide' }),
  }),
  Kbd: compDefine(Kbd, {
    label: 'Key',
    description: 'a key of the keyboard in a line',
    layout: 'inline',
    slashName: 'kbd',
    sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Kbd>Ctrl</Kbd>' } : undefined),
  }),
  Held: compDefine(Held, {
    label: 'Held thing',
    description: 'a table or a code block held as a text of its own, typed where it stands',
    // written in one line, it takes its row; it has no source to open: what it holds is typed in it
    layout: 'inline',
    isWideGet: () => true,
    isEditOwn: true,
  }),
  Memo: compDefine(Memo, {
    label: 'Memo',
    description: 'a thing that edits itself, shown in full, as a label or as an icon',
    layout: 'inline',
    viewList: [{ name: 'full', label: 'Full', description: 'shown where it stands' }, VIEW_DEF.label, VIEW_DEF.icon],
    isEditOwn: true,
  }),
  Tray: compDefine(Tray, {
    label: 'Tray',
    description: 'a part of the page that takes the files dropped on it itself',
    layout: 'inline',
    isEditOwn: true,
  }),
  Badge: compDefine(Badge, {
    label: 'Badge',
    description: 'a small label in a line',
    layout: 'inline',
    slashName: 'badge',
    sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Badge text="new" />' } : undefined),
  }),
};
