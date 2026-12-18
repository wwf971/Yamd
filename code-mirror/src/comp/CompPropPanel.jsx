import React from 'react';
import { compPropRead } from './comp-define.js';
import { FloatPanel } from './FloatPanel.js';

// The properties of a component, as it declares them (compDefine({
// propDefineList })): a small panel floating under the bar of the component,
// one field a property. What is set is written into the source of the
// component (propsChange); a property set to its default is written by
// leaving it out. Design: code-mirror/doc/comp-package.md#properties
//
//   data     { props }                 the props of the instance, as its source says them
//   config   { propDefineList, anchorRef, label }
//   onEvent  ('propsChange', { props })   ('close')

// what is written for a value: undefined (left out) when it is the default
function valueOut(define, value) {
  if (define.type === 'boolean') return value === (define.default === true) ? undefined : value;
  if (define.type === 'number') {
    const text = String(value ?? '').trim();
    const number = Number(text);
    return text === '' || !Number.isFinite(number) || number === define.default ? undefined : number;
  }
  if (define.type === 'choice') return value === define.default ? undefined : value;
  const text = String(value ?? '');
  return text === '' || text === String(define.default ?? '') ? undefined : text;
}

function PropField({ define, value, onSet }) {
  const [draft, draftSet] = React.useState(value ?? '');
  React.useEffect(() => { draftSet(value ?? ''); }, [value]);
  if (define.type === 'boolean') {
    return <input type="checkbox" checked={value === true} onChange={(event) => onSet(event.target.checked)} />;
  }
  if (define.type === 'choice') {
    return (
      <span className="lv-prop-choice" role="radiogroup" aria-label={define.label}>
        {define.choiceList.map((choice) => (
          <span
            key={String(choice.value)}
            className={`lv-prop-choice-item${choice.value === value ? ' is-selected' : ''}`}
            role="radio"
            aria-checked={choice.value === value}
            onMouseDown={(event) => {
              event.preventDefault();
              if (choice.value !== value) onSet(choice.value);
            }}
          >
            {choice.label}
          </span>
        ))}
      </span>
    );
  }
  const commit = () => {
    if (String(draft) !== String(value ?? '')) onSet(draft);
  };
  return (
    <input
      className="lv-prop-input"
      type={define.type === 'number' ? 'number' : 'text'}
      value={draft}
      placeholder={define.default === undefined || define.default === '' ? '' : String(define.default)}
      spellCheck={false}
      onChange={(event) => draftSet(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
        } else if (event.key === 'Escape') {
          draftSet(value ?? '');
        }
      }}
    />
  );
}

export function CompPropPanel({ data, config, onEvent }) {
  const { propDefineList = [], anchorRef } = config;
  const valueByName = compPropRead({ propDefineList }, data?.props);
  return (
    <FloatPanel config={{ anchorRef, className: 'lv-prop-panel', widthMin: 380, widthMax: 420, label: `The properties of ${config.label || 'the component'}` }} onEvent={() => onEvent('close', {})}>
      <div className="lv-prop-head">{config.label || 'Component'}: properties</div>
      {propDefineList.map((define) => (
        <label className="lv-prop-row" key={define.name} title={define.description || undefined}>
          <span className="lv-prop-label">{define.label}</span>
          <span className="lv-prop-value">
            <PropField
              define={define}
              value={valueByName[define.name]}
              onSet={(value) => onEvent('propsChange', { props: { [define.name]: valueOut(define, value) } })}
            />
          </span>
        </label>
      ))}
    </FloatPanel>
  );
}
