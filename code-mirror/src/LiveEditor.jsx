import React from 'react';
import { createPortal } from 'react-dom';
import { historyField, redo, undo } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { liveConfigGet, liveEventEmit } from './core/config.js';
import { docPropGet, docPropSet, DOC_FORMAT_MD, DOC_MODE_EDIT, DOC_MODE_VIEW } from './core/doc-prop.js';
import { liveExtensionBuild } from './core/extension.js';
import { blankKept } from './core/blank-keep.js';
import { widgetHostCreate } from './core/widget.js';
import { updateInPlace } from './core/widget-stay.js';
import { edgeMark } from './core/widget-edge.js';
import { docLangGet, langNearFacet, langNearGet } from './core/text-lang-draw.js';
import { LangNearContext } from './comp/LangText.js';
import { liveConfigBuild } from './live-config-full.js';
import { slashChoose, slashViewGet } from './slash/slash-state.js';
import { SlashMenu } from './slash/SlashMenu.jsx';
import { headingLevelSet, linkAt, linkApply, linkHrefSet, linkRemove, styleBarViewGet, styleToggle } from './style/style-command.js';
import { StyleBar } from './style/StyleBar.jsx';
import { contextMenuChoose, contextMenuClose, contextMenuGet } from './menu/context-menu.js';
import { ContextMenu } from './menu/ContextMenu.jsx';
import { CompFrame } from './comp/CompFrame.jsx';
import { holdHostBuild } from './drag/hold.js';
import { itemDragBegin, scrollParentGet } from './drag/drag-session.js';
import { fileTakeGet, fileTakeSet, filesPutInto, folderPutInto, folderTakenIs } from './file-take/file-take.js';
import './LiveEditor.css';
// the compact views every thing offering them shares: a label, an icon (comp/compact-view.js)
import './comp/compact-view.css';
import './comp/num-field.css';
import './comp/line-field.css';
import './comp/text-in-place.css';
import './comp/icon.css';
import './drag/drag.css';

// how many texts told to the host are known again when it gives them back
const TEXT_TOLD_COUNT_MAX = 24;
// what a component that holds things asks of the editor (drag/hold.js)
const HOLD_ACT = { filesPutInto, filesTakenIs: (view) => Boolean(fileTakeGet(view.state)) && !view.state.readOnly, folderPutInto, folderTakenIs: (view) => folderTakenIs(view.state), undo, redo };
// what of a state goes on in an editor made anew beside its text and its selection: what may be undone
const STATE_FIELD_KEPT = { history: historyField };

