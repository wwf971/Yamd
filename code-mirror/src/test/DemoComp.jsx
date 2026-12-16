import React from 'react';
import yaml from 'js-yaml';
import { compDefine } from '../comp/comp-define.js';
import { LiveEditor } from '../LiveEditor.jsx';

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

// a document inside a document: the text of the marked block is a document
// of its own, edited in place by an editor of its own. what is typed in it
// is written into the block of the outer document
function DocEmbed({ data, config, onEvent }) {
  const format = data.props.format === 'md' ? 'md' : 'mdx';
  return (
    <div className="cmt-embed">
      <div className="cmt-embed-head">a document in the document · {format}</div>
      <LiveEditor
        data={{ text: data.raw || '', format, mode: config.isReadOnly ? 'view' : 'edit' }}
        config={{ liveConfig: config.liveConfig, className: 'lv-nested' }}
        onEvent={(eventType, eventData) => {
          if (eventType === 'textChange') onEvent('rawChange', { raw: eventData.text });
        }}
      />
    </div>
  );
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
  DocEmbed: compDefine(DocEmbed, {
    label: 'Document',
    description: 'a document inside the document, edited in place',
    slashName: 'doc',
    slashAliasList: ['mdx', 'embed'],
    sourceDefaultCreate: () => ({ lang: 'mdx', props: { format: 'mdx' }, raw: 'A document of its **own**.' }),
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
  Badge: compDefine(Badge, {
    label: 'Badge',
    description: 'a small label in a line',
    layout: 'inline',
    slashName: 'badge',
    sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Badge text="new" />' } : undefined),
  }),
};
