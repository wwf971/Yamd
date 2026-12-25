// The language of a text written in Chinese, Japanese or Korean characters,
// piece by piece, so that each piece is set in the fonts of its own language.
// Design: code-mirror/doc/text-lang.md
//
// The three share most of their characters, and a browser that is not told
// the language takes a font for each character by itself: a Chinese text in a
// page whose first font is Japanese gets the characters Japanese has from
// that font and the others (电 设 备) from another, of other strokes and
// weight, so a word looks half bold. A document may hold both (a Japanese
// word explained in Chinese), so the language is read of each run of such
// characters, not of the document:
//
//   ガジェット 指代小型电子设备      ja: it has kana; zh-Hans: it has characters only
//                                    simplified Chinese has
//
// What says a language: kana and the kanji of Japan alone (円 図 込), the
// characters of simplified Chinese alone, of traditional Chinese alone,
// Hangul, and a few words only Chinese writes with characters all three have
// (可以). A run that says nothing (小型) takes the language of what is nearest to
// it: in its line, else in the lines around it, else of the document.

export const LANG_JA = 'ja';
export const LANG_ZH_HANS = 'zh-Hans';
export const LANG_ZH_HANT = 'zh-Hant';
export const LANG_KO = 'ko';

// a run: characters of the three, with the marks written between them
const HAN = '\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\u3005-\\u3007';
const KANA = '\\u3041-\\u309f\\u30a1-\\u30fa\\u30fc-\\u30ff\\u31f0-\\u31ff\\uff66-\\uff9d';
const HANGUL = '\\uac00-\\ud7af\\u1100-\\u11ff\\u3130-\\u318f';
const MARK = '\\u3000-\\u3004\\u3008-\\u303f\\u30fb\\uff01-\\uff65';
// one of the three to start with, so that a mark alone is no run
const RUN = new RegExp(`(?:[${HAN}${KANA}${HANGUL}]|[\\ud840-\\ud87f][\\udc00-\\udfff])(?:[${HAN}${KANA}${HANGUL}${MARK}]|[\\ud840-\\ud87f][\\udc00-\\udfff])*`, 'g');
const CJK_ANY = new RegExp(`[${HAN}${KANA}${HANGUL}\\ud840-\\ud87f]`);
const KANA_ANY = new RegExp(`[${KANA}\\u3005\\u3006]`);
const HANGUL_ANY = new RegExp(`[${HANGUL}]`);

// words of Chinese whose characters Japanese has too, but never side by side:
// what a note of Chinese often holds where no other character says it
const WORD_ZH = /可以|没有|不是|如果|但是|而且|或者|就是|也是|只是|只有|能不能|不会/;

// ---- the characters one language has alone ----
// worked out once from the character sets of the languages themselves, which
// every browser and node can read: GB 2312 (simplified), the first level of
// Big5 (traditional), JIS (Japanese)

function charSetDecode(label, leadRangeList, trailRangeList) {
  const decoder = new TextDecoder(label);
  const charSet = new Set();
  for (const [leadFrom, leadTo] of leadRangeList) {
    for (let lead = leadFrom; lead <= leadTo; lead += 1) {
      for (const [trailFrom, trailTo] of trailRangeList) {
        for (let trail = trailFrom; trail <= trailTo; trail += 1) {
          const char = decoder.decode(Uint8Array.of(lead, trail));
          if (char.length === 1 && char >= '\u3400' && char <= '\u9fff') charSet.add(char);
        }
      }
    }
  }
  return charSet;
}

let langByCharHeld = null;

// { [character]: the language that has it alone }
function langByCharGet() {
  if (langByCharHeld) return langByCharHeld;
  langByCharHeld = new Map();
  try {
    const simplified = charSetDecode('gbk', [[0xb0, 0xf7]], [[0xa1, 0xfe]]);
    const traditional = charSetDecode('big5', [[0xa4, 0xc6]], [[0x40, 0x7e], [0xa1, 0xfe]]);
    const traditionalRare = charSetDecode('big5', [[0xc9, 0xf9]], [[0x40, 0x7e], [0xa1, 0xfe]]);
    const japanese = charSetDecode('shift_jis', [[0x88, 0x9f], [0xe0, 0xea]], [[0x40, 0x7e], [0x80, 0xfc]]);
    for (const char of simplified) if (!japanese.has(char) && !traditional.has(char) && !traditionalRare.has(char)) langByCharHeld.set(char, LANG_ZH_HANS);
    for (const char of traditional) if (!japanese.has(char) && !simplified.has(char)) langByCharHeld.set(char, LANG_ZH_HANT);
    for (const char of japanese) if (!simplified.has(char) && !traditional.has(char) && !traditionalRare.has(char)) langByCharHeld.set(char, LANG_JA);
    // characters both kinds of Chinese write and Japanese does not (你 吗 …): simplified unless the run says traditional
    for (const char of simplified) if (!japanese.has(char) && !langByCharHeld.has(char)) langByCharHeld.set(char, 'zh');
  } catch {
    // a place without these character sets: kana and Hangul still say theirs
  }
  return langByCharHeld;
}

