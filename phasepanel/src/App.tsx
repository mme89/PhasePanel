import { UpdatesDialog } from './UpdatesDialog';
import { LogTileEditor, LogTileView } from './LogTile';
import type { LogTile } from '../shared/model';
import { DashboardBackgroundEditor } from './DashboardBackgroundEditor';
import { TotalTileEditor } from './TotalTileEditor';
import { readingBindings, totalReading } from '../shared/totals';
import {
  isGraphTile,
  isTotalTile,
  type GraphTile,
  type TotalTile,
} from '../shared/model';
import { fixedCanvasDashboard, saveCanvasWidget } from './ungroupedCanvas';
import { CopyGroupEditor } from './CopyGroupEditor';
import { copyGroup } from '../shared/copyGroup';
import { groupTextColor } from './groupColor';
import { GroupArrangement } from './GroupArrangement';
import { DateTimeTileEditor, dateTimeContent } from './DateTimeTile';
import type { DateTimeTile } from '../shared/model';
import {
  isMeasurementTile,
  type DashboardTile,
  type TextTile as TextTileModel,
} from '../shared/model';
import { TextTileEditor, TextTileView } from './TextTile';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { newId } from '../shared/id.js';
import {
  exportDashboards,
  importDashboards,
  MAX_DASHBOARD_FILE_BYTES,
} from '../shared/dashboardTransfer';
import { transformStrategy } from 'react-grid-layout/core';
import { DashboardCanvas } from './DashboardCanvas';
import { useContainerWidth, type Layout } from 'react-grid-layout';
import { CanvasTileGrid } from './CanvasTileGrid';
import { TilePositionEditor } from './TilePositionEditor';
import {
  linkTiles,
  snapLinkedWidgets,
  unlinkTiles,
  validTileLinks,
} from './tileLinks';
import { alignTiles, distributeTiles, type Alignment } from './tilePlacement';
import { TilePanelContext } from './Modal';
import { AlignIcon } from './AlignIcon';
import { copyTiles, pasteTiles, readCopiedTiles } from './tileClipboard';
import {
  announceEditing,
  clearDraft,
  editedElsewhere,
  readDraft,
  storeDraft,
  type StoredDraft,
} from './draftRecovery';
import { useMarquee } from './useMarquee';
import {
  bindingKey,
  dashboardInput,
  dashboardResolutionSchema,
  type Dashboard,
  type DisplayDefaults,
  type DashboardGroup,
  type Reading,
  type Widget,
} from '../shared/model';
import { api, message } from './api';
import { TileSizeEditor } from './TileSizeEditor';
import { ToolbarMenu } from './ToolbarMenu';
import { tileName } from './tileName';
import { DashboardDefaultsEditor } from './DashboardDefaultsEditor';
import { BulkWidgetEditor } from './BulkWidgetEditor';
import { WidgetEditor } from './WidgetEditor';
import { useReadings } from './useReadings';
import { useAlarmSound } from './useAlarmSound';
import { useAlarmStatuses } from './useAlarmStatuses';
import { SoundSettingsDialog } from './SoundSettingsDialog';
import { useFullscreen } from './useFullscreen';
import { Modal } from './Modal';
import { SourceSettingsDialog } from './SourceSettingsDialog';
import { CollectorSettingsDialog } from './CollectorSettingsDialog';
import { StorageSettingsDialog } from './StorageSettingsDialog';
import { ServerSettingsDialog } from './ServerSettingsDialog';
import { NotificationSettingsDialog } from './NotificationSettingsDialog';
import { ExportSettingsDialog } from './ExportSettingsDialog';
import { ExportDashboardsDialog } from './ExportDashboardsDialog';
import { GroupEditor } from './GroupEditor';
import { saveGroup, removeGroup, applyTileSize } from '../shared/groups';
import { NumericValue } from './NumericValue';
import { Gauge } from './Gauge';
import {
  BarDisplay,
  SparklineDisplay,
  StatusDisplay,
} from './MeasurementDisplays';
import { LineGraph } from './LineGraph';
import { GraphTileEditor } from './GraphTileEditor';
import { GraphTileView } from './GraphTileView';
import { ConsumptionTileEditor, ConsumptionTileView } from './ConsumptionTile';
import { isConsumptionTile, type ConsumptionTile } from '../shared/model';
import { HistoryView, type HistoryJump } from './HistoryView';
import { EventHistoryView } from './EventHistoryView';
import { DeviceHistoryView } from './DeviceHistoryView';
import type { GraphSample } from './graphHistory';
import {
  evaluateRange,
  withDashboardDefaults,
  dashboardMeasurementDefaults,
  defaultsForMeasurement,
  editableDashboard,
} from '../shared/range';
import type { CSSProperties } from 'react';

const time = (value?: string | null) =>
  value ? new Date(value).toLocaleTimeString('en-GB') : '—';
const rotationIntervals = [5, 10, 30, 60, 120, 300] as const;
const initialRotationSeconds = Number(
  new URLSearchParams(window.location.search).get('rotate'),
);
function moveDashboard(
  dashboards: Dashboard[],
  sourceId: string,
  targetId: string,
  after: boolean,
) {
  const source = dashboards.findIndex((dashboard) => dashboard.id === sourceId);
  const target = dashboards.findIndex((dashboard) => dashboard.id === targetId);
  if (source < 0 || target < 0 || source === target) return dashboards;
  const reordered = [...dashboards];
  const [moved] = reordered.splice(source, 1);
  const destination = reordered.findIndex(
    (dashboard) => dashboard.id === targetId,
  );
  reordered.splice(destination + Number(after), 0, moved);
  return reordered;
}
function Bolt() {
  return (
    <svg
      width="22"
      height="26"
      viewBox="0 0 24 28"
      fill="none"
      aria-hidden="true"
    >
      <path d="M14 1 2 16h8L8 27 22 10h-9z" fill="currentColor" />
    </svg>
  );
}
function editableGraphFromLegacy(widget: Widget): GraphTile {
  return {
    id: widget.id,
    kind: 'graph',
    ...(widget.groupId ? { groupId: widget.groupId } : {}),
    label: widget.label,
    sources: [
      {
        binding: widget.binding,
        deviceName: widget.deviceName,
        label: widget.label,
        unit: widget.unit,
      },
    ],
    unit: widget.unit,
    decimals: widget.decimals,
    graphMinutes: widget.graphMinutes ?? 15,
    x: widget.x,
    y: widget.y,
    w: widget.w,
    h: widget.h,
  };
}
function Tile({
  widget: original,
  defaults,
  reading,
  graphSamples = [],
  editing,
  loading,
  error,
  staleMs,
  now,
}: {
  widget: Widget | TotalTile;
  defaults?: DisplayDefaults;
  reading?: Reading;
  graphSamples?: GraphSample[];
  editing: boolean;
  loading: boolean;
  error: string;
  staleMs: number;
  now: number;
}) {
  const widget = isMeasurementTile(original)
    ? withDashboardDefaults(original, defaults)
    : original;
  const [graphControlsTarget, setGraphControlsTarget] =
    useState<HTMLElement | null>(null);
  const legacyGraph = isMeasurementTile(widget) && widget.display === 'graph';
  let status: string =
    loading && !reading ? 'loading' : (reading?.status ?? 'unavailable');
  if (error) status = 'error';
  if (
    (status === 'ok' || status === 'partial') &&
    reading &&
    now - Date.parse(reading.sourceTime ?? reading.retrievedAt) > staleMs
  )
    status = 'stale';
  const showNoData = status === 'error' || status === 'unavailable';
  const noDataReason =
    status === 'error'
      ? error || reading?.message || 'Measurement request failed.'
      : 'No current reading.';
  const missingCount = isTotalTile(widget)
    ? (reading?.missingInputs?.length ?? 0)
    : 0;
  const value = reading?.value;
  const rangeState = evaluateRange(value, widget.range).state;
  const alarm =
    status === 'ok' && (rangeState === 'low' || rangeState === 'high');
  const gauge = widget.display === 'gauge' && (widget.scale ?? widget.range);
  const bar = widget.display === 'bar' && (widget.scale ?? widget.range);
  const normalColor = widget.normalColor ?? widget.range?.color ?? '#32a852';
  const rangeLabel =
    rangeState === 'low'
      ? 'Below lower limit'
      : rangeState === 'high'
        ? 'Above upper limit'
        : 'Within range';
  return (
    <article
      className={`metric-tile ${isTotalTile(widget) ? 'total-tile' : ''} state-${status} ${widget.w < 3 || widget.h < 3 ? 'compact-tile' : ''} ${widget.display === 'status' ? 'traffic-light-tile' : ''} ${widget.display === 'status' && (widget.w < 2 || widget.h < 2) ? 'traffic-light-tile--mini' : ''} ${gauge ? 'gauge-tile' : ''} ${alarm ? 'range-alarm' : ''}`}
      style={
        {
          backgroundColor: widget.backgroundColor,
          '--range-color':
            status === 'ok' &&
            (widget.range ||
              (defaults?.normalColor &&
                original.useDashboardDefaults !== false))
              ? normalColor
              : undefined,
        } as CSSProperties
      }
    >
      <header
        className={
          legacyGraph
            ? 'graph-tile-header'
            : editing
              ? 'drag-handle'
              : undefined
        }
      >
        {!legacyGraph && (
          <div className="tile-top">
            <span className="tile-device">
              {editing && <span aria-hidden="true">⠿ </span>}
              {isTotalTile(widget)
                ? `Total · ${widget.sources.length} values`
                : widget.deviceName}
            </span>
          </div>
        )}
        <h2 className={legacyGraph && editing ? 'drag-handle' : undefined}>
          {legacyGraph && editing && <span aria-hidden="true">⠿ </span>}
          {widget.label}
        </h2>
        {legacyGraph && (
          <div ref={setGraphControlsTarget} className="graph-header-controls" />
        )}
      </header>
      {isTotalTile(widget) && missingCount > 0 && (
        <div className="total-warning" role="status" title={reading?.message}>
          ⚠ {missingCount} of {widget.sources.length} values missing
        </div>
      )}
      <div className="tile-value-area">
        <div
          className={`tile-error ${status === 'error' ? 'tile-error--failure' : ''}`}
          role={showNoData ? 'status' : undefined}
          aria-hidden={!showNoData}
          title={noDataReason}
          aria-label={`${status === 'error' ? 'Error' : 'No data'}: ${noDataReason}`}
        >
          {status === 'error' ? (
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="9"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="m9 9 6 6m0-6-6 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 3 2 21h20L12 3Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M12 9v5m0 3v1"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          )}
          <span>{status === 'error' ? 'Error' : 'No data'}</span>
        </div>
        {widget.display === 'graph' && isMeasurementTile(widget) ? (
          <LineGraph
            series={[
              {
                key: bindingKey(widget.binding),
                label: widget.binding.channel,
                samples: graphSamples,
                color: alarm ? '#c62828' : normalColor,
              },
            ]}
            minutes={widget.graphMinutes ?? 15}
            now={now}
            unit={reading?.unit || widget.unit}
            decimals={widget.decimals}
            controlsTarget={graphControlsTarget}
          />
        ) : gauge ? (
          <Gauge
            value={value}
            unit={reading?.unit || widget.unit}
            decimals={widget.decimals}
            scale={gauge}
            range={widget.range}
            color={normalColor}
            current={status === 'ok'}
          />
        ) : bar ? (
          <BarDisplay
            value={value}
            unit={reading?.unit || widget.unit}
            decimals={widget.decimals}
            scale={bar}
            range={widget.range}
            current={status === 'ok'}
          />
        ) : widget.display === 'status' ? (
          <StatusDisplay
            value={value}
            unit={reading?.unit || widget.unit}
            decimals={widget.decimals}
            range={widget.range}
            status={status}
          />
        ) : widget.display === 'sparkline' && isMeasurementTile(widget) ? (
          <SparklineDisplay
            value={value}
            unit={reading?.unit || widget.unit}
            decimals={widget.decimals}
            samples={graphSamples}
            now={now}
            current={status === 'ok'}
          />
        ) : (
          <NumericValue
            value={
              value !== null && value !== undefined
                ? value.toLocaleString('en-GB', {
                    minimumFractionDigits: widget.decimals,
                    maximumFractionDigits: widget.decimals,
                  })
                : '—'
            }
            unit={reading?.unit || widget.unit}
            minimumIntegerDigits={isTotalTile(widget) ? 4 : 0}
          />
        )}
      </div>
      {widget.range && !gauge && (
        <div className="range-caption">
          {status === 'ok' ? rangeLabel : 'Limits'}: {widget.range.min}–
          {widget.range.max} {reading?.unit || widget.unit}
        </div>
      )}
      <div className="tile-bottom">
        <span>
          {isTotalTile(widget) ? (
            <span
              title={widget.sources
                .map((source) => `${source.deviceName}: ${source.label}`)
                .join(' + ')}
            >
              Σ {widget.sources.map((source) => source.label).join(' + ')}
            </span>
          ) : (
            <>
              {widget.binding.channel} <span className="separator">/</span>{' '}
              {widget.binding.project}
            </>
          )}
        </span>
        <span
          title={
            reading?.sourceTimestampNs
              ? `${reading.sourceTimestampNs} ns`
              : 'Source timestamp unavailable'
          }
        >
          {reading?.sourceTime
            ? time(reading.sourceTime)
            : reading
              ? `Fetched ${time(reading.retrievedAt)}`
              : 'No reading yet'}
        </span>
      </div>
    </article>
  );
}
// Below this scale an empty group is too low for a readable button.
const EMPTY_GROUP_BUTTON_SCALE = 0.34;

