import React from 'react';
import { createPortal } from 'react-dom';
import { SLASH_MODE_ACTION } from './slash-grammar.js';

// The slash menu: the actions matching what was typed after "/", or the
// items of the parameter of an action. It draws the state and nothing
// else: the keys are the editor's (slash-state.js). A list asked of
// somewhere else says that it is searching, the list it had kept under it.
//
//   data     { slashView, rect, rectGet }   what to list, and where the "/" is on the screen; rectGet: where it is
//                                  now (asked every frame: the menu goes along when the page scrolls)
//   onEvent  ('itemChoose', { index })
export function SlashMenu({ data, onEvent }) {
  const { slashView, rectGet } = data;
  const [rect, rectSet] = React.useState(data.rect);
  React.useLayoutEffect(() => {
    rectSet(data.rect);
    if (!rectGet) return undefined;
    let frame = 0;
    const follow = () => {
      const now = rectGet();
      if (now) rectSet((held) => (held.left === now.left && held.top === now.top && held.bottom === now.bottom ? held : { left: now.left, top: now.top, bottom: now.bottom }));
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [data.rect, rectGet]);
  const { itemList, index, mode, action, isLoading, isFailed } = slashView;
  const listRef = React.useRef(null);
  const sideRef = React.useRef(null);

  React.useEffect(() => {
    listRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [index, itemList]);

  // a query matching no action shows nothing: the author is writing text
  // that starts with "/"
  if (mode === SLASH_MODE_ACTION && itemList.length === 0) return null;

  // over the line or under it, where the window has the room: settled as it opens (again in a window of another
  // height), so that it does not jump to the other side while the page scrolls
  if (sideRef.current?.height !== window.innerHeight) {
    const heightRoom = window.innerHeight - rect.bottom;
    sideRef.current = { height: window.innerHeight, isAbove: heightRoom < 260 && rect.top > heightRoom };
  }
  const { isAbove } = sideRef.current;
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
