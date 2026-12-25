// THE COMPACT VIEWS of a thing of a document, the same two for every component and built-in thing
// that offers them (a picture, a file, a code block, a text panel, a link). What they are is said
// here, once; how they are drawn is CompactView.js; so a label looks and behaves the same wherever it
// stands, and an icon too. Design: code-mirror/doc/mdx.md#compact-views
//
//   label   its mark and its name in a small frame in the line, as tall as its text: a press opens it
//   icon    a tile near square, larger than a label: a large mark (a picture: the picture itself,
//           small), its name under it, a line of facts (its kind, its size): a press opens it
//
// A thing offers them among its views (compDefine({ viewList: [..., VIEW_DEF.label, VIEW_DEF.icon] }),
// or the views of a built-in thing: a picture writes them in its alt text, a code block in its info).
// What a press opens is the thing's own (a picture large, the facts of a file and Open, the text of
// a text panel), in a panel floating under it (FloatPanel.js): nothing moves.
//
// Pure (no React): it loads in node.

export const VIEW_LABEL = 'label';
export const VIEW_ICON = 'icon';

// the entries a thing puts in its view list for them, so every one names and says them alike
export const VIEW_DEF = Object.freeze({
  label: Object.freeze({ name: VIEW_LABEL, label: 'Label', description: 'its name in the line; a press opens it' }),
  icon: Object.freeze({ name: VIEW_ICON, label: 'Icon', description: 'a tile with its mark and its name; a press opens it' }),
});

export const compactViewIs = (view) => view === VIEW_LABEL || view === VIEW_ICON;

// the kinds of files a mark is drawn for: by the end of the name first, then by the type
const FILE_KIND_LIST = Object.freeze([
  { kind: 'pdf', label: 'PDF document', extList: ['pdf'], typeRegex: /^application\/pdf$/ },
  { kind: 'doc', label: 'Document', extList: ['doc', 'docx', 'odt', 'rtf', 'pages'], typeRegex: /wordprocessing|msword|opendocument\.text|rtf/ },
  { kind: 'sheet', label: 'Spreadsheet', extList: ['xls', 'xlsx', 'xlsm', 'ods', 'csv', 'tsv', 'numbers'], typeRegex: /spreadsheet|ms-excel|csv/ },
  { kind: 'slides', label: 'Presentation', extList: ['ppt', 'pptx', 'odp', 'key'], typeRegex: /presentation|powerpoint/ },
  { kind: 'archive', label: 'Archive', extList: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'], typeRegex: /zip|compressed|x-tar|gzip|x-7z|x-rar/ },
  { kind: 'image', label: 'Picture', extList: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'heic', 'avif', 'tif', 'tiff'], typeRegex: /^image\// },
  { kind: 'audio', label: 'Sound', extList: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'], typeRegex: /^audio\// },
  { kind: 'video', label: 'Film', extList: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'], typeRegex: /^video\// },
  { kind: 'code', label: 'Code', extList: ['js', 'mjs', 'ts', 'jsx', 'tsx', 'py', 'json', 'yaml', 'yml', 'html', 'css', 'java', 'c', 'h', 'cpp', 'rs', 'go', 'sh', 'sql', 'xml', 'ipynb'], typeRegex: /json|javascript|x-python|xml|yaml/ },
  { kind: 'text', label: 'Text', extList: ['txt', 'md', 'mdx', 'log', 'tex'], typeRegex: /^text\// },
]);

// the end of a name after its last dot ('' for none, or one too long to be one)
export function fileExtOf(name) {
  const text = String(name ?? '');
  const at = text.lastIndexOf('.');
  if (at <= 0 || at === text.length - 1) return '';
  const ext = text.slice(at + 1).toLowerCase();
  return /^[a-z0-9]{1,8}$/.test(ext) ? ext : '';
}

// what a file is, by its name and its type -> { kind, label, short }
//   kind    pdf, doc, sheet, slides, archive, image, audio, video, code, text, or file
//   label   a few words: "PDF document"
//   short   what its mark says on an icon: the end of its name (DOCX), or a word of its kind
export function fileKindOf({ name, type } = {}) {
  const ext = fileExtOf(name);
  const typeText = String(type ?? '').toLowerCase();
  const found = FILE_KIND_LIST.find((one) => ext && one.extList.includes(ext))
    ?? FILE_KIND_LIST.find((one) => typeText && one.typeRegex.test(typeText));
  const short = ext ? ext.toUpperCase().slice(0, 4) : found?.kind === 'pdf' ? 'PDF' : '';
  return found ? { kind: found.kind, label: found.label, short } : { kind: 'file', label: 'File', short };
}

// a size in bytes, in words: 812 B, 52 KB, 3.4 MB ('' when none is known)
export function fileSizeText(size) {
  const value = Number(size);
  if (!Number.isFinite(value) || value < 0 || size === '' || size === null || size === undefined) return '';
  if (value < 1024) return `${value} B`;
  const unitList = ['KB', 'MB', 'GB', 'TB'];
  let shown = value / 1024;
  let index = 0;
  while (shown >= 1024 && index < unitList.length - 1) {
    shown /= 1024;
    index += 1;
  }
  return `${shown < 10 ? shown.toFixed(1).replace(/\.0$/, '') : Math.round(shown)} ${unitList[index]}`;
}

// the name of a file as an address says it: its last part, without what follows "?" or "#"
export function fileNameOf(src) {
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

// the line of facts of a file: its kind, its size
export const fileFactTextOf = ({ name, type, size } = {}) => [fileKindOf({ name, type }).label, fileSizeText(size)].filter(Boolean).join(' · ');
