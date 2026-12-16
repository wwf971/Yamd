// KaTeX, loaded when the first formula is drawn: a page with no formula
// never loads it.

let katexPromise;

export function katexLoad() {
  if (!katexPromise) {
    katexPromise = Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([module]) => module.default || module);
  }
  return katexPromise;
}
