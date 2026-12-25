import React from 'react';
import { FloatPanel } from '../../comp/FloatPanel.js';
import { CopyButton } from '../../comp/CopyButton.js';
import { TextInPlace } from '../../comp/TextInPlace.js';
import { compPropRead } from '../../comp/comp-define.js';
import { LABEL_ICON, LabelBox, LabelButton, LabelChip } from './LabelView.jsx';
import { LABEL_VIEW_EXPANDED, URL_LINK_EDIT_FIELDS, urlLinkPropDefineList, urlNameGet, urlOpenableIs } from './label-options.js';

// A URL: an address with a title. Design: ./label.md
//
//   <UrlLink title="React docs" url="https://react.dev" />
//
// Its views:
//   label      its title (or the name of its site) in the line; a press opens
//              a panel under it, a line each: its title with Open, its address
//              with Copy, both typed there; Ctrl or Cmd + press follows it at
//              once. The button at the end of the label copies the address
//   expanded   its title on a line of its own, with Open and Copy; its address under it;
//              a press on either types it where it stands
//
// Following it is asked of the document (linkOpen): the host decides, and a
// host that answers nothing gets a new tab of the browser. Only addresses of
// the web and of mail are followed. Its title and address may be set in its
// Properties too.
//
//   data     { props: { title, url, view } }
//   config   { view, editMode, isReadOnly }
//   onEvent  ('editOpen', { mode: 'fields' }) ('editEnd') ('propsChange', { props })
//            ('linkOpen', { href })

