// The name of a picture pasted. A clipboard has no place for one: the browser calls
// every picture it takes from there "image.png". What put the picture there may have
// kept its name in it, as the Title of its PNG (the keyword the PNG specification
// names for it), and the browser hands over the very bytes of that PNG: the name is
// read there. Design: code-mirror/doc/file-take.md#the-name-of-a-picture-pasted
//
//   pictureTitledGet(file) -> Promise<File>   the same file under its title, or as it
//                                             is: a name of its own, no PNG, no title

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const TITLE_KEYWORD = 'Title';
const TITLE_LENGTH_MAX = 160;
// what a browser calls a picture of the clipboard
const NAME_OF_BROWSER = /^(?:image\.png)?$/i;

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// the title a PNG keeps ('' when none): of a tEXt (Latin-1), a zTXt (the same,
// compressed) or an iTXt (UTF-8, compressed or not)
export async function pngTitleGet(bytes) {
  if (!PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return '';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = PNG_SIGNATURE.length; at + 12 <= bytes.length;) {
    const length = view.getUint32(at);
    const kind = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + length);
    at += 12 + length;
    if (data.length < length || kind === 'IEND') break;
    if (!['tEXt', 'zTXt', 'iTXt'].includes(kind)) continue;
    const end = data.indexOf(0);
    if (end < 0 || String.fromCharCode(...data.subarray(0, end)) !== TITLE_KEYWORD) continue;
    const rest = data.subarray(end + 1);
    if (kind === 'tEXt') return new TextDecoder('latin1').decode(rest);
    if (kind === 'zTXt') return new TextDecoder('latin1').decode(await inflate(rest.subarray(1)));
    // compressed or not, how; a language and the keyword in it, each ended by 0
    let from = 2;
    for (let count = 0; count < 2; count += 1) from = rest.indexOf(0, from) + 1;
    if (from === 0) return '';
    return new TextDecoder().decode(rest[0] === 1 ? await inflate(rest.subarray(from)) : rest.subarray(from));
  }
  return '';
}

// a title as the name of a PNG: one line, nothing a file name cannot hold; '' when nothing is left
export function fileNameOfTitle(title) {
  const name = String(title ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ')
    .replace(/\.(?:png|jpe?g|webp|gif|bmp)\s*$/i, '').replace(/^[ .]+|[ .]+$/g, '');
  return name ? `${[...name].slice(0, TITLE_LENGTH_MAX).join('').trimEnd()}.png` : '';
}

export async function pictureTitledGet(file) {
  if (file?.type !== 'image/png' || !NAME_OF_BROWSER.test(file.name ?? '')) return file;
  let name = '';
  try {
    name = fileNameOfTitle(await pngTitleGet(new Uint8Array(await file.arrayBuffer())));
  } catch {
    // a title that cannot be read is none: the picture is taken as it is
  }
  return name ? new File([file], name, { type: file.type, lastModified: file.lastModified }) : file;
}