// The live editor: a document of Markdown or MDX text, drawn while it is
// edited. Design: code-mirror/doc/README.md
//
//   data     the document
//              text     its text: the only thing a document keeps
//              format   'md' | 'mdx'
//              mode     'edit' | 'view' | 'source' | a mode of the config
//   config   liveConfig   what is parsed as what and how it is drawn
//                         (liveConfigBuild); a new one makes a new editor
//            className
//            extensionList  CodeMirror extensions of the host, after the
//                         editor's own (a field of one line: core/one-line.js,
//                         and its keys); taken when the editor is made
//            barSide      'above' (the default) | 'below': where the style bar
//                         stands to the text when there is room (a field of a
//                         component right under the component's own bar: below)
//            textPlace    'line' | 'box': it is no document but one line in a component,
//                         read without the blocks of Markdown (core/text-place.js); taken
//                         when the editor is made
//            fileTake     what becomes of a file pasted or dropped (a picture, a
//                         document): (file) -> Promise of { src, name?, … } or
//                         { text }; absent: files are not taken
//                         (file-take/file-take.js)
//            langNear     the language around a document that stands in another
//                         one ('ja', 'zh-Hans', …), for the fonts of a text that
//                         does not say its own (core/text-lang.js); taken when
//                         the editor is made
//   onEvent  ('textChange', { text, isFileArrived })   the text was changed in the editor (isFileArrived: by
//                                            the editor itself, the address of a file that was on its way)
//                                            never for a text the host gave
//            ('selectionChange', { anchor, head })
//            ('linkOpen', { href, linkKind, isNewTab })
//            ('viewReady', { view })         the CodeMirror view, for a host that drives it
//
// The text is the host's: the editor reports a change and shows what it is
// given, so two editors given one text show each other's typing.
export function LiveEditor({ data, config, onEvent }) {
  const liveConfigGiven = config?.liveConfig || liveConfigDefaultGet();
  // the config the editor is made with: another one given is taken at once, but
  // not while a word is composed (an input method loses it with its editor)
  const [liveConfig, liveConfigSet] = React.useState(liveConfigGiven);
  const format = data?.format || DOC_FORMAT_MD;
  const mode = data?.mode || DOC_MODE_EDIT;
  const text = data?.text ?? '';

  const elRef = React.useRef(null);
  const viewRef = React.useRef(null);
  const onEventRef = React.useRef(onEvent);
  onEventRef.current = onEvent;
  // the text the editor holds, as last told to the host: a text given back
  // unchanged is not written into the editor again
  const textHeldRef = React.useRef(text);
  // texts told to the host that it has not drawn yet, the last ones: a host
  // draws a moment later, so one it gives back may be older than what the
  // editor holds by then. such a text is an echo, never a change of the host
  const textToldRef = React.useRef([]);
  // the text of the host is being written into the editor: it is not told back as a change
  const isHostTextRef = React.useRef(false);
  const fileTake = config?.fileTake || null;
  const fileTakeRef = React.useRef(fileTake);
  fileTakeRef.current = fileTake;
  const host = React.useMemo(() => widgetHostCreate(), []);
  const [slash, slashSet] = React.useState(null);
  const [bar, barSet] = React.useState(null);
  const [menu, menuSet] = React.useState(null);
  // the bar is kept while its field is typed in; it waits while the pointer selects
  const barRef = React.useRef({ isFocused: false, isPointerDown: false });
  barRef.current.side = config?.barSide || 'above';

  React.useEffect(() => {
    if (liveConfigGiven === liveConfig) return undefined;
    const view = viewRef.current;
    if (!view?.compositionStarted) {
      liveConfigSet(liveConfigGiven);
      return undefined;
    }
    // the word is in the text a moment after its composition ended
    let timer;
    const take = () => { timer = setTimeout(() => liveConfigSet(liveConfigGiven), 60); };
    view.contentDOM.addEventListener('compositionend', take, { once: true });
    return () => {
      clearTimeout(timer);
      view.contentDOM.removeEventListener('compositionend', take);
    };
  }, [liveConfigGiven, liveConfig]);

  // what the editor made anew goes on from, for another config: { json, isFocused, place }
  const carryRef = React.useRef(null);

  React.useEffect(() => {
    const eventEmit = (eventType, eventData) => {
      if (eventType === 'textChange') {
        if (isHostTextRef.current) return undefined;
        textHeldRef.current = eventData.text;
        textToldRef.current = [...textToldRef.current.slice(1 - TEXT_TOLD_COUNT_MAX), eventData.text];
      }
      return onEventRef.current?.(eventType, eventData);
    };
    const carry = carryRef.current;
    carryRef.current = null;
    const extensionList = [
      liveExtensionBuild({ config: liveConfig, host, onEvent: eventEmit, docProp: { format, mode }, textPlace: config?.textPlace }),
      config?.extensionList || [],
      langNearFacet.of(config?.langNear || ''),
      EditorView.updateListener.of((update) => {
        slashShow(update.view, slashSet);
        barShow(update.view, barSet, barRef.current);
        menuSet(contextMenuGet(update.state));
      }),
    ];
    const view = new EditorView({
      parent: elRef.current,
      // typing moves no line but the one typed (core/blank-keep.js), and what
      // is typed in, in a component of a line, stays on the page (core/widget-stay.js)
      dispatchTransactions: (transactionList, editorView) => updateInPlace(editorView, () => editorView.update(transactionList.length === 1 ? [blankKept(transactionList[0])] : transactionList), { isOwnWrite: transactionList.some((transaction) => transaction.docChanged && transaction.isUserEvent('input.comp')) }),
      state: carry && carry.json.doc === textHeldRef.current
        ? EditorState.fromJSON(carry.json, { extensions: extensionList }, STATE_FIELD_KEPT)
        : EditorState.create({ doc: textHeldRef.current, extensions: extensionList }),
    });
    viewRef.current = view;
    if (carry) {
      if (carry.isFocused) view.focus();
      placeKeep(view, carry.place, () => viewRef.current === view);
    }
    view.dispatch({ effects: fileTakeSet.of(fileTakeRef.current) });
    onEventRef.current?.('viewReady', { view });
    const pointerDown = () => {
      barRef.current.isPointerDown = true;
      barShow(view, barSet, barRef.current);
    };
    const pointerUp = () => {
      if (!barRef.current.isPointerDown) return;
      barRef.current.isPointerDown = false;
      barShow(view, barSet, barRef.current);
    };
    view.contentDOM.addEventListener('mousedown', pointerDown);
    window.addEventListener('mouseup', pointerUp);
    return () => {
      view.contentDOM.removeEventListener('mousedown', pointerDown);
      window.removeEventListener('mouseup', pointerUp);
      carryRef.current = {
        json: view.state.toJSON(STATE_FIELD_KEPT),
        isFocused: view.dom.contains(document.activeElement),
        place: placeGet(view),
      };
      view.destroy();
      viewRef.current = null;
      slashSet(null);
      barSet(null);
      menuSet(null);
    };
    // the format and the mode of a living editor are changed below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveConfig, host]);

  React.useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (text === textHeldRef.current) {
      textToldRef.current = [];
      return;
    }
    const toldIndex = textToldRef.current.lastIndexOf(text);
    if (toldIndex >= 0) {
      // the ones after it are still on their way back
      textToldRef.current = textToldRef.current.slice(toldIndex + 1);
      return;
    }
    textToldRef.current = [];
    textHeldRef.current = text;
    const change = textChangeGet(view.state.doc.toString(), text);
    // the text of the host is taken as it is: nothing of it is held back
    if (!change) return;
    isHostTextRef.current = true;
    try {
      view.dispatch({ changes: change, filter: false });
    } finally {
      isHostTextRef.current = false;
    }
  }, [text]);

  React.useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const prop = docPropGet(view.state);
    if (prop.format !== format || prop.mode !== mode) view.dispatch({ effects: docPropSet.of({ format, mode }) });
  }, [format, mode]);

  React.useEffect(() => { viewRef.current?.dispatch({ effects: fileTakeSet.of(fileTake) }); }, [fileTake]);

  return (
    <div className={`lv-root${config?.className ? ` ${config.className}` : ''}`} data-mode={mode} data-format={format}>
      <div className="lv-editor" ref={elRef} />
      <WidgetPortalList host={host} />
      {bar ? (
        <div
          className="lv-bar-holder"
          onFocus={() => {
            barRef.current.isFocused = true;
          }}
          onBlur={(event) => {
            if (event.currentTarget.contains(event.relatedTarget)) return;
            barRef.current.isFocused = false;
            if (viewRef.current) barShow(viewRef.current, barSet, barRef.current);
          }}
        >
          <StyleBar data={bar} onEvent={(eventType, eventData) => barEventHandle(viewRef.current, eventType, eventData)} />
        </div>
      ) : null}
      {slash ? (
        <SlashMenu
          data={slash}
          onEvent={(eventType, eventData) => {
            if (eventType === 'itemChoose' && viewRef.current) slashChoose(viewRef.current, eventData.index);
          }}
        />
      ) : null}
      {menu ? (
        <ContextMenu
          key={`${menu.x}/${menu.y}/${menu.entryList.map((entry) => entry.whyDisabled ? '-' : entry.name)}`}
          data={menu}
          onEvent={(eventType, eventData) => {
            if (!viewRef.current) return;
            if (eventType === 'entryChoose') contextMenuChoose(viewRef.current, eventData.name);
            else contextMenuClose(viewRef.current);
          }}
        />
      ) : null}
    </div>
  );
}

