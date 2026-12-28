# Changelog

## 1.3.0 - 2026-12-28

- Add **Settings → Data export** to expose live measurements for Grafana without replacing the built-in SQLite database:
  - Opt-in Prometheus `GET /metrics` endpoint with optional Bearer token authentication, exporting fresh measurement values (`phasepanel_measurement_value`), freshness status (`phasepanel_measurement_status`), confirmed dashboard alarm state (`phasepanel_dashboard_alarm_active`), sample timestamp, and exporter metadata.
  - Optional asynchronous InfluxDB Line Protocol HTTP export sink (`/api/v2/write`, compatible with InfluxDB v2/v3 and VictoriaMetrics), preserving lossless nanosecond source timestamps, bounded batch queueing, live write status, credential retargeting protection, and a **Test connection** check.
- Add **Microsoft Teams** webhook notifications under **Settings → Notifications**, sending Adaptive Card v1.5 alerts to Teams Workflows / Power Automate (`*.environment.api.powerplatform.com`, `*.logic.azure.com`) and incoming webhook endpoints with stored URL secrecy and `Retry-After` handling.
- Rework the dashboard editor layout so the canvas, tools, and tile actions stay on screen together: a slim sticky toolbar with **Add** and **Settings** menus, a sidebar that collapses while editing, and one floating bar for the selected tiles or group whose buttons and handles stay readable however small the group or tile is.
- Edit existing tiles in a settings panel that floats over the edge of the canvas and previews every change live. The canvas keeps its position and zoom, and the panel opens on the side that covers less of the tile being edited.
- Add editor tools: alignment guides while dragging, box selection on free canvas, even horizontal and vertical spacing for three or more tiles, and copy and paste of tiles and groups (`Ctrl/Cmd+C`, `Ctrl/Cmd+V`), including between dashboards.
- Recover unsaved dashboard edits after a closed or reloaded page. Drafts stay in the browser, and a draft based on an older dashboard version can be saved as a copy.
- Add **Station clock**, **Digital display**, and **Calendar page** designs to the date and time tile, with a selectable accent color.
- Fix **Collector settings** saving so updated retention limits immediately refresh **Value history** without reloading, prevent superseded initial loads from displaying spurious abort errors, close history views when creating or importing a dashboard so the editor opens cleanly, and preserve the `Host` header in the Vite dev proxy (`changeOrigin: false`).
- Fix the first arrow key press sometimes not moving a tile that is already on the snap grid.
- Upgrade runtime and build dependencies (including `@fastify/static` 11, `nodemailer` 11, `react-grid-layout` 3, Vite 8.4, and TypeScript 7.1), resolve `semver` and `minimatch` security advisories, and bump the bundled Node.js runtime to `24.24.0`.

## 1.2.0 - 2026-11-24

- Add built-in Modbus/TCP register maps and documented electrical value catalogs for seven additional native Ethernet Janitza devices (`UMG 605-PRO`, `UMG 509-PRO`, `UMG 512-PRO`, `UMG 96-PA`, `UMG 96-PQ-L`, `UMG 96RM-E`, and `UMG 508`), with automatic migration for existing databases and updated documentation.
- Redesign the **Device models and mappings** dialog with collapsed-by-default model cards, a wider layout, searchable bounded mapping tables, a collapsible documented catalog, and one-click **Add** buttons that automatically maintain covering register blocks.
- Upgrade the dashboard editor with Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`), one-click tile duplication (`Ctrl/Cmd+D`), quick 3-phase (`L1–L3`) selection in bulk add, live reading previews for unsaved tiles (`POST /api/readings/preview`), `Shift+Click` multi-select with a floating alignment/grouping toolbar, editor keyboard shortcuts, and gauge/alarm support in Total tiles plus bar/status/sparkline options in bulk add.
- Improve editor ergonomics and reliability: sticky edit header with dirty-state tracking, inline Save validation errors, revision conflict recovery (**Save as copy** and **Download draft JSON**), `Ctrl/Cmd+Wheel` canvas zoom without losing scroll/zoom on resolution edits, keyboard nudging for groups, consistent drag handles, and fixes for stale `tileLinks` save lockouts, narrow right-edge tiles, keyboard-nudge drag freezes, `CopyGroupEditor` multi-meter consumption validation, `GraphTileEditor` group leaks, overflowing group resize collapse, and 100-tile limit guards.
- Upgrade alarm audio with higher full-scale volume through a dynamics limiter, proper attack/sustain/release envelopes, and four new alarm sounds (**Triple beep**, **Klaxon**, **Bell**, and **Radar**).
- Harden security across desktop settings, credentials, notifications, and exports: enforce loopback socket checks alongside `Host` validation on desktop storage/server routes, require re-entering stored FTP/GridVis/SMTP passwords when changing target hosts or URLs, validate Telegram bot tokens and hostnames, and use RFC 4180 CSV escaping with spreadsheet formula neutralization.
- Improve backend and data acquisition reliability: prevent notification head-of-line blocking and cancelled-delivery resurrection, cancel pending alerts immediately when deleting a dashboard, preserve batch dashboard order, fix Modbus register block collisions and serialize per-device reads, cap GridVis/Modbus response sizes and support single/empty Jersey wrappers, and harden FTP event/recording parsing, abort handling, and sync progress tracking.
- Fix frontend and layout edge cases across canvas zoom/bounds/keyboard nudging, edit-mode Cancel/Save validation, async race conditions, alarm sound cleanup, DST fall-back consumption buckets, chart zero-width guards, and settings dialogs.
- Optimize SQLite and UI performance with a pending-notifications index, read-without-write-lock notification settings, transactional updates, bounded history downsampling, cached source settings, and reduced frontend re-rendering/formatting overhead.
- Improve accessibility (`LineGraph` ARIA roles, unique FTP field labels, and closable settings dialogs on load error) and harden Docker/Compose defaults (`init: true`, `no-new-privileges`, dynamic `PORT` healthcheck, and read-only runtime code).

## 1.1.2 - 2026-10-02

- Consolidate sidebar settings into one Settings button that opens settings-only navigation, with Back to dashboards restoring the current dashboard or history view. Support both expanded and collapsed sidebars.
- Add manual update checks against the latest GitHub release, showing the installed version, available updates, and release download links, with clear results for missing releases and connection failures.

## 1.1.1 - 2026-10-01

- Reduce desktop release size by excluding frontend-only packages from production dependencies and pruning dependency tests, examples, type declarations, and source maps while preserving runtime files and license notices.
- Explain the bundled Node.js runtime and dependencies in the Windows download instructions.

## 1.1.0 - 2026-09-30

- Check direct device connections from Source settings, with separate ping, Modbus/TCP, and FTP results.
- Match existing devices by project and device ID when updating source settings, preserving saved FTP passwords when host or FTP username changes.
- Show the full application version in the sidebar footer.
- Clarify supported device models and desktop app signing in the documentation.

## 1.0.0 - 2026-09-29

- Build dashboards with movable and resizable measurement tiles, groups, graphs, and fullscreen rotation.
- Connect to GridVis REST or directly to Janitza devices over Modbus/TCP.
- Collect and export measurement history; view supported device and event history from direct connections.
- Configure display alarms, sound, and notifications.
- Export and import dashboard layouts.
- Package desktop releases for Windows x64, macOS Apple Silicon and Intel, and Linux x64.
