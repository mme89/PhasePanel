# <img src="phasepanel/public/favicon.svg" alt="" width="32" height="32"> PhasePanel

[![GitHub release](https://img.shields.io/github/v/release/mme89/PhasePanel?label=Latest%20Release&style=for-the-badge)](https://github.com/mme89/PhasePanel/releases/latest)
[![License](https://img.shields.io/github/license/mme89/PhasePanel?style=for-the-badge)](https://github.com/mme89/PhasePanel)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue?style=for-the-badge)](https://github.com/mme89/PhasePanel)

PhasePanel is a local dashboard for live [Janitza](https://www.janitza.com/) measurements. Connect it to GridVis through its REST API or directly to devices over Modbus/TCP, then build dashboards in your browser. Each desktop download includes the server and Node.js runtime. The dashboard opens in your default browser.

## Screenshots

### Dashboard overview

![PhasePanel dashboard with live measurements grouped by device](screenshots/dashboard-overview.png)

### Measurement tiles

| Gauge                                                                                         | Bar                                                                                         | Value                                                                                               | Sparkline                                                                                            |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| <img src="screenshots/tile-gauge.png" alt="Current measurement shown as a gauge" width="180"> | <img src="screenshots/tile-bar.png" alt="Current measurement shown with a bar" width="180"> | <img src="screenshots/tile-value.png" alt="Current measurement shown as a large value" width="180"> | <img src="screenshots/tile-sparkline.png" alt="Current measurement with a recent trend" width="180"> |

### Graph and history

![Multi-series value graph with readings from several devices](screenshots/multi-series-graph.png)

![Value history with a chart and CSV and PDF export controls](screenshots/value-history.png)

## Features

- Build dashboards with movable, resizable measurement tiles and groups, with Undo/Redo, `Shift+Click` multi-select alignment and grouping, tile duplication, bulk adding (including quick 3-phase `L1–L3` selection), group copying across devices, dashboard-wide display defaults, and live reading previews while editing.
- Display readings as values, gauges, bars, status indicators, sparklines, and multi-series graphs; add text, date and time, consumption, total, and dashboard log tiles.
- Configure value ranges and display alarms with selectable alarm sounds and notifications via Email (SMTP), Discord, Microsoft Teams, Telegram, or Pushover.
- Collect local value history and view or export reports as CSV and PDF. Direct Modbus/TCP connections can also show device and event history when supported and configured, and include built-in connection checks (ping, Modbus/TCP, and FTP).
- Export live measurements to **Grafana** via an opt-in Prometheus `/metrics` endpoint (with optional Bearer token authentication) or an optional InfluxDB Line Protocol HTTP sink (`/api/v2/write`, compatible with InfluxDB v2/v3 and VictoriaMetrics) under **Settings → Data export**.
- Rotate dashboards for a wall display and use fullscreen mode.
- Export and import dashboard layouts as JSON files, and check for new releases under **Settings → Updates**.

## Requirements

You need a reachable GridVis REST service or Janitza devices accessible over Modbus/TCP, plus a modern browser. The desktop downloads include Node.js. Running from source requires Node.js 24 or newer and npm.

### Supported direct Modbus/TCP devices

PhasePanel includes built-in register mappings and documented electrical value catalogs for the following native Ethernet Janitza devices:

- **UMG 604-PRO**
- **UMG 605-PRO**
- **UMG 509-PRO**
- **UMG 512-PRO**
- **UMG 96-PA**
- **UMG 96-PQ-L**
- **UMG 96RM-E**
- **UMG 508**

To use another Modbus/TCP device or customize register mappings, open **Settings → Source settings → Manage device models**. Connections through the **GridVis REST API** support any device exposed by your GridVis server.

## Installation

### Option 1: Download a desktop release

Download the archive for your platform from [GitHub Releases](https://github.com/mme89/PhasePanel/releases), then extract it:

| Platform                     | Start PhasePanel                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| Windows x64                  | Run `PhasePanel/PhasePanel.exe`. Use the notification area icon to reopen or quit it. |
| macOS Apple Silicon or Intel | Open `PhasePanel.app`. Use the menu bar icon to reopen or quit it.                    |
| Linux x64                    | Run `PhasePanel/phasepanel`. Run `PhasePanel/phasepanel --stop` to stop the server.   |

On Windows, keep the entire extracted `PhasePanel` folder together—it bundles `node.exe` and the server's dependencies (`app/node_modules`) so you do not need to install Node.js yourself. Moving only `PhasePanel.exe` or deleting bundled files will prevent it from starting.

On Linux, `PhasePanel/install-desktop.sh` can add an application menu entry. Run it again if you move the extracted directory.

The desktop app starts a local server on `127.0.0.1` using an available port and opens the dashboard in your default browser. Closing the browser does not stop the server.

To update a desktop installation, check **Settings → Updates**, quit PhasePanel, and replace the extracted folder with the new release. Your dashboards, settings, and collected history remain in your data directory.

> [!WARNING]
> The macOS app is ad hoc signed and not notarized; the Windows app is unsigned, so your operating system may show a warning on first launch.

### Option 2: Run from source

```sh
git clone https://github.com/mme89/PhasePanel.git
cd PhasePanel/phasepanel
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`. The Vite development server forwards API requests to the backend on port 3000. For a production build, run `npm run build && npm start` and open `http://localhost:3000`. The example `.env` binds the backend to `127.0.0.1` and stores its database at `data/dashboards.db`.

## Getting started

1. Open **Settings → Source settings** in the sidebar.
2. Choose **GridVis REST API** and enter the GridVis service root URL, without `/rest/1` or `/rest/doc`. Add credentials if needed. Or choose **Direct Modbus/TCP** and enter each device's address and model.
3. Save the source settings, then select **New dashboard**.
4. Choose **Edit dashboard** and **Add tile** to place measurements and other content.
5. Use **Value history** to inspect collected samples. **Settings → Collector settings** controls collection intervals and retention.

The local server connects to GridVis or the devices; source credentials are stored locally and are not sent to the browser. For direct devices, event history also needs FTP access configured in **Source settings**.

## Data and configuration

Dashboards, source settings, credentials, and collected history are saved in `dashboards.db` in your computer's default data directory:

| Platform | Data directory                                 |
| -------- | ---------------------------------------------- |
| Windows  | `%LOCALAPPDATA%\PhasePanel\`                   |
| macOS    | `~/Library/Application Support/PhasePanel/`    |
| Linux    | `${XDG_DATA_HOME:-~/.local/share}/phasepanel/` |

To choose another database folder, open **Settings** → **Data location**, select a folder, and save. Restart PhasePanel to use it. If you have existing dashboards or history to keep, quit PhasePanel first and move `dashboards.db` from the old folder to the new one before reopening. Logs and desktop settings stay in the default data directory.

The desktop server listens on `127.0.0.1` and chooses an available port by default. To keep the same dashboard URL, open **Settings** → **Server address**, select **Fixed port**, enter a port from 1024 to 65535, and save. Restart PhasePanel to apply the change. If the chosen port is already in use, PhasePanel shows a startup error.

Use **Export dashboards** and **Import dashboard** in the sidebar to move dashboard layouts. Source connections and collected history are separate from those layout files.

### Grafana and external time-series export

PhasePanel always keeps its built-in SQLite database for dashboards and local history. To use measurements in Grafana or another monitoring stack, open **Settings → Data export**:

- **Prometheus (`/metrics`):** Enable the `/metrics` endpoint and optionally set a Bearer token, then add PhasePanel as a Prometheus / VictoriaMetrics / Grafana Alloy scrape target. Exposes fresh measurement values, freshness status, and confirmed dashboard alarm states.
- **InfluxDB (Line Protocol):** Enable InfluxDB export and enter your server URL, bucket, optional organization, measurement name, and optional API token. Newly sampled measurements are pushed asynchronously to `/api/v2/write` with nanosecond precision (compatible with InfluxDB v2/v3 and VictoriaMetrics). Use **Test connection** to verify credentials before saving. Saved tokens remain on the server and are never returned to the browser.

## Build and contribute

The application source and build configuration live in [phasepanel/](phasepanel/). Run `npm run build` there to check the source. Platform build instructions are in [Windows](phasepanel/desktop/windows/README.md), [macOS](phasepanel/desktop/macos/README.md), and [Linux](phasepanel/desktop/linux/README.md). Add notes for each version to [CHANGELOG.md](CHANGELOG.md). The [release workflow](.github/workflows/release.yml) builds and smoke tests the desktop archives; a version tag matching `phasepanel/package.json` publishes them to GitHub Releases with that version's changelog section as the release notes.

Issues and pull requests are welcome.

## Note

This project was created with the assistance of AI.

> [!IMPORTANT]
> PhasePanel is an independent project. It is not affiliated with, endorsed by, or connected to Janitza in any way.
