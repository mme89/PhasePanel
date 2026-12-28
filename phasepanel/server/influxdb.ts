import {
  isInfluxConfigured,
  normalizeInfluxUrl,
  type ExportSettings,
  type InfluxExportStatus,
} from './exportSettings.js';
import type { ExportedMeasurement } from './prometheus.js';

const MAX_QUEUED_BATCHES = 50;
const WRITE_TIMEOUT_MS = 10_000;
const VALID_NS_TIMESTAMP = /^[1-9]\d{15,19}$/;

function escapeMeasurement(value: string): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/,/g, '\\,')
    .replace(/ /g, '\\ ');
}

function escapeTag(value: string): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/,/g, '\\,')
    .replace(/=/g, '\\=')
    .replace(/ /g, '\\ ');
}

export function influxWriteUrl(config: {
  url: string;
  org: string;
  bucket: string;
}): string {
  const normalized = normalizeInfluxUrl(config.url);
  const target = new URL(normalized);
  const path = target.pathname.replace(/\/+$/, '');
  target.pathname = `${path}/api/v2/write`;
  const params = new URLSearchParams();
  if (config.org) params.set('org', config.org);
  params.set('bucket', config.bucket);
  params.set('precision', 'ns');
  target.search = params.toString();
  return target.toString();
}

export function formatInfluxLineProtocol(
  measurementName: string,
  items: ExportedMeasurement[],
  sampledAtMs: number,
): { body: string; points: number } {
  const measurement = escapeMeasurement(measurementName.trim() || 'phasepanel');
  const fallbackNs = (BigInt(Math.trunc(sampledAtMs)) * 1_000_000n).toString();
  const lines: string[] = [];

  for (const item of items) {
    if (
      item.reading.status !== 'ok' ||
      typeof item.reading.value !== 'number' ||
      !Number.isFinite(item.reading.value)
    )
      continue;
    const rawTags: [string, string][] = [
      ['project', item.binding.project],
      ['device_id', item.binding.deviceId],
      ['device_name', item.deviceName || item.binding.deviceId],
      ['measurement', item.binding.measurement],
      ['channel', item.binding.channel],
      ['unit', item.reading.unit || item.unit],
    ];
    const tags = rawTags
      .map(([key, value]) => [key, value.trim()] as const)
      .filter(([, value]) => Boolean(value))
      .map(([key, value]) => `${escapeTag(key)}=${escapeTag(value)}`);
    const timestamp =
      item.reading.sourceTimestampNs &&
      VALID_NS_TIMESTAMP.test(item.reading.sourceTimestampNs)
        ? item.reading.sourceTimestampNs
        : fallbackNs;
    const prefix = tags.length
      ? `${measurement},${tags.join(',')}`
      : measurement;
    lines.push(`${prefix} value=${item.reading.value} ${timestamp}`);
  }

  return { body: lines.join('\n'), points: lines.length };
}

export async function writeInfluxPayload(
  config: { url: string; org: string; bucket: string; token: string },
  body: string,
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<void> {
  const url = influxWriteUrl(config);
  const timeout = AbortSignal.timeout(WRITE_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      ...(config.token ? { Authorization: `Token ${config.token}` } : {}),
    },
    body,
    signal: combined,
    redirect: 'error',
  });
  if (!response.ok) {
    throw new Error(`InfluxDB returned HTTP ${response.status}`);
  }
}

export async function testInfluxConnection(
  config: { url: string; org: string; bucket: string; token: string },
  fetcher: typeof fetch = fetch,
): Promise<void> {
  await writeInfluxPayload(config, '', fetcher);
}

type QueuedBatch = {
  body: string;
  points: number;
};

export class InfluxExporter {
  private settings: ExportSettings['influxdb'];
  private queue: QueuedBatch[] = [];
  private flushing?: Promise<void>;
  private activeAbort?: AbortController;
  private stopped = false;
  private lastAttemptAtMs: number | null = null;
  private lastSuccessAtMs: number | null = null;
  private lastError: string | null = null;
  private writtenPoints = 0;
  private droppedBatches = 0;

  constructor(
    initial: ExportSettings['influxdb'],
    private fetcher: typeof fetch = fetch,
    private now: () => number = Date.now,
    private onError: () => void = () => {},
  ) {
    this.settings = { ...initial };
  }

  configure(next: ExportSettings['influxdb']) {
    const targetChanged =
      next.url !== this.settings.url ||
      next.org !== this.settings.org ||
      next.bucket !== this.settings.bucket ||
      next.token !== this.settings.token;
    this.settings = { ...next };
    if (!next.enabled || !isInfluxConfigured(next) || targetChanged) {
      this.queue = [];
      this.activeAbort?.abort();
    }
    if (targetChanged) {
      this.lastError = null;
    }
  }

  status(): InfluxExportStatus {
    return {
      lastAttemptAtMs: this.lastAttemptAtMs,
      lastSuccessAtMs: this.lastSuccessAtMs,
      lastError: this.lastError,
      writtenPoints: this.writtenPoints,
      droppedBatches: this.droppedBatches,
      queuedBatches: this.queue.length,
    };
  }

  enqueue(items: ExportedMeasurement[], sampledAtMs: number) {
    if (
      this.stopped ||
      !this.settings.enabled ||
      !isInfluxConfigured(this.settings)
    )
      return;
    const batch = formatInfluxLineProtocol(
      this.settings.measurement,
      items,
      sampledAtMs,
    );
    if (!batch.points) return;
    if (this.queue.length >= MAX_QUEUED_BATCHES) {
      this.queue.shift();
      this.droppedBatches++;
    }
    this.queue.push(batch);
    if (!this.flushing) {
      this.flushing = this.flush().finally(() => {
        this.flushing = undefined;
        if (!this.stopped && this.queue.length) {
          this.flushing = this.flush().finally(() => {
            this.flushing = undefined;
          });
        }
      });
    }
  }

  private async flush() {
    while (!this.stopped && this.queue.length) {
      const current = { ...this.settings };
      if (!current.enabled || !isInfluxConfigured(current)) {
        this.queue = [];
        return;
      }
      const batch = this.queue.shift()!;
      const controller = new AbortController();
      this.activeAbort = controller;
      this.lastAttemptAtMs = this.now();
      try {
        await writeInfluxPayload(
          current,
          batch.body,
          this.fetcher,
          controller.signal,
        );
        this.lastSuccessAtMs = this.now();
        this.lastError = null;
        this.writtenPoints += batch.points;
      } catch (error) {
        if (!controller.signal.aborted && !this.stopped) {
          this.lastError =
            error instanceof Error &&
            error.message.startsWith('InfluxDB returned HTTP ')
              ? error.message
              : 'InfluxDB write failed';
          this.onError();
        }
      } finally {
        if (this.activeAbort === controller) this.activeAbort = undefined;
      }
    }
  }

  async waitForIdle() {
    while (this.flushing) await this.flushing;
  }

  async stop() {
    this.stopped = true;
    this.queue = [];
    this.activeAbort?.abort();
    await this.flushing?.catch(() => {});
  }
}
