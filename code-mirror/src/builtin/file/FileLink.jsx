import React from 'react';
import { compPropRead } from '../../comp/comp-define.js';
import { COMPACT_MARK, CompactButton, CompactIcon, CompactLabel, CompactPanel, FileMark } from '../../comp/CompactView.js';
import { hostFileBoxOpen, hostFileOf, hostFileShowOf } from '../../comp/host-file.js';
import { VIEW_ICON, fileFactTextOf, fileKindOf, fileNameOf, fileSizeText } from '../../comp/compact-view.js';
import { fileLinkNameGet, fileLinkPropDefineList } from './file-options.js';

// A file of any kind, in the line (a document, a spreadsheet, a deck, an archive): its label or
// its icon, the compact views every thing shares (comp/compact-view.js). Design: ./file.md
//
//   <FileLink title="Report 2026.pdf" src="asset:w7q3k2b6c5n" type="application/pdf" size={52310} />
//
// Its views:
//   label (default)  its mark (in the color of its kind) and its name, in the line
//   icon             a tile: its mark large with its kind written on it (PDF, DOCX), its name,
//                    its kind and its size
// A press on either opens a panel under it: what the file is, and Open; Ctrl or Cmd + press opens
// it at once. Opening is asked of the document (linkOpen): the host knows where its files lie
// (asset:… is the host's), and one that answers nothing gets a new tab for an address of the web.
//
// A file the host keeps (comp/host-file.js): the head of the panel says its name as the host
// does, with the host's ⋯ after Open; where the host shows what a file of its kind holds
// (hostFile.isShown), the panel shows it under the facts.
//
// Alone in a box (a cell of a grid), a file the host keeps is shown by the host where it says so
// (hostFile.boxOpen): a press opens what the host opens, and no panel.
//
//   data     { props: { title, src, type, size, view } }
//   config   { view, isReadOnly, isBoxAlone }
//   onEvent  ('linkOpen', { href })

export function FileLink({ data, config, onEvent }) {
  const { title, src, type, size } = compPropRead({ propDefineList: fileLinkPropDefineList }, data.props);
  const address = String(src || '').trim();
  const name = fileLinkNameGet({ title, src: address });
  const [isOpen, isOpenSet] = React.useState(false);
  const anchorRef = React.useRef(null);
  const nameShown = name || 'No file yet';
  const open = () => {
    if (address) onEvent('linkOpen', { href: address });
  };
  const press = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    if ((event.metaKey || event.ctrlKey) && address) open();
    // alone in a box (a cell of a grid), a file the host keeps: the host shows it its own way, where it does
    else if (config.isBoxAlone && hostFileBoxOpen(hostFileOf(config.liveConfig, address), address, { name })) isOpenSet(false);
    else isOpenSet((value) => !value);
  };
  const fact = fileFactTextOf({ name, type, size });
  const hint = address ? `${[nameShown, fact].filter(Boolean).join(': ')}. Press to see it, Ctrl or Cmd + press to open it` : 'It has no address yet: set one in its properties';
  const common = { ref: anchorRef, name: nameShown, isNameEmpty: !name, isOpen, hint, onPress: press, src: address };
  const shown = config.view === VIEW_ICON
    // its kind is written on its mark: under its name, its size (its kind where no size is known)
    ? <CompactIcon {...common} mark={<FileMark name={name} type={type} isLarge />} sub={fileSizeText(size) || fileKindOf({ name, type }).label} />
    : <CompactLabel {...common} mark={<FileMark name={name} type={type} />} />;
  const fileName = fileNameOf(address);
  const hostFile = hostFileOf(config.liveConfig, address);
  const hostData = { src: address, name: title ?? '', isReadOnly: config.isReadOnly };
  const ShowComp = isOpen ? hostFileShowOf(hostFile, address, { name, type }) : null;
  return (
    <>
      {shown}
      {isOpen ? (
        <CompactPanel
          anchorRef={anchorRef}
          mark={<FileMark name={name} type={type} />}
          name={nameShown}
          isNameEmpty={!name}
          isShowing={Boolean(ShowComp)}
          onClose={() => isOpenSet(false)}
          // the name it has in this document (its title), not the name of the file
          onNameSet={config.isReadOnly ? undefined : (text) => onEvent('propsChange', { props: { title: text } })}
          nameNode={hostFile?.NameComp ? <hostFile.NameComp {...hostData} /> : null}
          tool={(
            <>
              <CompactButton label="Open" mark={COMPACT_MARK.open()} isDisabled={!address} disabledWhy="It has no address yet: set one in its properties" onPress={() => { isOpenSet(false); open(); }} />
              {hostFile?.MenuComp ? <hostFile.MenuComp {...hostData} place="panel" onClose={() => isOpenSet(false)} /> : null}
            </>
          )}
        >
          <div className="lv-compact-fact">{fileKindOf({ name, type }).label}{size !== undefined && size !== null && size !== '' ? ` · ${fileSizeText(size)}` : ''}</div>
          {fileName && name && fileName !== name && !/^[0-9a-z]{6,32}$/.test(fileName) ? <div className="lv-compact-fact">{fileName}</div> : null}
          {/^https?:\/\//i.test(address) ? <div className="lv-compact-fact">{address}</div> : null}
          {ShowComp ? <div className="lv-compact-show"><ShowComp src={address} name={name} type={type} size={size} /></div> : null}
        </CompactPanel>
      ) : null}
    </>
  );
}
