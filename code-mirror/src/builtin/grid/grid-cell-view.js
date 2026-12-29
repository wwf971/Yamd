// How what a cell holds may be shown, when it is one thing and nothing else: a picture, a link, or a
// component. Pure: a text in, texts out. Design: ./grid.md#how-a-cell-shows-its-thing
//
//   cellThingGet(text, { compByName, format }) -> null, or
//     { compName ('': a picture or a link), src, name, view, viewList, link?, comp?, props?, textOf? }
//        viewList   [{ name, label, description, text }]: the ways it may be shown, each with
//                   what the cell holds then. view: the one it is in
//        link       { href, words, title }: it is one link and nothing else (drawn by the kind of the link as its
//                   tile: core/text-place.js boxAloneIs)
//        comp, props, textOf(props)   a component: its definition, what its tag says, and what the cell
//                   holds when its tag says something else (one the grid draws itself: isLiveInBox)

import { compViewGet, COMP_VIEW_PROP } from '../../comp/comp-define.js';
import { VIEW_ICON, compactViewIs, fileNameOf } from '../../comp/compact-view.js';
import { lineElementListRead, lineTextWordsGet } from '../../comp/line-element.js';
import { TEXT_PLACE_BOX } from '../../core/text-place.js';
import { jsxTagWrite } from '../../syntax/jsx-scan.js';
import { FORM_PICTURE, pictureFormListGet } from '../file/file-form.js';
import { cellPictureGet } from './grid-model.js';

const textOf = (value) => (typeof value === 'string' ? value : '');

export function cellThingGet(text, { compByName, format = 'mdx' } = {}) {
  const picture = cellPictureGet(text);
  if (picture) {
    const { src, alt } = picture;
    const own = { name: FORM_PICTURE, label: 'Picture', description: 'as large as fits the cell', text };
    return { compName: '', src, name: alt, view: own.name, viewList: [own, ...pictureFormListGet({ src, alt }, { format, compByName })] };
  }
  const link = cellLinkGet(text);
  if (link) return { compName: '', src: '', name: link.words, view: VIEW_ICON, viewList: [], link };
  const list = lineElementListRead(text).filter((part) => part.type === 'element' || part.text.trim() !== '');
  if (list.length !== 1 || list[0].type !== 'element') return null;
  const { name: compName, props, inner, source } = list[0];
  const comp = compByName?.[compName];
  if (!comp || comp.layout !== 'inline') return null;
  const isSelf = !source.endsWith(`</${compName}>`);
  // what the cell holds when its tag says something else
  const textOfProps = (propsNext) => `${jsxTagWrite(compName, propsNext, { isSelf })}${isSelf ? '' : `${inner}</${compName}>`}`;
  // written whole: moved to where another view is the default, it is shown the same
  const viewTextOf = (view) => textOfProps({ ...props, [COMP_VIEW_PROP]: view });
  const src = textOf(props.src);
  return {
    compName, comp, props, inner, textOf: textOfProps,
    src, name: textOf(props.title) || fileNameOf(src), view: compViewGet(comp, props, TEXT_PLACE_BOX),
    viewList: [
      ...comp.viewList.filter((one) => compactViewIs(one.name)).map((one) => ({ name: one.name, label: one.label, description: one.description, text: viewTextOf(one.name) })),
      ...(comp.formListGet?.(props, { format, compByName }) ?? []),
    ],
  };
}

// a cell that is one link and nothing else: { href, words }, or null. [words](address), with or without a title
// after its address; the words in plain letters (a link in a cell takes no style). A picture is none
const LINK_ALONE = /^\[((?:[^\[\]\\]|\\.)+)\]\(\s*(<[^<>\n]*>|[^\s()<>]+)(?:\s+(?:"([^"]*)"|'([^']*)'))?\s*\)$/;

// title: what stands after its address, between quotes ('': nothing). What it says is its kind's
export function cellLinkGet(text) {
  const match = LINK_ALONE.exec(String(text ?? '').trim());
  if (!match) return null;
  const href = match[2].replace(/^<|>$/g, '');
  return href ? { href, words: lineTextWordsGet(match[1]), title: match[3] ?? match[4] ?? '' } : null;
}