// a document that is only read: the editor in the mode view
export function LiveView({ data, config, onEvent }) {
  return <LiveEditor data={{ ...data, mode: DOC_MODE_VIEW }} config={config} onEvent={onEvent} />;
}

let liveConfigDefault;

function liveConfigDefaultGet() {
  if (!liveConfigDefault) liveConfigDefault = liveConfigBuild();
  return liveConfigDefault;
}

// where the document is on the page: the line at the top of what scrolls it, and its
// height on the screen. null: another editor of the same scroller, made anew with it,
// holds the place already (two would pull it to and fro)
const PLACE_HELD_MS = 300;
const placeHeldMsByScroller = new WeakMap();
function placeGet(view) {
  const scroller = scrollParentGet(view.dom);
  if (performance.now() - (placeHeldMsByScroller.get(scroller) ?? -Infinity) < PLACE_HELD_MS) return null;
  placeHeldMsByScroller.set(scroller, performance.now());
  const top = scroller === document.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
  const block = view.lineBlockAtHeight(Math.max(0, top - view.documentTop));
  return { scroller, scrollTop: scroller.scrollTop, pos: block.from, y: block.top + view.documentTop };
}

// an editor made anew for the same document brought to the same place. the height of a
// line not drawn yet is a guess, put right as the lines around the place are measured:
// measured at once, before anything is painted or typed, and held for the first frames
// (a picture, a component drawn a moment later)
const PLACE_MEASURE_COUNT = 5;
const PLACE_FRAME_COUNT = 8;
function placeKeep(view, place, isShown) {
  if (!place) return;
  place.scroller.scrollTop = place.scrollTop;
  // -> whether the line had to be moved
  const bring = () => {
    const y = view.lineBlockAt(Math.min(place.pos, view.state.doc.length)).top + view.documentTop;
    if (Math.abs(y - place.y) < 1) return false;
    place.scroller.scrollTop += y - place.y;
    return true;
  };
  for (let index = 0; index < PLACE_MEASURE_COUNT; index += 1) {
    // (no word of the editor for it: its own measuring waits for the next frame)
    view.measure?.();
    if (!bring() && index > 0) break;
  }
  let count = 0;
  const hold = () => {
    if (!isShown()) return;
    bring();
    count += 1;
    if (count < PLACE_FRAME_COUNT) requestAnimationFrame(hold);
  };
  requestAnimationFrame(hold);
}

