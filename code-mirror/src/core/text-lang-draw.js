// The runs of Chinese, Japanese and Korean of a document, each marked with
// its language (the attribute lang, the class lv-lang), so that it is set in
// the fonts of that language (LiveEditor.css). What a run's language is:
// text-lang.js. Design: code-mirror/doc/text-lang.md
//
// While an input method is composing, the marks stay as they are and only go
// along with the text: a mark put around what is being composed would take
// the text from under the input method. They are read anew when it is done:
// the editor may make no update then, so one is asked for.

import { Facet, Prec, RangeSetBuilder, StateField } from '@codemirror/state';
import { Decoration, ViewPlugin } from '@codemirror/view';
import { langOfCount, langOfReader, textCjkIs, textLangCountGet, textLangRunListGet } from './text-lang.js';

// the language around a document that stands in another one (a cell, a thing
// of a folder): what a run takes that nothing in its own document says
export const langNearFacet = Facet.define({ combine: (valueList) => valueList.find(Boolean) || '' });
// the document is a name typed where it stands (comp/words-view.js): its runs are read as a name drawn at rest is
// (comp/LangText.js langTextOf), so that no letter changes its font when it is typed
export const langAsNameFacet = Facet.define({ combine: (valueList) => valueList.some(Boolean) });

// ---- what the document is mostly written in ----
// counted once, then for the lines a change touches

function lineRangeJoin(rangeList) {
  const joined = [];
  for (const [from, to] of rangeList.sort((a, b) => a[0] - b[0])) {
    const last = joined[joined.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else joined.push([from, to]);
  }
  return joined;
}

const countField = StateField.define({
  create: (state) => textLangCountGet(state.doc.toString()),
  update(value, transaction) {
    if (!transaction.docChanged) return value;
    const { startState, newDoc } = transaction;
    const oldList = [];
    const newList = [];
    transaction.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
      oldList.push([startState.doc.lineAt(fromA).from, startState.doc.lineAt(toA).to]);
      newList.push([newDoc.lineAt(fromB).from, newDoc.lineAt(toB).to]);
    });
    const countOf = (doc, list) => textLangCountGet(lineRangeJoin(list).map(([from, to]) => doc.sliceString(from, to)).join('\n'));
    const taken = countOf(startState.doc, oldList);
    const put = countOf(newDoc, newList);
    const langList = new Set([...Object.keys(taken), ...Object.keys(put)]);
    if (langList.size === 0) return value;
    const next = { ...value };
    for (const lang of langList) next[lang] = Math.max(0, (next[lang] || 0) - (taken[lang] || 0) + (put[lang] || 0));
    return next;
  },
});

// the language of a document as a whole: what most of it is written in, else
// what is around the document, else what the reader reads
export function docLangGet(state) {
  return langOfCount(state.field(countField, false) || {}) || state.facet(langNearFacet) || langOfReader();
}

// how far from a line the lines around it are asked, up and down
const NEAR_LINE_COUNT = 200;

// the language a run of a line takes when its line does not say one: that of
// the nearest line that says it (a note may be Japanese in one part and Chinese
// in another, and two items side by side are of one), else the document's. As
// near above and below: the one above, but under a heading what follows it
//   langByNumber   the languages of lines already read, by their number
export function lineLangNearGet(state, number, langByNumber = new Map()) {
  const { doc } = state;
  const langOf = (at) => {
    if (at < 1 || at > doc.lines) return '';
    if (!langByNumber.has(at)) langByNumber.set(at, langOfCount(textLangCountGet(doc.line(at).text)));
    return langByNumber.get(at);
  };
  const sideList = /^#{1,6}\s/.test(doc.line(number).text) ? [1, -1] : [-1, 1];
  for (let step = 1; step <= NEAR_LINE_COUNT && (number - step >= 1 || number + step <= doc.lines); step += 1) {
    for (const side of sideList) {
      const lang = langOf(number + side * step);
      if (lang) return lang;
    }
  }
  return docLangGet(state);
}

// the same for what a component at a position draws, its own text included
export function langNearGet(state, pos) {
  const line = state.doc.lineAt(Math.max(0, Math.min(pos, state.doc.length)));
  return langOfCount(textLangCountGet(line.text)) || lineLangNearGet(state, line.number);
}

// ---- the marks ----

const markByLang = new Map();

function markGet(lang) {
  if (!markByLang.has(lang)) markByLang.set(lang, Decoration.mark({ class: 'lv-lang', attributes: { lang } }));
  return markByLang.get(lang);
}

function markSetBuild(view) {
  const builder = new RangeSetBuilder();
  const { doc } = view.state;
  const langByNumber = new Map();
  let lineLast = -1;
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const line = doc.lineAt(pos);
      if (line.from > lineLast && textCjkIs(line.text)) {
        // asked only for a line that does not say it
        const near = view.state.facet(langAsNameFacet) ? view.state.facet(langNearFacet) : langOfCount(textLangCountGet(line.text)) || lineLangNearGet(view.state, line.number, langByNumber);
        for (const run of textLangRunListGet(line.text, near)) builder.add(line.from + run.from, line.from + run.to, markGet(run.lang));
      }
      lineLast = Math.max(lineLast, line.from);
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

// the word is in the text a moment after its composition ended
const COMPOSE_END_MS = 60;

const textLangPlugin = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view;
    this.deco = markSetBuild(view);
    this.isHeld = false;
    this.timer = undefined;
  }

  // the composition is over, and no update may come of it: one that changes
  // nothing, for the marks to be read in. Not while the next one is on its way
  composeEnded() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.isHeld && !this.view.composing && !this.view.compositionStarted) this.view.dispatch({});
    }, COMPOSE_END_MS);
  }

  destroy() {
    clearTimeout(this.timer);
  }

  update(update) {
    if (update.view.composing) {
      if (update.docChanged) {
        this.deco = this.deco.map(update.changes);
        this.isHeld = true;
      }
      return;
    }
    if (!update.docChanged && !update.viewportChanged && !this.isHeld) return;
    this.isHeld = false;
    this.deco = markSetBuild(update.view);
  }
}, {
  decorations: (plugin) => plugin.deco,
  eventObservers: { compositionend() { this.composeEnded(); } },
});

// innermost: inside the marks of styles, so that they stand around whole words
export const textLangExtension = [countField, Prec.lowest(textLangPlugin)];
