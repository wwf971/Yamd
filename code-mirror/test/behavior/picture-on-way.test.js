// A picture on its way, followed through what is done to the text (code-mirror/doc/behavior/file-take.md,
// file-take-14 to file-take-16): where its place is after any change, and what an undo leaves of one that
// arrived. In the page: test/ui/file-take.ui.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { history, redo, undo } from '@codemirror/commands';
import { EditorState, Transaction } from '@codemirror/state';
import { WAIT_PLACE_PICTURE, fileWaitField, pictureWaitListWithin, waitAdd } from '../../src/file-take/file-wait.js';
import { pictureGiveSpecGet } from '../../src/file-take/picture-arrive.js';
import { pictureAddressSpecGet, pictureListTrack, picturePlaceAt, picturePlaceListIn } from '../../src/file-take/picture-place.js';
import { cellPictureWaitGet, gridRead } from '../../src/builtin/grid/grid-model.js';

const waitMake = (id, alt, more = {}) => ({ id, place: WAIT_PLACE_PICTURE, name: alt, type: 'image/png', previewUrl: '', message: '', alt, altFirst: alt, isGiven: true, ...more });
const stateMake = (doc, waitList = []) => {
  const state = EditorState.create({ doc, extensions: [history(), fileWaitField] });
  return state.update({ effects: waitList.map((wait) => waitAdd.of(wait)) }).state;
};
// where each stands, as the text there: "id: text at its place" (or "out")
const whereAre = (state) => state.field(fileWaitField).map((wait) => `${wait.id}: ${wait.pos === null ? 'out' : `${wait.pos} ${picturePlaceAt(state.doc, wait.pos)?.altText ?? 'NO PLACE'}`}`);
const changed = (state, from, to, insert) => state.update({ changes: { from, to, insert } }).state;
const put = (state, text) => changed(state, 0, state.doc.length, text);

test('a picture given at the caret is in the text at once, nothing written after it, and is one step of undo', () => {
  let state = EditorState.create({ doc: 'a b', selection: { anchor: 1 }, extensions: [history(), fileWaitField] });
  state = state.update(pictureGiveSpecGet(state, waitMake('p', 'x.png'))).state;
  assert.deepEqual([state.doc.toString(), state.selection.main.head], ['a![x.png]() b', 11], 'the caret right after it');
  assert.deepEqual(whereAre(state), ['p: 1 x.png']);
  undo({ state, dispatch: (transaction) => { state = transaction.state; } });
  assert.deepEqual([state.doc.toString(), whereAre(state)], ['a b', ['p: out']]);
  redo({ state, dispatch: (transaction) => { state = transaction.state; } });
  assert.deepEqual([state.doc.toString(), whereAre(state)], ['a![x.png]() b', ['p: 1 x.png']]);
});

test('one given after another stands apart from it by a space; with nothing before it on its line, or a space there, none is written', () => {
  const given = (doc, anchor) => { const state = EditorState.create({ doc, selection: { anchor }, extensions: [history(), fileWaitField] }); return state.update(pictureGiveSpecGet(state, waitMake('p', 'x'), { isApart: true })).state; };
  const after = given('![a](b)', 7);
  assert.deepEqual([after.doc.toString(), whereAre(after), after.field(fileWaitField)[0].isSpaced], ['![a](b) ![x]()', ['p: 8 x'], true]);
  for (const [doc, anchor] of [['', 0], ['a\n', 2], ['a ', 2]]) assert.deepEqual([given(doc, anchor).doc.toString(), given(doc, anchor).field(fileWaitField)[0].isSpaced], [`${doc}![x]()`, false], JSON.stringify(doc));
});

