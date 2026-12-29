// /image: a picture with no image in it yet, at the caret (picture.md#a-picture-with-no-image).
// The caret stands right after it, so an image pasted next goes into it.

import { slashActionDefine, slashEffect } from '../../slash/slash-grammar.js';

export const PICTURE_EMPTY_TEXT = '![]()';

export const pictureSlashAction = slashActionDefine({
  name: 'image',
  aliasList: ['picture', 'img', 'photo'],
  label: 'Image',
  description: 'a place for an image: paste, drop or choose one, now or later',
  isInLine: true,
  isBlockLike: true,
  run: () => slashEffect.replace(PICTURE_EMPTY_TEXT),
});
