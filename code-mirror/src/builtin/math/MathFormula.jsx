import React from 'react';
import { SourceField } from '../../comp/SourceField.jsx';
import { katexLoad } from './katex-load.js';

// A formula, drawn by KaTeX: in the line (MathInline) or on a row of its
// own (MathBlock), as its layout says (config.isInline). It edits itself: a
// press opens a field below it, where its LaTeX is typed and the formula
// follows what is typed; Enter or leaving the field writes it, Escape
// leaves it as it was, and a formula left empty goes. Design: ./math.md
//
//   data     { raw }      its LaTeX
//   config   { isInline, isEditing, isNew, isReadOnly, label }
//   onEvent  ('editOpen')  ('editEnd', { raw })  ('editEnd', {})
export function MathFormula({ data, config, onEvent }) {
  const isBlock = !config.isInline;
  const elRef = React.useRef(null);
  const [draft, draftSet] = React.useState(data.raw || '');
  const [katex, katexSet] = React.useState(null);

  React.useEffect(() => {
    let isCurrent = true;
    katexLoad().then((module) => {
      if (isCurrent) katexSet(() => module);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  // the draft starts from the formula as written, each time the field opens
  React.useEffect(() => {
    if (config.isEditing) draftSet(data.raw || '');
  }, [config.isEditing, data.raw]);

  const tex = (config.isEditing ? draft : data.raw || '').trim();
  const html = React.useMemo(() => {
    if (!katex || tex === '') return '';
    try {
      return katex.renderToString(tex, { displayMode: isBlock, throwOnError: false });
    } catch (error) {
      return '';
    }
  }, [katex, tex, isBlock]);

  return (
    <span
      ref={elRef}
      className={`lv-math-formula${isBlock ? ' is-block' : ''}${tex === '' ? ' is-empty' : ''}`}
      title={config.isReadOnly || config.isEditing ? undefined : 'Edit the formula'}
      onMouseDown={(event) => {
        if (config.isReadOnly || config.isEditing) return;
        event.preventDefault();
        onEvent('editOpen');
      }}
    >
      {html
        // eslint-disable-next-line react/no-danger
        ? <span className="lv-math-formula-body" dangerouslySetInnerHTML={{ __html: html }} />
        : <span className="lv-math-formula-body lv-math-formula-placeholder">{tex === '' ? 'formula' : tex}</span>}
      {config.isEditing ? (
        <SourceField
          data={{ text: draft }}
          config={{ anchorRef: elRef, placeholder: 'LaTeX, such as a^2 + b^2', label: isBlock ? 'Formula on a row' : 'Formula' }}
          onEvent={(eventType, eventData) => {
            if (eventType === 'textChange') draftSet(eventData.text);
            else if (eventType === 'commit') onEvent('editEnd', { raw: eventData.text });
            else if (eventType === 'cancel') onEvent('editEnd', {});
          }}
        />
      ) : null}
    </span>
  );
}
