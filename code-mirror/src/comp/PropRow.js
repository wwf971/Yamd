import { createElement as h } from 'react';

// What a small panel of settings is made of: a row of a name and its value,
// and a choice among a few, one of them marked (a press takes it at once).
// Their look: .lv-prop-* of LiveEditor.css. Written without JSX, so that the
// kinds using it load in node.

const pressOwn = (act) => (event) => {
  event.preventDefault();
  event.stopPropagation();
  act(event);
};

export function PropRow({ label, children }) {
  return h('div', { className: 'lv-prop-row' }, h('span', { className: 'lv-prop-label' }, label), h('span', { className: 'lv-prop-value' }, children));
}

//   itemList   [{ name, label, description }]; onChoose(item)
export function PropChoice({ label, itemList, valueSelected, isDisabled = false, disabledWhy = '', onChoose }) {
  return h('span', { className: `lv-prop-choice${isDisabled ? ' is-disabled' : ''}`, role: 'radiogroup', 'aria-label': label, title: isDisabled ? disabledWhy : undefined },
    itemList.map((item) => h('span', {
      key: item.name,
      className: `lv-prop-choice-item${item.name === valueSelected ? ' is-selected' : ''}${isDisabled ? ' is-disabled' : ''}`,
      role: 'radio',
      'aria-checked': item.name === valueSelected,
      title: isDisabled ? disabledWhy : item.description,
      onMouseDown: pressOwn(() => { if (!isDisabled && item.name !== valueSelected) onChoose(item); }),
    }, item.label)));
}

//   a button of a panel; disabledWhy: why it does nothing now
export function PropButton({ label, title = '', disabledWhy = '', isDanger = false, onPress }) {
  return h('span', {
    className: `lv-prop-button${isDanger ? ' is-danger' : ''}${disabledWhy ? ' is-disabled' : ''}`,
    role: 'button',
    'aria-disabled': Boolean(disabledWhy),
    title: disabledWhy || title || label,
    onMouseDown: pressOwn(() => { if (!disabledWhy) onPress(); }),
  }, label);
}
