import React from 'react';
import { createPortal } from 'react-dom';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { liveConfigGet, liveEventEmit } from './core/config.js';
import { docPropGet, docPropSet, DOC_FORMAT_MD, DOC_MODE_EDIT, DOC_MODE_VIEW } from './core/doc-prop.js';
import { liveExtensionBuild } from './core/extension.js';
import { widgetHostCreate } from './core/widget.js';
import { liveConfigBuild } from './live-config-full.js';
import { slashChoose, slashViewGet } from './slash/slash-state.js';
import { SlashMenu } from './slash/SlashMenu.jsx';
import { headingLevelSet, linkAt, linkApply, linkHrefSet, linkRemove, styleBarViewGet, styleToggle } from './style/style-command.js';
import { StyleBar } from './style/StyleBar.jsx';
import { CompFrame } from './comp/CompFrame.jsx';
import './LiveEditor.css';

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
//   onEvent  ('textChange', { text })        the text was changed in the editor
//            ('selectionChange', { anchor, head })
//            ('linkOpen', { href, linkKind, isNewTab })
//            ('viewReady', { view })         the CodeMirror view, for a host that drives it
//
// The text is the host's: the editor reports a change and shows what it is
// given, so two editors given one text show each other's typing.
export function LiveEditor({ data, config, onEvent }) {
  const liveConfig = config?.liveConfig || liveConfigDefaultGet();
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
  const host = React.useMemo(() => widgetHostCreate(), []);
  const [slash, slashSet] = React.useState(null);
  const [bar, barSet] = React.useState(null);
  // the bar is kept while its field is typed in; it waits while the pointer selects
  const barRef = React.useRef({ isFocused: false, isPointerDown: false });

  React.useEffect(() => {
    const eventEmit = (eventType, eventData) => {
      if (eventType === 'textChange') textHeldRef.current = eventData.text;
      return onEventRef.current?.(eventType, eventData);
    };
    const view = new EditorView({
      parent: elRef.current,
      state: EditorState.create({
        doc: textHeldRef.current,
        extensions: [
          liveExtensionBuild({ config: liveConfig, host, onEvent: eventEmit, docProp: { format, mode } }),
          config?.extensionList || [],
          EditorView.updateListener.of((update) => {
            slashShow(update.view, slashSet);
            barShow(update.view, barSet, barRef.current);
          }),
        ],
      }),
    });
    viewRef.current = view;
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
      view.destroy();
      viewRef.current = null;
      slashSet(null);
      barSet(null);
    };
    // the format and the mode of a living editor are changed below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveConfig, host]);

  React.useEffect(() => {
    const view = viewRef.current;
    if (!view || text === textHeldRef.current) return;
    textHeldRef.current = text;
    const change = textChangeGet(view.state.doc.toString(), text);
    // the text of the host is taken as it is: nothing of it is held back
    if (change) view.dispatch({ changes: change, filter: false });
  }, [text]);

  React.useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const prop = docPropGet(view.state);
    if (prop.format !== format || prop.mode !== mode) view.dispatch({ effects: docPropSet.of({ format, mode }) });
  }, [format, mode]);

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
      // above the text, unless the window has no room there
      const isBelow = start.top < 64;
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
      if (rect) slashSet({ slashView, rect: { left: rect.left, top: rect.top, bottom: rect.bottom } });
    },
  });
}

// ---- the widgets a component draws ----

function WidgetPortalList({ host }) {
  const entryList = React.useSyncExternalStore(host.subscribe, host.entryListGet);
  return entryList.map((entry) => createPortal(<WidgetBody entry={entry} />, entry.el, String(entry.id)));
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
  const ChildrenRender = React.useMemo(() => function ChildrenRender({ text, className }) {
    return <LiveView data={{ text: text ?? '', format }} config={{ liveConfig, className: `lv-nested${className ? ` ${className}` : ''}` }} />;
  }, [liveConfig, format]);
  // Markdown edited the way the document edits it: an editor of the
  // document's config and format, for a field of the component (a cell)
  const ChildrenEdit = React.useMemo(() => function ChildrenEdit({ text, className, extensionList, onEvent: onEditEvent }) {
    const configEdit = React.useMemo(() => ({ liveConfig, className, extensionList }), [className, extensionList]);
    return <LiveEditor data={{ text: text ?? '', format, mode: DOC_MODE_EDIT }} config={configEdit} onEvent={onEditEvent} />;
  }, [liveConfig, format]);
  const Comp = spec.Comp;
  useEditRoomCheck(spec, el);
  // assetUrlGet: where what the document names lies, as the host says (comp/asset-url.js)
  const body = <Comp {...spec.props} config={{ ...spec.props?.config, ChildrenRender, ChildrenEdit, liveConfig, assetUrlGet: liveConfig.assetUrlGet }} onEvent={onEvent} />;
  return (
    <WidgetErrorBoundary name={spec.textFallback}>
      {spec.isFramed ? <CompFrame data={spec.props?.data} config={spec.props?.config} onEvent={onEvent}>{body}</CompFrame> : body}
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
