import React from 'react';
import { LiveEditor } from '../LiveEditor.jsx';
import { draftKeeperCreate } from '../draft/draft-keeper.js';
import { testConfig } from './test-config.js';

// The test of the draft keeper (doc/README.md#drafts): a note with a Save
// button, as a host has it. What is typed is kept in the browser until it is
// saved; a reload of the page finds it again.

const keeper = draftKeeperCreate({ name: 'yamd-test' });
const KEY = 'test/note-1';
const TEXT_SAVED_START = '# A note with a Save button\n\nType here, then reload the page: what you typed is still there, and the note says that it is not saved yet.\n';

// a moment with its zone: 2026-12-17 08:49:05+09
function timeTextGet(timeMs) {
  const date = new Date(timeMs);
  const pad = (value) => String(value).padStart(2, '0');
  const offsetMin = -date.getTimezoneOffset();
  const zone = `${offsetMin < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(offsetMin) / 60))}${offsetMin % 60 ? `:${pad(Math.abs(offsetMin) % 60)}` : ''}`;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${zone}`;
}

export function TestDraft() {
  // what the host has saved: here, kept for the life of the page only
  const [saved, savedSet] = React.useState({ text: TEXT_SAVED_START, version: 1 });
  const [text, textSet] = React.useState(TEXT_SAVED_START);
  const [draft, draftSet] = React.useState(null);
  const [storageKind, storageKindSet] = React.useState('');
  const [isReady, isReadySet] = React.useState(false);
  const timerRef = React.useRef(0);

  // opened: a draft kept before is taken up again
  React.useEffect(() => {
    let isCurrent = true;
    Promise.all([keeper.get(KEY), keeper.storageKindGet()]).then(([found, kind]) => {
      if (!isCurrent) return;
      storageKindSet(kind);
      if (found) {
        draftSet(found);
        textSet(found.text);
      }
      isReadySet(true);
    });
    return () => { isCurrent = false; };
  }, []);

  const isDirty = text !== saved.text;
  const typed = (textNext) => {
    textSet(textNext);
    clearTimeout(timerRef.current);
    // kept a moment after the last key: a keeper is not written at every letter
    timerRef.current = setTimeout(async () => {
      if (textNext === saved.text) {
        await keeper.remove(KEY);
        draftSet(null);
      } else {
        draftSet(await keeper.set(KEY, { text: textNext, base: saved.version }));
      }
    }, 300);
  };
  const save = async () => {
    clearTimeout(timerRef.current);
    savedSet({ text, version: saved.version + 1 });
    await keeper.remove(KEY);
    draftSet(null);
  };
  const discard = async () => {
    clearTimeout(timerRef.current);
    textSet(saved.text);
    await keeper.remove(KEY);
    draftSet(null);
  };

  return (
    <div className="tester-stack">
      <div className="tester-panel">
        <div className="tester-panel-head"><div className="tester-panel-title">What to check</div></div>
        <div className="tester-panel-body">
          <ol className="cmt-try">
            <li>Type in the note: a moment later it says "Not saved", with when the draft was kept. Reload the page: the text you typed is there again.</li>
            <li>Save: the draft is gone, and the note is at its next version. Discard changes: the note is as it was saved.</li>
            <li>Where the drafts are kept is said below (IndexedDB; in a window that refuses it, localStorage or the memory of the page).</li>
          </ol>
        </div>
      </div>
      <div className="tester-panel">
        <div className="tester-panel-head">
          <div className="tester-panel-title">Note</div>
          <div className="tester-panel-actions">
            <span className="tester-badge" data-tone={isDirty ? 'warn' : undefined}>{isDirty ? 'Not saved' : `Saved, version ${saved.version}`}</span>
            <span className="tester-button" role="button" aria-disabled={!isDirty} title={isDirty ? 'Save what was typed' : 'Nothing was typed since it was saved'} onClick={isDirty ? save : undefined}>Save</span>
            <span className="tester-button" role="button" data-quiet="" aria-disabled={!isDirty} title={isDirty ? 'Give up what was typed since it was saved' : 'Nothing was typed since it was saved'} onClick={isDirty ? discard : undefined}>Discard changes</span>
          </div>
        </div>
        <div className="tester-panel-body">
          <div className="tester-paper cmt-paper">
            {isReady ? (
              <LiveEditor
                data={{ text, format: 'md', mode: 'edit' }}
                config={{ liveConfig: testConfig }}
                onEvent={(eventType, eventData) => {
                  if (eventType === 'textChange') typed(eventData.text);
                }}
              />
            ) : null}
          </div>
          <div className="tester-facts">
            <div className="tester-fact"><span className="tester-fact-label">Draft</span><span className="tester-fact-value">{draft ? `${draft.text.length} characters, kept ${timeTextGet(draft.timeMs)}, typed over version ${draft.base}` : 'none'}</span></div>
            <div className="tester-fact"><span className="tester-fact-label">Kept in</span><span className="tester-fact-value">{storageKind || '…'}</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
