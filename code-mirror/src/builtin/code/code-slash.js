// /code: a code block at the caret. Design: ./code.md
//
//   /code          Enter: a block with no language, the caret on its first line
//   /code ␣py      Tab (or a space after the name): its language, chosen from the
//                  languages of the config, or written as typed

import { slashActionDefine, slashEffect, slashItemMatchList } from '../../slash/slash-grammar.js';

// the names written for the languages when a config gives none
const LANGUAGE_NAME_LIST_DEFAULT = ['js', 'ts', 'jsx', 'tsx', 'python', 'json', 'yaml', 'bash', 'sql', 'html', 'css', 'markdown', 'rust', 'go', 'java', 'c', 'cpp', 'text'];

// the languages a config knows (its codeLanguageList: LanguageDescription of
// @codemirror/language), each with the name written after the fence:
// [{ id, label, detail }]
export function codeLanguageItemListGet(config) {
  const descriptionList = config?.codeLanguageList || [];
  if (descriptionList.length === 0) return LANGUAGE_NAME_LIST_DEFAULT.map((name) => ({ id: name, label: name, detail: '' }));
  return descriptionList.map((description) => {
    const name = String(description.name || '');
    const aliasList = (description.alias || []).map(String);
    // the name, when it is a word; else its first alias
    const id = /^[\w+#-]+$/.test(name) ? name.toLowerCase() : (aliasList[0] || name.toLowerCase().replace(/\s+/g, '-'));
    return { id, label: name, detail: aliasList.join(', ') };
  });
}

// the source of a new code block: its fences, an empty line between them
// for the caret. answers { source, caretOffset }
export function codeBlockSourceGet(lang = '') {
  const open = `\`\`\`${lang}`;
  return { source: `${open}\n\n\`\`\``, caretOffset: open.length + 1 };
}

export const codeSlashAction = slashActionDefine({
  name: 'code',
  aliasList: ['fence', 'pre'],
  label: 'Code block',
  description: 'lines of code, in a language or plain',
  run() {
    const { source, caretOffset } = codeBlockSourceGet('');
    return slashEffect.block(source, { caretOffset });
  },
  param: {
    placeholder: 'its language: js, python, yaml …',
    emptyText: 'Type the name of a language',
    itemListGet(param, context) {
      const itemList = slashItemMatchList(codeLanguageItemListGet(context.config), param);
      const typed = String(param ?? '').trim();
      // a name no language has is written as typed
      if (/^[\w+#.-]+$/.test(typed) && !itemList.some((item) => item.id === typed.toLowerCase())) {
        itemList.push({ id: typed, label: typed, detail: 'as typed' });
      }
      return itemList;
    },
    itemChoose(item) {
      const { source, caretOffset } = codeBlockSourceGet(item.id);
      return slashEffect.block(source, { caretOffset });
    },
  },
});
