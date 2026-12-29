// The files of the test documents: what a host would keep somewhere else.
// The test page resolves a name ("asset:curl") to an address a moment later,
// as a host that has to ask for a signed address does.

// a picture: a small vector field, drawn as SVG
const PICTURE_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="640" height="400">',
  '<rect width="320" height="200" fill="hsl(212,60%,97%)"/>',
  ...[0, 1, 2, 3, 4].flatMap((row) => [0, 1, 2, 3, 4, 5, 6, 7].map((col) => {
    const x = 34 + col * 36;
    const y = 30 + row * 35;
    const angle = Math.atan2(y - 100, x - 160) + Math.PI / 2;
    const dx = Math.cos(angle) * 11;
    const dy = Math.sin(angle) * 11;
    return `<line x1="${(x - dx).toFixed(1)}" y1="${(y - dy).toFixed(1)}" x2="${(x + dx).toFixed(1)}" y2="${(y + dy).toFixed(1)}" stroke="hsl(212,70%,42%)" stroke-width="2" stroke-linecap="round"/>`
      + `<circle cx="${(x + dx).toFixed(1)}" cy="${(y + dy).toFixed(1)}" r="2.6" fill="hsl(212,70%,42%)"/>`;
  })),
  '</svg>',
].join('');

// half a second of a tone, as a WAV file
function beepUrlGet() {
  const rate = 8000;
  const count = rate / 2;
  const bytes = new Uint8Array(44 + count);
  const view = new DataView(bytes.buffer);
  const text = (offset, value) => { for (let index = 0; index < value.length; index += 1) bytes[offset + index] = value.charCodeAt(index); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + count, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, count, true);
  for (let index = 0; index < count; index += 1) bytes[44 + index] = 128 + Math.round(60 * Math.sin((index / rate) * 2 * Math.PI * 440) * (1 - index / count));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

const urlByName = {
  curl: () => `data:image/svg+xml,${encodeURIComponent(PICTURE_SVG)}`,
  beep: beepUrlGet,
  'notes.txt': () => `data:text/plain;charset=utf-8,${encodeURIComponent('Lecture notes\n\n1. Fields\n2. Their curl\n')}`,
};

// ---- files given to a test document: pasted, dropped, picked ----
// Kept in the memory of this page only, as a host would keep them somewhere:
// nothing is sent anywhere or written to a disk, and a reload forgets them.

const KEPT_PREFIX = 'given-';
const KEEP_MS = 900;
let keptCount = 0;
const keptUrlByName = new Map();

// LiveEditor config.fileTake of the bench: a moment later, the file by the
// name it is kept under. a file named "refuse…" is refused, to see that said
export function testFileTake(file) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (/^refuse/i.test(file.name || '')) {
        reject(new Error('This test page takes no file of that name'));
        return;
      }
      keptCount += 1;
      const name = `${KEPT_PREFIX}${keptCount}`;
      keptUrlByName.set(name, URL.createObjectURL(file));
      resolve({ src: `asset:${name}`, name: file.name, type: file.type, size: file.size });
      // (a check may say how long it takes: window.cmtFileKeepMs)
    }, Number(globalThis.cmtFileKeepMs) || KEEP_MS);
  });
}

// the address of a name of a test document: a url as it is; "asset:{name}" a
// moment later, or refused when the test page has no such file
export function testAssetUrlGet(src) {
  const text = String(src ?? '');
  if (!text.startsWith('asset:')) return text;
  const name = text.slice('asset:'.length);
  if (keptUrlByName.has(name)) return keptUrlByName.get(name);
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (urlByName[name]) resolve(urlByName[name]());
      else reject(new Error(name.startsWith(KEPT_PREFIX) ? 'Given to this page before it was loaded again: it was kept in its memory only' : `No file called ${name} here`));
    }, 350);
  });
}
