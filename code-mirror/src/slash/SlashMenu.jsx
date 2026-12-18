import React from 'react';
import { createPortal } from 'react-dom';
import { SLASH_MODE_ACTION } from './slash-grammar.js';

// The slash menu: the actions matching what was typed after "/", or the
// items of the parameter of an action. It draws the state and nothing
// else: the keys are the editor's (slash-state.js). A list asked of
// somewhere else says that it is searching, the list it had kept under it.
//
//   data     { slashView, rect }   what to list, and where the "/" is on the screen
//   onEvent  ('itemChoose', { index })
export function SlashMenu({ data, onEvent }) {
  const { slashView, rect } = data;
  const { itemList, index, mode, action, isLoading, isFailed } = slashView;
  const listRef = React.useRef(null);

  React.useEffect(() => {
    listRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [index, itemList]);

  // a query matching no action shows nothing: the author is writing text
  // that starts with "/"
  if (mode === SLASH_MODE_ACTION && itemList.length === 0) return null;

  const heightRoom = window.innerHeight - rect.bottom;
  const isAbove = heightRoom < 260 && rect.top > heightRoom;
  const style = {
    left: Math.max(8, Math.min(rect.left, window.innerWidth - 348)),
    ...(isAbove ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
  };

  return createPortal(
    <div className="lv-slash" style={style} onMouseDown={(event) => event.preventDefault()}>
      {mode === SLASH_MODE_ACTION ? null : (
        <div className="lv-slash-head">
          <span className="lv-slash-head-name">{action.label}</span>
          <span className="lv-slash-head-note">{isLoading ? 'Searching…' : slashView.param === '' ? (action.param.placeholder || '') : ''}</span>
        </div>
      )}
      <div className={`lv-slash-list${isLoading ? ' is-loading' : ''}`} ref={listRef}>
        {itemList.length === 0 ? (
          <div className="lv-slash-empty">
            {isLoading ? 'Searching…' : isFailed ? 'The list could not be read' : slashView.param === '' ? (action?.param?.placeholder || action?.param?.emptyText || 'Nothing matches') : (action?.param?.emptyText || 'Nothing matches')}
          </div>
        ) : itemList.map((item, itemIndex) => (
          <div
            key={item.id}
            className="lv-slash-item"
            data-active={itemIndex === index ? '' : undefined}
            onMouseDown={(event) => {
              event.preventDefault();
              onEvent('itemChoose', { index: itemIndex });
            }}
          >
            {mode === SLASH_MODE_ACTION ? <span className="lv-slash-item-name">/{item.id}</span> : null}
            <span className="lv-slash-item-label">{item.label}</span>
            <span className="lv-slash-item-detail">{item.detail}</span>
          </div>
        ))}
      </div>
      <div className="lv-slash-foot">↑ ↓ Enter choose · Esc or two spaces close</div>
    </div>,
    document.body,
  );
}
