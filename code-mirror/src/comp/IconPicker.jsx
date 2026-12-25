import React from 'react';
import { FloatPanel } from './FloatPanel.js';
import { Icon } from './Icon.js';
import { iconFind } from './icon-set.js';

// The icon of a thing, chosen: a panel under the icon it has, all icons of the
// set in it, found by their words.
//
//   data     { value, nameDefault }   the icon it was given ('' for none); the one it has then
//   config   { anchorRef }
//   onEvent  ('iconChoose', { name })   name '': back to the one of its kind
//            ('close')
export function IconPicker({ data, config, onEvent }) {
  const { value = '', nameDefault } = data;
  const [query, querySet] = React.useState('');
  const fieldRef = React.useRef(null);
  const iconList = iconFind(query);
  React.useEffect(() => {
    // once the panel is placed and the editor has taken its own focus back
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => fieldRef.current?.focus({ preventScroll: true }));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const pressOf = (name) => ({
    onMouseDown: (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.button === 0) onEvent('iconChoose', { name });
    },
  });
  return (
    <FloatPanel config={{ anchorRef: config.anchorRef, className: 'lv-icon-picker', widthMin: 276, widthMax: 276, label: 'Its icon' }} onEvent={() => onEvent('close', {})}>
      <div className="lv-icon-picker-find">
        <Icon name="search" />
        <input
          ref={fieldRef}
          value={query}
          placeholder="Find an icon"
          aria-label="Find an icon"
          spellCheck={false}
          onChange={(event) => querySet(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Enter' && query.trim() && iconList.length > 0) {
              event.preventDefault();
              onEvent('iconChoose', { name: iconList[0].name });
            }
            // Escape is the panel's
            if (event.key !== 'Escape') event.stopPropagation();
          }}
        />
      </div>
      <div className="lv-icon-picker-grid" role="listbox" aria-label="Icons">
        {iconList.map((icon) => (
          <span key={icon.name} className={`lv-icon-picker-item${icon.name === value ? ' is-selected' : ''}`} role="option" aria-selected={icon.name === value} aria-label={icon.label} title={icon.label} {...pressOf(icon.name)}>
            <Icon name={icon.name} />
          </span>
        ))}
        {iconList.length === 0 ? <span className="lv-icon-picker-none">No icon is called so</span> : null}
      </div>
      <div className={`lv-icon-picker-default${value ? '' : ' is-selected'}`} role="button" {...pressOf('')}>
        <Icon name={nameDefault} />
        The icon of its kind
      </div>
    </FloatPanel>
  );
}