// the language a run says by itself, or ''. LANG_ZH_ANY: Chinese, of either kind
const LANG_ZH_ANY = 'zh';
function runLangGet(run) {
  if (HANGUL_ANY.test(run)) return LANG_KO;
  const langByChar = langByCharGet();
  const saidSet = new Set();
  for (const char of run) {
    const lang = langByChar.get(char);
    if (lang) saidSet.add(lang);
  }
  // the fonts of Chinese have kana and the kanji of Japan too, those of
  // Japanese lack the characters of China: where a run holds both, the fonts
  // that have all of it
  if (saidSet.has(LANG_ZH_HANS)) return LANG_ZH_HANS;
  if (saidSet.has(LANG_ZH_HANT)) return LANG_ZH_HANT;
  if (saidSet.has('zh')) return LANG_ZH_HANS;
  if (KANA_ANY.test(run) || saidSet.has(LANG_JA)) return LANG_JA;
  return WORD_ZH.test(run) ? LANG_ZH_ANY : '';
}

// whether a text holds any such character: most do not, and need nothing
export const textCjkIs = (text) => CJK_ANY.test(text);

// the runs of a line and their languages: [{ from, to, lang }]
//   langNear   the language of what is around it, for runs nothing in the line
//              says the language of; '': such runs are left out
export function textLangRunListGet(text, langNear = '') {
  if (!textCjkIs(text)) return [];
  const runList = [...text.matchAll(RUN)].map((match) => ({ from: match.index, to: match.index + match[0].length, lang: runLangGet(match[0]) }));
  // Chinese of either kind: traditional where the line or what is around it is
  const isHant = langNear === LANG_ZH_HANT || runList.some((run) => run.lang === LANG_ZH_HANT);
  for (const run of runList) if (run.lang === LANG_ZH_ANY) run.lang = isHant ? LANG_ZH_HANT : LANG_ZH_HANS;
  // what a run does not say: as the one before it, else as the one after it
  let lang = '';
  for (const run of runList) {
    if (run.lang) ({ lang } = run);
    else run.lang = lang;
  }
  lang = langNear;
  for (let index = runList.length - 1; index >= 0; index -= 1) {
    if (runList[index].lang) ({ lang } = runList[index]);
    else runList[index].lang = lang;
  }
  return runList.filter((run) => run.lang);
}

// how much of a text says each language: { ja, 'zh-Hans', 'zh-Hant', ko }, in
// characters of the runs that say one
export function textLangCountGet(text) {
  const count = {};
  if (!textCjkIs(text)) return count;
  for (const [run] of text.matchAll(RUN)) {
    const said = runLangGet(run);
    const lang = said === LANG_ZH_ANY ? LANG_ZH_HANS : said;
    if (lang) count[lang] = (count[lang] || 0) + run.length;
  }
  return count;
}

// the language most of a count says, or the default
export function langOfCount(count, langDefault = '') {
  let best = langDefault;
  let most = 0;
  for (const [lang, size] of Object.entries(count)) {
    if (size > most) {
      best = lang;
      most = size;
    }
  }
  return best;
}

// the language the reader reads, of the three, as the browser says it; ''
// where it says none of them
export function langOfReader(languageList = typeof navigator === 'undefined' ? [] : navigator.languages || [navigator.language]) {
  for (const said of languageList) {
    const code = String(said || '').toLowerCase();
    if (code.startsWith('ja')) return LANG_JA;
    if (code.startsWith('ko')) return LANG_KO;
    if (code.startsWith('zh')) return /hant|tw|hk|mo/.test(code) ? LANG_ZH_HANT : LANG_ZH_HANS;
  }
  return '';
}

// the one language a short text (a name) is set in as a whole: simplified or
// traditional Chinese where any of it is (their fonts have the rest), else
// Japanese, Korean; '' where nothing says it
export function textLangOf(text, langDefault = '') {
  const count = textLangCountGet(String(text ?? ''));
  for (const lang of [LANG_ZH_HANS, LANG_ZH_HANT, LANG_KO, LANG_JA]) if (count[lang]) return lang;
  return langDefault;
}
