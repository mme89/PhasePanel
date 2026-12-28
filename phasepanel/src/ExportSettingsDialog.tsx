import { useEffect, useState } from 'react';
import { api, message } from './api';
import { Modal } from './Modal';

type ExportSettingsResponse = {
  revision: number;
  prometheus: {
    enabled: boolean;
    tokenSaved: boolean;
  };
  influxdb: {
    enabled: boolean;
    url: string;
    org: string;
    bucket: string;
    measurement: string;
    tokenSaved: boolean;
    configured: boolean;
    status: {
      lastAttemptAtMs: number | null;
      lastSuccessAtMs: number | null;
      lastError: string | null;
      writtenPoints: number;
      droppedBatches: number;
      queuedBatches: number;
    };
  };
};

export function ExportSettingsDialog({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<ExportSettingsResponse>();
  const [savedInfluxUrl, setSavedInfluxUrl] = useState('');
  const [prometheusToken, setPrometheusToken] = useState('');
  const [clearPrometheusToken, setClearPrometheusToken] = useState(false);
  const [influxToken, setInfluxToken] = useState('');
  const [clearInfluxToken, setClearInfluxToken] = useState(false);
  const [error, setError] = useState('');
  const [testNotice, setTestNotice] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const metricsUrl =
    typeof window === 'undefined'
      ? '/metrics'
      : `${window.location.origin}/metrics`;

  useEffect(() => {
    let mounted = true;
    void api<ExportSettingsResponse>('/settings/export')
      .then((next) => {
        if (!mounted) return;
        setSettings(next);
        setSavedInfluxUrl(next.influxdb.url);
      })
      .catch((failure) => {
        if (mounted) setError(message(failure));
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function save() {
    if (!settings) return;
    setSaving(true);
    setError('');
    try {
      await api('/settings/export', {
        method: 'PUT',
        body: JSON.stringify({
          revision: settings.revision,
          prometheus: {
            enabled: settings.prometheus.enabled,
            ...(prometheusToken
              ? { bearerToken: prometheusToken }
              : clearPrometheusToken
                ? { bearerToken: null }
                : {}),
          },
          influxdb: {
            enabled: settings.influxdb.enabled,
            url: settings.influxdb.url,
            org: settings.influxdb.org,
            bucket: settings.influxdb.bucket,
            measurement: settings.influxdb.measurement,
            ...(influxToken
              ? { token: influxToken }
              : clearInfluxToken
                ? { token: null }
                : {}),
          },
        }),
      });
      onClose();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setSaving(false);
    }
  }

  async function testInflux() {
    if (!settings) return;
    setTesting(true);
    setTestNotice(null);
    try {
      await api('/export/influx/test', {
        method: 'POST',
        body: JSON.stringify({
          url: settings.influxdb.url,
          org: settings.influxdb.org,
          bucket: settings.influxdb.bucket,
          ...(influxToken
            ? { token: influxToken }
            : clearInfluxToken
              ? { token: null }
              : {}),
        }),
      });
      setTestNotice({
        ok: true,
        text: 'Connected to InfluxDB write endpoint.',
      });
    } catch (failure) {
      setTestNotice({ ok: false, text: message(failure) });
    } finally {
      setTesting(false);
    }
  }

  async function copyMetricsUrl() {
    try {
      await navigator.clipboard.writeText(metricsUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const influxUrlChanged =
    Boolean(settings) && settings!.influxdb.url.trim() !== savedInfluxUrl;
  const savedInfluxTokenApplies =
    Boolean(settings?.influxdb.tokenSaved) &&
    !clearInfluxToken &&
    !influxUrlChanged;

  return (
    <Modal labelledBy="export-settings-title" onClose={onClose}>
      <section className="modal export-settings-modal">
        <header className="collector-settings-header">
          <span className="eyebrow">SHARED WORKSPACE</span>
          <h2 id="export-settings-title">Data export</h2>
          <p className="muted">
            Expose measurements to Grafana via Prometheus scraping or InfluxDB
            Line Protocol. SQLite remains the built-in dashboard database.
          </p>
        </header>
        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        {!settings ? (
          <div className="export-settings-loading">
            {!error && <p>Loading settings…</p>}
            <footer className="modal-actions">
              <button type="button" onClick={onClose}>
                Close
              </button>
            </footer>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <section
              className="collector-settings-section"
              aria-labelledby="export-prometheus-title"
            >
              <h3 id="export-prometheus-title">Prometheus (/metrics)</h3>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={settings.prometheus.enabled}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      prometheus: {
                        ...settings.prometheus,
                        enabled: event.target.checked,
                      },
                    })
                  }
                />
                <span>Enable Prometheus /metrics endpoint</span>
              </label>
              <div className="export-endpoint-row">
                <code>{metricsUrl}</code>
                <button type="button" onClick={() => void copyMetricsUrl()}>
                  {copied ? 'Copied' : 'Copy URL'}
                </button>
              </div>
              <label>
                Bearer token (optional)
                <input
                  type="password"
                  autoComplete="new-password"
                  value={prometheusToken}
                  placeholder={
                    settings.prometheus.tokenSaved && !clearPrometheusToken
                      ? 'Saved — enter a new token to replace it'
                      : 'Leave blank for open access'
                  }
                  onChange={(event) => {
                    setPrometheusToken(event.target.value);
                    if (event.target.value) setClearPrometheusToken(false);
                  }}
                />
              </label>
              {settings.prometheus.tokenSaved && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={clearPrometheusToken}
                    onChange={(event) => {
                      setClearPrometheusToken(event.target.checked);
                      if (event.target.checked) setPrometheusToken('');
                    }}
                  />
                  <span>Remove saved Prometheus bearer token</span>
                </label>
              )}
            </section>

            <section
              className="collector-settings-section"
              aria-labelledby="export-influx-title"
            >
              <div>
                <h3 id="export-influx-title">InfluxDB (Line Protocol)</h3>
                <p className="muted export-section-note">
                  Works with InfluxDB v2/v3 and VictoriaMetrics (
                  <code>/api/v2/write</code>).
                </p>
              </div>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={settings.influxdb.enabled}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      influxdb: {
                        ...settings.influxdb,
                        enabled: event.target.checked,
                      },
                    })
                  }
                />
                <span>Enable InfluxDB export</span>
              </label>
              <div className="collector-settings-fields">
                <label>
                  Server URL
                  <input
                    type="url"
                    placeholder="http://influxdb:8086"
                    required={settings.influxdb.enabled}
                    value={settings.influxdb.url}
                    onChange={(event) => {
                      setTestNotice(null);
                      setSettings({
                        ...settings,
                        influxdb: {
                          ...settings.influxdb,
                          url: event.target.value,
                        },
                      });
                    }}
                  />
                </label>
                <label>
                  Bucket
                  <input
                    type="text"
                    placeholder="janitza"
                    required={settings.influxdb.enabled}
                    value={settings.influxdb.bucket}
                    onChange={(event) => {
                      setTestNotice(null);
                      setSettings({
                        ...settings,
                        influxdb: {
                          ...settings.influxdb,
                          bucket: event.target.value,
                        },
                      });
                    }}
                  />
                </label>
                <label>
                  Organization (optional)
                  <input
                    type="text"
                    placeholder="Required for InfluxDB v2"
                    value={settings.influxdb.org}
                    onChange={(event) => {
                      setTestNotice(null);
                      setSettings({
                        ...settings,
                        influxdb: {
                          ...settings.influxdb,
                          org: event.target.value,
                        },
                      });
                    }}
                  />
                </label>
                <label>
                  Measurement name
                  <input
                    type="text"
                    placeholder="phasepanel"
                    value={settings.influxdb.measurement}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        influxdb: {
                          ...settings.influxdb,
                          measurement: event.target.value,
                        },
                      })
                    }
                  />
                </label>
              </div>
              <label>
                InfluxDB API token (optional)
                <input
                  type="password"
                  autoComplete="new-password"
                  value={influxToken}
                  placeholder={
                    savedInfluxTokenApplies
                      ? 'Saved — enter a new token to replace it'
                      : influxUrlChanged && settings.influxdb.tokenSaved
                        ? 'URL changed — re-enter token if required'
                        : 'Leave blank if server requires no token'
                  }
                  onChange={(event) => {
                    setTestNotice(null);
                    setInfluxToken(event.target.value);
                    if (event.target.value) setClearInfluxToken(false);
                  }}
                />
              </label>
              {settings.influxdb.tokenSaved && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={clearInfluxToken}
                    onChange={(event) => {
                      setClearInfluxToken(event.target.checked);
                      if (event.target.checked) setInfluxToken('');
                    }}
                  />
                  <span>Remove saved InfluxDB API token</span>
                </label>
              )}
              <div className="export-test-row">
                <button
                  type="button"
                  disabled={
                    testing ||
                    saving ||
                    !settings.influxdb.url.trim() ||
                    !settings.influxdb.bucket.trim()
                  }
                  onClick={() => void testInflux()}
                >
                  {testing ? 'Testing…' : 'Test connection'}
                </button>
              </div>
              {testNotice && (
                <div
                  className={testNotice.ok ? 'notice' : 'notice error'}
                  role={testNotice.ok ? 'status' : 'alert'}
                >
                  {testNotice.text}
                </div>
              )}
              {(settings.influxdb.status.lastAttemptAtMs !== null ||
                settings.influxdb.status.lastError) && (
                <p className="muted export-status-line">
                  {settings.influxdb.status.lastSuccessAtMs !== null
                    ? `Last write: ${new Date(settings.influxdb.status.lastSuccessAtMs).toLocaleString()} · ${settings.influxdb.status.writtenPoints} points written`
                    : 'No points written yet'}
                  {settings.influxdb.status.droppedBatches > 0
                    ? ` · ${settings.influxdb.status.droppedBatches} batches dropped`
                    : ''}
                  {settings.influxdb.status.lastError
                    ? ` · Last error: ${settings.influxdb.status.lastError}`
                    : ''}
                </p>
              )}
            </section>

            <footer className="modal-actions">
              <button type="button" disabled={saving} onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save settings'}
              </button>
            </footer>
          </form>
        )}
      </section>
    </Modal>
  );
}
