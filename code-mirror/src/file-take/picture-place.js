// THE PLACE OF A PICTURE THAT IS ON ITS WAY, in the text: a picture with no image yet, ![name]() , which the
// author may do anything with while its file is sent (how it is shown, its size, its name; moved, copied, taken
// away, undone). Its address is written into it when the host answers, wherever it is by then. This is how it
// is found again: by where it was and what it is called, worked out of the text alone, so it is followed the
// same in a line, in a cell of a grid, in whatever holds text. Design: code-mirror/doc/file-take.md#in-the-text-at-once
//
//   picturePlaceAt(doc, pos) -> { from, to, altText, alt } | null      the place that starts at a position
//   picturePlaceListIn(doc, from, to) -> [place]                       the places a range of the text touches
//   picturePlaceWrittenListGet(doc, changes) -> [place]                those a change wrote
//   pictureListTrack({ waitList, arrivedList }, transaction, reservedSet)   the pictures given to the text, after a
//                             change of it. Those on their way: each with the position of its place now (null: it
//                             is nowhere in the text) and what it is called now (alt). Those whose address was
//                             written: see below
//
//   pictureAddressPut(text, name, src) -> text      for a host: a picture that arrived when no editor of its text
//                             is there any more. The address written into the first place of a file of that name
//                             (the same text: it has none)
//
// Pure: it loads in node.

import { pictureAltRead } from '../builtin/picture/picture-alt.js';
import { nameAltGet, srcWrite } from '../builtin/picture/picture-edit.js';

const PLACE_REGEX = /!\[((?:[^[\]\\\n]|\\.)*)\]\(\)/g;
const PLACE_REGEX_HERE = new RegExp(PLACE_REGEX.source, 'y');
// no name of a picture is longer
const PLACE_LENGTH_MAX = 700;

const placeOf = (match, offset) => ({ from: offset + match.index, to: offset + match.index + match[0].length, altText: match[1], alt: pictureAltRead(match[1]).alt });

export function picturePlaceAt(doc, pos) {
  if (pos === null || pos < 0 || pos >= doc.length) return null;
  PLACE_REGEX_HERE.lastIndex = 0;
  const match = PLACE_REGEX_HERE.exec(doc.sliceString(pos, Math.min(doc.length, pos + PLACE_LENGTH_MAX)));
  return match ? placeOf(match, pos) : null;
}

export function picturePlaceListIn(doc, from, to) {
  const start = Math.max(0, from - PLACE_LENGTH_MAX);
  const text = doc.sliceString(start, Math.min(doc.length, to + PLACE_LENGTH_MAX));
  return [...text.matchAll(PLACE_REGEX)].map((match) => placeOf(match, start)).filter((place) => place.from < to && place.to > from);
}

function changedListGet({ changes }) {
  const list = [];
  changes.iterChangedRanges((fromA, toA, fromB, toB) => list.push({ fromA, toA, fromB, toB }), true);
  return list;
}

// the places a change wrote, or wrote a part of
const placeWrittenListGet = (doc, changedList) => changedList.flatMap(({ fromB, toB }) => (toB > fromB ? picturePlaceListIn(doc, fromB, toB) : []));
export const picturePlaceWrittenListGet = (doc, changes) => placeWrittenListGet(doc, changedListGet({ changes }));

const nearestOf = (list, pos) => list.reduce((best, one) => (!best || Math.abs(one.from - pos) < Math.abs(best.from - pos) ? one : best), null);

// the pictures given to a text after a change of it: { waitList, arrivedList }
//   reservedSet   the places the change gives to new ones: nobody else's
// A place that is written anew (moved, pasted, undone, done again) belongs to the one of that name that left the
// text last: several may have had one name (every picture of a clipboard is image.png)
export function pictureListTrack({ waitList = [], arrivedList = [] }, transaction, reservedSet = new Set()) {
  if (!transaction.docChanged || waitList.length + arrivedList.length === 0) return { waitList, arrivedList };
  const { newDoc: doc, changes, startState } = transaction;
  const changedList = changedListGet(transaction);
  const outNow = 1 + Math.max(0, ...[...waitList, ...arrivedList].map((one) => one.outOrder ?? 0));
  const claimedSet = new Set(reservedSet);
  const placeByOne = new Map();
  const claim = (one, place) => {
    if (!place || claimedSet.has(place.from)) return;
    claimedSet.add(place.from);
    placeByOne.set(one, place);
  };
  // taken away whole by the change (what is written in its stead is looked at below)
  const goneIs = (wait) => {
    const to = picturePlaceAt(startState.doc, wait.pos)?.to ?? wait.pos + 1;
    return changedList.some((one) => one.fromA <= wait.pos && one.toA >= to);
  };
  const standingList = waitList.filter((wait) => wait.pos !== null && !goneIs(wait));
  // those on their way: where they were, by their name
  for (const wait of standingList) claim(wait, [1, -1].map((assoc) => picturePlaceAt(doc, changes.mapPos(wait.pos, assoc))).find((place) => place?.alt === wait.alt && !claimedSet.has(place.from)));
  // those that arrived: where they are, as long as anything of them is there
  const arrivedNow = new Map(arrivedList.map((one) => [one, arrivedFollow(one, transaction, changedList)]));
  // the places written anew, each to the one of its name that left last
  const outList = [
    ...waitList.filter((wait) => !placeByOne.has(wait)).map((one) => ({ one, order: one.pos === null ? one.outOrder ?? 0 : outNow })),
    ...arrivedList.filter((one) => arrivedNow.get(one).from === null || arrivedNow.get(one).cutTo !== null).map((one) => ({ one, order: one.from === null ? one.outOrder ?? 0 : outNow })),
  ].sort((a, b) => b.order - a.order);
  const writtenList = outList.length > 0 ? placeWrittenListGet(doc, changedList) : [];
  for (const { one } of outList) {
    const pos = one.pos === null || one.pos === undefined ? 0 : changes.mapPos(one.pos, 1);
    claim(one, nearestOf(writtenList.filter((place) => place.alt === one.alt && !claimedSet.has(place.from)), pos));
  }
  // where they were, called something else now
  for (const wait of standingList) if (!placeByOne.has(wait)) claim(wait, picturePlaceAt(doc, changes.mapPos(wait.pos, 1)));
  // their Markdown typed anew in their place
  for (const wait of waitList) {
    const over = wait.pos === null || placeByOne.has(wait) ? undefined : changedList.find((one) => one.fromA <= wait.pos && one.toA > wait.pos && one.toB > one.fromB);
    if (over) claim(wait, picturePlaceAt(doc, over.fromB));
  }
  return {
    waitList: waitList.map((wait) => {
      const place = placeByOne.get(wait);
      if (place) return { ...wait, pos: place.from, alt: place.alt };
      return wait.pos === null ? wait : { ...wait, pos: null, outOrder: outNow };
    }),
    arrivedList: arrivedList.map((one) => ({
      ...one, ...arrivedNow.get(one), placePos: placeByOne.get(one)?.from ?? null,
      outOrder: arrivedNow.get(one).from === null || arrivedNow.get(one).cutTo !== null ? (one.from === null ? one.outOrder ?? 0 : outNow) : 0,
    })),
  };
}

