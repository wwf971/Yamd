import { useEffect, useState } from 'react';
import { compDefine, compPropRead } from '../../src/comp-package/comp-api.js';
import './callout.css';

// Callout: a framed note that stands out of the text. Its text is Markdown.
// Design: doc/README.md
//
//   <Callout kind="warning" title="Before you start" fold="closed">
//   Back up the folder **first**.
//   </Callout>
//
//   data     { props: { kind, title, fold, view }, children | raw }
//              children   what stands between its tags (the JSX form)
//              raw        the text of its marked block (the marker form)
//   config   { view, isReadOnly, ChildrenRender }
//
// It keeps nothing of its data. Whether a foldable one is open is what its
// reader did since it was drawn: a state of the page, not of the document.

const KIND_BY_NAME = {
  info: { label: 'Info', title: 'Note' },
  success: { label: 'Success', title: 'Done' },
  warning: { label: 'Warning', title: 'Careful' },
  error: { label: 'Error', title: 'Problem' },
};

const propDefineList = [
  {
    name: 'kind', type: 'choice', label: 'Kind', default: 'info',
    description: 'what the note is about: something to know, something done, something to be careful with, something wrong',
    choiceList: Object.entries(KIND_BY_NAME).map(([value, kind]) => ({ value, label: kind.label })),
  },
  { name: 'title', type: 'text', label: 'Title', default: '', description: 'its heading; left empty, the name of its kind' },
  {
    name: 'fold', type: 'choice', label: 'Folding', default: 'none',
    description: 'whether its text can be folded away under its title, and how it starts',
    choiceList: [{ value: 'none', label: 'Never' }, { value: 'open', label: 'Starts open' }, { value: 'closed', label: 'Starts closed' }],
  },
];

const icon = (...childList) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{childList}</svg>
);
const ICON_BY_KIND = {
  info: () => icon(<circle key="a" cx="12" cy="12" r="9" />, <path key="b" d="M12 11v5" />, <path key="c" d="M12 7.5v.5" />),
  success: () => icon(<circle key="a" cx="12" cy="12" r="9" />, <path key="b" d="m8.5 12.5 2.5 2.5 4.5-5" />),
  warning: () => icon(<path key="a" d="M12 4 3 19.5h18L12 4Z" />, <path key="b" d="M12 10v4" />, <path key="c" d="M12 16.5v.5" />),
  error: () => icon(<circle key="a" cx="12" cy="12" r="9" />, <path key="b" d="m9 9 6 6" />, <path key="c" d="m15 9-6 6" />),
};
const iconChevron = () => icon(<path key="a" d="m9 6 6 6-6 6" />);

function Callout({ data, config }) {
  const { kind, title, fold } = compPropRead({ propDefineList }, data.props);
  const text = (data.form === 'comment' ? data.raw : data.children) || '';
  const isFoldable = fold !== 'none';
  // what the reader did with the fold; it starts as the document says
  const [isOpen, isOpenSet] = useState(fold !== 'closed');
  useEffect(() => { isOpenSet(fold !== 'closed'); }, [fold]);
  const { ChildrenRender } = config;
  const body = ChildrenRender ? <ChildrenRender text={text} className="lvp-callout-text" /> : <span className="lvp-callout-text">{text}</span>;
  const foldPress = (event) => {
    event.preventDefault();
    event.stopPropagation();
    isOpenSet((value) => !value);
  };

  // compact: one tight block, its title leading its text
  if (config.view === 'compact') {
    return (
      <div className="lvp-callout is-compact" data-kind={kind}>
        <span className="lvp-callout-icon">{ICON_BY_KIND[kind]()}</span>
        <div className="lvp-callout-body">
          {title ? <span className="lvp-callout-title">{title}</span> : null}
          {body}
        </div>
      </div>
    );
  }
  return (
    <div className={`lvp-callout${isFoldable ? ' is-foldable' : ''}${isOpen ? ' is-open' : ''}`} data-kind={kind}>
      <div
        className="lvp-callout-head"
        role={isFoldable ? 'button' : undefined}
        aria-expanded={isFoldable ? isOpen : undefined}
        title={isFoldable ? (isOpen ? 'Fold its text away' : 'Show its text') : undefined}
        onMouseDown={isFoldable ? foldPress : undefined}
      >
        <span className="lvp-callout-icon">{ICON_BY_KIND[kind]()}</span>
        <span className="lvp-callout-title">{title || KIND_BY_NAME[kind].title}</span>
        {isFoldable ? <span className="lvp-callout-fold">{iconChevron()}</span> : null}
      </div>
      {!isFoldable || isOpen ? <div className="lvp-callout-body">{body}</div> : null}
    </div>
  );
}

export const calloutDefine = compDefine(Callout, {
  label: 'Callout',
  description: 'a framed note that stands out of the text; its text is Markdown',
  layout: 'block',
  viewList: [
    { name: 'full', label: 'Full', description: 'a frame with its title above its text' },
    { name: 'compact', label: 'Compact', description: 'one tight block, its title leading its text' },
  ],
  propDefineList,
  slashName: 'callout',
  slashAliasList: ['note', 'warning'],
  // an MDX document writes it as an element; a Markdown one as a marked block of Markdown
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx'
    ? { text: '<Callout kind="info">\nWrite the note here.\n</Callout>' }
    : { lang: 'markdown', raw: 'Write the note here.', props: { kind: 'info' } }),
});