export function UrlLink({ data, config, onEvent }) {
  const { title, url } = compPropRead({ propDefineList: urlLinkPropDefineList }, data.props);
  const address = String(url || '').trim();
  const isEditable = !config.isReadOnly;
  const isEditing = isEditable && config.editMode === URL_LINK_EDIT_FIELDS;
  const isExpanded = config.view === LABEL_VIEW_EXPANDED;
  // where the document is only read, the panel a reader opened
  const [isOpen, isOpenSet] = React.useState(false);
  const anchorRef = React.useRef(null);
  // what is typed and not written yet: { title, url }, each only once typed
  const [draft, draftSet] = React.useState({});
  const draftRef = React.useRef(draft);
  draftRef.current = draft;
  // the field the edit starts in: the one pressed, else the address while it has none
  const fieldFirstRef = React.useRef('');

  const draftWrite = () => {
    const props = {};
    if (draftRef.current.title !== undefined && draftRef.current.title.trim() !== (title || '')) props.title = draftRef.current.title.trim();
    if (draftRef.current.url !== undefined && draftRef.current.url.trim() !== address) props.url = draftRef.current.url.trim();
    draftRef.current = {};
    draftSet({});
    if (Object.keys(props).length > 0) onEvent('propsChange', { props });
  };
  // the edit left by the text (the caret put elsewhere): what was typed is written
  const draftWriteRef = React.useRef(draftWrite);
  draftWriteRef.current = draftWrite;
  React.useEffect(() => {
    if (!isEditing) return undefined;
    return () => {
      fieldFirstRef.current = '';
      draftWriteRef.current();
    };
  }, [isEditing]);

  const close = () => {
    if (!isEditing) {
      isOpenSet(false);
      return;
    }
    draftWrite();
    onEvent('editEnd', {});
  };
  const fieldKey = (key) => {
    if (key === 'Escape') {
      draftRef.current = {};
      draftSet({});
      onEvent('editEnd', {});
    } else {
      close();
    }
  };

  // what is shown follows what is typed: Open goes where the field says
  const titleNow = draft.title ?? title ?? '';
  const addressNow = (draft.url ?? address).trim();
  const isOpenable = urlOpenableIs(addressNow);
  const follow = () => {
    if (isEditing) draftWrite();
    if (isOpenable) onEvent('linkOpen', { href: addressNow });
  };
  const followWhy = addressNow ? 'Only addresses of the web (https://…) and of mail are opened' : 'It has no address yet';
  const name = title || urlNameGet(address);
  const nameShown = name || 'No address yet';
  const isFirst = (field) => (fieldFirstRef.current || (address ? '' : 'url')) === field;

  const field = (fieldName, value, placeholder) => (
    // what is typed is the draft of the component (the label does not change at
    // every letter); Enter writes it and goes on, leaving it writes it
    <TextInPlace
      kind={fieldName}
      label={fieldName === 'url' ? 'Its address' : 'Its title'}
      value={value}
      placeholder={placeholder}
      isFocused={isFirst(fieldName)}
      onDraft={(text) => draftSet((now) => ({ ...now, [fieldName]: text }))}
      onLeave={draftWrite}
      onKey={fieldKey}
    />
  );
  const titleField = () => field('title', titleNow, urlNameGet(addressNow) || 'Title');
  const addressField = () => field('url', draft.url ?? address, 'https://…');

  const editPress = (fieldName) => (event) => {
    if (event.button !== 0 || !isEditable || isEditing) return;
    // Ctrl or Cmd + press on the address follows it
    if (fieldName === 'url' && (event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    event.stopPropagation();
    fieldFirstRef.current = fieldName;
    onEvent('editOpen', { mode: URL_LINK_EDIT_FIELDS });
  };

  const openButton = <LabelButton icon={LABEL_ICON.open} label="Open" isDisabled={!isOpenable} disabledWhy={followWhy} onPress={follow} />;
  const copyWhat = { text: addressNow, what: 'the address', isDisabled: !addressNow, disabledWhy: followWhy };
  const copyButton = <CopyButton {...copyWhat} isWordShown />;
  // the address, as written; followed by a click where the document is only
  // read, by Ctrl or Cmd + click where it is edited, as a link of the text is
  const addressLine = address
    ? (
      <span
        className={`lv-label-address${isOpenable ? ' is-openable' : ''}`}
        title={isOpenable ? (isEditable ? 'Press to type it, Ctrl or Cmd + click to open it' : 'Open it') : followWhy}
        onMouseDown={(event) => {
          if (event.button !== 0 || !isOpenable) return;
          if (isEditable && !(event.metaKey || event.ctrlKey)) return;
          event.preventDefault();
          event.stopPropagation();
          follow();
        }}
      >
        {address}
      </span>
    )
    : <span className="lv-label-empty">{isEditable ? 'Press to type its address' : 'It has no address'}</span>;

  if (isExpanded) {
    return (
      <LabelBox
        icon={LABEL_ICON.link}
        title={isEditing ? titleField() : nameShown}
        isTitleEmpty={!isEditing && !name}
        headTool={<>{openButton}{copyButton}</>}
        isEditing={isEditing}
        onTitlePress={editPress('title')}
        onPress={editPress('url')}
      >
        {isEditing ? addressField() : addressLine}
      </LabelBox>
    );
  }
  const press = (event) => {
    if (event.button !== 0) return;
    if ((event.metaKey || event.ctrlKey) && isOpenable) follow();
    else if (isEditing) close();
    else if (isEditable) onEvent('editOpen', { mode: URL_LINK_EDIT_FIELDS });
    else isOpenSet((value) => !value);
  };
  const isShown = isEditing || isOpen;
  return (
    <>
      <LabelChip
        ref={anchorRef}
        icon={LABEL_ICON.link}
        title={nameShown}
        isTitleEmpty={!name}
        isOpen={isShown}
        hint={isOpenable ? `${address}: press to see it${isEditable ? ' and change it' : ''}, Ctrl or Cmd + press to open it` : followWhy}
        onPress={press}
        tail={address ? <CopyButton {...copyWhat} /> : null}
      />
      {isShown ? (
        // its mark is on the label right over it: the two lines start at one edge
        <FloatPanel config={{ anchorRef, className: 'lv-label-panel lv-url-panel', widthMin: 380, label: nameShown }} onEvent={close}>
          <span className={`lv-url-panel-title${!isEditing && !name ? ' is-empty' : ''}`}>{isEditing ? titleField() : nameShown}</span>
          {openButton}
          <span className="lv-url-panel-address">{isEditing ? addressField() : addressLine}</span>
          {copyButton}
        </FloatPanel>
      ) : null}
    </>
  );
}
