import React from 'react';
import { createPortal } from 'react-dom';
import { FloatPanel } from '../comp/FloatPanel.js';
import './context-menu.css';

// The right-click menu, drawn: its entries at the pointer, each by its name
// with a line under it saying what it does, or why it cannot be done here.
// Design: code-mirror/doc/context-menu.md
//
//   data     { x, y, el, entryList }   el: the element the point lies on, or beside (a mark, a row): the menu goes
//                                  along with it when the page scrolls. absent: it stays where it was opened
//                                  (a menu that closes when the page scrolls). context-menu.js; of an entry, description may be left out,
//                                  icon may be an element, isDanger: what it does takes something away;
//                                  isChecked: one of a few states, marked where it is true;
//                                  groupLabel, isDividerBefore: a word, a line over it
//   config   { widthMin, isNoteShown }   isNoteShown: opened by a right click (the default)
//   onEvent  ('entryChoose', { name })
//            ('close')             Escape, a press outside, any other key
//
// The focus stays where it was: its keys are taken from the page while it is
// open (Up, Down, Home, End, Enter).
export function ContextMenu({ data, config, onEvent }) {
  const { x, y, el, entryList } = data;
  // the ways of a thing stand beside what each says: a little wider
  const { widthMin = entryList.some((entry) => entry.isChecked !== undefined) ? 380 : 310, isNoteShown = true } = config || {};
  const anchorRef = React.useRef(null);
  // the point goes where its element goes: as far from its corner as it was when the menu opened (its element taken
  // away meanwhile, drawn anew: it stays where it is)
  const startRef = React.useRef(null);
  React.useLayoutEffect(() => {
    if (!el) return undefined;
    const rect = el.getBoundingClientRect();
    startRef.current = { left: x - rect.left, top: y - rect.top };
    let frame = 0;
    const follow = () => {
      const anchor = anchorRef.current;
      if (anchor && el.isConnected) {
        const now = el.getBoundingClientRect();
        anchor.style.left = `${now.left + startRef.current.left}px`;
        anchor.style.top = `${now.top + startRef.current.top}px`;
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [el, x, y]);
  const [name, nameSet] = React.useState(null);
  const stateRef = React.useRef(null);
  stateRef.current = { name, entryList, onEvent };

  React.useEffect(() => {
    const keyHandle = (event) => {
      const { name: nameNow, entryList: list, onEvent: tell } = stateRef.current;
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
      const enabledList = list.filter((entry) => !entry.whyDisabled).map((entry) => entry.name);
      const index = enabledList.indexOf(nameNow);
      const count = enabledList.length;
      const next = {
        ArrowDown: enabledList[(index + 1) % count],
        ArrowUp: enabledList[(index <= 0 ? count : index) - 1],
        Home: enabledList[0],
        End: enabledList[count - 1],
      };
      const isMove = event.key in next;
      const isOwn = isMove || event.key === 'Enter' || event.key === 'Escape';
      if (isOwn) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (isMove) nameSet(next[event.key] ?? null);
      else if (event.key === 'Enter' && nameNow) tell('entryChoose', { name: nameNow });
      else tell('close', {});
    };
    document.addEventListener('keydown', keyHandle, true);
    return () => document.removeEventListener('keydown', keyHandle, true);
  }, []);

  // a press of the menu is the menu's: the text keeps its selection and its focus
  const pressOwn = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <>
      {createPortal(<span ref={anchorRef} className="lv-context-menu-anchor" style={{ left: x, top: y }} aria-hidden="true" />, document.body)}
      <FloatPanel config={{ anchorRef, className: 'lv-view-menu lv-context-menu', widthMin, widthMax: Math.max(widthMin, 360), isWhole: true, isPlaceHeld: true, label: 'What can be done with it' }} onEvent={() => onEvent('close', {})}>
        <div role="menu" onContextMenu={pressOwn} onMouseDown={pressOwn}>
          {entryList.map((entry) => (
            <React.Fragment key={entry.name}>
            {entry.isDividerBefore ? <div className="lv-context-menu-line" role="separator" /> : null}
            {entry.groupLabel ? <div className="lv-context-menu-group">{entry.groupLabel}</div> : null}
            <div
              className={`lv-view-menu-item${entry.name === name ? ' is-active' : ''}${entry.whyDisabled ? ' is-disabled' : ''}${entry.isDanger ? ' is-danger' : ''}`}
              role={entry.isChecked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={entry.isChecked}
              aria-disabled={entry.whyDisabled ? true : undefined}
              onMouseEnter={() => nameSet(entry.whyDisabled ? null : entry.name)}
              onMouseLeave={() => nameSet(null)}
              onClick={() => { if (!entry.whyDisabled) onEvent('entryChoose', { name: entry.name }); }}
            >
              <span className="lv-context-menu-icon">
                {entry.isChecked !== undefined ? (entry.isChecked ? <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg> : <span className="lv-context-menu-unchecked" />) : typeof entry.icon === 'string' ? <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={entry.icon} /></svg> : entry.icon}
              </span>
              <span className="lv-view-menu-text">
                <span className="lv-view-menu-label">{entry.label}</span>
                {entry.whyDisabled || entry.description ? <span className="lv-view-menu-description">{entry.whyDisabled || entry.description}</span> : null}
              </span>
            </div>
            </React.Fragment>
          ))}
          {isNoteShown ? <div className="lv-context-menu-note">Shift + right-click: the browser&apos;s own menu</div> : null}
        </div>
      </FloatPanel>
    </>
  );
}
