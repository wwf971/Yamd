import React from 'react';
import { compPropRead } from './comp-define.js';
import { edgeElGet } from '../core/widget-edge.js';
import { FloatPanel } from './FloatPanel.js';
import { NumField } from './NumField.js';
import { PropChoice } from './PropRow.js';

// The properties of a component, as it declares them (compDefine({
// propDefineList })): a small panel floating under the bar of the component,
// one field a property. What is set is written into the source of the
// component (propsChange); a property set to its default is written by
// leaving it out. Design: code-mirror/doc/comp-package.md#properties
//
// A number is dragged sideways, typed or stepped (NumField.js). While it is dragged the
// component is drawn at it (propsPreview), and it is written once, when it is let go. One
// that is not written shows what it is now, dimmed, after "auto"; ↺ goes back to that.
//
//   data     { props }                 the props of the instance, as its source says them
//   config   { propDefineList, anchorRef, label }
//   onEvent  ('propsChange', { props })   ('propsPreview', { props | null })   ('close')

// what is written for a value: undefined (left out) when it is the default
function valueOut(define, value) {
  if (define.type === 'boolean') return value === (define.default === true) ? undefined : value;
  if (define.type === 'number') {
    if (define.wordList?.some((word) => word.value === value)) return value;
    const text = String(value ?? '').trim();
    const number = Number(text);
    return text === '' || !Number.isFinite(number) || number === define.default ? undefined : number;
  }
  if (define.type === 'choice') return value === define.default ? undefined : value;
  const text = String(value ?? '');
  return text === '' || text === String(define.default ?? '') ? undefined : text;
}

// the number of a property, in its row: "auto" while it is not written, the number, its
// unit, what takes it back. each in a column of its own: nothing moves when one shows
//   shown    what it is now on the page, or null
// one that may be a word instead (wordList) says which by a switch in a row over it
function NumProp({ define, value, shown, whyDisabled, onSet, onPreview }) {
  const isWritten = !define.wordList && value !== undefined && value !== define.default;
  const isAuto = typeof value !== 'number' || Boolean(whyDisabled);
  const back = define.default === undefined ? define.emptyLabel || 'none set' : String(define.default);
  return (
    <>
      <span className="lv-prop-auto" title={define.emptyLabel || undefined}>{isAuto && !define.wordList ? 'auto' : ''}</span>
      <NumField
        label={define.group ? `${define.label}, ${define.group}` : define.label}
        value={isAuto ? null : value}
        emptyValue={shown}
        step={define.step ?? 1}
        // (no step declared: whatever is typed is meant)
        digitCount={define.step === undefined ? 3 : undefined}
        min={define.min}
        max={define.max}
        isDisabled={Boolean(whyDisabled)}
        disabledWhy={whyDisabled}
        onChange={onSet}
        onDraft={onPreview}
      />
      <span className="lv-prop-unit">{define.unit || ''}</span>
      <span
        className={`lv-prop-back${isWritten && !whyDisabled ? '' : ' is-hidden'}`}
        role="button"
        aria-label={`${define.label}: back to ${back}`}
        title={`Back to ${back}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onSet(undefined)}
      >
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.2 6.2A5.2 5.2 0 1 1 2.9 9.4M3 2.8v3.6h3.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
    </>
  );
}

// the switch of a number that may be a word: its words, then the number itself
const FIXED = 'fixed';
function WordSwitch({ define, value, shown, onSet }) {
  const word = define.wordList.find((one) => one.value === value);
  return (
    <PropChoice
      label={define.label}
      itemList={[...define.wordList.map((one, index) => ({ name: String(index), label: one.label, description: one.description })), { name: FIXED, label: 'Fixed', description: `set in ${define.unit || 'numbers'}` }]}
      valueSelected={word ? String(define.wordList.indexOf(word)) : FIXED}
      // fixed: at what it is now, nothing jumps
      onChoose={(item) => onSet(item.name === FIXED ? shown ?? define.min ?? 0 : define.wordList[Number(item.name)].value)}
    />
  );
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
      type="text"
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

// what the component is on the page now, of the properties that ask: { name: { shown, note } }
function measureGet(propDefineList, valueByName, el) {
  const result = {};
  for (const define of el ? propDefineList : []) {
    const shown = define.shownGet?.(el);
    const value = valueByName[define.name];
    result[define.name] = { shown: Number.isFinite(shown) ? shown : null, note: typeof value !== 'number' ? '' : define.noteGet?.(value, el) || '' };
  }
  return result;
}

export function CompPropPanel({ data, config, onEvent }) {
  const { propDefineList = [], anchorRef } = config;
  const valueByName = compPropRead({ propDefineList }, data?.props);
  // read once it is drawn at what was just set, and when its place changes
  const [measured, measuredSet] = React.useState({});
  const measureRef = React.useRef(null);
  measureRef.current = () => {
    const next = measureGet(propDefineList, valueByName, anchorRef.current?.parentElement);
    measuredSet((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  };
  React.useLayoutEffect(() => { measureRef.current(); });
  React.useEffect(() => {
    const el = anchorRef.current?.parentElement;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => measureRef.current());
    observer.observe(el);
    return () => observer.disconnect();
  }, [anchorRef]);
  // the component as it is drawn, in sight while it is set
  const besideGet = () => {
    const el = anchorRef.current?.parentElement;
    return el ? edgeElGet(el) || el : null;
  };
  const set = (define) => (value) => onEvent('propsChange', { props: { [define.name]: valueOut(define, value) } });
  return (
    <FloatPanel config={{ anchorRef, besideGet, className: 'lv-prop-panel', widthMin: 340, widthMax: 420, label: `The properties of ${config.label || 'the component'}` }} onEvent={() => onEvent('close', {})}>
      <div className="lv-prop-head">{config.label || 'Component'}: properties</div>
      {propDefineList.map((define, index) => {
        const whyDisabled = define.whyDisabledGet?.(valueByName) || '';
        const { shown = null, note = '' } = measured[define.name] || {};
        const isNumber = define.type === 'number';
        const row = isNumber ? (
          <div className={`lv-prop-row is-number${whyDisabled ? ' is-disabled' : ''}`} title={whyDisabled || define.description || undefined}>
            <span className="lv-prop-label">{define.wordList ? '' : define.label}</span>
            <NumProp
              define={define}
              value={valueByName[define.name]}
              shown={shown}
              whyDisabled={whyDisabled}
              onSet={set(define)}
              onPreview={(value) => onEvent('propsPreview', { props: value === null ? null : { [define.name]: valueOut(define, value) } })}
            />
          </div>
        ) : (
          <label className="lv-prop-row" title={define.description || undefined}>
            <span className="lv-prop-label">{define.label}</span>
            <span className="lv-prop-value"><PropField define={define} value={valueByName[define.name]} onSet={set(define)} /></span>
          </label>
        );
        return (
          <React.Fragment key={define.name}>
            {define.group && define.group !== propDefineList[index - 1]?.group ? <div className="lv-prop-group">{define.group}</div> : null}
            {define.wordList ? (
              <div className="lv-prop-row" title={define.description || undefined}>
                <span className="lv-prop-label">{define.label}</span>
                <span className="lv-prop-value"><WordSwitch define={define} value={valueByName[define.name]} shown={shown} onSet={set(define)} /></span>
              </div>
            ) : null}
            {row}
            {note && !whyDisabled ? <div className="lv-prop-note">{note}</div> : null}
          </React.Fragment>
        );
      })}
    </FloatPanel>
  );
}
