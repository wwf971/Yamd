import React from 'react';
import { LeftIcon, RightIcon, UpIcon, DownIcon } from '@wwf971/react-comp-misc';
import { observer } from 'mobx-react-lite';
import { useDocStoreContext } from '../DocStoreContext';
import type { CompEvent } from '../docStoreTypes';
import { useDocUnfocusBoundary } from '../util/useDocUnfocusBoundary';
import { useDocCompRenderContext } from './DocCompRenderContext';
import './testMobx.css';

type EventTesterProps = {
  data?: {
    compId?: string;
    sourceId?: string;
    targetId?: string;
  };
  config?: {
    isInline?: boolean;
  };
  onEvent?: (event: CompEvent) => Promise<any> | any;
  onDataChange?: (dataPatch: Record<string, any>) => Promise<any> | any;
};

// the time of a log line with its zone: 14:05:09 +09
function timeTextOfNow() {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const offsetMinute = -date.getTimezoneOffset();
  const offsetAbs = Math.abs(offsetMinute);
  const zoneText = `${offsetMinute >= 0 ? '+' : '-'}${pad(Math.floor(offsetAbs / 60))}${offsetAbs % 60 ? `:${pad(offsetAbs % 60)}` : ''}`;
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${zoneText}`;
}

const EventTester = observer(({ data = {}, config = {}, onEvent, onDataChange }: EventTesterProps) => {
  const contextDocStore = useDocStoreContext();
  const { renderCompListByParentId } = useDocCompRenderContext();
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const docAreaRef = React.useRef<HTMLDivElement | null>(null);
  const isFocusWithinPrevRef = React.useRef(false);
  const compId = String(data.compId || '');
  const compData = contextDocStore && compId
    ? contextDocStore.store.getCompDataById(contextDocStore.docId, compId)
    : null;
  const dataComp = compData?.data || data || {};
  const configComp = compData?.config || config || {};
  const isInline = configComp.isInline === true;
  const compIdTarget = String(dataComp.compIdTarget || compData?.childIdList?.[0] || '');
  const runtimeState = contextDocStore && compId
    ? contextDocStore.store.getCompRuntimeState(contextDocStore.docId, compId)
    : null;
  const isFocusWithin = runtimeState?.isFocusWithin === true;

  const [focusXPercent, setFocusXPercent] = React.useState(50);
  const [targetId, setTargetId] = React.useState(String(data.targetId || ''));
  const [sourceId, setSourceId] = React.useState(String(data.sourceId || 'event-tester'));
  const [logs, setLogs] = React.useState<any[]>([]);
  const idRef = React.useRef(1);

  React.useEffect(() => {
    setTargetId(String(dataComp.targetId || contextDocStore?.docId || ''));
  }, [dataComp.targetId, contextDocStore?.docId]);

  React.useEffect(() => {
    setSourceId(String(dataComp.sourceId || compId || 'event-tester'));
  }, [dataComp.sourceId, compId]);

  React.useLayoutEffect(() => {
    if (!contextDocStore || !compId) return undefined;
    const rootEl = rootRef.current;
    if (!rootEl) return undefined;
    contextDocStore.store.registerCompElement(contextDocStore.docId, compId, rootEl);
    return () => {
      contextDocStore.store.unregisterCompElement(contextDocStore.docId, compId, rootEl);
    };
  }, [contextDocStore, compId]);

  React.useEffect(() => {
    const wasFocusWithin = isFocusWithinPrevRef.current;
    isFocusWithinPrevRef.current = isFocusWithin;
    if (!wasFocusWithin || isFocusWithin) return;
    const docAreaEl = docAreaRef.current;
    if (!docAreaEl) return;
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement && docAreaEl.contains(activeElement)) {
      activeElement.blur();
    }
    const selection = window.getSelection?.();
    if (selection && selection.rangeCount > 0) {
      selection.removeAllRanges();
    }
  }, [isFocusWithin]);

  useDocUnfocusBoundary({
    store: contextDocStore?.store,
    docId: String(contextDocStore?.docId || ''),
    focusAreaRef: docAreaRef,
    triggerAreaRef: rootRef,
    compIdFocusOnBoundary: compId,
    reason: 'eventTesterDocUnfocus',
  });

  const pushLog = React.useCallback((direction: string, eventType: string, dataEvent: any) => {
    setLogs((prev) => {
      const next = [
        {
          id: idRef.current,
          direction,
          eventType,
          eventData: dataEvent,
          time: timeTextOfNow(),
        },
        ...prev,
      ];
      idRef.current += 1;
      return next.slice(0, 80);
    });
  }, []);

  const sendWrappedEvent = React.useCallback(async (eventTarget: CompEvent) => {
    const eventTester: CompEvent = {
      type: 'sendEventToDoc',
      sourceId,
      targetId,
      data: {
        event: eventTarget,
      },
    };
    pushLog('in', eventTarget.type, eventTarget);
    const result = onEvent ? await onEvent(eventTester) : { code: -1, message: 'No target connected.' };
    pushLog('in-result', eventTarget.type, result || { code: -1, message: 'No result' });
  }, [pushLog, onEvent, sourceId, targetId]);

  const sendEvent = React.useCallback(async (type: string, dataEvent: any = {}) => {
    await sendWrappedEvent({
      type,
      sourceId,
      targetId,
      data: dataEvent,
    });
  }, [sendWrappedEvent, sourceId, targetId]);

  const xRatio = focusXPercent / 100;
  const setSampleText = async () => {
    if (!onDataChange) {
      pushLog('in-result', 'setTextData', { code: -1, message: 'No data-change handler.' });
      return;
    }
    const result = await onDataChange({
      compIdTarget,
      dataPatch: {
        text: `TextBasic text updated by EventTester.
Line 2 keeps explicit break.
Line 3 checks wrapping in narrow width.`,
      },
    });
    pushLog('in-result', 'setTextData', result || { code: -1, message: 'No result' });
  };

  return (
    <section
      ref={rootRef}
      className={`tester-panel event-tester-root ${isInline ? 'is-inline' : ''}`}
      data-mobx-comp-id={compId}
      data-mobx-comp-name="EventTester"
    >
      <div className="tester-panel-head">
        <div className="tester-panel-title">Event tester</div>
        <div className="tester-panel-note">sends events to the document below, as the page would</div>
      </div>

      <div className="tester-panel-body">
        <div ref={docAreaRef} className="tester-paper event-tester-doc-area">
          {compId ? renderCompListByParentId(compId) : null}
        </div>

        <div className="tester-field-row">
          <label className="tester-field">
            <span className="tester-field-label">Source id</span>
            <input value={sourceId} onChange={(event) => setSourceId(event.target.value)} className="tester-input" />
          </label>
          <label className="tester-field">
            <span className="tester-field-label">Target id</span>
            <input value={targetId} onChange={(event) => setTargetId(event.target.value)} className="tester-input" />
          </label>
          <label className="tester-field">
            <span className="tester-field-label">Data target</span>
            <input value={compIdTarget} readOnly className="tester-input" />
          </label>
        </div>

        <div className="event-tester-controls">
          <div className="tester-section">
            <div className="tester-section-label">Focus in from an edge</div>
            <div className="event-tester-pad">
              <EventButton
                className="is-above"
                Icon={DownIcon}
                label="Above"
                eventText="focus · fromUp"
                onClick={() => sendEvent('focus', { direction: 'fromUp' })}
              />
              <EventButton
                className="is-left"
                Icon={RightIcon}
                label="Left"
                eventText="focus · fromLeft"
                onClick={() => sendEvent('focus', { direction: 'fromLeft' })}
              />
              <span className="event-tester-pad-center" aria-hidden="true" />
              <EventButton
                className="is-right"
                Icon={LeftIcon}
                label="Right"
                eventText="focus · fromRight"
                onClick={() => sendEvent('focus', { direction: 'fromRight' })}
              />
              <EventButton
                className="is-below"
                Icon={UpIcon}
                label="Below"
                eventText="focus · fromDown"
                onClick={() => sendEvent('focus', { direction: 'fromDown' })}
              />
            </div>
          </div>

          <div className="tester-section">
            <div className="tester-section-label">At a point</div>
            <label className="event-tester-range-row">
              <span className="tester-field-label">Pointer x</span>
              <input
                type="range"
                min={0}
                max={100}
                value={focusXPercent}
                onChange={(event) => setFocusXPercent(Number(event.target.value))}
                className="tester-range"
              />
              <span className="event-tester-range-value">{focusXPercent}%</span>
            </label>
            <div className="tester-toolbar">
              <EventButton
                Icon={DownIcon}
                label="Enter from above"
                eventText="focus · fromAbove, at pointer x"
                onClick={() => sendEvent('focus', { direction: 'fromAbove', mousePos: { xRatio } })}
              />
              <EventButton
                Icon={UpIcon}
                label="Enter from below"
                eventText="focus · fromBelow, at pointer x"
                onClick={() => sendEvent('focus', { direction: 'fromBelow', mousePos: { xRatio } })}
              />
              <EventButton
                label="Click"
                eventText="clickSingle, at pointer x"
                onClick={() => sendEvent('clickSingle', { mousePos: { xRatio } })}
              />
            </div>
          </div>

          <div className="event-tester-column">
            <div className="tester-section">
              <div className="tester-section-label">Focus out</div>
              <div className="tester-toolbar">
                <EventButton
                  Icon={LeftIcon}
                  label="To the left"
                  eventText="unfocus · left"
                  onClick={() => sendEvent('unfocus', { direction: 'left' })}
                />
                <EventButton
                  Icon={RightIcon}
                  label="To the right"
                  eventText="unfocus · right"
                  onClick={() => sendEvent('unfocus', { direction: 'right' })}
                />
              </div>
            </div>
            <div className="tester-section">
              <div className="tester-section-label">Data</div>
              <div className="tester-toolbar">
                <EventButton
                  label="Set sample text"
                  eventText="setTextData on the data target"
                  onClick={setSampleText}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="tester-section">
          <div className="event-tester-log-head">
            <div className="tester-section-label">
              Event log <span className="tester-count">{logs.length}</span>
            </div>
            <button
              type="button"
              className="tester-button"
              data-quiet=""
              disabled={logs.length === 0}
              onClick={() => setLogs([])}
            >
              Clear
            </button>
          </div>
          <div className="tester-log">
            {logs.length === 0 ? (
              <div className="tester-empty">What is sent to the document, and what it answers, is listed here.</div>
            ) : logs.map((log) => {
              const isResult = log.direction === 'in-result';
              const isOk = isResult && Number(log.eventData?.code) === 0;
              return (
                <div className="tester-log-row" key={log.id}>
                  <span className="tester-log-time">{log.time}</span>
                  <span>
                    <span className="tester-badge" data-tone={isResult ? (isOk ? 'ok' : 'error') : undefined}>
                      {isResult ? 'answer' : 'sent'}
                    </span>
                  </span>
                  <span className="tester-log-name">{log.eventType}</span>
                  <span className="tester-log-data">{JSON.stringify(log.eventData)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
});

// a button sending one event: an arrow saying from where, its words, and
// the event it sends when hovered
function EventButton({ Icon, label, eventText, onClick, className = '' }: {
  Icon?: React.ComponentType<any>;
  label: string;
  eventText: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button type="button" className={`tester-button ${className}`.trim()} title={eventText} onClick={onClick}>
      {Icon ? <span className="tester-button-icon"><Icon /></span> : null}
      {label}
    </button>
  );
}

export default EventTester;
