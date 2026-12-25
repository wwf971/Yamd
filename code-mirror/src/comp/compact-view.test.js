import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEW_DEF, compactViewIs, fileExtOf, fileFactTextOf, fileKindOf, fileNameOf, fileSizeText } from './compact-view.js';
import { FILE_LINK, fileLinkNameGet, fileLinkTextBuild } from '../builtin/file/file-options.js';

test('the compact views: two, the same for everything that offers them', () => {
  assert.deepEqual([VIEW_DEF.label.name, VIEW_DEF.icon.name], ['label', 'icon']);
  assert.equal(compactViewIs('label') && compactViewIs('icon'), true);
  assert.equal(compactViewIs('full') || compactViewIs('card') || compactViewIs(''), false);
});

test('what a file is, by the end of its name first, then by its type', () => {
  assert.deepEqual(fileKindOf({ name: 'Report 2026.pdf' }), { kind: 'pdf', label: 'PDF document', short: 'PDF' });
  assert.deepEqual(fileKindOf({ name: 'budget.XLSX', type: 'application/octet-stream' }), { kind: 'sheet', label: 'Spreadsheet', short: 'XLSX' });
  assert.equal(fileKindOf({ name: 'notes', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }).kind, 'doc');
  assert.equal(fileKindOf({ name: 'deck.pptx' }).kind, 'slides');
  assert.equal(fileKindOf({ name: 'a.tar.gz' }).kind, 'archive');
  assert.deepEqual(fileKindOf({ name: 'data.unknownext' }), { kind: 'file', label: 'File', short: '' });
  assert.deepEqual(fileKindOf({ name: 'x', type: 'application/pdf' }), { kind: 'pdf', label: 'PDF document', short: 'PDF' });
  assert.equal(fileExtOf('.hidden'), '');
  assert.equal(fileExtOf('a.'), '');
});

test('a size in words; a name from an address; the line of facts', () => {
  assert.equal(fileSizeText(812), '812 B');
  assert.equal(fileSizeText(52310), '51 KB');
  assert.equal(fileSizeText(3.4 * 1024 * 1024), '3.4 MB');
  assert.equal(fileSizeText(2 * 1024), '2 KB');
  assert.equal(fileSizeText(undefined), '');
  assert.equal(fileNameOf('https://example.org/files/Report%202026.pdf?x=1'), 'Report 2026.pdf');
  assert.equal(fileNameOf('asset:w7q3k2b6c5n'), 'w7q3k2b6c5n');
  assert.equal(fileFactTextOf({ name: 'a.pdf', size: 2048 }), 'PDF document · 2 KB');
});

test('a file in an MDX document: its text as a host writes it, its name', () => {
  assert.equal(fileLinkTextBuild({ title: 'Report "final".pdf', src: 'asset:w7q3k2b6c5n', type: 'application/pdf', size: 52310 }),
    `<${FILE_LINK} title="Report &quot;final&quot;.pdf" src="asset:w7q3k2b6c5n" type="application/pdf" size={52310} />`);
  assert.equal(fileLinkTextBuild({ title: 'a.zip', src: 'a.zip', view: 'icon' }), '<FileLink title="a.zip" src="a.zip" view="icon" />');
  assert.equal(fileLinkTextBuild({ title: 'a.zip', src: 'a.zip', view: 'label' }), '<FileLink title="a.zip" src="a.zip" />', 'the label is the default: written by saying nothing');
  assert.equal(fileLinkNameGet({ title: '', src: 'https://x.org/b.docx' }), 'b.docx');
});
