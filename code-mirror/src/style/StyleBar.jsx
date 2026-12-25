import React from 'react';

// The style bar: a row of buttons floating above the text the caret is in
// (or the selection), below it when there is no room above. It takes no
// room in the text, so nothing moves when it comes and goes.
// Design: code-mirror/doc/style.md#the-bar
//
//   data     { barView, place }   what it shows (style-command.js
//                                 styleBarViewGet) and where: { left, top, isBelow }
//                                 relative to the editor
//   onEvent  ('styleToggle', { name })     ('headingSet', { level })
//            ('linkHrefSet', { href })     ('linkApply', { href })
//            ('linkRemove')  ('linkOpen')  ('linkEditEnd')   the field left: the
//                                          caret back in the text
//
// A press on a button never takes the focus from the text. The field of an
// address takes it while it is typed in: Enter writes the address, Escape
// leaves it as it was.
export function StyleBar({ data, onEvent }) {
  const { barView, place } = data;
  const { styleList, link, isLinkable, heading } = barView;
  const [isLinkEditing, isLinkEditingSet] = React.useState(false);
  const [draft, draftSet] = React.useState('');
  const fieldRef = React.useRef(null);
  const linkKey = link ? `${link.from}:${link.href}` : '';
  const editCountRef = React.useRef(barView.linkEditCount);

  // the field shows the address of the link the caret is in, anew for every link
  React.useEffect(() => {
    draftSet(link ? link.href : '');
    if (!link) isLinkEditingSet(false);
  }, [linkKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mod-k: the field opened and focused
  React.useEffect(() => {
    if (barView.linkEditCount === editCountRef.current) return;
    editCountRef.current = barView.linkEditCount;
    isLinkEditingSet(true);
    requestAnimationFrame(() => fieldRef.current?.focus());
  }, [barView.linkEditCount]);

  const press = (eventType, eventData) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    onEvent(eventType, eventData);
  };

  const isFieldShown = Boolean(link) || isLinkEditing;
  const fieldCommit = () => {
    const href = draft.trim();
    if (link) {
      if (href !== link.href) onEvent('linkHrefSet', { href });
      else onEvent('linkEditEnd', {});
    } else if (href !== '') {
      onEvent('linkApply', { href });
    } else {
      onEvent('linkEditEnd', {});
    }
    isLinkEditingSet(false);
  };

  return (
    <div
      className={`lv-bar${place.isBelow ? ' is-below' : ''}`}
      style={{ left: place.left, top: place.top }}
      onMouseDown={(event) => {
        if (event.target !== fieldRef.current) event.preventDefault();
      }}
    >
      {heading ? (
        <span className="lv-bar-group" role="group" aria-label="Heading level">
          {[1, 2, 3].concat(heading.level > 3 ? [heading.level] : []).map((level) => (
            <span
              key={level}
              className="lv-bar-button lv-bar-button-text"
              role="button"
              aria-pressed={heading.level === level}
              title={`Heading ${level}`}
              onMouseDown={press('headingSet', { level })}
            >
              H{level}
            </span>
          ))}
          <span className="lv-bar-button lv-bar-button-text" role="button" title="Paragraph" onMouseDown={press('headingSet', { level: 0 })}>
            ¶
          </span>
        </span>
      ) : null}
      {styleList.length > 0 || (isLinkable && !isFieldShown) ? <span className="lv-bar-group" role="group" aria-label="Style">
        {styleList.map((style) => (
          <span
            key={style.name}
            className="lv-bar-button"
            role="button"
            aria-pressed={style.isOn}
            aria-disabled={style.isDisabled || undefined}
            title={`${style.label}${style.key ? ` (${keyTextGet(style.key)})` : ''}`}
            onMouseDown={style.isDisabled ? (event) => event.preventDefault() : press('styleToggle', { name: style.name })}
          >
            <BarIcon pathList={style.icon} />
          </span>
        ))}
        {isLinkable && !isFieldShown ? (
          <span
            className="lv-bar-button"
            role="button"
            title={`Link (${keyTextGet('Mod-k')})`}
            onMouseDown={(event) => {
              event.preventDefault();
              isLinkEditingSet(true);
              draftSet('');
              requestAnimationFrame(() => fieldRef.current?.focus());
            }}
          >
            <BarIcon pathList={ICON_LINK} />
          </span>
        ) : null}
      </span> : null}
      {isFieldShown ? (
        <span className="lv-bar-group lv-bar-link" role="group" aria-label="Link">
          <span className="lv-bar-link-icon"><BarIcon pathList={ICON_LINK} /></span>
          <input
            ref={fieldRef}
            className="lv-bar-field"
            value={draft}
            placeholder={link ? 'Address' : 'Paste or type an address'}
            spellCheck={false}
            onChange={(event) => draftSet(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                fieldCommit();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                draftSet(link ? link.href : '');
                isLinkEditingSet(false);
                onEvent('linkEditEnd', {});
              }
            }}
          />
          {link ? (
            <>
              <span className="lv-bar-button" role="button" title="Open the link" onMouseDown={press('linkOpen', {})}>
                <BarIcon pathList={ICON_OPEN} />
              </span>
              <span className="lv-bar-button" role="button" title="Remove the link, keep its text" onMouseDown={press('linkRemove', {})}>
                <BarIcon pathList={ICON_UNLINK} />
              </span>
            </>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

function BarIcon({ pathList }) {
  return (
    <svg className="lv-bar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {(pathList || []).map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

const ICON_LINK = ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'];
const ICON_UNLINK = ['m18.84 12.25 1.72-1.71h-.02a5.004 5.004 0 0 0-.12-7.07 5.006 5.006 0 0 0-6.95 0l-1.72 1.71', 'm5.17 11.75-1.71 1.71a5.004 5.004 0 0 0 .12 7.07 5.006 5.006 0 0 0 6.95 0l1.71-1.71', 'M8 2v3', 'M2 8h3', 'M16 22v-3', 'M22 16h-3'];
const ICON_OPEN = ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'];

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

function keyTextGet(key) {
  return key.replace('Mod-', isMac ? '⌘' : 'Ctrl+').replace('Shift-', isMac ? '⇧' : 'Shift+').replace(/-?([a-z])$/, (match, letter) => letter.toUpperCase());
}
