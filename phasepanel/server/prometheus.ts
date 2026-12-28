import { createHash, timingSafeEqual } from 'node:crypto';
import type { Binding, Reading } from '../shared/model.js';

export type ExportedMeasurement = {
  binding: Binding;
  deviceName: string;
  unit: string;
  reading: Reading;
};

export type ExportedDashboardAlarm = {
  id: string;
  name: string;
  active: boolean;
};

function escapeLabelValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n')
    .replace(/"/g, '\\"');
}

function formatLabels(labels: Record<string, string>): string {
  const entries = Object.entries(labels).map(
    ([key, value]) => `${key}="${escapeLabelValue(value)}"`,
  );
  return `{${entries.join(',')}}`;
}

export function verifyBearerToken(
  authorizationHeader: string | undefined,
  expectedToken: string,
): boolean {
  if (!expectedToken) return true;
  if (!authorizationHeader) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
  if (!match) return false;
  const provided = createHash('sha256').update(match[1]).digest();
  const expected = createHash('sha256').update(expectedToken).digest();
  return timingSafeEqual(provided, expected);
}

export function formatPrometheusMetrics(options: {
  version: string;
  source: string;
  lastSampledAtMs: number | null;
  measurements: ExportedMeasurement[];
  alarms: ExportedDashboardAlarm[];
}): string {
  const lines: string[] = [];

  lines.push(
    '# HELP phasepanel_info PhasePanel exporter build and source metadata.',
  );
  lines.push('# TYPE phasepanel_info gauge');
  lines.push(
    `phasepanel_info${formatLabels({ version: options.version, source: options.source })} 1`,
  );

  if (options.lastSampledAtMs !== null) {
    lines.push(
      '# HELP phasepanel_last_sample_timestamp_seconds Unix timestamp of the last completed sample pass.',
    );
    lines.push('# TYPE phasepanel_last_sample_timestamp_seconds gauge');
    lines.push(
      `phasepanel_last_sample_timestamp_seconds ${(options.lastSampledAtMs / 1000).toFixed(3)}`,
    );
  }

  const valueLines: string[] = [];
  const statusLines: string[] = [];
  for (const item of options.measurements) {
    const fresh =
      item.reading.status === 'ok' &&
      typeof item.reading.value === 'number' &&
      Number.isFinite(item.reading.value);
    const baseLabels = {
      project: item.binding.project,
      device_id: item.binding.deviceId,
      device_name: item.deviceName || item.binding.deviceId,
      measurement: item.binding.measurement,
      channel: item.binding.channel,
    };
    statusLines.push(
      `phasepanel_measurement_status${formatLabels(baseLabels)} ${fresh ? 1 : 0}`,
    );
    if (fresh) {
      valueLines.push(
        `phasepanel_measurement_value${formatLabels({
          ...baseLabels,
          unit: item.reading.unit || item.unit,
        })} ${item.reading.value}`,
      );
    }
  }

  if (valueLines.length) {
    lines.push(
      '# HELP phasepanel_measurement_value Latest fresh measurement value.',
    );
    lines.push('# TYPE phasepanel_measurement_value gauge');
    lines.push(...valueLines);
  }

  if (statusLines.length) {
    lines.push(
      '# HELP phasepanel_measurement_status Measurement freshness status (1 = ok, 0 = stale/missing/error).',
    );
    lines.push('# TYPE phasepanel_measurement_status gauge');
    lines.push(...statusLines);
  }

  if (options.alarms.length) {
    lines.push(
      '# HELP phasepanel_dashboard_alarm_active Confirmed dashboard alarm state (1 = active, 0 = clear).',
    );
    lines.push('# TYPE phasepanel_dashboard_alarm_active gauge');
    for (const alarm of options.alarms) {
      lines.push(
        `phasepanel_dashboard_alarm_active${formatLabels({
          dashboard_id: alarm.id,
          dashboard_name: alarm.name,
        })} ${alarm.active ? 1 : 0}`,
      );
    }
  }

  return `${lines.join('\n')}\n`;
}
