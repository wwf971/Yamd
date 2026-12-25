import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { fileNameOfTitle, pictureTitledGet, pngTitleGet } from './picture-title.js';

const chunk = (kind, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length);
  head.write(kind, 4, 'latin1');
  return Buffer.concat([head, data, Buffer.alloc(4)]);
};
// the chunks around a title: the title stands before or after the pixels
const png = (...textList) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', Buffer.alloc(13)), chunk('IDAT', Buffer.alloc(40000, 7)), ...textList, chunk('IEND', Buffer.alloc(0))]);
const zero = Buffer.from([0]);
const iTXt = (keyword, text, { isCompressed = false, language = '' } = {}) => chunk('iTXt', Buffer.concat([Buffer.from(keyword), zero, Buffer.from([isCompressed ? 1 : 0, 0]), Buffer.from(language), zero, zero, isCompressed ? deflateSync(Buffer.from(text)) : Buffer.from(text)]));
const bytesOf = (buffer) => new Uint8Array(buffer);

test('file-take-8: the title of a PNG is read, however it is kept; none where there is none', async () => {
  assert.equal(await pngTitleGet(bytesOf(png(iTXt('Title', '20261219_21090000+09 見本')))), '20261219_21090000+09 見本');
  assert.equal(await pngTitleGet(bytesOf(png(iTXt('Title', 'a long one', { isCompressed: true, language: 'en' })))), 'a long one');
  assert.equal(await pngTitleGet(bytesOf(png(chunk('tEXt', Buffer.concat([Buffer.from('Title'), zero, Buffer.from('caf\u00e9', 'latin1')]))))), 'caf\u00e9');
  assert.equal(await pngTitleGet(bytesOf(png(chunk('zTXt', Buffer.concat([Buffer.from('Title'), zero, zero, deflateSync(Buffer.from('squeezed'))]))))), 'squeezed');
  // another keyword before it; one that only begins alike; no title; cut short; no PNG
  assert.equal(await pngTitleGet(bytesOf(png(iTXt('Comment', 'no'), iTXt('Titles', 'no'), iTXt('Title', 'yes')))), 'yes');
  assert.equal(await pngTitleGet(bytesOf(png(iTXt('Comment', 'no')))), '');
  assert.equal(await pngTitleGet(bytesOf(png(iTXt('Title', 'yes')).subarray(0, 200))), '');
  assert.equal(await pngTitleGet(bytesOf(Buffer.from('no picture'))), '');
});

test('file-take-8: a title made the name of a file', () => {
  assert.equal(fileNameOfTitle('20261219_21090000+09'), '20261219_21090000+09.png');
  assert.equal(fileNameOfTitle('shot.PNG'), 'shot.png');
  assert.equal(fileNameOfTitle('photo.jpg'), 'photo.png', 'what is pasted is a PNG');
  assert.equal(fileNameOfTitle('v1.2 of it'), 'v1.2 of it.png');
  assert.equal(fileNameOfTitle('..\\a/b:c*d?"<e>|f\ng '), 'a b c d e f g.png');
  assert.equal(fileNameOfTitle(' .. '), '');
  assert.equal(fileNameOfTitle('x'.repeat(500)).length, 164);
});

test('file-take-8: a picture pasted takes its title as its name; a file with a name of its own keeps it', async () => {
  const titled = png(iTXt('Title', '20261219_21090000+09'));
  const given = new File([titled], 'image.png', { type: 'image/png' });
  const taken = await pictureTitledGet(given);
  assert.equal(taken.name, '20261219_21090000+09.png');
  assert.equal(taken.type, 'image/png');
  assert.deepEqual(Buffer.from(await taken.arrayBuffer()), titled, 'its bytes as they were');
  const own = new File([titled], 'mine.png', { type: 'image/png' });
  assert.equal(await pictureTitledGet(own), own);
  const bare = new File([png()], 'image.png', { type: 'image/png' });
  assert.equal(await pictureTitledGet(bare), bare);
  const broken = new File([png(iTXt('Title', 'x', { isCompressed: true }).subarray(0, 22), Buffer.alloc(9))], 'image.png', { type: 'image/png' });
  assert.equal((await pictureTitledGet(broken)).name, 'image.png');
});