// the smallest change that makes one text another: what differs between
// their common start and their common end
function textChangeGet(textOld, textNew) {
  if (textOld === textNew) return undefined;
  const lengthMin = Math.min(textOld.length, textNew.length);
  let start = 0;
  while (start < lengthMin && textOld.charCodeAt(start) === textNew.charCodeAt(start)) start += 1;
  let end = 0;
  while (end < lengthMin - start && textOld.charCodeAt(textOld.length - 1 - end) === textNew.charCodeAt(textNew.length - 1 - end)) end += 1;
  return { from: start, to: textOld.length - end, insert: textNew.slice(start, textNew.length - end) };
}

// the style bar of a view told to React: what it shows, and where. it is
// placed against the editor, so it goes along when the page scrolls
function barShow(view, barSet, barState) {
  const isFocused = view.hasFocus || barState.isFocused;
  const barView = isFocused && !barState.isPointerDown && !slashViewGet(view.state) ? styleBarViewGet(view.state) : null;
  if (!barView) {
    barSet((value) => (value ? null : value));
    return;
  }
  view.requestMeasure({
    key: 'lv-bar',
    read: () => {
      const rootEl = view.dom.closest('.lv-root');
      // the text may have changed since the bar was asked for (a field typed
      // into at once): a place no longer in it is not measured
      if (!rootEl || barView.to > view.state.doc.length) return null;
      return { root: rootEl.getBoundingClientRect(), start: view.coordsAtPos(barView.from, 1), end: view.coordsAtPos(barView.to, -1) };
    },
    write: (measured) => {
      if (!measured || !measured.start) return;
      const { root, start } = measured;
      const end = measured.end || start;
      // on the side asked for (above the text by default), unless the window
      // has no room there
      const isBelow = barState.side === 'below' ? end.bottom + 64 <= window.innerHeight : start.top < 64;
      const place = {
        left: Math.max(0, start.left - root.left - 6),
        top: isBelow ? end.bottom - root.top + 6 : start.top - root.top - 6,
        isBelow,
      };
      const key = JSON.stringify([barView, place]);
      barSet((value) => (value && value.key === key ? value : { barView, place, key }));
    },
  });
}