test('it is followed: typed before and after, shown another way, named, its Markdown typed anew, moved, taken out and put back', () => {
  const start = stateMake('one ![x.png]() two', [waitMake('p', 'x.png', { pos: 4 })]);
  assert.deepEqual(whereAre(changed(start, 4, 4, 'typed ')), ['p: 10 x.png']);
  assert.deepEqual(whereAre(changed(start, 0, 4, '')), ['p: 0 x.png']);
  assert.deepEqual(whereAre(changed(start, 6, 11, 'x.png|label')), ['p: 4 x.png|label']);
  const named = changed(start, 6, 11, 'The hall');
  assert.deepEqual([whereAre(named), named.field(fileWaitField)[0].alt], [['p: 4 The hall'], 'The hall']);
  assert.deepEqual(whereAre(changed(start, 4, 14, '![hall|300]()')), ['p: 4 hall|300']);
  // an address of its own typed into it: it is another picture now
  assert.deepEqual(whereAre(changed(start, 13, 13, 'y.png')), ['p: out']);
  // moved by one change, whole, and as part of more
  const moved = start.update({ changes: [{ from: 0, insert: '![x.png]() ' }, { from: 4, to: 14 }] }).state;
  assert.deepEqual(whereAre(moved), ['p: 0 x.png']);
  assert.deepEqual(whereAre(put(start, '- a\n- one ![x.png]() two\n')), ['p: 10 x.png']);
  // out, then pasted elsewhere; called something else, it is not it
  const out = changed(start, 4, 14, '');
  assert.deepEqual(whereAre(out), ['p: out']);
  assert.deepEqual(whereAre(changed(out, 0, 0, '![x.png|icon]()')), ['p: 0 x.png|icon']);
  assert.deepEqual(whereAre(changed(out, 0, 0, '![y.png]()')), ['p: out']);
});

test('several of one name keep apart: one taken away does not take the place of the next; two that change places are followed by name', () => {
  const twin = stateMake('![i]()![i]()', [waitMake('a', 'i', { pos: 0 }), waitMake('b', 'i', { pos: 6 })]);
  assert.deepEqual(whereAre(changed(twin, 0, 6, '')), ['a: out', 'b: 0 i']);
  assert.deepEqual(whereAre(changed(twin, 6, 12, '')), ['a: 0 i', 'b: out']);
  assert.deepEqual(whereAre(changed(twin, 6, 6, ' x ')), ['a: 0 i', 'b: 9 i']);
  // the smallest change that swaps them cuts through both names
  const text = '<li>![shot-1]()</li><li>![shot-2]()</li>';
  const pair = stateMake(text, [waitMake('a', 'shot-1', { pos: 4 }), waitMake('b', 'shot-2', { pos: 24 })]);
  assert.deepEqual(whereAre(changed(pair, 11, 32, '2]()</li><li>![shot-1')), ['a: 24 shot-1', 'b: 4 shot-2']);
});

test('one name after another: what is given now is the new one, and what comes back is the one that left last', () => {
  // the first deleted, still on its way; another of its name pasted: the place is the second's
  let state = stateMake('![i]()', [waitMake('a', 'i', { pos: 0 })]);
  state = changed(state, 0, 6, '');
  state = state.update(pictureGiveSpecGet(state, waitMake('b', 'i'))).state;
  assert.deepEqual(whereAre(state), ['a: out', 'b: 0 i']);
  // the second taken out too, then one put back: the second; one more: the first
  state = changed(state, 0, 6, '');
  state = changed(state, 0, 0, '![i]()');
  assert.deepEqual(whereAre(state), ['a: out', 'b: 0 i']);
  assert.deepEqual(whereAre(changed(state, 6, 6, ' ![i]()')), ['a: 7 i', 'b: 0 i']);
  // the same between one that arrived and one on its way
  const arrived = { id: 'c', alt: 'i', src: '@c', from: null, to: null, cutTo: null, placePos: null, outOrder: 1 };
  const waiting = waitMake('d', 'i', { pos: null, outOrder: 2 });
  const place = EditorState.create({ doc: '' }).update({ changes: { from: 0, insert: '![i]()' }, userEvent: 'redo' });
  const placesOf = (waitOrder) => { const { waitList, arrivedList } = pictureListTrack({ waitList: [{ ...waiting, outOrder: waitOrder }], arrivedList: [arrived] }, place); return [waitList[0].pos, arrivedList[0].placePos]; };
  assert.deepEqual([placesOf(2), placesOf(0)], [[0, null], [null, 0]]);
});

test('where a picture just given stands: near the place said, when a rule of the editor moved it', () => {
  assert.deepEqual(whereAre(stateMake('a\n![x]()\n', [waitMake('p', 'x', { pos: 1 })])), ['p: 2 x']);
  assert.deepEqual(whereAre(stateMake('a\n', [waitMake('p', 'x', { pos: 1 })])), ['p: out']);
});

test('the cells of a grid that hold one on its way, told apart by the order of the text', () => {
  const text = 'see <Grid columns={3} rows={1}><li>![i]()</li><li>w ![i]()</li><li>![i]()</li></Grid>';
  const from = text.indexOf('<Grid');
  const last = text.lastIndexOf('![i]()');
  const state = stateMake(text, [waitMake('c', 'i', { pos: last })]);
  const list = pictureWaitListWithin(state, from, text.length);
  assert.deepEqual(list.map(({ id, text: placeText, nth }) => [id, placeText, nth]), [['c', '![i]()', 2]]);
  const { cellList } = gridRead({ props: { columns: 3, rows: 1 }, children: text.slice(text.indexOf('<li>'), text.indexOf('</Grid>')) });
  assert.deepEqual([...cellPictureWaitGet(cellList, list)].map(([index, wait]) => [index, wait.id]), [[2, 'c']]);
});

