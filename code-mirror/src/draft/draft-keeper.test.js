import test from 'node:test';
import assert from 'node:assert/strict';
import { draftKeeperCreate, draftNormalize, draftStorageLocalCreate, draftStorageMemoryCreate } from './draft-keeper.js';

// a Storage of the browser, as much of it as the keeper uses
function storageFake() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

test('a draft is kept, read, listed by the start of its key and removed', async () => {
  let now = 1000;
  const keeper = draftKeeperCreate({ name: 'test', storage: draftStorageMemoryCreate(), timeMsGet: () => now });
  assert.equal(await keeper.get('v1/n1'), null);
  const kept = await keeper.set('v1/n1', { text: 'first', base: 3 });
  assert.deepEqual(kept, { text: 'first', base: 3, timeMs: 1000, extra: {} });
  now = 2000;
  await keeper.set('v1/n2', { text: 'second', base: { hash: 'ab' }, extra: { name: 'New note' } });
  now = 3000;
  await keeper.set('v2/n3', { text: 'third' });
  assert.deepEqual(await keeper.get('v1/n2'), { text: 'second', base: { hash: 'ab' }, timeMs: 2000, extra: { name: 'New note' } });
  // the last kept first
  assert.deepEqual((await keeper.list('v1/')).map((draft) => draft.key), ['v1/n2', 'v1/n1']);
  assert.deepEqual((await keeper.list()).map((draft) => draft.key), ['v2/n3', 'v1/n2', 'v1/n1']);
  // kept again: its text and its time replaced
  now = 4000;
  await keeper.set('v1/n1', { text: 'first, typed on', base: 3 });
  assert.equal((await keeper.list('v1/'))[0].text, 'first, typed on');
  await keeper.remove('v1/n1');
  assert.equal(await keeper.get('v1/n1'), null);
  assert.deepEqual((await keeper.list('v1/')).map((draft) => draft.key), ['v1/n2']);
  assert.equal(await keeper.storageKindGet(), 'memory');
});

test('what the keeper is given is not what it keeps: a draft changed afterwards stays as kept', async () => {
  const keeper = draftKeeperCreate({ name: 'test', storage: draftStorageMemoryCreate() });
  const extra = { tagList: ['a'] };
  await keeper.set('k', { text: 't', extra });
  extra.tagList.push('b');
  assert.deepEqual((await keeper.get('k')).extra, { tagList: ['a'] });
});

test('localStorage keeps the drafts of a name apart from those of another', async () => {
  const storage = storageFake();
  const one = draftKeeperCreate({ name: 'one', storage: draftStorageLocalCreate('one', storage) });
  const two = draftKeeperCreate({ name: 'two', storage: draftStorageLocalCreate('two', storage) });
  await one.set('a/1', { text: 'of one' });
  await two.set('a/1', { text: 'of two' });
  assert.equal((await one.get('a/1')).text, 'of one');
  assert.deepEqual((await two.list('a/')).map((draft) => draft.text), ['of two']);
  await one.remove('a/1');
  assert.equal(await one.get('a/1'), null);
  assert.equal((await two.get('a/1')).text, 'of two');
  assert.equal(await one.storageKindGet(), 'localStorage');
});

test('with no store of the browser the memory of the page is taken, and said', async () => {
  // node has neither IndexedDB nor localStorage
  const keeper = draftKeeperCreate({ name: 'fallback' });
  await keeper.set('k', { text: 't' });
  assert.equal((await keeper.get('k')).text, 't');
  assert.equal(await keeper.storageKindGet(), 'memory');
});

test('a draft is brought into one form; a keeper needs a name, a draft a key', async () => {
  assert.deepEqual(draftNormalize({ text: 5, timeMs: 'x', extra: 'no' }, 7), { text: '5', base: null, timeMs: 7, extra: {} });
  assert.throws(() => draftKeeperCreate({ name: 'two words' }));
  assert.throws(() => draftKeeperCreate({}));
  const keeper = draftKeeperCreate({ name: 'test', storage: draftStorageMemoryCreate() });
  await assert.rejects(() => keeper.set('', { text: 't' }));
});
