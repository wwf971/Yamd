import { useRef, useState } from 'react';
import { compDefine, compPropRead, FloatPanel, useAssetUrl } from '../../src/comp-package/comp-api.js';
import './media.css';

// Picture, Video, Audio, FileCard: what a document shows of a file.
// Design: doc/README.md
//
//   <Picture src="asset:w7q3k2b6c5n" alt="the curl of a field" width={420} />
//   <Video src="talk.mp4" title="The talk" view="icon" />
//   <Audio src="https://example.org/a.mp3" title="Interview" />
//   <FileCard src="report.pdf" name="Report 2026" />
//
// src is an address as the document writes it: a url, or a name the host
// resolves (config.assetUrlGet, which may answer later: a signed address).
// The component asks for it with useAssetUrl and shows that it is waiting,
// or why there is nothing to show. It keeps nothing of its data.
//
// Each has two views: full (the thing itself), icon (a tile that opens it
// in a panel floating under it, so a document of many files stays short).

// the name of a file as an address says it: its last part, without what follows "?" or "#"
export function mediaNameOf(src) {
  const text = String(src ?? '').split(/[?#]/)[0];
  const tail = text.slice(Math.max(text.lastIndexOf('/'), text.lastIndexOf(':')) + 1);
  let name = tail || text;
  try {
    name = decodeURIComponent(name);
  } catch {
    // as written
  }
  return name;
}

const icon = (...childList) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{childList}</svg>
);
const ICON_BY_KIND = {
  picture: () => icon(<rect key="a" x="3" y="4" width="18" height="16" rx="3" />, <circle key="b" cx="9" cy="10" r="1.6" />, <path key="c" d="m5 18 5-5 3 3 2.5-2.5L20 18" />),
  video: () => icon(<rect key="a" x="3" y="5" width="18" height="14" rx="3" />, <path key="b" d="m10 9.5 4.5 2.5-4.5 2.5v-5Z" />),
  audio: () => icon(<path key="a" d="M9 17V6l10-2v11" />, <circle key="b" cx="6.5" cy="17" r="2.5" />, <circle key="c" cx="16.5" cy="15" r="2.5" />),
  file: () => icon(<path key="a" d="M7 3h7l4 4v14H7V3Z" />, <path key="b" d="M14 3v4h4" />, <path key="c" d="M10 13h5" />, <path key="d" d="M10 17h5" />),
};

const VIEW_LIST = [
  { name: 'full', label: 'Full', description: 'shown where it stands' },
  { name: 'icon', label: 'Icon', description: 'a tile that opens it' },
];

const PROP_SRC = { name: 'src', type: 'address', label: 'Address', default: '', description: 'where the file lies: a url, or a name the page resolves' };
const PROP_WIDTH = { name: 'width', type: 'number', label: 'Width', min: 16, step: 10, unit: 'px', emptyLabel: 'as wide as it is', description: 'how wide it is shown, in pixels; left empty, as wide as it is, up to the text' };

// what stands in place of the thing while its address is asked for, or when there is none
function MediaWait({ kind, name, address, isReadOnly }) {
  let says = 'Looking for it…';
  if (!address.isLoading) says = address.message || (isReadOnly ? 'It has no address' : 'It has no address yet: set one in its properties');
  return (
    <span className={`lvp-media-wait${address.isLoading ? ' is-loading' : ''}`}>
      <span className="lvp-media-glyph">{ICON_BY_KIND[kind]()}</span>
      {name ? <span className="lvp-media-name">{name}</span> : null}
      <span className="lvp-media-says">{says}</span>
    </span>
  );
}

// the icon view: a tile, and the thing in a panel floating under it while it is open
function MediaTile({ kind, name, says, children }) {
  const [isOpen, isOpenSet] = useState(false);
  const tileRef = useRef(null);
  return (
    <span className={`lvp-media-tile-holder${isOpen ? ' is-open' : ''}`}>
      <span
        ref={tileRef}
        className="lvp-media-tile"
        role="button"
        aria-expanded={isOpen}
        title={isOpen ? 'Close it' : 'Open it'}
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          isOpenSet((value) => !value);
        }}
      >
        <span className="lvp-media-glyph">{ICON_BY_KIND[kind]()}</span>
        <span className="lvp-media-name">{name}</span>
        {says ? <span className="lvp-media-says">{says}</span> : null}
      </span>
      {isOpen ? (
        <FloatPanel config={{ anchorRef: tileRef, className: 'lvp-media-panel', widthMin: 360, label: name }} onEvent={() => isOpenSet(false)}>
          {children}
        </FloatPanel>
      ) : null}
    </span>
  );
}

const widthStyle = (width) => (Number.isFinite(width) && width > 0 ? { width: `${width}px` } : undefined);

// ---- Picture ----

const picturePropList = [
  PROP_SRC,
  { name: 'alt', type: 'text', label: 'Says', default: '', description: 'what the picture shows, for whoever cannot see it' },
  { name: 'caption', type: 'text', label: 'Caption', default: '', description: 'a line under the picture' },
  PROP_WIDTH,
];

function Picture({ data, config }) {
  const { src, alt, caption, width } = compPropRead({ propDefineList: picturePropList }, data.props);
  const address = useAssetUrl(src, config);
  const name = alt || caption || mediaNameOf(src) || 'Picture';
  const picture = address.url
    ? <img className="lvp-media-picture" src={address.url} alt={alt} title={alt || undefined} style={widthStyle(width)} draggable={false} />
    : <MediaWait kind="picture" name={src ? name : ''} address={address} isReadOnly={config.isReadOnly} />;
  if (config.view === 'icon') {
    return (
      <MediaTile kind="picture" name={name} says={caption && caption !== name ? caption : ''}>
        {picture}
        {caption ? <div className="lvp-media-caption">{caption}</div> : null}
      </MediaTile>
    );
  }
  return (
    <figure className="lvp-media-figure">
      {picture}
      {caption && address.url ? <figcaption className="lvp-media-caption">{caption}</figcaption> : null}
    </figure>
  );
}

