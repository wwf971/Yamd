import React from 'react';
import { CompactLabel } from '../../comp/CompactView.js';
import { CopyButton, TOOL_MARK, ToolButton } from '../../comp/CopyButton.js';
import { TextInPlace } from '../../comp/TextInPlace.js';
import { VALUE_EDIT, VALUE_MASK, valueTextGet } from './copy-value-options.js';

// A value of one line to copy: a text (CopyText), or one that is not shown
// until Show is pressed (Password). Design: ./copy-value.md
//
//   data     { props: { text } | { value } }
//   config   { editMode, isReadOnly }
//   onEvent  ('editOpen', { mode: 'value' }) ('editEnd') ('propsChange', { props })
//
// That a password is shown is of this moment alone: it is written nowhere.

const KEY_MARK = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="15.5" r="4.5" /><path d="m11.3 12.2 8.7-8.7" /><path d="m16 7.5 3 3" />
  </svg>
);

function ValueChip({ propName, what, emptyText, isSecret = false, data, config, onEvent }) {
  const value = valueTextGet(data.props, propName);
  const isEditable = !config.isReadOnly;
  const isEditing = isEditable && config.editMode === VALUE_EDIT;
  const [isShown, isShownSet] = React.useState(false);
  // what is typed and not written yet; null: nothing
  const [draft, draftSet] = React.useState(null);
  const draftRef = React.useRef(null);
  const draftPut = (text) => {
    draftRef.current = text;
    draftSet(text);
  };
  const write = () => {
    const text = draftRef.current;
    draftPut(null);
    if (text !== null && text !== value) onEvent('propsChange', { props: { [propName]: text } });
  };
  // the edit left by the text (the caret put elsewhere): what was typed is written
  const writeRef = React.useRef(write);
  writeRef.current = write;
  React.useEffect(() => (isEditing ? () => writeRef.current() : undefined), [isEditing]);
  const close = () => {
    write();
    onEvent('editEnd', {});
  };
  const valueNow = draft ?? value;
  const isMasked = isSecret && !isShown;
  const press = !isEditable ? undefined : () => (isEditing ? close() : onEvent('editOpen', { mode: VALUE_EDIT }));
  return (
    <CompactLabel
      className={`lv-value-chip${isEditing ? ' is-editing' : ''}${isEditable ? '' : ' is-read'}`}
      mark={isSecret ? <KEY_MARK /> : null}
      name={valueNow ? (isMasked ? VALUE_MASK : valueNow) : emptyText}
      isNameEmpty={!valueNow}
      hint={isEditable ? `Press to type ${what}` : undefined}
      onPress={press}
      nameNode={isEditing ? (
        <TextInPlace
          kind="value"
          label={`Type ${what}: Enter keeps it, Escape puts back what it was`}
          value={valueNow}
          placeholder={emptyText}
          maskText={isMasked ? VALUE_MASK : ''}
          isFocused
          onDraft={draftPut}
          onLeave={write}
          onKey={(key) => {
            if (key === 'Escape') draftPut(null);
            close();
          }}
        />
      ) : null}
      tail={(
        <>
          {isSecret ? <ToolButton mark={TOOL_MARK[isShown ? 'hide' : 'show']()} label={isShown ? 'Hide it' : 'Show it'} isDisabled={!valueNow} disabledWhy="There is nothing to show yet" onPress={() => isShownSet(!isShown)} /> : null}
          <CopyButton text={valueNow} what={what} isDisabled={!valueNow} disabledWhy="There is nothing to copy yet" />
        </>
      )}
    />
  );
}

export const CopyText = (props) => <ValueChip {...props} propName="text" what="the text" emptyText="No text yet" />;
export const Password = (props) => <ValueChip {...props} propName="value" what="the password" emptyText="No password yet" isSecret />;
