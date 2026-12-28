import { z } from 'zod';

export function normalizeInfluxUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const url = new URL(trimmed);
  let pathname = url.pathname.replace(/\/+$/, '');
  if (pathname.endsWith('/api/v2/write'))
    pathname = pathname.slice(0, -'/api/v2/write'.length);
  url.pathname = pathname || '/';
  return url.toString().replace(/\/$/, '');
}

export function validInfluxUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

export const exportSettingsInput = z
  .object({
    revision: z.number().int().positive(),
    prometheus: z
      .object({
        enabled: z.boolean(),
        bearerToken: z.string().trim().max(500).nullable().optional(),
      })
      .strict(),
    influxdb: z
      .object({
        enabled: z.boolean(),
        url: z
          .string()
          .trim()
          .max(500)
          .refine(
            (value) => !value || validInfluxUrl(value),
            'Enter an http:// or https:// InfluxDB URL without credentials or query parameters.',
          ),
        org: z.string().trim().max(200),
        bucket: z.string().trim().max(200),
        measurement: z.string().trim().max(100),
        token: z.string().trim().max(500).nullable().optional(),
      })
      .strict(),
  })
  .strict();

export const influxTestInput = z
  .object({
    url: z
      .string()
      .trim()
      .min(1, 'Enter an InfluxDB server URL.')
      .max(500)
      .refine(
        validInfluxUrl,
        'Enter an http:// or https:// InfluxDB URL without credentials or query parameters.',
      ),
    org: z.string().trim().max(200),
    bucket: z.string().trim().min(1, 'Enter a bucket name.').max(200),
    token: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export type ExportSettings = {
  prometheus: {
    enabled: boolean;
    bearerToken: string;
  };
  influxdb: {
    enabled: boolean;
    url: string;
    org: string;
    bucket: string;
    measurement: string;
    token: string;
  };
};

export const defaultExportSettings: ExportSettings = {
  prometheus: {
    enabled: false,
    bearerToken: '',
  },
  influxdb: {
    enabled: false,
    url: '',
    org: '',
    bucket: '',
    measurement: 'phasepanel',
    token: '',
  },
};

export function isInfluxConfigured(settings: ExportSettings['influxdb']) {
  return Boolean(settings.url && settings.bucket);
}

export type InfluxExportStatus = {
  lastAttemptAtMs: number | null;
  lastSuccessAtMs: number | null;
  lastError: string | null;
  writtenPoints: number;
  droppedBatches: number;
  queuedBatches: number;
};

export function publicExportSettings(
  settings: ExportSettings,
  revision: number,
  influxStatus: InfluxExportStatus,
) {
  return {
    revision,
    prometheus: {
      enabled: settings.prometheus.enabled,
      tokenSaved: Boolean(settings.prometheus.bearerToken),
    },
    influxdb: {
      enabled: settings.influxdb.enabled,
      url: settings.influxdb.url,
      org: settings.influxdb.org,
      bucket: settings.influxdb.bucket,
      measurement: settings.influxdb.measurement || 'phasepanel',
      tokenSaved: Boolean(settings.influxdb.token),
      configured: isInfluxConfigured(settings.influxdb),
      status: influxStatus,
    },
  };
}