export const pictureDefine = compDefine(Picture, {
  label: 'Picture',
  description: 'a picture, with what it shows said in words and a caption',
  layout: 'block',
  viewList: VIEW_LIST,
  propDefineList: picturePropList,
  slashName: 'picture',
  slashAliasList: ['image', 'img'],
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Picture src="" alt="" />' } : undefined),
});

// ---- Video ----

const videoPropList = [PROP_SRC, { name: 'title', type: 'text', label: 'Title', default: '', description: 'what the film is' }, PROP_WIDTH];

function Video({ data, config }) {
  const { src, title, width } = compPropRead({ propDefineList: videoPropList }, data.props);
  const address = useAssetUrl(src, config);
  const name = title || mediaNameOf(src) || 'Film';
  const video = address.url
    ? <video className="lvp-media-video" src={address.url} title={title || undefined} style={widthStyle(width)} controls preload="metadata" />
    : <MediaWait kind="video" name={src ? name : ''} address={address} isReadOnly={config.isReadOnly} />;
  if (config.view === 'icon') return <MediaTile kind="video" name={name}>{video}</MediaTile>;
  return (
    <figure className="lvp-media-figure">
      {video}
      {title && address.url ? <figcaption className="lvp-media-caption">{title}</figcaption> : null}
    </figure>
  );
}

export const videoDefine = compDefine(Video, {
  label: 'Video',
  description: 'a film, played where it stands',
  layout: 'block',
  viewList: VIEW_LIST,
  propDefineList: videoPropList,
  slashName: 'video',
  slashAliasList: ['film', 'movie'],
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Video src="" title="" />' } : undefined),
});

// ---- Audio ----

const audioPropList = [PROP_SRC, { name: 'title', type: 'text', label: 'Title', default: '', description: 'what is heard' }];

function Audio({ data, config }) {
  const { src, title } = compPropRead({ propDefineList: audioPropList }, data.props);
  const address = useAssetUrl(src, config);
  const name = title || mediaNameOf(src) || 'Sound';
  const audio = address.url
    ? <audio className="lvp-media-audio" src={address.url} title={title || undefined} controls preload="none" />
    : <MediaWait kind="audio" name={src ? name : ''} address={address} isReadOnly={config.isReadOnly} />;
  if (config.view === 'icon') return <MediaTile kind="audio" name={name}>{audio}</MediaTile>;
  return (
    <div className="lvp-media-sound">
      {address.url ? <span className="lvp-media-sound-name"><span className="lvp-media-glyph">{ICON_BY_KIND.audio()}</span>{name}</span> : null}
      {audio}
    </div>
  );
}

export const audioDefine = compDefine(Audio, {
  label: 'Audio',
  description: 'sound, played where it stands',
  layout: 'block',
  viewList: VIEW_LIST,
  propDefineList: audioPropList,
  slashName: 'audio',
  slashAliasList: ['sound'],
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<Audio src="" title="" />' } : undefined),
});

// ---- FileCard ----

const fileCardPropList = [
  PROP_SRC,
  { name: 'name', type: 'text', label: 'Name', default: '', description: 'how it is called; left empty, the name of the file' },
  { name: 'says', type: 'text', label: 'Says', default: '', description: 'a few words about it' },
];

// a file of any kind, in a line: its name, and a way to open it
function FileCard({ data, config }) {
  const { src, name: nameGiven, says } = compPropRead({ propDefineList: fileCardPropList }, data.props);
  const address = useAssetUrl(src, config);
  const fileName = mediaNameOf(src);
  const name = nameGiven || fileName || 'File';
  if (!address.url) return <MediaWait kind="file" name={src ? name : ''} address={address} isReadOnly={config.isReadOnly} />;
  const isIcon = config.view === 'icon';
  return (
    <a
      className={`lvp-media-file${isIcon ? ' is-icon' : ''}`}
      href={address.url}
      target="_blank"
      rel="noopener noreferrer"
      download={fileName || undefined}
      title={isIcon ? [name, says].filter(Boolean).join(': ') : `Open ${name}`}
      // where the document is edited, a press puts the caret; the link is followed with Ctrl or Cmd
      onClick={(event) => {
        if (!config.isReadOnly && !(event.metaKey || event.ctrlKey)) event.preventDefault();
      }}
    >
      <span className="lvp-media-glyph">{ICON_BY_KIND.file()}</span>
      <span className="lvp-media-name">{name}</span>
      {!isIcon && says ? <span className="lvp-media-says">{says}</span> : null}
      {!isIcon && nameGiven && fileName && fileName !== nameGiven ? <span className="lvp-media-says">{fileName}</span> : null}
    </a>
  );
}

export const fileCardDefine = compDefine(FileCard, {
  label: 'File',
  description: 'a file of any kind, in a line: its name, and a way to open it',
  layout: 'inline',
  viewList: [
    { name: 'full', label: 'Full', description: 'its name, with a few words about it' },
    { name: 'icon', label: 'Icon', description: 'its name alone' },
  ],
  propDefineList: fileCardPropList,
  slashName: 'file',
  slashAliasList: ['attachment'],
  sourceDefaultCreate: ({ docFormat }) => (docFormat === 'mdx' ? { text: '<FileCard src="" name="" />' } : undefined),
});