function barEventHandle(view, eventType, eventData) {
  if (!view) return;
  if (eventType === 'styleToggle') styleToggle(view, eventData.name);
  else if (eventType === 'headingSet') headingLevelSet(view, eventData.level);
  else if (eventType === 'linkRemove') linkRemove(view);
  else if (eventType === 'linkHrefSet') linkHrefSet(view, eventData.href);
  else if (eventType === 'linkApply') linkApply(view, eventData.href);
  else if (eventType === 'linkOpen') {
    const run = linkAt(view.state, view.state.selection.main.head);
    if (run) {
      const { href, linkKind } = run.link;
      const answer = liveEventEmit(view.state, 'linkOpen', { href, linkKind, isNewTab: true });
      if (answer === undefined && /^(https?:|mailto:)/.test(href)) window.open(href, '_blank', 'noopener');
    }
    return;
  }
  // the caret back in the text, where it was
  view.focus();
}

// the slash menu of a view told to React: what it lists, and where the "/" is
function slashShow(view, slashSet) {
  const slashView = slashViewGet(view.state);
  if (!slashView) {
    slashSet((value) => (value ? null : value));
    return;
  }
  view.requestMeasure({
    key: 'lv-slash',
    read: () => (slashView.pos <= view.state.doc.length ? view.coordsAtPos(slashView.pos) : null),
    write: (rect) => {
      // (asked again while the menu is open: it goes along when the page scrolls)
      const rectGet = () => (view.dom.isConnected && slashView.pos <= view.state.doc.length ? view.coordsAtPos(slashView.pos) : null);
      if (rect) slashSet({ slashView, rect: { left: rect.left, top: rect.top, bottom: rect.bottom }, rectGet });
    },
  });
}

// ---- the widgets a component draws ----

function WidgetPortalList({ host }) {
  const entryList = React.useSyncExternalStore(host.subscribe, host.entryListGet);
  return entryList.map((entry) => createPortal(<WidgetBody entry={entry} />, entry.el, String(entry.id)));
}

// the language of the text a widget stands in (core/text-lang-draw.js)
function langNearOf({ view, el }) {
  try {
    return langNearGet(view.state, view.posAtDOM(el));
  } catch {
    // not on the page: what the document is written in
    return docLangGet(view.state);
  }
}