// an address written outside of the history, then undone and done again as the author does it: what the editor
// has to mend by itself (picture-arrive.js arrivedMend), done here the same way
test('an address is no step of the author: whatever is undone and done again, in any order, the text is as if it had been there from the start', () => {
  const mended = (state, one) => {
    if (one.cutTo === null && one.placePos === null) return { state, one };
    const changeList = [];
    if (one.cutTo !== null) changeList.push({ from: one.from, to: one.cutTo });
    const place = one.placePos === null ? null : picturePlaceAt(state.doc, one.placePos);
    const spec = place ? pictureAddressSpecGet(place, one.src) : null;
    if (spec) changeList.push(...spec.changes);
    const changes = state.changes(changeList);
    const next = state.update({ changes, annotations: Transaction.addToHistory.of(false) }).state;
    const from = place ? changes.mapPos(place.from, 1) : null;
    return { state: next, one: { ...one, cutTo: null, placePos: null, from, to: place ? from + spec.text.length : null } };
  };
  const stepList = [
    (doc) => ({ from: doc.length, insert: ' typed' }),
    (doc) => { const at = doc.indexOf('x.png'); return at < 0 ? null : { from: at, to: at + 5, insert: 'x.png|label' }; },
    (doc) => ({ from: 0, insert: 'before ' }),
    (doc) => { const at = doc.indexOf('![x.png'); const to = doc.indexOf(')', at) + 1; return at < 0 ? null : [{ from: 0, insert: `${doc.slice(at, to)} ` }, { from: at, to }]; },
  ];
  for (let arriveAt = 0; arriveAt <= stepList.length; arriveAt += 1) {
    let state = EditorState.create({ doc: 'a ', selection: { anchor: 2 }, extensions: [history({ newGroupDelay: 0 }), fileWaitField] });
    let one = null;
    const run = (spec) => {
      const transaction = spec instanceof Transaction ? spec : state.update(spec);
      const tracked = one ? pictureListTrack({ arrivedList: [one] }, transaction).arrivedList[0] : null;
      state = transaction.state;
      if (tracked) ({ state, one } = mended(state, tracked));
    };
    const arrive = () => {
      const { pos } = state.field(fileWaitField)[0];
      const place = picturePlaceAt(state.doc, pos);
      const spec = pictureAddressSpecGet(place, '@');
      state = state.update({ changes: spec.changes, annotations: Transaction.addToHistory.of(false) }).state;
      one = { id: 'p', alt: spec.alt, src: '@', from: place.from, to: place.from + spec.text.length, cutTo: null, placePos: null };
    };
    run(pictureGiveSpecGet(state, waitMake('p', 'x.png')));
    const shown = () => state.doc.toString().replaceAll('](@)', ']()');
    const seenList = ['a ', shown()];
    if (arriveAt === 0) arrive();
    stepList.forEach((step, index) => {
      const changes = step(state.doc.toString());
      run({ changes, userEvent: 'input' });
      seenList.push(shown());
      if (arriveAt === index + 1) arrive();
    });
    assert.equal((state.doc.toString().match(/\]\(@\)/g) || []).length, 1, 'it arrived');
    for (let round = 0; round < 2; round += 1) {
      for (let at = seenList.length - 2; at >= 0; at -= 1) {
        undo({ state, dispatch: (transaction) => run(transaction) });
        assert.equal(shown(), seenList[at], `arrived after ${arriveAt} steps, undone to ${at}`);
        assert.equal(state.doc.toString().includes('@'), at > 0, `its address, undone to ${at}: ${state.doc}`);
        assert.equal(picturePlaceListIn(state.doc, 0, state.doc.length).length, 0, 'no place left without an address');
      }
      for (let at = 1; at < seenList.length; at += 1) {
        redo({ state, dispatch: (transaction) => run(transaction) });
        assert.equal(shown(), seenList[at], `arrived after ${arriveAt} steps, done again to ${at}`);
        assert.equal((state.doc.toString().match(/\]\(@\)/g) || []).length, 1, `its address, done again to ${at}: ${state.doc}`);
      }
    }
  }
});