export default function App() {
  const importFile = useRef<HTMLInputElement>(null);
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [activeId, setActiveId] = useState(
    () => new URLSearchParams(window.location.search).get('dashboard') ?? '',
  );
  const [displayMode, setDisplayMode] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'display',
  );
  const [historyOpen, setHistoryOpen] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'history',
  );
  const [eventHistoryOpen, setEventHistoryOpen] = useState(
    () => new URLSearchParams(window.location.search).get('view') === 'events',
  );
  const [deviceHistoryOpen, setDeviceHistoryOpen] = useState(
    () =>
      new URLSearchParams(window.location.search).get('view') ===
      'device-history',
  );
  const [historyJump, setHistoryJump] = useState<HistoryJump>();
  const [rotationSeconds, setRotationSeconds] = useState(() =>
    rotationIntervals.some((seconds) => seconds === initialRotationSeconds)
      ? initialRotationSeconds
      : 0,
  );
  const [chosenRotationSeconds, setChosenRotationSeconds] = useState(
    rotationSeconds || 30,
  );
  const [jumpToAlarms, setJumpToAlarms] = useState(true);
  const [alarmFocusId, setAlarmFocusId] = useState<string>();
  const acknowledgedAlarmIds = useRef(new Set<string>());
  const seenAlarmIds = useRef(new Set<string>());
  const alarmStatuses = useAlarmStatuses(dashboards.length > 0);
  const alarmSound = useAlarmSound();
  const fullscreen = useFullscreen();
  function dashboardUrl(
    id: string,
    display: boolean,
    history: 'history' | 'events' | 'device-history' | null = null,
  ) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('dashboard', id);
    else url.searchParams.delete('dashboard');
    if (display) url.searchParams.set('view', 'display');
    else if (history) url.searchParams.set('view', history);
    else url.searchParams.delete('view');
    if (rotationSeconds)
      url.searchParams.set('rotate', String(rotationSeconds));
    else url.searchParams.delete('rotate');
    return url.pathname + url.search;
  }
  const [draftHistory, setDraftHistory] = useState<{
    past: Dashboard[];
    present?: Dashboard;
    future: Dashboard[];
    /** The draft as it was opened; anything else is an unsaved change. */
    base?: Dashboard;
  }>({ past: [], future: [] });
  const draft = draftHistory.present;
  const setDraft = useCallback(
    (
      update:
        | Dashboard
        | undefined
        | ((current: Dashboard | undefined) => Dashboard | undefined),
    ) => {
      setDraftHistory((history) => {
        const next =
          typeof update === 'function' ? update(history.present) : update;
        if (next === history.present) return history;
        if (!history.present || !next || history.present.id !== next.id) {
          return { past: [], present: next, future: [], base: next };
        }
        return {
          ...history,
          past: [...history.past.slice(-49), history.present],
          present: next,
          future: [],
        };
      });
    },
    [],
  );
  const canUndo = draftHistory.past.length > 0;
  const canRedo = draftHistory.future.length > 0;
  const [selectedTileIds, setSelectedTileIds] = useState<string[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>();
  function undoDraft() {
    setDraftHistory((history) => {
      if (!history.past.length || !history.present) return history;
      const previous = history.past[history.past.length - 1];
      return {
        ...history,
        past: history.past.slice(0, -1),
        present: previous,
        future: [history.present, ...history.future].slice(0, 50),
      };
    });
    setPlacementRevision((n) => n + 1);
  }
  function redoDraft() {
    setDraftHistory((history) => {
      if (!history.future.length || !history.present) return history;
      const [next, ...rest] = history.future;
      return {
        ...history,
        past: [...history.past.slice(-49), history.present],
        present: next,
        future: rest,
      };
    });
    setPlacementRevision((n) => n + 1);
  }
  function duplicateTiles(ids: string[]) {
    setDraft((d) => {
      if (!d) return d;
      let next = d;
      for (const id of ids) {
        if (next.widgets.length >= 100) break;
        const original = next.widgets.find((w) => w.id === id);
        if (!original) continue;
        const clone = { ...structuredClone(original), id: newId() };
        next = saveCanvasWidget(next, clone, containerRef.current);
      }
      return next;
    });
    setPlacementRevision((n) => n + 1);
  }
  function removeTiles(ids: string[]) {
    const target = new Set(ids);
    setDraft((d) => {
      if (!d) return d;
      const widgets = d.widgets.filter((w) => !target.has(w.id));
      const tileLinks = validTileLinks(d.tileLinks, widgets);
      return {
        ...d,
        widgets,
        tileLinks: tileLinks.length ? tileLinks : undefined,
      };
    });
    setSelectedTileIds((current) => current.filter((id) => !target.has(id)));
  }
  /** Tiles and groups share the selection bar, so only one kind is selected. */
  function selectGroup(id: string | undefined) {
    setSelectedTileIds([]);
    setSelectedGroupId(id);
  }
  function toggleTileSelection(id: string) {
    setSelectedGroupId(undefined);
    setSelectedTileIds((ids) =>
      ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
    );
  }
  function alignSelectedTiles(alignment: Alignment) {
    setDraft((d) => {
      if (!d) return d;
      const selected = d.widgets.filter((w) => selectedTileIds.includes(w.id));
      if (selected.length < 2) return d;
      const groupId = selected[0].groupId;
      if (!selected.every((w) => w.groupId === groupId)) return d;
      const sectionWidgets = d.widgets.filter((w) => w.groupId === groupId);
      const aligned = alignTiles(
        sectionWidgets.map((w) => ({
          id: w.id,
          x: w.x,
          y: w.y,
          w: w.w,
          h: w.h,
        })),
        new Set(selectedTileIds),
        alignment,
      );
      const byId = new Map(aligned.map((item) => [item.id, item]));
      return {
        ...d,
        widgets: d.widgets.map((w) => {
          const moved = byId.get(w.id);
          return moved
            ? {
                ...w,
                x: Math.max(0, Math.min(12 - w.w, moved.x)),
                y: Math.max(0, Math.min(10000, moved.y)),
              }
            : w;
        }),
      };
    });
    setPlacementRevision((n) => n + 1);
  }
  function distributeSelected(direction: 'horizontal' | 'vertical') {
    const tiles = (draft?.widgets ?? []).filter((widget) =>
      selectedTileIds.includes(widget.id),
    );
    const groupId = tiles[0]?.groupId;
    if (tiles.some((widget) => widget.groupId !== groupId))
      return {
        error: 'Select tiles from the same group to space them evenly.',
      };
    const links = validTileLinks(draft?.tileLinks, draft?.widgets ?? []);
    if (links.some((link) => link.some((id) => selectedTileIds.includes(id))))
      return { error: 'Linked tiles stay together. Unlink them first.' };
    const section = draft!.widgets.filter((w) => w.groupId === groupId);
    // Tile sizes include a 20 px gutter, which neighbours may close.
    const gutter =
      direction === 'horizontal'
        ? (20 * 12) /
          ((groupId ? (draft!.groupLayoutWidth ?? gridWidth) - 40 : gridWidth) +
            20)
        : 20 / 92;
    const spaced = distributeTiles(
      section.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })),
      new Set(selectedTileIds),
      direction,
      -gutter,
    );
    if ('error' in spaced) return spaced;
    const others = spaced.tiles.filter((t) => !selectedTileIds.includes(t.id));
    const covers = spaced.tiles.some(
      (tile) =>
        selectedTileIds.includes(tile.id) &&
        others.some(
          (other) =>
            tile.x < other.x + other.w - 1e-6 &&
            tile.x + tile.w > other.x + 1e-6 &&
            tile.y < other.y + other.h - 1e-6 &&
            tile.y + tile.h > other.y + 1e-6,
        ),
    );
    return covers
      ? { error: 'Even spacing would cover a tile that is not selected.' }
      : spaced;
  }
  function distributeSelectedTiles(direction: 'horizontal' | 'vertical') {
    const spaced = distributeSelected(direction);
    if ('error' in spaced) return;
    const byId = new Map(spaced.tiles.map((tile) => [tile.id, tile]));
    setDraft(
      (d) =>
        d && {
          ...d,
          widgets: d.widgets.map((widget) => {
            const moved = byId.get(widget.id);
            return moved && (moved.x !== widget.x || moved.y !== widget.y)
              ? { ...widget, x: moved.x, y: moved.y }
              : widget;
          }),
        },
    );
    setPlacementRevision((n) => n + 1);
  }
  function matchSelectedTileSizes() {
    setDraft((d) => {
      if (!d) return d;
      const first = d.widgets.find((w) => w.id === selectedTileIds[0]);
      if (!first) return d;
      const selected = new Set(selectedTileIds);
      return {
        ...d,
        widgets: d.widgets.map((w) =>
          selected.has(w.id)
            ? {
                ...w,
                w: first.w,
                h: first.h,
                x: Math.min(w.x, Math.max(0, 12 - first.w)),
              }
            : w,
        ),
      };
    });
    setPlacementRevision((n) => n + 1);
  }
  function moveSelectedTilesToGroup(targetGroupId: string) {
    setDraft((d) => {
      if (!d) return d;
      const groupId = targetGroupId || undefined;
      let next = d;
      for (const id of selectedTileIds) {
        const widget = next.widgets.find((w) => w.id === id);
        if (!widget || widget.groupId === groupId) continue;
        next = saveCanvasWidget(
          next,
          { ...widget, groupId },
          containerRef.current,
        );
      }
      return next;
    });
    setPlacementRevision((n) => n + 1);
  }
  const [config, setConfig] = useState<{
    mock: boolean;
    source: 'mock' | 'gridvis' | 'modbus';
    staleMs: number;
    sourceRevision: number;
    hasSavedDeviceHistory?: boolean;
    version?: string;
    storageSettingsVisible?: boolean;
    serverSettingsVisible?: boolean;
  }>();
  const [error, setError] = useState('');
  const [busyCount, setBusyCount] = useState(0);
  const busy = busyCount > 0;
  const loadController = useRef<AbortController | null>(null);
  const loadSequence = useRef(0);
  const [booting, setBooting] = useState(true);
  const [arrangingGroups, setArrangingGroups] = useState(false);
  const [positioningTiles, setPositioningTiles] = useState(false);
  const [placementRevision, setPlacementRevision] = useState(0);
  const [dateTimeEditor, setDateTimeEditor] = useState<DateTimeTile | 'new'>();
  const [totalEditor, setTotalEditor] = useState<TotalTile | 'new'>();
  const [graphEditor, setGraphEditor] = useState<GraphTile | 'new'>();
  const [consumptionEditor, setConsumptionEditor] = useState<
    ConsumptionTile | 'new'
  >();
  const [logEditor, setLogEditor] = useState<LogTile | 'new'>();
  const [textEditor, setTextEditor] = useState<TextTileModel | 'new'>();
  const [tileEditor, setTileEditor] = useState<
    DashboardTile | 'new' | 'bulk'
  >();
  // Settings of an existing tile open beside the canvas, where their effect
  // shows while they change. Only new tiles use a dialog.
  const configuredTile = [
    tileEditor,
    graphEditor,
    totalEditor,
    consumptionEditor,
    logEditor,
    textEditor,
    dateTimeEditor,
  ].find((item): item is DashboardTile => typeof item === 'object');
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);
  const [panelSide, setPanelSide] = useState<'left' | 'right'>('right');
  // The panel covers one edge of the canvas. Change sides only when the other
  // one shows more of the tile being configured.
  useLayoutEffect(() => {
    if (!configuredTile || !panelSlot) return;
    const tile = containerRef.current
      ?.querySelector(`[data-testid="tile-${configuredTile.id}"]`)
      ?.getBoundingClientRect();
    const area = panelSlot.parentElement!.getBoundingClientRect();
    if (!tile) return;
    const covered = {
      left: Math.max(0, area.left + panelSlot.offsetWidth - tile.left),
      right: Math.max(0, tile.right - (area.right - panelSlot.offsetWidth)),
    };
    setPanelSide((side) => {
      const other = side === 'left' ? 'right' : 'left';
      return covered[other] < covered[side] ? other : side;
    });
  }, [configuredTile?.id, panelSlot]);
  const [tilePreview, setTilePreview] = useState<DashboardTile>();
  const tilePanel = useMemo(
    () => ({ slot: panelSlot, onPreview: setTilePreview }),
    [panelSlot],
  );
  function closeTileEditors() {
    setTileEditor(undefined);
    setGraphEditor(undefined);
    setTotalEditor(undefined);
    setConsumptionEditor(undefined);
    setLogEditor(undefined);
    setTextEditor(undefined);
    setDateTimeEditor(undefined);
    setNewTileGroup(undefined);
    setTilePreview(undefined);
  }
  /** Tiles can move while their settings are open, so keep the current place. */
  function withTile(dashboard: Dashboard, widget: DashboardTile) {
    const current = dashboard.widgets.find((item) => item.id === widget.id);
    return saveCanvasWidget(
      dashboard,
      current
        ? { ...widget, x: current.x, y: current.y, w: current.w, h: current.h }
        : widget,
      containerRef.current,
    );
  }
  function applyTile(widget: DashboardTile) {
    setDraft((d) => d && withTile(d, widget));
    closeTileEditors();
  }
  /** Moving on to something else keeps the edits that are already visible. */
  function leaveTileSettings() {
    if (tilePreview) applyTile(tilePreview);
    else closeTileEditors();
  }
  function configureTile(widget: DashboardTile) {
    if (configuredTile?.id === widget.id) return;
    leaveTileSettings();
    if (isTotalTile(widget)) setTotalEditor(widget);
    else if (isGraphTile(widget)) setGraphEditor(widget);
    else if (isConsumptionTile(widget)) setConsumptionEditor(widget);
    else if (isMeasurementTile(widget)) {
      if (widget.display === 'graph')
        setGraphEditor(editableGraphFromLegacy(widget));
      else setTileEditor(widget);
    } else if (widget.kind === 'log') setLogEditor(widget);
    else if (widget.kind === 'datetime') setDateTimeEditor(widget);
    else setTextEditor(widget);
  }
  const [zoomSlot, setZoomSlot] = useState<HTMLElement | null>(null);
  const [copyingGroup, setCopyingGroup] = useState<DashboardGroup>();
  const [groupEditor, setGroupEditor] = useState<DashboardGroup | 'new'>();
  const [newTileGroup, setNewTileGroup] = useState<string>();
  function addTile(groupId?: string) {
    leaveTileSettings();
    setNewTileGroup(groupId);
    setTileEditor('new');
  }
  const [dialog, setDialog] = useState<'create' | 'delete'>();
  const [dashboardSettingsDialog, setDashboardSettingsDialog] = useState<
    'general' | 'shared'
  >();
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [sourceSettingsOpen, setSourceSettingsOpen] = useState(false);
  const [collectorSettingsOpen, setCollectorSettingsOpen] = useState(false);
  const [storageSettingsOpen, setStorageSettingsOpen] = useState(false);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [notificationSettingsOpen, setNotificationSettingsOpen] =
    useState(false);
  const [exportSettingsOpen, setExportSettingsOpen] = useState(false);
  const [soundSettingsOpen, setSoundSettingsOpen] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [sidebarPreference, setSidebarPreference] = useState(false);
  const [editorSidebarExpanded, setEditorSidebarExpanded] = useState(false);
  const [settingsNavigationOpen, setSettingsNavigationOpen] = useState(false);
  const [draggedDashboardId, setDraggedDashboardId] = useState<string>();
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    after: boolean;
  }>();
  const [newName, setNewName] = useState('');
  const [now, setNow] = useState(Date.now());
  const { width, containerRef, mounted, measureWidth } = useContainerWidth();
  useEffect(() => {
    if ((historyOpen || eventHistoryOpen || deviceHistoryOpen) && !displayMode)
      return;
    const node = containerRef.current;
    if (!node) return;
    // History removes the grid node; reconnect measurement to the new node.
    measureWidth();
    const observer = new ResizeObserver(measureWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, [
    historyOpen,
    eventHistoryOpen,
    deviceHistoryOpen,
    displayMode,
    measureWidth,
  ]);
  const active = dashboards.find((d) => d.id === activeId);
  // The draft as it looks with the settings being edited. A new group applies
  // later because it also moves the tile.
  const visibleDraft = useMemo(
    () =>
      draft && tilePreview
        ? {
            ...draft,
            widgets: draft.widgets.map((widget) =>
              widget.id === tilePreview.id
                ? {
                    ...tilePreview,
                    groupId: widget.groupId,
                    x: widget.x,
                    y: widget.y,
                    w: widget.w,
                    h: widget.h,
                  }
                : widget,
            ),
          }
        : draft,
    [draft, tilePreview],
  );
  const rawShown = visibleDraft ?? active;
  const {
    readings,
    graphHistory,
    events,
    error: readingError,
    changed,
    loading,
    lastRefresh,
  } = useReadings(
    active,
    config?.sourceRevision,
    historyVersion,
    visibleDraft && !displayMode ? visibleDraft : undefined,
  );
  const resolution = dashboardResolutionSchema.safeParse(rawShown?.resolution)
    .success
    ? rawShown?.resolution
    : undefined;
  const gridWidth = resolution?.width ?? width;
  const shown = useMemo(
    () =>
      rawShown && {
        ...rawShown,
        widgets: snapLinkedWidgets(
          rawShown.widgets,
          rawShown.tileLinks,
          gridWidth,
          (rawShown.groupLayoutWidth ?? gridWidth) - 40,
        ),
      },
    [rawShown, gridWidth],
  );
  const readingsByKey = useMemo(
    () => new Map(readings.map((reading) => [reading.key, reading])),
    [readings],
  );
  const shownMeasurementDefaults = useMemo(
    () => (shown ? dashboardMeasurementDefaults(shown) : []),
    [shown],
  );
  const editing = Boolean(draft) && !displayMode;
  // Navigation is disabled while editing, so its space goes to the canvas. The
  // choice made outside the editor is kept and applies again afterwards.
  const sidebarCollapsed = editing ? !editorSidebarExpanded : sidebarPreference;
  useEffect(() => {
    if (!alarmStatuses) return;
    const activeIds = new Set(
      alarmStatuses.dashboards
        .filter((dashboard) => dashboard.active)
        .map((dashboard) => dashboard.id),
    );
    const newlyActive = [...activeIds].filter(
      (id) => !seenAlarmIds.current.has(id),
    );
    seenAlarmIds.current = activeIds;
    if (
      alarmSound.enabled &&
      !editing &&
      newlyActive.some(
        (id) => id === activeId || (rotationSeconds > 0 && jumpToAlarms),
      )
    )
      alarmSound.play();
  }, [
    alarmStatuses,
    alarmSound.enabled,
    alarmSound.play,
    activeId,
    editing,
    rotationSeconds,
    jumpToAlarms,
  ]);
  useEffect(() => {
    if (!rotationSeconds || !jumpToAlarms || draft || booting) {
      setAlarmFocusId(undefined);
      acknowledgedAlarmIds.current.clear();
      return;
    }
    if (!alarmStatuses) return;
    const activeIds = new Set(
      alarmStatuses.dashboards
        .filter((dashboard) => dashboard.active)
        .map((dashboard) => dashboard.id),
    );
    for (const id of acknowledgedAlarmIds.current)
      if (!activeIds.has(id)) acknowledgedAlarmIds.current.delete(id);
    if (
      alarmFocusId &&
      activeIds.has(alarmFocusId) &&
      dashboards.some((dashboard) => dashboard.id === alarmFocusId)
    )
      return;
    const next = dashboards.find(
      (dashboard) =>
        activeIds.has(dashboard.id) &&
        !acknowledgedAlarmIds.current.has(dashboard.id),
    );
    setAlarmFocusId(next?.id);
    if (next && next.id !== activeId) setActiveId(next.id);
  }, [
    alarmStatuses,
    rotationSeconds,
    jumpToAlarms,
    draft,
    booting,
    alarmFocusId,
    dashboards,
    activeId,
  ]);
  function resumeRotation() {
    for (const dashboard of alarmStatuses?.dashboards ?? [])
      if (dashboard.active) acknowledgedAlarmIds.current.add(dashboard.id);
    setAlarmFocusId(undefined);
  }
  useEffect(() => {
    setArrangingGroups(false);
    setEditorSidebarExpanded(false);
  }, [editing, activeId]);
  async function load(preferred?: string) {
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    const sequence = ++loadSequence.current;
    let items: Dashboard[];
    let settings: NonNullable<typeof config>;
    try {
      [items, settings] = await Promise.all([
        api<Dashboard[]>('/dashboards', { signal: controller.signal }),
        api<NonNullable<typeof config>>('/config', {
          signal: controller.signal,
        }),
      ]);
    } catch (e) {
      if (controller.signal.aborted) return;
      throw e;
    }
    if (controller.signal.aborted || sequence !== loadSequence.current) return;
    setDashboards(items);
    setConfig(settings);
    setActiveId((id) =>
      items.some((d) => d.id === (preferred ?? id))
        ? (preferred ?? id)
        : displayMode
          ? (preferred ?? id)
          : (items[0]?.id ?? ''),
    );
  }
  useEffect(() => {
    let active = true;
    void load()
      .catch((e) => {
        if (active) setError(message(e));
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
      loadController.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!booting)
      window.history.replaceState(
        null,
        '',
        dashboardUrl(
          active?.id ?? '',
          displayMode,
          historyOpen
            ? 'history'
            : eventHistoryOpen
              ? 'events'
              : deviceHistoryOpen
                ? 'device-history'
                : null,
        ),
      );
  }, [
    booting,
    active?.id,
    displayMode,
    historyOpen,
    eventHistoryOpen,
    deviceHistoryOpen,
    rotationSeconds,
  ]);
  useEffect(() => {
    if (
      !rotationSeconds ||
      alarmFocusId ||
      booting ||
      busy ||
      draft ||
      historyOpen ||
      eventHistoryOpen ||
      deviceHistoryOpen ||
      !active ||
      dashboards.length < 2
    )
      return;
    const timer = window.setTimeout(() => {
      const index = dashboards.findIndex(
        (dashboard) => dashboard.id === activeId,
      );
      setActiveId(dashboards[(index + 1) % dashboards.length].id);
    }, rotationSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [
    rotationSeconds,
    alarmFocusId,
    booting,
    busy,
    draft,
    historyOpen,
    eventHistoryOpen,
    deviceHistoryOpen,
    activeId,
    dashboards,
  ]);
  useEffect(() => {
    if (historyOpen || eventHistoryOpen || deviceHistoryOpen) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [historyOpen, eventHistoryOpen, deviceHistoryOpen]);
  const editedPart = (dashboard: Dashboard) => {
    const prunedLinks = validTileLinks(dashboard.tileLinks, dashboard.widgets);
    return {
      name: dashboard.name,
      refreshSeconds: dashboard.refreshSeconds,
      resolution: dashboard.resolution,
      groupLayoutWidth: dashboard.groupLayoutWidth,
      ungroupedOnCanvas: dashboard.ungroupedOnCanvas,
      backgroundColor: dashboard.backgroundColor,
      backgroundImage: dashboard.backgroundImage,
      snapToGrid: dashboard.snapToGrid,
      minimumTileSize: dashboard.minimumTileSize,
      widgets: dashboard.widgets,
      groups: dashboard.groups,
      tileLinks: prunedLinks.length ? prunedLinks : undefined,
      displayDefaults: dashboard.displayDefaults,
      measurementDefaults: dashboard.measurementDefaults,
    };
  };
  const draftPayload = visibleDraft && editedPart(visibleDraft);
  const draftValidation = draftPayload
    ? dashboardInput.safeParse(draftPayload)
    : undefined;
  const hasUnsavedChanges = Boolean(
    draftPayload &&
    draftHistory.base &&
    ((tilePreview && tilePreview.groupId !== configuredTile?.groupId) ||
      JSON.stringify(draftPayload) !==
        JSON.stringify(editedPart(draftHistory.base))),
  );
  // A restored draft can be older than the saved dashboard.
  const outdated = Boolean(
    changed || (draft && active && draft.revision !== active.revision),
  );
  useEffect(() => {
    if (!editing) {
      selectGroup(undefined);
      closeTileEditors();
      return;
    }
    if (
      configuredTile &&
      !draft?.widgets.some((widget) => widget.id === configuredTile.id)
    )
      closeTileEditors();
    setSelectedTileIds((current) =>
      current.filter((id) => draft?.widgets.some((w) => w.id === id)),
    );
  }, [editing, draft?.widgets]);
  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 's' &&
        target?.closest('.tile-panel')
      ) {
        event.preventDefault();
        if (!busy && draftValidation?.success) void save();
        return;
      }
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('dialog, [role="dialog"]'))
      )
        return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === 's') {
        event.preventDefault();
        if (!busy && draftValidation?.success) void save();
      } else if (mod && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redoDraft();
        else undoDraft();
      } else if (mod && key === 'y') {
        event.preventDefault();
        redoDraft();
      } else if (mod && key === 'd' && selectedTileIds.length > 0) {
        event.preventDefault();
        duplicateTiles(selectedTileIds);
      } else if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedTileIds.length > 0
      ) {
        event.preventDefault();
        removeTiles(selectedTileIds);
      } else if (
        event.key === 'Escape' &&
        (selectedTileIds.length > 0 || selectedGroupId)
      ) {
        selectGroup(undefined);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    editing,
    busy,
    draftValidation?.success,
    selectedTileIds,
    selectedGroupId,
    draft,
    tilePreview,
  ]);
  const marquee = useMarquee(editing && !busy, (ids, add) => {
    setSelectedGroupId(undefined);
    setSelectedTileIds((current) =>
      add ? [...new Set([...current, ...ids])] : ids,
    );
  });
  const [clipboardNotice, setClipboardNotice] = useState('');
  useEffect(() => {
    if (!clipboardNotice) return;
    const timer = setTimeout(() => setClipboardNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [clipboardNotice]);
  useEffect(() => {
    if (!editing || busy) return;
    // Text fields, dialogs and selected text keep their normal clipboard.
    const isText = (event: Event) =>
      Boolean(
        (event.target as Element | null)?.closest?.(
          'input, textarea, select, dialog, [role="dialog"], [contenteditable]',
        ),
      );
    const selection = selectedTileIds.length
      ? { tileIds: selectedTileIds }
      : selectedGroup && { groupId: selectedGroup.id };
    const canCopy = (event: Event) =>
      Boolean(selection) &&
      !isText(event) &&
      !window.getSelection()?.toString();
    const onCopy = (event: ClipboardEvent) => {
      if (!canCopy(event) || !event.clipboardData || !visibleDraft) return;
      event.preventDefault();
      event.clipboardData.setData(
        'text/plain',
        copyTiles(visibleDraft, selection!),
      );
      setClipboardNotice(
        selectedTileIds.length
          ? `${selectedTileIds.length === 1 ? 'Tile' : `${selectedTileIds.length} tiles`} copied`
          : 'Group copied',
      );
    };
    // Safari only sends copy without selected text when this is prevented.
    const onBeforeCopy = (event: Event) => {
      if (canCopy(event)) event.preventDefault();
    };
    const onPaste = (event: ClipboardEvent) => {
      if (isText(event) || !draft) return;
      const copied = readCopiedTiles(
        event.clipboardData?.getData('text/plain') ?? '',
      );
      if (!copied) return;
      event.preventDefault();
      const root = containerRef.current;
      const canvas = root?.querySelector<HTMLElement>('.fixed-canvas');
      const origin = canvas?.getBoundingClientRect();
      const scale = Number(canvas?.dataset.scale) || 1;
      const pitch = (gridWidth + 20) / 12;
      const result = pasteTiles(
        tilePreview ? withTile(draft, tilePreview) : draft,
        copied,
        {
          targetGroupId: selectedGroup?.id,
          root,
          blocked: origin
            ? [...canvas!.querySelectorAll('.group-viewport')].map((node) => {
                const box = node.getBoundingClientRect();
                return {
                  x: (box.left - origin.left) / scale / pitch,
                  y: (box.top - origin.top) / scale / 92,
                  w: (box.width / scale + 20) / pitch,
                  h: (box.height / scale + 20) / 92,
                };
              })
            : [],
        },
      );
      if ('error' in result) {
        setClipboardNotice(result.error);
        return;
      }
      closeTileEditors();
      setDraft(result.dashboard);
      setPlacementRevision((revision) => revision + 1);
      if (result.groupId) selectGroup(result.groupId);
      else {
        setSelectedGroupId(undefined);
        setSelectedTileIds(result.tileIds);
      }
      setClipboardNotice(
        result.groupId
          ? 'Group pasted'
          : `${result.tileIds.length === 1 ? 'Tile' : `${result.tileIds.length} tiles`} pasted`,
      );
    };
    document.addEventListener('copy', onCopy);
    document.addEventListener('beforecopy', onBeforeCopy);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('beforecopy', onBeforeCopy);
      document.removeEventListener('paste', onPaste);
    };
  });
  const storedDraft = useRef<string>(undefined);
  // Keep unsaved edits in this browser in case the page closes unexpectedly.
  useEffect(() => {
    if (!draft || !visibleDraft) return;
    if (!hasUnsavedChanges) {
      // Leave a draft from an earlier session alone until something changes.
      if (storedDraft.current === draft.id) clearDraft(draft.id);
      return;
    }
    const store = () => {
      storedDraft.current = draft.id;
      storeDraft(visibleDraft);
    };
    const timer = setTimeout(store, 600);
    window.addEventListener('pagehide', store);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', store);
    };
  }, [visibleDraft, hasUnsavedChanges]);
  useEffect(() => (draft ? announceEditing(draft.id) : undefined), [draft?.id]);
  const [recovery, setRecovery] = useState<StoredDraft>();
  useEffect(() => {
    setRecovery(undefined);
    if (!active || draft || displayMode) return;
    const stored = readDraft(active.id);
    if (!stored) return;
    if (
      JSON.stringify(editedPart(stored.dashboard)) ===
      JSON.stringify(editedPart(active))
    ) {
      clearDraft(active.id);
      return;
    }
    let current = true;
    void editedElsewhere(active.id).then((elsewhere) => {
      if (current && !elsewhere) setRecovery(stored);
    });
    return () => {
      current = false;
    };
  }, [active?.id, active?.revision, Boolean(draft), displayMode]);
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges]);
  async function action(fn: () => Promise<void>) {
    setBusyCount((count) => count + 1);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusyCount((count) => Math.max(0, count - 1));
    }
  }
  async function uploadDashboard(file: File) {
    await action(async () => {
      if (file.size > MAX_DASHBOARD_FILE_BYTES)
        throw new Error('Dashboard files must be 4 MB or smaller.');
      const bodies = importDashboards(await file.text());
      const created =
        bodies.length === 1
          ? [
              await api<Dashboard>('/dashboards', {
                method: 'POST',
                body: JSON.stringify(bodies[0]),
              }),
            ]
          : await api<Dashboard[]>('/dashboards/batch', {
              method: 'POST',
              body: JSON.stringify(bodies),
            });
      setDashboards((items) => [...created].reverse().concat(items));
      setActiveId(created[0].id);
      setHistoryOpen(false);
      setEventHistoryOpen(false);
      setDeviceHistoryOpen(false);
      setSettingsNavigationOpen(false);
    });
  }
  function downloadDashboards(selected: Dashboard[]) {
    const blob = new Blob([exportDashboards(selected)], {
      type: 'application/json',
    });
    if (blob.size > MAX_DASHBOARD_FILE_BYTES)
      throw new Error('Dashboard exports must be 4 MB or smaller.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download =
      selected.length === 1
        ? `${selected[0].name.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'dashboard'}.json`
        : 'phasepanel-dashboards.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function save() {
    if (!draft) return;
    // What is visible is saved, including settings that are still open.
    const current = tilePreview ? withTile(draft, tilePreview) : draft;
    await action(async () => {
      const { id, updatedAt: _, ...body } = current;
      const tileLinks = validTileLinks(body.tileLinks, body.widgets);
      body.tileLinks = tileLinks.length ? tileLinks : undefined;
      body.widgets = snapLinkedWidgets(
        body.widgets,
        body.tileLinks,
        gridWidth,
        (body.groupLayoutWidth ?? gridWidth) - 40,
      );
      const saved = await api<Dashboard>(`/dashboards/${id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      setDashboards((list) => list.map((d) => (d.id === saved.id ? saved : d)));
      clearDraft(id);
      setDraft(undefined);
      setDashboardSettingsDialog(undefined);
    });
  }
  async function saveAsCopy() {
    if (!draft) return;
    const current = tilePreview ? withTile(draft, tilePreview) : draft;
    await action(async () => {
      const { id: _id, revision: _rev, updatedAt: _u, ...body } = current;
      const tileLinks = validTileLinks(body.tileLinks, body.widgets);
      body.tileLinks = tileLinks.length ? tileLinks : undefined;
      body.name = `${body.name.trim().slice(0, 93) || 'Dashboard'} (copy)`;
      body.widgets = snapLinkedWidgets(
        body.widgets,
        body.tileLinks,
        gridWidth,
        (body.groupLayoutWidth ?? gridWidth) - 40,
      );
      const created = await api<Dashboard>('/dashboards', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setDashboards((list) => [created, ...list]);
      clearDraft(draft.id);
      setActiveId(created.id);
      setDraft(undefined);
      setDashboardSettingsDialog(undefined);
    });
  }
  async function saveDashboardOrder(reordered: Dashboard[]) {
    if (reordered === dashboards) return;
    const previous = dashboards;
    setDashboards(reordered);
    await action(async () => {
      try {
        const saved = await api<Dashboard[]>('/dashboards/order', {
          method: 'PUT',
          body: JSON.stringify({
            ids: reordered.map((dashboard) => dashboard.id),
          }),
        });
        setDashboards(saved);
      } catch (failure) {
        setDashboards(previous);
        throw failure;
      }
    });
  }
  function updateLayout(layout: Layout, groupId?: string) {
    if (!editing) return;
    setDraft((d) => {
      if (!d) return d;
      const widgets = d.widgets.map((w) => {
        const item =
          w.groupId === groupId ? layout.find((l) => l.i === w.id) : undefined;
        return item ? { ...w, x: item.x, y: item.y, w: item.w, h: item.h } : w;
      });
      return JSON.stringify(widgets) === JSON.stringify(d.widgets)
        ? d
        : { ...d, widgets };
    });
  }
  const groups = shown?.groups ?? [];
  const selectedGroup = editing
    ? groups.find((group) => group.id === selectedGroupId)
    : undefined;
  const ungrouped = shown?.widgets.filter((w) => !w.groupId) ?? [];
  const sections = [
    ...groups.map((group) => ({
      group,
      widgets: shown!.widgets.filter((w) => w.groupId === group.id),
    })),
    ...(ungrouped.length ? [{ group: undefined, widgets: ungrouped }] : []),
  ];
  const linkedTileIds = new Set(
    validTileLinks(shown?.tileLinks, shown?.widgets ?? []).flat(),
  );
  const layoutFor = (widgets: DashboardTile[]) =>
    widgets.map((w) => ({
      i: w.id,
      x: w.x,
      y: w.y,
      w: w.w,
      h: w.h,
      minW: 1,
      minH: 1,
      isResizable: !linkedTileIds.has(w.id),
    }));
  const failures = readings.filter((r) => r.status === 'error').length;
  const rotationControls = (
    <div className="rotation-controls">
      <label>
        Switch every{' '}
        <select
          aria-label="Dashboard rotation interval"
          value={chosenRotationSeconds}
          onChange={(event) => {
            const seconds = Number(event.target.value);
            setChosenRotationSeconds(seconds);
            if (rotationSeconds) setRotationSeconds(seconds);
          }}
        >
          {rotationIntervals.map((seconds) => (
            <option key={seconds} value={seconds}>
              {seconds < 60 ? `${seconds} seconds` : `${seconds / 60} minutes`}
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={
          busy || booting || (dashboards.length < 2 && !rotationSeconds)
        }
        onClick={() =>
          setRotationSeconds(rotationSeconds ? 0 : chosenRotationSeconds)
        }
      >
        {rotationSeconds ? 'Stop rotation' : 'Start rotation'}
      </button>
      <button
        type="button"
        className={`alarm-jump-button ${jumpToAlarms ? 'is-on' : ''}`}
        aria-pressed={jumpToAlarms}
        title="During rotation, show an alarming dashboard until its readings recover."
        onClick={() => setJumpToAlarms((enabled) => !enabled)}
      >
        Jump to alarms
      </button>
    </div>
  );
  const fullscreenButton = (
    <button
      className="fullscreen-button"
      disabled={busy || fullscreen.pending || !fullscreen.supported}
      title={
        fullscreen.supported
          ? 'Use the entire screen. Press Esc to leave fullscreen.'
          : 'Fullscreen is not supported by this browser.'
      }
      onClick={() => {
        if (!fullscreen.fullscreen) {
          setDisplayMode(true);
          window.history.replaceState(null, '', dashboardUrl(activeId, true));
        }
        void fullscreen.toggle();
      }}
    >
      {fullscreen.fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
    </button>
  );
  const alarmSoundButton = (
    <button
      type="button"
      className={`alarm-sound-button ${alarmSound.enabled ? 'is-on' : 'is-off'}`}
      aria-label={alarmSound.enabled ? 'Sound alerts on' : 'Sound alerts off'}
      aria-pressed={alarmSound.enabled}
      title={
        alarmSound.enabled
          ? 'Sound alerts on in this tab. Click to mute.'
          : 'Sound alerts off. Click to enable in this tab.'
      }
      onClick={() => void alarmSound.toggle()}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 9h4l5-4v14l-5-4H4z" />
        {alarmSound.enabled ? (
          <>
            <path d="M16 9a4 4 0 0 1 0 6" />
            <path d="M18.5 6a8 8 0 0 1 0 12" />
          </>
        ) : (
          <path d="m17 9 5 6m0-6-5 6" />
        )}
      </svg>
    </button>
  );
  const alarmSoundControls = (
    <div className="alarm-sound-controls">
      {alarmSoundButton}
      <button
        type="button"
        className="alarm-sound-settings-button"
        aria-label="Sound settings"
        title="Choose alarm sound and volume"
        onClick={() => setSoundSettingsOpen(true)}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="9" cy="6" r="2" fill="white" />
          <circle cx="16" cy="12" r="2" fill="white" />
          <circle cx="11" cy="18" r="2" fill="white" />
        </svg>
      </button>
    </div>
  );

  return (
    <div
      style={
        {
          '--dashboard-background-color': shown?.backgroundColor,
          '--dashboard-background-image': shown?.backgroundImage
            ? `url("${shown.backgroundImage}")`
            : undefined,
        } as CSSProperties
      }
      className={`app-shell ${displayMode ? 'display-mode' : ''} ${displayMode && fullscreen.fullscreen ? 'fullscreen-mode' : ''} ${sidebarCollapsed && !displayMode ? 'sidebar-collapsed' : ''} ${editing ? 'editing-mode' : ''} ${(historyOpen || eventHistoryOpen || deviceHistoryOpen) && !displayMode ? 'history-mode' : ''}`}
    >
      {displayMode && fullscreen.fullscreen && (
        <div className="fullscreen-controls">
          {active && alarmSoundControls}
          <button
            aria-label="Exit fullscreen"
            title="Exit fullscreen (Esc)"
            onClick={() => void fullscreen.toggle()}
          >
            Exit fullscreen
          </button>
        </div>
      )}
      {!displayMode && (
        <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
          <div className="sidebar-header">
            <a
              className="brand"
              href="/"
              aria-label="PhasePanel dashboards"
              onClick={(e) => e.preventDefault()}
            >
              <span className="brand-icon">
                <Bolt />
              </span>
              <span className="brand-wordmark">
                PhasePanel<span className="brand-sub">LIVE DASHBOARDS</span>
              </span>
            </a>
            <button
              className="sidebar-toggle"
              aria-label={
                sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'
              }
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() =>
                editing
                  ? setEditorSidebarExpanded((expanded) => !expanded)
                  : setSidebarPreference((collapsed) => !collapsed)
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={sidebarCollapsed ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />
              </svg>
            </button>
          </div>
          {!settingsNavigationOpen && (
            <div className="sidebar-dashboard-section">
              <div className="nav-heading">
                <span>DASHBOARDS</span>
                <span>{dashboards.length.toString().padStart(2, '0')}</span>
              </div>
              <nav aria-label="Dashboards">
                {dashboards.map((d) => (
                  <button
                    className={`nav-item ${d.id === activeId && !historyOpen && !eventHistoryOpen && !deviceHistoryOpen ? 'selected' : ''} ${d.id === draggedDashboardId ? 'dragging' : ''} ${dropTarget?.id === d.id ? (dropTarget.after ? 'drop-after' : 'drop-before') : ''}`}
                    key={d.id}
                    aria-label={d.name}
                    aria-current={
                      d.id === activeId &&
                      !historyOpen &&
                      !eventHistoryOpen &&
                      !deviceHistoryOpen
                        ? 'page'
                        : undefined
                    }
                    title={`${d.name} — drag to reorder, or use Alt+Arrow keys`}
                    disabled={editing || busy}
                    draggable={!editing && !busy}
                    onDragStart={(event) => {
                      setDraggedDashboardId(d.id);
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', d.id);
                    }}
                    onDragOver={(event) => {
                      if (!draggedDashboardId || draggedDashboardId === d.id)
                        return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      const bounds =
                        event.currentTarget.getBoundingClientRect();
                      const after =
                        event.clientY > bounds.top + bounds.height / 2;
                      setDropTarget((current) =>
                        current?.id === d.id && current.after === after
                          ? current
                          : { id: d.id, after },
                      );
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const bounds =
                        event.currentTarget.getBoundingClientRect();
                      const after =
                        event.clientY > bounds.top + bounds.height / 2;
                      if (draggedDashboardId)
                        void saveDashboardOrder(
                          moveDashboard(
                            dashboards,
                            draggedDashboardId,
                            d.id,
                            after,
                          ),
                        );
                      setDraggedDashboardId(undefined);
                      setDropTarget(undefined);
                    }}
                    onDragEnd={() => {
                      setDraggedDashboardId(undefined);
                      setDropTarget(undefined);
                    }}
                    onKeyDown={(event) => {
                      if (!event.altKey || editing || busy) return;
                      const direction =
                        event.key === 'ArrowUp'
                          ? -1
                          : event.key === 'ArrowDown'
                            ? 1
                            : 0;
                      if (!direction) return;
                      event.preventDefault();
                      const index = dashboards.findIndex(
                        (item) => item.id === d.id,
                      );
                      const target = dashboards[index + direction];
                      if (target)
                        void saveDashboardOrder(
                          moveDashboard(
                            dashboards,
                            d.id,
                            target.id,
                            direction > 0,
                          ),
                        );
                    }}
                    onClick={() => {
                      if (alarmFocusId) resumeRotation();
                      setActiveId(d.id);
                      setHistoryOpen(false);
                      setEventHistoryOpen(false);
                      setDeviceHistoryOpen(false);
                      setError('');
                    }}
                  >
                    <span className="nav-drag-handle" aria-hidden="true">
                      ⋮⋮
                    </span>
                    <span className="grid-icon" aria-hidden="true">
                      ▦
                    </span>
                    <span className="nav-item-name">{d.name}</span>
                    {d.id === activeId &&
                      !historyOpen &&
                      !eventHistoryOpen &&
                      !deviceHistoryOpen && <span className="nav-indicator" />}
                  </button>
                ))}
              </nav>
              <button
                className="new-dashboard"
                aria-label="New dashboard"
                title={sidebarCollapsed ? 'New dashboard' : undefined}
                disabled={editing || busy}
                onClick={() => {
                  setNewName('');
                  setDialog('create');
                }}
              >
                <span className="new-dashboard-icon" aria-hidden="true">
                  ＋
                </span>
                <span className="new-dashboard-label">New dashboard</span>
              </button>
            </div>
          )}
          <input
            ref={importFile}
            type="file"
            accept=".json,application/json"
            aria-label="Dashboard import file"
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void uploadDashboard(file);
            }}
          />
          <div
            className={`sidebar-bottom ${settingsNavigationOpen ? 'settings-navigation' : ''}`}
          >
            {!settingsNavigationOpen && (
              <>
                <div className="sidebar-history">
                  <div className="sidebar-section-heading">HISTORY</div>
                  <button
                    className={`sidebar-utility-button ${historyOpen ? 'selected' : ''}`}
                    aria-label="Value history"
                    aria-current={historyOpen ? 'page' : undefined}
                    title={sidebarCollapsed ? 'Value history' : undefined}
                    disabled={editing || busy || booting}
                    onClick={() => {
                      setHistoryJump(undefined);
                      setHistoryOpen(true);
                      setEventHistoryOpen(false);
                      setDeviceHistoryOpen(false);
                      setRotationSeconds(0);
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 18h18M4 14l5-5 4 3 7-8" />
                    </svg>
                    <span className="sidebar-utility-label">Value history</span>
                  </button>
                  <button
                    className={`sidebar-utility-button ${eventHistoryOpen ? 'selected' : ''}`}
                    aria-label="Event history"
                    aria-current={eventHistoryOpen ? 'page' : undefined}
                    title={
                      config?.source !== 'modbus'
                        ? 'Event history requires Direct Modbus/TCP with FTP.'
                        : sidebarCollapsed
                          ? 'Event history'
                          : undefined
                    }
                    disabled={
                      editing || busy || booting || config?.source !== 'modbus'
                    }
                    onClick={() => {
                      setEventHistoryOpen(true);
                      setHistoryOpen(false);
                      setDeviceHistoryOpen(false);
                      setRotationSeconds(0);
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 3 2.5 20h19L12 3ZM12 9v5m0 3h.01" />
                    </svg>
                    <span className="sidebar-utility-label">Event history</span>
                  </button>
                  <button
                    className={`sidebar-utility-button ${deviceHistoryOpen ? 'selected' : ''}`}
                    aria-label="Device history"
                    aria-current={deviceHistoryOpen ? 'page' : undefined}
                    title={sidebarCollapsed ? 'Device history' : undefined}
                    disabled={
                      editing ||
                      busy ||
                      booting ||
                      (config?.source !== 'modbus' &&
                        !config?.hasSavedDeviceHistory)
                    }
                    onClick={() => {
                      setDeviceHistoryOpen(true);
                      setHistoryOpen(false);
                      setEventHistoryOpen(false);
                      setRotationSeconds(0);
                    }}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 18h18M4 14l4-4 4 2 4-6 4 2M4 4h16" />
                    </svg>
                    <span className="sidebar-utility-label">
                      Device history
                    </span>
                  </button>
                </div>
                <div className="sidebar-tools">
                  <div className="sidebar-section-heading">DASHBOARD TOOLS</div>
                  <button
                    className="sidebar-utility-button"
                    aria-label="Export dashboards"
                    title={sidebarCollapsed ? 'Export dashboards' : undefined}
                    disabled={
                      editing || busy || booting || dashboards.length === 0
                    }
                    onClick={() => setExportOpen(true)}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 4v12m-4-4 4 4 4-4M4 18v2h16v-2" />
                    </svg>
                    <span className="sidebar-utility-label">
                      Export dashboards
                    </span>
                  </button>
                  <button
                    className="sidebar-utility-button"
                    aria-label="Import dashboard"
                    title={sidebarCollapsed ? 'Import dashboard' : undefined}
                    disabled={editing || busy || booting}
                    onClick={() => importFile.current?.click()}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 16V4m-4 4 4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
                    </svg>
                    <span className="sidebar-utility-label">
                      Import dashboard
                    </span>
                  </button>
                </div>
                <div className="sidebar-settings">
                  <button
                    className="sidebar-utility-button"
                    aria-label="Settings"
                    title={sidebarCollapsed ? 'Settings' : undefined}
                    aria-controls="sidebar-settings-navigation"
                    aria-expanded={settingsNavigationOpen}
                    disabled={editing || busy || booting}
                    onClick={() => setSettingsNavigationOpen(true)}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M4 7h8m4 0h4M4 17h4m4 0h8" />
                      <circle cx="14" cy="7" r="2" />
                      <circle cx="10" cy="17" r="2" />
                    </svg>
                    <span className="sidebar-utility-label">Settings</span>
                  </button>
                </div>
              </>
            )}
            {settingsNavigationOpen && (
              <nav
                id="sidebar-settings-navigation"
                className="sidebar-settings"
                aria-label="Settings"
              >
                <button
                  className="sidebar-utility-button sidebar-settings-back"
                  aria-label="Back to dashboards"
                  title={sidebarCollapsed ? 'Back to dashboards' : undefined}
                  onClick={() => setSettingsNavigationOpen(false)}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m12 5-7 7 7 7M5 12h14" />
                  </svg>
                  <span className="sidebar-utility-label">
                    Back to dashboards
                  </span>
                </button>
                <div className="sidebar-section-heading">SETTINGS</div>
                <button
                  className="sidebar-utility-button"
                  aria-label="Source settings"
                  title={sidebarCollapsed ? 'Source settings' : undefined}
                  disabled={editing || busy || booting}
                  onClick={() => setSourceSettingsOpen(true)}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 7h8m4 0h4M4 17h4m4 0h8" />
                    <circle cx="14" cy="7" r="2" />
                    <circle cx="10" cy="17" r="2" />
                  </svg>
                  <span className="sidebar-utility-label">Source settings</span>
                </button>
                <button
                  className="sidebar-utility-button"
                  aria-label="Collector settings"
                  title={sidebarCollapsed ? 'Collector settings' : undefined}
                  disabled={editing || busy || booting}
                  onClick={() => setCollectorSettingsOpen(true)}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2M3 12h2m14 0h2" />
                  </svg>
                  <span className="sidebar-utility-label">
                    Collector settings
                  </span>
                </button>
                {config?.storageSettingsVisible && (
                  <button
                    className="sidebar-utility-button"
                    aria-label="Data location"
                    title={sidebarCollapsed ? 'Data location' : undefined}
                    disabled={editing || busy || booting}
                    onClick={() => setStorageSettingsOpen(true)}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 7h7l2 2h9v10H3zM3 7V5h8l2 2" />
                    </svg>
                    <span className="sidebar-utility-label">Data location</span>
                  </button>
                )}
                {config?.serverSettingsVisible && (
                  <button
                    className="sidebar-utility-button"
                    aria-label="Server address"
                    title={sidebarCollapsed ? 'Server address' : undefined}
                    disabled={editing || busy || booting}
                    onClick={() => setServerSettingsOpen(true)}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="4" width="18" height="16" rx="2" />
                      <path d="M3 9h18M8 14h2m4 0h2" />
                    </svg>
                    <span className="sidebar-utility-label">
                      Server address
                    </span>
                  </button>
                )}
                <button
                  className="sidebar-utility-button"
                  aria-label="Notifications"
                  title={sidebarCollapsed ? 'Notifications' : undefined}
                  disabled={editing || busy || booting}
                  onClick={() => setNotificationSettingsOpen(true)}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                  </svg>
                  <span className="sidebar-utility-label">Notifications</span>
                </button>
                <button
                  className="sidebar-utility-button"
                  aria-label="Data export"
                  title={sidebarCollapsed ? 'Data export' : undefined}
                  disabled={editing || busy || booting}
                  onClick={() => setExportSettingsOpen(true)}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 9l5-5 5 5M12 4v12" />
                  </svg>
                  <span className="sidebar-utility-label">Data export</span>
                </button>
                <button
                  className="sidebar-utility-button"
                  aria-label="Updates"
                  title={sidebarCollapsed ? 'Updates' : undefined}
                  disabled={editing || busy || booting}
                  onClick={() => setUpdatesOpen(true)}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-2l2 2M18 17a7 7 0 0 1-12 2l-2-2" />
                  </svg>
                  <span className="sidebar-utility-label">Updates</span>
                </button>
              </nav>
            )}
            <div className="source-label">
              <span className="source-mode-label">Mode:</span>
              {config?.mock
                ? 'Demo data source'
                : config?.source === 'modbus'
                  ? 'Direct Modbus/TCP'
                  : 'GridVis REST API'}
            </div>
            {config?.mock && <p>Simulated values for exploration.</p>}
            <div className="sidebar-foot">
              <span className="sidebar-copyright">© MME89 2026</span>
              <div className="sidebar-footer-links">
                {config?.version && (
                  <span className="sidebar-version">v{config.version}</span>
                )}
                <a
                  className="sidebar-github-link"
                  href="https://github.com/mme89/PhasePanel"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub repository"
                  title="GitHub repository"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                  >
                    <path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.73 1.16 1.73 1.16 1 1.72 2.63 1.22 3.27.93.1-.73.39-1.22.71-1.5-2.5-.28-5.13-1.25-5.13-5.57 0-1.23.44-2.23 1.16-3.01-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.09 1.15a10.78 10.78 0 0 1 5.62 0c2.14-1.45 3.08-1.15 3.08-1.15.62 1.55.23 2.7.12 2.98.72.78 1.16 1.78 1.16 3.01 0 4.33-2.63 5.29-5.14 5.57.4.35.76 1.03.76 2.08v3.1c0 .3.21.65.78.54A11.25 11.25 0 0 0 12 .75Z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </aside>
      )}
      <div className="main-shell">
        <main>
          {historyOpen && !displayMode && !editing ? (
            <HistoryView
              dashboards={dashboards}
              version={historyVersion}
              jump={historyJump}
            />
          ) : eventHistoryOpen && !displayMode && !editing ? (
            <EventHistoryView
              source={config?.source}
              onViewValues={(jump) => {
                setHistoryJump(jump);
                setHistoryOpen(true);
                setEventHistoryOpen(false);
                setDeviceHistoryOpen(false);
                setRotationSeconds(0);
              }}
            />
          ) : deviceHistoryOpen && !displayMode && !editing ? (
            <DeviceHistoryView
              source={config?.source}
              onSavedHistoryChange={(hasSavedDeviceHistory) =>
                setConfig((current) =>
                  current ? { ...current, hasSavedDeviceHistory } : current,
                )
              }
            />
          ) : (
            <>
              {displayMode ? (
                <header className="display-header">
                  <div className="display-title">
                    <h1>
                      {shown?.name ??
                        (booting
                          ? 'Loading dashboard…'
                          : 'Dashboard unavailable')}
                    </h1>
                    {config?.mock && (
                      <span
                        className="demo-badge"
                        title="Simulated measurements; no live GridVis server is connected."
                      >
                        MOCK MODE
                      </span>
                    )}
                  </div>
                  <div className="display-actions">
                    {active && (
                      <div className="action-group">{rotationControls}</div>
                    )}
                    <div className="action-group">
                      {active && alarmSoundControls}
                      {active && fullscreenButton}
                      <a
                        className="button-link"
                        href={dashboardUrl(activeId, false)}
                      >
                        Show workspace
                      </a>
                    </div>
                  </div>
                </header>
              ) : (
                <div
                  className={`page-heading ${editing ? 'editing-heading' : ''}`}
                >
                  <div>
                    <div className="page-title-line">
                      <h1>{shown?.name ?? 'Your energy, at a glance.'}</h1>
                      {config?.mock && (
                        <span className="demo-badge">MOCK MODE</span>
                      )}
                      {editing && hasUnsavedChanges && (
                        <span className="unsaved-badge">Unsaved changes</span>
                      )}
                      {editing && clipboardNotice && (
                        <span className="clipboard-notice" role="status">
                          {clipboardNotice}
                        </span>
                      )}
                    </div>
                    {!shown && (
                      <p className="page-description">
                        Bring your measurements together in a dashboard.
                      </p>
                    )}
                  </div>
                  {active && (
                    <div className="heading-actions">
                      {editing ? (
                        <>
                          <button
                            type="button"
                            disabled={busy || !canUndo}
                            title="Undo (Ctrl/Cmd+Z)"
                            onClick={undoDraft}
                          >
                            Undo
                          </button>
                          <button
                            type="button"
                            disabled={busy || !canRedo}
                            title="Redo (Ctrl/Cmd+Shift+Z)"
                            onClick={redoDraft}
                          >
                            Redo
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void action(async () => {
                                if (hasUnsavedChanges) clearDraft(draft!.id);
                                setDraft(undefined);
                                setDashboardSettingsDialog(undefined);
                                await load(activeId);
                              })
                            }
                          >
                            Cancel
                          </button>
                          <button
                            className="primary"
                            disabled={busy || !draftValidation?.success}
                            title={
                              draftValidation && !draftValidation.success
                                ? draftValidation.error.issues[0]?.message
                                : undefined
                            }
                            onClick={() => void save()}
                          >
                            {busy ? 'Saving…' : 'Save dashboard'}
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="action-group">{rotationControls}</div>
                          <div className="action-group">
                            {alarmSoundControls}
                            <a
                              className="button-link"
                              href={dashboardUrl(active.id, true)}
                            >
                              Dashboard only
                            </a>
                            {fullscreenButton}
                          </div>
                          <div className="action-group">
                            <button
                              disabled={busy}
                              onClick={() => {
                                setRotationSeconds(0);
                                setDashboardSettingsDialog(undefined);
                                setDraft(
                                  fixedCanvasDashboard(
                                    editableDashboard(active),
                                    containerRef.current,
                                  ),
                                );
                                setError('');
                              }}
                            >
                              <span aria-hidden="true">✎ </span>Edit dashboard
                            </button>
                            <button
                              className="delete-dashboard-button"
                              disabled={busy}
                              onClick={() => setDialog('delete')}
                            >
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M4 7h16m-10-3h4M6 7l1 13h10l1-13M10 11v6m4-6v6" />
                              </svg>
                              Delete dashboard
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {editing && (
                    <div
                      className="edit-toolbar"
                      role="group"
                      aria-label="Dashboard editor tools"
                    >
                      <ToolbarMenu
                        label="＋ Add"
                        panelLabel="Add dashboard content"
                        primary
                        disabled={busy}
                      >
                        <span className="editor-action-label">
                          Measurements
                        </span>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => addTile()}
                        >
                          ＋ Add tile
                        </button>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => {
                            leaveTileSettings();
                            setTotalEditor('new');
                          }}
                        >
                          ＋ Add total tile
                        </button>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => {
                            leaveTileSettings();
                            setNewTileGroup(undefined);
                            setGraphEditor('new');
                          }}
                        >
                          ＋ Add graph tile
                        </button>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => {
                            leaveTileSettings();
                            setConsumptionEditor('new');
                          }}
                        >
                          ＋ Add consumption tile
                        </button>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => {
                            leaveTileSettings();
                            setLogEditor('new');
                          }}
                        >
                          ＋ Add log window
                        </button>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => {
                            leaveTileSettings();
                            setNewTileGroup(undefined);
                            setTileEditor('bulk');
                          }}
                        >
                          ＋ Add multiple values
                        </button>
                        <span className="editor-action-label">Other</span>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => {
                            leaveTileSettings();
                            setTextEditor('new');
                          }}
                        >
                          ＋ Add text tile
                        </button>
                        <button
                          disabled={busy || draft!.widgets.length >= 100}
                          onClick={() => {
                            leaveTileSettings();
                            setDateTimeEditor('new');
                          }}
                        >
                          ＋ Add date/time tile
                        </button>
                        <button
                          disabled={busy || groups.length >= 50}
                          onClick={() => setGroupEditor('new')}
                        >
                          ＋ Add group
                        </button>
                        <p className="toolbar-menu-hint">
                          Ctrl/Cmd+C and Ctrl/Cmd+V copy the selected tiles or
                          group, also to another dashboard.
                        </p>
                      </ToolbarMenu>
                      <span className="toolbar-divider" />
                      <label
                        className="checkbox-label"
                        title="Align tiles to the 20 px canvas grid"
                      >
                        <input
                          type="checkbox"
                          checked={draft!.snapToGrid ?? false}
                          disabled={busy}
                          onChange={(e) => {
                            const snapToGrid = e.target.checked;
                            setDraft((d) => d && { ...d, snapToGrid });
                          }}
                        />
                        Snap to grid
                      </label>
                      <button
                        disabled={busy || !draft!.widgets.length}
                        onClick={() => setPositioningTiles(true)}
                      >
                        Position tiles
                      </button>
                      {(draft!.groupLayoutWidth || groups.length > 0) && (
                        <button
                          aria-pressed={arrangingGroups}
                          disabled={busy || !resolution}
                          onClick={() => {
                            if (!draft!.groupLayoutWidth) {
                              setDraft(
                                (d) =>
                                  d &&
                                  fixedCanvasDashboard(
                                    {
                                      ...d,
                                      groupLayoutWidth: resolution!.width,
                                    },
                                    containerRef.current,
                                  ),
                              );
                            }
                            setArrangingGroups((v) => !v);
                          }}
                        >
                          {arrangingGroups
                            ? 'Hide group handles'
                            : 'Show group handles'}
                        </button>
                      )}
                      <span className="toolbar-divider" />
                      <div ref={setZoomSlot} className="toolbar-zoom" />
                      <div className="toolbar-end">
                        <ToolbarMenu
                          label="Settings"
                          panelLabel="Dashboard settings"
                          disabled={busy}
                        >
                          <button
                            type="button"
                            title="Name, refresh, background and canvas"
                            onClick={() =>
                              setDashboardSettingsDialog('general')
                            }
                          >
                            General settings
                          </button>
                          <button
                            type="button"
                            title="Scale, alarms, decimals and color by measurement"
                            onClick={() => setDashboardSettingsDialog('shared')}
                          >
                            Shared value settings
                          </button>
                        </ToolbarMenu>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {fullscreen.error && (
                <div className="notice error" role="alert">
                  {fullscreen.error}
                  <button onClick={fullscreen.clearError}>Dismiss</button>
                </div>
              )}
              {alarmFocusId && rotationSeconds > 0 && (
                <div className="notice alarm-focus-notice" role="status">
                  Alarm on{' '}
                  {dashboards.find((d) => d.id === alarmFocusId)?.name ??
                    active?.name ??
                    'dashboard'}{' '}
                  · Rotation paused
                  <button type="button" onClick={resumeRotation}>
                    Resume rotation
                  </button>
                </div>
              )}
              {alarmSound.audioError && (
                <div className="notice error" role="alert">
                  {alarmSound.audioError}
                </div>
              )}
              {error && (
                <div className="notice error" role="alert">
                  {error}
                  {!editing && (
                    <button onClick={() => void action(() => load())}>
                      Reload
                    </button>
                  )}
                </div>
              )}
              {config?.mock && !displayMode && !editing && (
                <div className="demo-notice">
                  <span className="demo-symbol">◈</span>
                  <span>
                    <strong>Demo workspace</strong> You’re viewing simulated
                    measurements. No live GridVis server is connected.
                  </span>
                </div>
              )}
              {!editing && !displayMode && !busy && recovery && active && (
                <div className="notice" role="status">
                  <span>
                    Unsaved changes to this dashboard from{' '}
                    {new Date(recovery.savedAt).toLocaleString('en-GB', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}{' '}
                    were kept in this browser.
                    {recovery.dashboard.revision !== active.revision &&
                      ' The dashboard has been saved since then, so you can only save them as a copy.'}
                  </span>
                  <div className="notice-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setRotationSeconds(0);
                        setDraftHistory({
                          past: [],
                          present: recovery.dashboard,
                          future: [],
                          base: active,
                        });
                        setError('');
                      }}
                    >
                      Restore changes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearDraft(active.id);
                        setRecovery(undefined);
                      }}
                    >
                      Discard
                    </button>
                  </div>
                </div>
              )}
              {outdated && (
                <div className="notice">
                  <span>
                    This dashboard has changed in another session.{' '}
                    {editing &&
                      'Save your edits as a copy, download your draft, or cancel to load the latest version.'}
                  </span>
                  {editing ? (
                    <div className="notice-actions">
                      <button
                        type="button"
                        disabled={busy || !draftValidation?.success}
                        onClick={() => void saveAsCopy()}
                      >
                        Save as copy
                      </button>
                      <button
                        type="button"
                        disabled={busy || !draft}
                        onClick={() =>
                          draft && downloadDashboards([visibleDraft!])
                        }
                      >
                        Download draft JSON
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => void action(() => load(activeId))}>
                      Load latest
                    </button>
                  )}
                </div>
              )}
              {readingError && (
                <div className="notice error" role="alert">
                  Connection error: {readingError} Retrying automatically.
                </div>
              )}
              {editing && draftValidation && !draftValidation.success && (
                <div className="notice error" role="alert">
                  Cannot save dashboard:{' '}
                  {draftValidation.error.issues[0]?.message ??
                    'Check dashboard settings.'}
                </div>
              )}
              {editing && dashboardSettingsDialog === 'general' && (
                <Modal
                  labelledBy="dashboard-general-settings-title"
                  className="dashboard-settings-shell"
                  onClose={() => setDashboardSettingsDialog(undefined)}
                >
                  <section className="modal dashboard-settings-modal">
                    <h2 id="dashboard-general-settings-title">
                      General settings
                    </h2>
                    <p className="muted">
                      These changes stay in the dashboard draft until you save
                      it.
                    </p>
                    <div className="editor-settings-content dashboard-settings-modal-body">
                      <div className="edit-fields">
                        <label>
                          Dashboard name
                          <input
                            value={draft!.name}
                            maxLength={100}
                            onChange={(e) =>
                              setDraft(
                                (d) => d && { ...d, name: e.target.value },
                              )
                            }
                          />
                        </label>
                        <label>
                          Refresh (seconds)
                          <input
                            type="number"
                            min={1}
                            max={3600}
                            value={draft!.refreshSeconds}
                            onChange={(e) =>
                              setDraft(
                                (d) =>
                                  d && {
                                    ...d,
                                    refreshSeconds: Number(e.target.value),
                                  },
                              )
                            }
                          />
                        </label>
                      </div>
                      <DashboardBackgroundEditor
                        key={draft!.id}
                        dashboard={draft!}
                        disabled={busy}
                        onChange={(background) =>
                          setDraft((d) => d && { ...d, ...background })
                        }
                      />
                      <fieldset className="display-settings">
                        <legend>Canvas resolution</legend>
                        {draft!.resolution && (
                          <>
                            <div className="form-row">
                              <label>
                                Canvas width (px)
                                <input
                                  type="number"
                                  min={640}
                                  max={7680}
                                  step={1}
                                  value={
                                    Number.isFinite(draft!.resolution.width)
                                      ? draft!.resolution.width
                                      : ''
                                  }
                                  onChange={(e) =>
                                    setDraft((d) =>
                                      d?.resolution
                                        ? {
                                            ...d,
                                            resolution: {
                                              ...d.resolution,
                                              width:
                                                e.target.value === ''
                                                  ? NaN
                                                  : Number(e.target.value),
                                            },
                                          }
                                        : d,
                                    )
                                  }
                                />
                              </label>
                              <label>
                                Canvas height (px)
                                <input
                                  type="number"
                                  min={360}
                                  max={4320}
                                  step={1}
                                  value={
                                    Number.isFinite(draft!.resolution.height)
                                      ? draft!.resolution.height
                                      : ''
                                  }
                                  onChange={(e) =>
                                    setDraft((d) =>
                                      d?.resolution
                                        ? {
                                            ...d,
                                            resolution: {
                                              ...d.resolution,
                                              height:
                                                e.target.value === ''
                                                  ? NaN
                                                  : Number(e.target.value),
                                            },
                                          }
                                        : d,
                                    )
                                  }
                                />
                              </label>
                            </div>
                            {!resolution && (
                              <p className="field-error" role="alert">
                                Use whole pixels: width 640–7680 and height
                                360–4320.
                              </p>
                            )}
                            <p className="muted">
                              Set the intended display resolution, for example
                              1920 × 1080. Tiles keep this arrangement on every
                              screen. The preview scales down; dashboard-only
                              and fullscreen views fit the canvas into the
                              available space. Oversized content scrolls inside
                              the canvas.
                            </p>
                          </>
                        )}
                      </fieldset>
                      <TileSizeEditor
                        dashboard={draft!}
                        disabled={busy}
                        onApply={(size) =>
                          setDraft((d) => d && applyTileSize(d, size))
                        }
                      />
                    </div>
                    <footer className="modal-actions">
                      <button
                        type="button"
                        onClick={() => setDashboardSettingsDialog(undefined)}
                      >
                        Done
                      </button>
                    </footer>
                  </section>
                </Modal>
              )}
              {editing && dashboardSettingsDialog === 'shared' && (
                <Modal
                  labelledBy="dashboard-shared-settings-title"
                  className="dashboard-settings-shell"
                  onClose={() => setDashboardSettingsDialog(undefined)}
                >
                  <section className="modal dashboard-settings-modal">
                    <h2 id="dashboard-shared-settings-title">
                      Shared value settings
                    </h2>
                    <p className="muted">
                      Set defaults for measurements used across this dashboard.
                      Save the dashboard to keep them.
                    </p>
                    <div className="dashboard-settings-modal-body">
                      <DashboardDefaultsEditor
                        value={dashboardMeasurementDefaults(draft!)}
                        widgets={draft!.widgets.filter(isMeasurementTile)}
                        onChange={(measurementDefaults) =>
                          setDraft(
                            (d) =>
                              d && {
                                ...d,
                                displayDefaults: undefined,
                                measurementDefaults,
                              },
                          )
                        }
                      />
                    </div>
                    <footer className="modal-actions">
                      <button
                        type="button"
                        onClick={() => setDashboardSettingsDialog(undefined)}
                      >
                        Done
                      </button>
                    </footer>
                  </section>
                </Modal>
              )}
              {shown && !editing && (
                <div className="dashboard-meta">
                  <div>
                    <span
                      className={`live-dot ${readingError || failures ? 'offline' : ''}`}
                    />
                    <strong>
                      {readingError || failures
                        ? 'Connection issue'
                        : loading
                          ? 'Connecting'
                          : readingBindings(shown.widgets).length > 0
                            ? 'Monitoring'
                            : 'Ready to configure'}
                    </strong>
                    <span className="meta-divider" />
                    <span>
                      {shown.widgets.filter(isMeasurementTile).length}{' '}
                      measurement
                      {shown.widgets.filter(isMeasurementTile).length === 1
                        ? ''
                        : 's'}
                      {shown.widgets.some(isTotalTile) &&
                        ` · ${shown.widgets.filter(isTotalTile).length} total${shown.widgets.filter(isTotalTile).length === 1 ? '' : 's'}`}
                      {shown.widgets.some(isGraphTile) &&
                        ` · ${shown.widgets.filter(isGraphTile).length} graph${shown.widgets.filter(isGraphTile).length === 1 ? '' : 's'}`}
                    </span>
                  </div>
                  <div>
                    <span>Refresh every {shown.refreshSeconds}s</span>
                    <span className="meta-divider" />
                    <span>Updated {time(lastRefresh)}</span>
                  </div>
                </div>
              )}
              <div className="dashboard-workspace">
                <div
                  ref={containerRef}
                  className={`dashboard-grid ${editing ? 'editing' : ''}`}
                  onPointerDown={marquee.onPointerDown}
                  onClick={(event) => {
                    if (!editing || marquee.wasDragged()) return;
                    const target = event.target as HTMLElement;
                    if (target.closest('button')) return;
                    if (target.closest('.react-grid-item')) {
                      setSelectedGroupId(undefined);
                      return;
                    }
                    // Anywhere else in a group selects it; empty canvas clears.
                    selectGroup(
                      target.closest<HTMLElement>('[data-group-id]')?.dataset
                        .groupId,
                    );
                  }}
                >
                  <DashboardCanvas
                    key={activeId}
                    editing={editing}
                    zoomSlot={zoomSlot}
                    resolution={resolution}
                    width={width}
                    fitHeight={displayMode}
                    fullscreen={displayMode && fullscreen.fullscreen}
                  >
                    {(canvasScale) => (
                      <>
                        {booting ? (
                          <div className="empty-state">
                            <div className="empty-icon">◌</div>
                            <h2>Loading your workspace…</h2>
                          </div>
                        ) : !shown ? (
                          displayMode ? (
                            <div className="empty-state">
                              <h2>Dashboard unavailable</h2>
                              <p>
                                This dashboard may have been deleted, or the
                                link is missing a valid dashboard ID.
                              </p>
                              <a className="button-link" href="/">
                                Choose a dashboard
                              </a>
                            </div>
                          ) : (
                            <div className="empty-state">
                              <div className="empty-icon">▦</div>
                              <span className="eyebrow">MAKE IT YOURS</span>
                              <h2>Your first dashboard starts here</h2>
                              <p>
                                Choose your devices. Pick your measurements.
                                <br />
                                Keep the important numbers in view.
                              </p>
                              <button
                                className="primary"
                                onClick={() => {
                                  setNewName('');
                                  setDialog('create');
                                }}
                              >
                                ＋ Create dashboard
                              </button>
                            </div>
                          )
                        ) : shown.widgets.length === 0 &&
                          groups.length === 0 ? (
                          displayMode ? (
                            <div className="empty-state">
                              <h2>No values configured</h2>
                              <p>
                                This dashboard has no measurement tiles yet.
                              </p>
                            </div>
                          ) : (
                            <div className="empty-state">
                              <div className="empty-icon">
                                <Bolt />
                              </div>
                              <h2>A blank canvas for your energy</h2>
                              <p>
                                Add a measurement tile to start monitoring this
                                dashboard.
                              </p>
                              <button
                                className="primary"
                                onClick={() => {
                                  if (!editing) {
                                    setRotationSeconds(0);
                                    setDraft(
                                      fixedCanvasDashboard(
                                        editableDashboard(active!),
                                        containerRef.current,
                                      ),
                                    );
                                  }
                                  addTile();
                                }}
                              >
                                ＋ Add your first tile
                              </button>
                            </div>
                          )
                        ) : (
                          mounted && (
                            <GroupArrangement
                              sections={sections}
                              designWidth={shown.groupLayoutWidth}
                              canvasHeight={resolution?.height}
                              ungroupedOnCanvas={
                                shown.ungroupedOnCanvas ?? false
                              }
                              width={gridWidth}
                              canvasScale={canvasScale}
                              snapToGrid={shown.snapToGrid ?? false}
                              arranging={editing && arrangingGroups && !busy}
                              onChange={(layout) => {
                                if (!editing || !arrangingGroups) return;
                                setDraft((d) => {
                                  if (!d) return d;
                                  const groups = (d.groups ?? []).map((g) => {
                                    const p = layout.find((p) => p.i === g.id);
                                    return p
                                      ? {
                                          ...g,
                                          placement: {
                                            x: p.x,
                                            y: p.y,
                                            scale: p.scale,
                                          },
                                        }
                                      : g;
                                  });
                                  return JSON.stringify(groups) ===
                                    JSON.stringify(d.groups)
                                    ? d
                                    : { ...d, groups };
                                });
                              }}
                            >
                              {(section, _index, groupScale) => (
                                <section
                                  key={section.group?.id ?? 'ungrouped'}
                                  data-group-id={section.group?.id}
                                  tabIndex={
                                    editing && section.group ? 0 : undefined
                                  }
                                  aria-keyshortcuts={
                                    editing && section.group
                                      ? 'Enter Space'
                                      : undefined
                                  }
                                  onKeyDown={(event) => {
                                    if (
                                      !editing ||
                                      busy ||
                                      !section.group ||
                                      event.target !== event.currentTarget ||
                                      event.ctrlKey ||
                                      event.metaKey ||
                                      event.altKey
                                    )
                                      return;
                                    if (event.key === 'Enter') {
                                      event.preventDefault();
                                      setGroupEditor(section.group);
                                    } else if (event.key === ' ') {
                                      event.preventDefault();
                                      selectGroup(section.group.id);
                                    }
                                  }}
                                  data-ungrouped={
                                    !section.group ? true : undefined
                                  }
                                  className={
                                    section.group
                                      ? `value-group padded-group ${section.group.id === selectedGroup?.id ? 'group-selected' : ''}`
                                      : groups.length &&
                                          !(
                                            shown.groupLayoutWidth &&
                                            shown.ungroupedOnCanvas
                                          )
                                        ? 'value-group'
                                        : 'ungrouped-grid'
                                  }
                                  aria-label={
                                    section.group?.title ?? 'Ungrouped values'
                                  }
                                  style={
                                    {
                                      backgroundColor:
                                        section.group?.backgroundColor,
                                      // Screen pixels, whatever the canvas and
                                      // group scale are.
                                      '--screen-px': `${1 / (canvasScale * groupScale)}px`,
                                      '--group-text-color': groupTextColor(
                                        section.group?.backgroundColor,
                                      ),
                                      ...(section.group &&
                                      section.widgets.length
                                        ? {
                                            width:
                                              (Math.max(
                                                ...section.widgets.map(
                                                  (w) => w.x + w.w,
                                                ),
                                              ) *
                                                ((shown.groupLayoutWidth ??
                                                  gridWidth) -
                                                  40 +
                                                  20)) /
                                                12 -
                                              20 +
                                              40,
                                          }
                                        : {}),
                                    } as CSSProperties
                                  }
                                >
                                  {groups.length > 0 &&
                                    (section.group ||
                                      !(
                                        shown.groupLayoutWidth &&
                                        shown.ungroupedOnCanvas
                                      )) &&
                                    section.group?.showTitle !== false && (
                                      <header
                                        className="group-heading"
                                        style={
                                          {
                                            '--group-font-size': `${section.group?.fontSize ?? 20}px`,
                                          } as CSSProperties
                                        }
                                      >
                                        <div>
                                          <h2>
                                            {section.group?.title ??
                                              'Ungrouped'}
                                          </h2>
                                          <span>
                                            {section.widgets.length} value
                                            {section.widgets.length === 1
                                              ? ''
                                              : 's'}
                                          </span>
                                        </div>
                                      </header>
                                    )}
                                  {section.widgets.length === 0 ? (
                                    <div className="group-empty">
                                      <span>No tiles in this group yet.</span>
                                      {editing &&
                                        section.group &&
                                        canvasScale * groupScale >=
                                          EMPTY_GROUP_BUTTON_SCALE && (
                                          <button
                                            type="button"
                                            aria-label={`Add value to ${section.group.title}`}
                                            disabled={
                                              busy ||
                                              draft!.widgets.length >= 100
                                            }
                                            onClick={() =>
                                              addTile(section.group!.id)
                                            }
                                          >
                                            ＋ Add value
                                          </button>
                                        )}
                                    </div>
                                  ) : (
                                    <CanvasTileGrid
                                      key={placementRevision}
                                      rearrange={Boolean(section.group)}
                                      linkedTiles={validTileLinks(
                                        shown.tileLinks,
                                        shown.widgets,
                                      ).filter((link) =>
                                        section.widgets.some(
                                          (widget) => widget.id === link[0],
                                        ),
                                      )}
                                      canvasPlacement={
                                        shown.snapToGrid !== undefined ||
                                        (!section.group &&
                                          Boolean(
                                            shown.groupLayoutWidth &&
                                            shown.ungroupedOnCanvas,
                                          ))
                                      }
                                      snapToGrid={shown.snapToGrid ?? false}
                                      canvasScale={canvasScale}
                                      canvasHeight={resolution?.height}
                                      canvasBottomInset={
                                        section.group ? 20 * groupScale : 0
                                      }
                                      groupScale={groupScale}
                                      width={
                                        section.group
                                          ? (shown.groupLayoutWidth ??
                                              gridWidth) - 40
                                          : gridWidth
                                      }
                                      positionStrategy={{
                                        ...transformStrategy,
                                        scale: canvasScale * groupScale,
                                      }}
                                      layout={layoutFor(section.widgets)}
                                      gridConfig={{
                                        cols: 12,
                                        rowHeight: 72,
                                        margin: [20, 20],
                                        containerPadding: [0, 0],
                                      }}
                                      dragConfig={{
                                        enabled: editing && !busy,
                                        handle: '.drag-handle',
                                      }}
                                      resizeConfig={{
                                        enabled: editing && !busy,
                                      }}
                                      onLayoutChange={(layout) =>
                                        updateLayout(layout, section.group?.id)
                                      }
                                    >
                                      {section.widgets.map((widget) => {
                                        const selected =
                                          editing &&
                                          selectedTileIds.includes(widget.id);
                                        return (
                                          <div
                                            key={widget.id}
                                            data-testid={`tile-${widget.id}`}
                                            role={editing ? 'group' : undefined}
                                            aria-label={`Tile ${tileName(widget)}`}
                                            className={
                                              selected
                                                ? 'tile-selected'
                                                : undefined
                                            }
                                            onClickCapture={(event) => {
                                              if (!editing || !event.shiftKey)
                                                return;
                                              event.preventDefault();
                                              event.stopPropagation();
                                              toggleTileSelection(widget.id);
                                            }}
                                            onClick={(event) => {
                                              if (!editing || event.shiftKey)
                                                return;
                                              setSelectedTileIds([widget.id]);
                                              if (configuredTile)
                                                configureTile(widget);
                                            }}
                                            onDoubleClick={() => {
                                              if (editing && !busy)
                                                configureTile(widget);
                                            }}
                                            onKeyDown={(event) => {
                                              if (
                                                !editing ||
                                                busy ||
                                                event.target !==
                                                  event.currentTarget ||
                                                event.ctrlKey ||
                                                event.metaKey ||
                                                event.altKey
                                              )
                                                return;
                                              if (event.key === 'Enter') {
                                                event.preventDefault();
                                                configureTile(widget);
                                              } else if (event.key === ' ') {
                                                event.preventDefault();
                                                toggleTileSelection(widget.id);
                                              }
                                            }}
                                          >
                                            {'kind' in widget &&
                                            widget.kind === 'log' ? (
                                              <LogTileView
                                                widget={widget}
                                                events={events}
                                                editing={editing}
                                              />
                                            ) : isConsumptionTile(widget) ? (
                                              <ConsumptionTileView
                                                widget={widget}
                                                dashboardId={shown.id}
                                                dashboardRevision={
                                                  shown.revision
                                                }
                                                sourceRevision={
                                                  config?.sourceRevision
                                                }
                                                ready={Boolean(
                                                  active?.widgets.some(
                                                    (saved) =>
                                                      isConsumptionTile(
                                                        saved,
                                                      ) &&
                                                      saved.id === widget.id &&
                                                      bindingKey(
                                                        saved.binding,
                                                      ) ===
                                                        bindingKey(
                                                          widget.binding,
                                                        ) &&
                                                      saved.unit ===
                                                        widget.unit,
                                                  ),
                                                )}
                                                now={now}
                                                editing={editing}
                                              />
                                            ) : isGraphTile(widget) ? (
                                              <GraphTileView
                                                widget={widget}
                                                history={graphHistory}
                                                readings={readings}
                                                error={readingError}
                                                staleMs={
                                                  config?.staleMs ?? 60000
                                                }
                                                now={now}
                                                editing={editing}
                                              />
                                            ) : !isMeasurementTile(widget) &&
                                              !isTotalTile(widget) ? (
                                              <TextTileView
                                                widget={widget}
                                                editing={editing}
                                                content={
                                                  widget.kind === 'datetime'
                                                    ? dateTimeContent(
                                                        widget,
                                                        now,
                                                      )
                                                    : undefined
                                                }
                                              />
                                            ) : (
                                              <Tile
                                                widget={widget}
                                                defaults={
                                                  isMeasurementTile(widget)
                                                    ? defaultsForMeasurement(
                                                        shownMeasurementDefaults,
                                                        widget.binding
                                                          .measurement,
                                                        widget.unit,
                                                      )
                                                    : undefined
                                                }
                                                reading={
                                                  isTotalTile(widget)
                                                    ? readings.length
                                                      ? totalReading(
                                                          widget,
                                                          readings,
                                                        )
                                                      : undefined
                                                    : readingsByKey.get(
                                                        bindingKey(
                                                          widget.binding,
                                                        ),
                                                      )
                                                }
                                                graphSamples={
                                                  isMeasurementTile(widget)
                                                    ? graphHistory[
                                                        bindingKey(
                                                          widget.binding,
                                                        )
                                                      ]
                                                    : undefined
                                                }
                                                editing={editing}
                                                loading={loading}
                                                error={readingError}
                                                staleMs={
                                                  config?.staleMs ?? 60000
                                                }
                                                now={now}
                                              />
                                            )}
                                          </div>
                                        );
                                      })}
                                    </CanvasTileGrid>
                                  )}
                                </section>
                              )}
                            </GroupArrangement>
                          )
                        )}
                      </>
                    )}
                  </DashboardCanvas>
                </div>
                {editing && configuredTile && (
                  <div
                    ref={setPanelSlot}
                    className="tile-panel-slot"
                    data-side={panelSide}
                  />
                )}
              </div>
            </>
          )}
        </main>
      </div>
      {marquee.box && <div className="marquee" style={marquee.box} />}
      {editing &&
        draft &&
        selectedTileIds.length > 0 &&
        (() => {
          const selectedWidgets = shown!.widgets.filter((w) =>
            selectedTileIds.includes(w.id),
          );
          const sameSection =
            selectedWidgets.length >= 2 &&
            selectedWidgets.every(
              (w) => w.groupId === selectedWidgets[0].groupId,
            );
          const links = validTileLinks(draft.tileLinks, draft.widgets);
          const anyLinked = selectedTileIds.some((id) =>
            links.some((link) => link.includes(id)),
          );
          return (
            <div
              className="canvas-selection-bar"
              role="toolbar"
              aria-label="Selected tiles actions"
            >
              <strong>
                {selectedWidgets.length === 1
                  ? tileName(selectedWidgets[0])
                  : `${selectedTileIds.length} tiles selected`}
              </strong>
              {selectedWidgets.length === 1 && (
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => configureTile(selectedWidgets[0])}
                >
                  Configure
                </button>
              )}
              {sameSection && (
                <>
                  <span className="icon-buttons">
                    {(['left', 'top', 'right', 'bottom'] as const).map(
                      (side) => (
                        <button
                          key={side}
                          type="button"
                          aria-label={`Align ${side}`}
                          title={`Align ${side}`}
                          onClick={() => alignSelectedTiles(side)}
                        >
                          <AlignIcon shape={side} />
                        </button>
                      ),
                    )}
                    {selectedWidgets.length > 2 &&
                      (['horizontal', 'vertical'] as const).map((direction) => {
                        const spaced = distributeSelected(direction);
                        const name = `Space evenly ${direction === 'horizontal' ? 'across' : 'down'}`;
                        return (
                          <button
                            key={direction}
                            type="button"
                            aria-label={name}
                            title={'error' in spaced ? spaced.error : name}
                            disabled={'error' in spaced}
                            onClick={() => distributeSelectedTiles(direction)}
                          >
                            <AlignIcon shape={direction} />
                          </button>
                        );
                      })}
                  </span>
                  <button type="button" onClick={matchSelectedTileSizes}>
                    Match size
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => {
                        if (!d) return d;
                        const nextLinks = linkTiles(
                          validTileLinks(d.tileLinks, d.widgets),
                          selectedTileIds,
                        );
                        return {
                          ...d,
                          tileLinks: nextLinks.length ? nextLinks : undefined,
                        };
                      })
                    }
                  >
                    Link
                  </button>
                </>
              )}
              {anyLinked && (
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => {
                      if (!d) return d;
                      const nextLinks = unlinkTiles(
                        validTileLinks(d.tileLinks, d.widgets),
                        selectedTileIds,
                      );
                      return {
                        ...d,
                        tileLinks: nextLinks.length ? nextLinks : undefined,
                      };
                    })
                  }
                >
                  Unlink
                </button>
              )}
              {(draft.groups?.length ?? 0) > 0 && (
                <select
                  aria-label="Move selected tiles to group"
                  value=""
                  onChange={(e) => {
                    moveSelectedTilesToGroup(e.target.value);
                    e.target.value = '';
                  }}
                >
                  <option value="" disabled>
                    Move to group…
                  </option>
                  <option value="">Ungrouped</option>
                  {draft.groups!.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                disabled={busy || draft.widgets.length >= 100}
                onClick={() => duplicateTiles(selectedTileIds)}
              >
                Duplicate
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => removeTiles(selectedTileIds)}
              >
                Delete
              </button>
              <button type="button" onClick={() => setSelectedTileIds([])}>
                Clear
              </button>
            </div>
          );
        })()}
      {selectedGroup && draft && (
        <div
          className="canvas-selection-bar"
          role="toolbar"
          aria-label="Selected group actions"
        >
          <strong>{selectedGroup.title}</strong>
          <button
            type="button"
            className="primary"
            aria-label={`Edit group ${selectedGroup.title}`}
            disabled={busy}
            onClick={() => setGroupEditor(selectedGroup)}
          >
            Edit group
          </button>
          <button
            type="button"
            aria-label={`Copy group ${selectedGroup.title}`}
            disabled={busy}
            onClick={() => setCopyingGroup(selectedGroup)}
          >
            Copy group
          </button>
          <button
            type="button"
            disabled={busy || draft.widgets.length >= 100}
            onClick={() => addTile(selectedGroup.id)}
          >
            ＋ Add value
          </button>
          <button
            type="button"
            disabled={busy || draft.widgets.length >= 100}
            onClick={() => {
              leaveTileSettings();
              setNewTileGroup(selectedGroup.id);
              setGraphEditor('new');
            }}
          >
            ＋ Add graph
          </button>
          <button type="button" onClick={() => selectGroup(undefined)}>
            Clear
          </button>
        </div>
      )}
      <TilePanelContext value={configuredTile ? tilePanel : undefined}>
        {dateTimeEditor && draft && (
          <DateTimeTileEditor
            key={configuredTile?.id ?? 'new'}
            initial={dateTimeEditor === 'new' ? undefined : dateTimeEditor}
            groups={draft.groups ?? []}
            onClose={closeTileEditors}
            onSave={applyTile}
          />
        )}
        {totalEditor && draft && (
          <TotalTileEditor
            key={configuredTile?.id ?? 'new'}
            initial={totalEditor === 'new' ? undefined : totalEditor}
            widgets={draft.widgets}
            groups={draft.groups ?? []}
            defaultProject={readingBindings(draft.widgets)[0]?.project}
            onClose={closeTileEditors}
            onSave={applyTile}
          />
        )}
        {graphEditor && draft && (
          <GraphTileEditor
            key={configuredTile?.id ?? 'new'}
            initial={graphEditor === 'new' ? undefined : graphEditor}
            groups={draft.groups ?? []}
            defaultProject={readingBindings(draft.widgets)[0]?.project}
            defaultGroupId={newTileGroup}
            onClose={closeTileEditors}
            onSave={applyTile}
          />
        )}
        {consumptionEditor && draft && (
          <ConsumptionTileEditor
            key={configuredTile?.id ?? 'new'}
            initial={
              consumptionEditor === 'new' ? undefined : consumptionEditor
            }
            groups={draft.groups ?? []}
            defaultProject={readingBindings(draft.widgets)[0]?.project}
            onClose={closeTileEditors}
            onSave={applyTile}
          />
        )}
        {logEditor && draft && (
          <LogTileEditor
            key={configuredTile?.id ?? 'new'}
            initial={logEditor === 'new' ? undefined : logEditor}
            groups={draft.groups ?? []}
            onClose={closeTileEditors}
            onSave={applyTile}
          />
        )}
        {textEditor && draft && (
          <TextTileEditor
            key={configuredTile?.id ?? 'new'}
            initial={textEditor === 'new' ? undefined : textEditor}
            groups={draft.groups ?? []}
            onClose={closeTileEditors}
            onSave={applyTile}
          />
        )}
        {tileEditor &&
          tileEditor !== 'bulk' &&
          draft &&
          (tileEditor === 'new' || isMeasurementTile(tileEditor)) && (
            <WidgetEditor
              key={configuredTile?.id ?? 'new'}
              initial={tileEditor === 'new' ? undefined : tileEditor}
              groups={draft.groups ?? []}
              defaultProject={readingBindings(draft.widgets)[0]?.project}
              measurementDefaults={dashboardMeasurementDefaults(draft)}
              defaultGroupId={newTileGroup}
              onClose={closeTileEditors}
              onSave={applyTile}
            />
          )}
      </TilePanelContext>
      {tileEditor === 'bulk' && draft && (
        <BulkWidgetEditor
          widgets={draft.widgets}
          groups={draft.groups ?? []}
          defaultProject={readingBindings(draft.widgets)[0]?.project}
          measurementDefaults={dashboardMeasurementDefaults(draft)}
          defaultGroupId={newTileGroup}
          onClose={() => setTileEditor(undefined)}
          onSave={(widgets) => {
            setDraft(
              (d) =>
                d &&
                widgets.reduce(
                  (next, widget) =>
                    saveCanvasWidget(next, widget, containerRef.current),
                  d,
                ),
            );
            setTileEditor(undefined);
          }}
        />
      )}
      {copyingGroup && draft && (
        <CopyGroupEditor
          source={copyingGroup}
          dashboard={draft}
          onClose={() => setCopyingGroup(undefined)}
          onCopy={(title, assignments) => {
            const copied = copyGroup(draft, copyingGroup, title, assignments);
            setDraft(copied);
            setCopyingGroup(undefined);
            setError('');
          }}
        />
      )}
      {groupEditor && draft && (
        <GroupEditor
          initial={groupEditor === 'new' ? undefined : groupEditor}
          widgets={draft.widgets}
          onClose={() => setGroupEditor(undefined)}
          onSave={(group, tileSize) => {
            setDraft((d) => {
              if (!d) return d;
              const ids = d.widgets
                .filter((widget) => widget.groupId === group.id)
                .map((widget) => widget.id);
              const updated = saveGroup(d, group, ids);
              return tileSize
                ? applyTileSize(updated, tileSize, group.id)
                : updated;
            });
            // Offer the new group's actions, such as adding values, right away.
            if (groupEditor === 'new') selectGroup(group.id);
            setGroupEditor(undefined);
          }}
          onRemove={(group) => {
            setDraft((d) => d && removeGroup(d, group));
            setGroupEditor(undefined);
          }}
        />
      )}
      {positioningTiles && draft && containerRef.current && (
        <TilePositionEditor
          dashboard={draft}
          root={containerRef.current}
          width={gridWidth}
          onClose={() => setPositioningTiles(false)}
          onSave={(widgets, tileLinks) => {
            setDraft(
              (d) =>
                d && {
                  ...d,
                  widgets,
                  tileLinks,
                  snapToGrid: d.snapToGrid ?? false,
                },
            );
            // Start the grid from the complete applied layout, avoiding echoes
            // of its previous internal state after a programmatic placement.
            setPlacementRevision((revision) => revision + 1);
            setPositioningTiles(false);
          }}
        />
      )}
      {dialog && (
        <Modal
          labelledBy="dashboard-dialog-title"
          onClose={() => {
            if (!busy) {
              setDialog(undefined);
              setError('');
            }
          }}
        >
          <section className="modal compact">
            <span className="eyebrow">SHARED WORKSPACE</span>
            <h2 id="dashboard-dialog-title">
              {dialog === 'create'
                ? 'Create a dashboard'
                : 'Delete this dashboard?'}
            </h2>
            <p className="muted">
              {dialog === 'create'
                ? 'Give your new view a name. You can add measurements next.'
                : `“${active?.name}” and its tile configuration will be deleted for everyone.`}
            </p>
            {error && (
              <div className="notice error" role="alert">
                {error}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void action(async () => {
                  if (dialog === 'create') {
                    const created = await api<Dashboard>('/dashboards', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: newName,
                        refreshSeconds: 5,
                        resolution: { width: 1920, height: 1080 },
                        groupLayoutWidth: 1920,
                        ungroupedOnCanvas: true,
                        snapToGrid: false,
                        widgets: [],
                      }),
                    });
                    setDashboards((ds) => [created, ...ds]);
                    setActiveId(created.id);
                    setHistoryOpen(false);
                    setEventHistoryOpen(false);
                    setDeviceHistoryOpen(false);
                    setSettingsNavigationOpen(false);
                    setDraft(
                      fixedCanvasDashboard(editableDashboard(created), null),
                    );
                  } else if (active) {
                    const deletedId = active.id;
                    await api(`/dashboards/${deletedId}`, {
                      method: 'DELETE',
                      body: JSON.stringify({ revision: active.revision }),
                    });
                    clearDraft(deletedId);
                    setDashboards((ds) => {
                      const remaining = ds.filter((d) => d.id !== deletedId);
                      setActiveId((current) =>
                        current === deletedId
                          ? (remaining[0]?.id ?? '')
                          : current,
                      );
                      return remaining;
                    });
                  }
                  setDialog(undefined);
                });
              }}
            >
              {dialog === 'create' && (
                <label>
                  Dashboard name
                  <input
                    autoFocus
                    required
                    maxLength={100}
                    value={newName}
                    placeholder="e.g. Building overview"
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </label>
              )}
              <footer className="modal-actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDialog(undefined);
                    setError('');
                  }}
                >
                  Cancel
                </button>
                <button
                  className={dialog === 'delete' ? 'danger' : 'primary'}
                  disabled={busy || (dialog === 'create' && !newName.trim())}
                  type="submit"
                >
                  {busy
                    ? 'Working…'
                    : dialog === 'create'
                      ? 'Create dashboard'
                      : 'Delete dashboard'}
                </button>
              </footer>
            </form>
          </section>
        </Modal>
      )}
      {updatesOpen && (
        <UpdatesDialog
          currentVersion={config?.version}
          onClose={() => setUpdatesOpen(false)}
        />
      )}
      {sourceSettingsOpen && (
        <SourceSettingsDialog
          dashboards={dashboards}
          onClose={() => setSourceSettingsOpen(false)}
          onSaved={() => {
            setSourceSettingsOpen(false);
            setHistoryVersion((version) => version + 1);
            void load(activeId).catch((failure) => setError(message(failure)));
          }}
        />
      )}
      {collectorSettingsOpen && (
        <CollectorSettingsDialog
          source={config?.source}
          onClose={() => setCollectorSettingsOpen(false)}
          onSaved={() => setHistoryVersion((version) => version + 1)}
          onDeleted={() => setHistoryVersion((version) => version + 1)}
        />
      )}
      {storageSettingsOpen && (
        <StorageSettingsDialog onClose={() => setStorageSettingsOpen(false)} />
      )}
      {serverSettingsOpen && (
        <ServerSettingsDialog onClose={() => setServerSettingsOpen(false)} />
      )}
      {notificationSettingsOpen && (
        <NotificationSettingsDialog
          source={config?.source}
          onClose={() => setNotificationSettingsOpen(false)}
        />
      )}
      {exportSettingsOpen && (
        <ExportSettingsDialog onClose={() => setExportSettingsOpen(false)} />
      )}
      {soundSettingsOpen && (
        <SoundSettingsDialog
          tone={alarmSound.tone}
          volume={alarmSound.volume}
          error={alarmSound.audioError}
          onToneChange={alarmSound.setTone}
          onVolumeChange={alarmSound.setVolume}
          onPreview={() => void alarmSound.preview()}
          onClose={() => setSoundSettingsOpen(false)}
        />
      )}
      {exportOpen && (
        <ExportDashboardsDialog
          dashboards={dashboards}
          activeId={activeId}
          onClose={() => setExportOpen(false)}
          onExport={downloadDashboards}
        />
      )}
    </div>
  );
}