// where a picture just given stands: at the position said, or, where a rule of the editor put it on a line of
// its own, near it. claimedSet: the places of others
export function picturePlaceFind(doc, wait, claimedSet = new Set()) {
  const place = picturePlaceAt(doc, wait.pos);
  if (place?.alt === wait.alt && !claimedSet.has(place.from)) return place;
  return nearestOf(picturePlaceListIn(doc, wait.pos - PLACE_LENGTH_MAX, wait.pos + PLACE_LENGTH_MAX).filter((one) => one.alt === wait.alt && !claimedSet.has(one.from)), wait.pos);
}

// the picture of an address that a change wrote, or wrote a part of: { from, to } | null
function pictureWrittenFind(doc, changedList, src) {
  const end = `](${src})`;
  for (const { fromB, toB } of changedList) {
    if (toB <= fromB) continue;
    const start = Math.max(0, fromB - PLACE_LENGTH_MAX);
    const text = doc.sliceString(start, Math.min(doc.length, toB + PLACE_LENGTH_MAX + end.length));
    for (let at = text.indexOf(end); at >= 0; at = text.indexOf(end, at + 1)) {
      const open = text.lastIndexOf('![', at);
      if (open >= 0 && !text.slice(open + 2, at).includes(']') && start + open < toB && start + at + end.length > fromB) return { from: start + open, to: start + at + end.length };
    }
  }
  return null;
}

// THOSE WHOSE ADDRESS IS WRITTEN. The address is no step of the author's: it is written outside of the history,
// so undoing the paste undoes the paste. The history knows nothing of the address, though:
//
//   the paste undone          it takes away what the paste wrote, and leaves the address standing alone: cut
//   undone, then done again   it writes the place as it was pasted, with no address: written into it again; so
//                             too where a place was cut before its picture arrived, and is pasted after
//
//   { id, alt, src, from, to    where the picture stands (null: nowhere)
//     cutTo                     from .. cutTo is what an undo left of it, to be taken away
//     placePos                  a place of it with no address, to be written into
//     outOrder }                when it left the text, among the others (of one on its way too)
function arrivedFollow(one, transaction, changedList) {
  const { newDoc: doc, changes } = transaction;
  let from = null;
  let to = null;
  if (one.from !== null) {
    from = changes.mapPos(one.from, 1);
    to = changes.mapPos(one.to, -1);
    const text = from < to ? doc.sliceString(from, to) : '';
    if (text !== '') {
      const isHistory = transaction.isUserEvent('undo') || transaction.isUserEvent('redo');
      return { from, to, cutTo: isHistory && !text.startsWith('![') && !text.startsWith('<') ? to : null };
    }
  }
  // moved, or written again: it is followed there, with its address
  const moved = pictureWrittenFind(doc, changedList, one.src);
  return { from: moved?.from ?? null, to: moved?.to ?? null, cutTo: null };
}

// the change that writes an address into a place, and the picture it is then: { changes, from, to, alt }
//   altText   what it is called instead, where the host calls it something else (absent: as it is called)
export function pictureAddressSpecGet(place, src, altText = null) {
  const alt = altText ?? place.altText;
  return {
    changes: [...(altText === null ? [] : [{ from: place.from + 2, to: place.from + 2 + place.altText.length, insert: altText }]), { from: place.to - 1, insert: src }],
    text: `![${alt}](${src})`,
    alt: pictureAltRead(alt).alt,
  };
}

export function pictureAddressPut(text, name, src) {
  const alt = nameAltGet(name);
  const place = [...String(text ?? '').matchAll(PLACE_REGEX)].map((match) => placeOf(match, 0)).find((one) => one.alt === alt);
  return place ? `${text.slice(0, place.to - 1)}${srcWrite(String(src))}${text.slice(place.to - 1)}` : text;
}
