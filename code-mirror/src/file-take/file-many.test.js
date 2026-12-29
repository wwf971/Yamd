// Several files taken together by the host, and a part of the page that takes files itself
// (code-mirror/doc/behavior/file-take.md: file-take-11, file-take-12). What is decided without a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FILE_MANY_DROPPED, FILE_MANY_EACH, FILE_MANY_TEXT, fileManyAnswerRead, fileManyAskedIs } from './file-take.js';
import { liveConfigBuild } from '../live-config.js';
import { testStateBuild } from '../test-util.js';

test('file-take-11: what a host answers when asked to take several files together', () => {
  assert.deepEqual(fileManyAnswerRead({ text: ' <Stack count={3} /> ' }), { kind: FILE_MANY_TEXT, text: '<Stack count={3} />' });
  assert.deepEqual(fileManyAnswerRead({ isDropped: true }), { kind: FILE_MANY_DROPPED });
  for (const answer of [undefined, null, false, {}, { text: '' }, { text: '  ' }, { isDropped: 'yes' }, 'text']) assert.deepEqual(fileManyAnswerRead(answer), { kind: FILE_MANY_EACH });
});

test('file-take-11: the host is asked for two files or more, where its config has the function', () => {
  const asked = testStateBuild('a\n', { config: liveConfigBuild({ fileManyTake: () => undefined }) });
  const plain = testStateBuild('a\n', { config: liveConfigBuild({}) });
  const file = { name: 'a.txt', type: 'text/plain' };
  assert.equal(fileManyAskedIs(asked, [file, file]), true);
  assert.equal(fileManyAskedIs(asked, [file]), false);
  assert.equal(fileManyAskedIs(asked, []), false);
  assert.equal(fileManyAskedIs(plain, [file, file]), false);
});
