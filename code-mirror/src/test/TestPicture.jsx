import React from 'react';
import { LiveBench } from './LiveBench.jsx';
import { testConfig } from './test-config.js';
import { testAssetUrlGet } from './test-asset.js';
import { pictureUploadBegin, pictureUploadEnd, pictureUploadFail } from '../builtin/picture/picture-upload.js';
import DOC_PICTURE from './doc/picture.md?raw';

// The test of pictures (builtin/picture/picture.md): the document of the bench,
// and two buttons that do what a host does when a file is pasted: a box at the
// caret at once, its upload taking a while, then the picture's text written
// there (or the box saying why it was not).

const TRY_LIST = [
  'Move the pointer over a picture: a bar over its top left corner. Nothing on the page moves when it shows.',
  'Click on the left half of a picture: the caret before it, as tall as the picture; on its right half: after it. Left and Right step over it as one.',
  'In a list item, a picture right after the bullet has its top on the bullet\'s row, at any depth.',
  'Bar: Center on "text before … and after it": the picture goes on a row of its own, the text before and after on lines of their own, still in the item (see the source). Inline puts it back in the line (the line breaks stay).',
  'Bar: S, M, L, Original: its size, written in its alt text (see the source: ![a vector field|center|480](…)).',
  'Bar: Open: the picture large over the page; Escape, a press outside it or × closes it. Double click a picture: the same.',
  'Bar: ×: it asks first; Remove takes the picture\'s text away (Ctrl+Z brings it back), Keep it (or Escape) leaves it.',
  'Bar: Source: its Markdown, in the room it took. Leave it with Escape.',
  'Put the caret somewhere, then Paste a picture: a box with a spinning circle at once; two seconds later the picture, of the same size: nothing jumps. Type while it uploads: the text goes after the box.',
  'Paste one that fails: the box says why, then goes.',
  'Copy a picture from anywhere and paste it here, drop files on the text, or press Add a file…: each is taken by the bench (every test has it), kept in the memory of this page only.',
  'Mode View: the bar offers Open only; a click on a picture moves no caret.',
];

const PREVIEW_DELAY_MS = 2000;

export function TestPicture() {
  const [previewUrl, previewUrlSet] = React.useState('');
  React.useEffect(() => {
    let isCurrent = true;
    Promise.resolve(testAssetUrlGet('asset:curl')).then((url) => { if (isCurrent) previewUrlSet(url); });
    return () => { isCurrent = false; };
  }, []);
  const paste = (isFailed) => {
    const view = window.cmtView;
    if (!view) return;
    view.focus();
    const id = pictureUploadBegin(view, { previewUrl, name: 'pasted.svg' });
    setTimeout(() => {
      if (isFailed) pictureUploadFail(view, id, 'The upload was refused: the file is too large');
      else pictureUploadEnd(view, id, '![pasted](asset:curl)');
    }, isFailed ? 1500 : PREVIEW_DELAY_MS);
  };
  // a press on a button keeps the caret where it is in the text
  const press = (isFailed) => (event) => {
    event.preventDefault();
    paste(isFailed);
  };
  return (
    <div className="tester-stack">
      <div className="tester-panel">
        <div className="tester-panel-head">
          <div className="tester-panel-title">A host pasting a picture</div>
          <div className="tester-panel-actions">
            <span className="tester-button" role="button" data-test="picture-paste" onMouseDown={press(false)}>Paste a picture</span>
            <span className="tester-button" role="button" data-test="picture-paste-fail" onMouseDown={press(true)}>Paste one that fails</span>
          </div>
        </div>
      </div>
      <LiveBench data={{ text: DOC_PICTURE, format: 'md' }} config={{ liveConfig: testConfig, tryList: TRY_LIST }} />
    </div>
  );
}