function WidgetBody({ entry }) {
  const { spec, view, el } = entry;
  const entryRef = React.useRef(entry);
  entryRef.current = entry;
  const onEvent = React.useCallback((eventType, eventData) => (
    entryRef.current.spec.eventHandle?.(eventType, eventData, { view, el })
  ), [view, el]);
  const liveConfig = liveConfigGet(view.state);
  const format = spec.props?.config?.format;
  // Markdown drawn the way the document draws it: what stands between the
  // tags of an element, the text of a cell
  // what is followed in a document inside this one is told to the host of this one
  const linkOpenPass = React.useCallback((eventType, eventData) => (
    eventType === 'linkOpen' ? liveEventEmit(view.state, 'linkOpen', eventData) : undefined
  ), [view]);
  // (format: for a document in this one that is of another format; textPlace: for a line of it, core/text-place.js)
  const ChildrenRender = React.useMemo(() => function ChildrenRender({ text, className, format: formatOwn, textPlace }) {
    return <LiveView data={{ text: text ?? '', format: formatOwn || format }} config={{ liveConfig, textPlace, className: `lv-nested${className ? ` ${className}` : ''}`, langNear: langNearOf(entryRef.current) }} onEvent={linkOpenPass} />;
  }, [liveConfig, format, view, linkOpenPass]);
  // Markdown edited the way the document edits it: an editor of the
  // document's config and format, for a field of the component (a cell);
  // barSide as LiveEditor's
  const ChildrenEdit = React.useMemo(() => function ChildrenEdit({ text, className, format: formatOwn, textPlace, extensionList, barSide, onEvent: onEditEvent }) {
    const configEdit = React.useMemo(() => ({ liveConfig, className, textPlace, extensionList, barSide, fileTake: fileTakeGet(view.state), langNear: langNearOf(entryRef.current) }), [className, textPlace, extensionList, barSide]);
    const onEventPass = (eventType, eventData) => (eventType === 'linkOpen' ? linkOpenPass(eventType, eventData) : onEditEvent?.(eventType, eventData));
    return <LiveEditor data={{ text: text ?? '', format: formatOwn || format, mode: DOC_MODE_EDIT }} config={configEdit} onEvent={onEventPass} />;
  }, [liveConfig, format, view, linkOpenPass]);
  // what a component that holds things is dragged with (drag/hold.js); nothing
  // is dragged where the document is only read
  const isHolder = Boolean(liveConfig.compByName[spec.props?.data?.compName]?.hold) && !spec.props?.config?.isReadOnly;
  const hold = React.useMemo(() => (isHolder ? holdHostBuild(view, el, itemDragBegin, HOLD_ACT) : null), [isHolder, view, el]);
  const Comp = spec.Comp;
  useEditRoomCheck(spec, el);
  // whether it shows an edge, read each time it has drawn (core/widget-edge.js)
  React.useLayoutEffect(() => { if (spec.props?.config?.isInline) edgeMark(el); });
  const langNear = langNearOf(entry);
  // properties being dragged in its panel: it is drawn at them, its source is not written yet
  // (comp/CompPropPanel.jsx)
  const [propDraft, propDraftSet] = React.useState(null);
  const data = propDraft ? { ...spec.props?.data, props: { ...spec.props?.data?.props, ...propDraft } } : spec.props?.data;
  const onFrameEvent = React.useCallback((eventType, eventData) => {
    if (eventType !== 'propsPreview') return onEvent(eventType, eventData);
    propDraftSet(eventData.props);
    return undefined;
  }, [onEvent]);
  // assetUrlGet: where what the document names lies, as the host says (comp/asset-url.js)
  const body = <Comp {...spec.props} data={data} config={{ ...spec.props?.config, ChildrenRender, ChildrenEdit, hold, liveConfig, assetUrlGet: liveConfig.assetUrlGet, langNear }} onEvent={onEvent} />;
  return (
    <WidgetErrorBoundary name={spec.textFallback}>
      <LangNearContext.Provider value={langNear}>
        {spec.isFramed ? <CompFrame data={data} config={spec.props?.config} onEvent={onFrameEvent}>{body}</CompFrame> : body}
      </LangNearContext.Provider>
    </WidgetErrorBoundary>
  );
}

// An edit of a component opens in the room the component took: its height
// is the same with the edit open as without, as long as its data is the same
// (doc/README.md#nothing-moves-when-an-edit-opens). Checked each time the
// edit mode of a component changes, and said in the console when it does not
// hold: a change that makes it speak is not done.
function useEditRoomCheck(spec, el) {
  const editMode = spec.props?.config?.editMode || '';
  const dataKey = JSON.stringify(spec.props?.data ?? null);
  const lastRef = React.useRef({ editMode, dataKey });
  const last = lastRef.current;
  // the height before the mode changes, read while the page still shows it
  // (what a component changes by itself, a picture loaded, is no edit opening)
  const heightBefore = last.editMode !== editMode && last.dataKey === dataKey ? el.getBoundingClientRect().height : null;
  React.useLayoutEffect(() => {
    lastRef.current = { editMode, dataKey };
    if (heightBefore === null) return;
    const height = el.getBoundingClientRect().height;
    if (Math.abs(height - heightBefore) > 1) {
      console.error(`[live-editor] the edit "${editMode || 'none'}" of ${spec.textFallback || 'a component'} changed its height from ${heightBefore.toFixed(1)}px to ${height.toFixed(1)}px: `
        + 'an edit opens in the room the component took (doc/README.md#nothing-moves-when-an-edit-opens)');
    }
  });
}

// a component that fails to draw says so in its place; the document goes on
class WidgetErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <span className="lv-comp-failed">{this.props.name || 'component'} failed to draw: {String(this.state.error?.message || this.state.error)}</span>;
  }
}
