<div align="center">

<a href="https://github.com/9Kritsada/Seruli">
  <img src="docs/images/banner.png" alt="Seruli — Serial & SSH workspace for network engineers" width="100%" />
</a>

<h1>Seruli</h1>

<p>
  <strong>A local-first Serial &amp; SSH desktop workspace for network engineers.</strong><br />
  Organize devices by site, connect over Serial and SSH, archive logs &amp; configs, map LLDP/CDP topologies, and diagnose LAN drops — all in one app.
</p>

<p>
  <a href="https://github.com/9Kritsada/Seruli/releases"><img src="https://img.shields.io/github/v/release/9Kritsada/Seruli?style=flat&color=a68be4&label=release" alt="Latest Release" /></a>
  <a href="#installation"><img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-2a273f?style=flat" alt="Platform: macOS & Windows" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-34d399?style=flat" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/UI-English%20%7C%20Thai-38bdf8?style=flat" alt="UI Languages: English and Thai" />
  <img src="https://img.shields.io/badge/themes-65%20dark%20%26%20light-f59e0b?style=flat" alt="65 Dark and Light Themes" />
</p>

<p>
  <a href="#screenshots">Screenshots</a> &nbsp;·&nbsp;
  <a href="#features">Features</a> &nbsp;·&nbsp;
  <a href="#installation">Installation</a> &nbsp;·&nbsp;
  <a href="docs/guide.md">User Guide</a> &nbsp;·&nbsp;
  <a href="#data-and-security">Data &amp; Security</a> &nbsp;·&nbsp;
  <a href="#development">Development</a>
</p>

</div>

---

## Highlights

- **Site-Centric Serial & SSH Workspace** — Group devices by site and building, open multi-tab or side-by-side split terminals, search scrollback, auto-reconnect on drops, and highlight IPs, MACs, interfaces, and up/down states live.
- **In-App SSH Host Key Verification** — Inspect SHA-256 fingerprints before credentials are sent, handle key changes safely, opt in to legacy SSH algorithms per device, and manage saved Known Hosts in Settings.
- **Automatic Logs, Config Backups & Diffs** — Continuously archive raw terminal output in the background, capture running configs across major vendors, compare **Before / After** snapshots visually, and send curated command snippets.
- **Site Topology & Switch Port Map** — Collect LLDP/CDP neighbors from active sessions (or paste CLI output), auto-layout top-down diagrams in port order, model switch front panels, and export clean PNG or SVG diagrams.
- **Cable Discovery & LAN Diagnostics** — Plug in an Ethernet cable to identify Switch, Port, and VLAN via passive LLDP/CDP while verifying Link, IP/DHCP, Gateway, DNS, Internet reachability, and optional throughput.
- **Local-First & Customizable** — Your workspace stays on your computer with OS-encrypted credentials, optional Site JSON file sharing over a cloud drive, **English & Thai** UI, and **65 built-in dark and light themes**.

---

## Screenshots

<p align="center">
  <img src="docs/images/terminal.png" alt="Seruli split-view Serial and SSH terminal with live network syntax highlighting" width="100%" />
  <br />
  <sub><strong>Split-View Serial &amp; SSH Terminal</strong> — Live highlighting for interfaces, IPv4/IPv6, MAC addresses, and link states alongside your Site inventory.</sub>
</p>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/images/topology.png" alt="Seruli Site Topology diagram with LLDP/CDP links and legend" width="100%" />
      <br />
      <sub><strong>Site Topology</strong> — Auto-collected LLDP/CDP diagrams with LAG, Fiber, CCTV, and UTP links, plus PNG/SVG export.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/images/cable-discovery.png" alt="Seruli Cable Discovery showing LLDP switch port, VLAN, network checks, and speed test" width="100%" />
      <br />
      <sub><strong>Cable Discovery</strong> — Identify Switch, Port, and VLAN via LLDP/CDP alongside Link, IP, Gateway, DNS, Internet, and Speed checks.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/images/config-diff.png" alt="Seruli Before and After configuration snapshot diff viewer" width="100%" />
      <br />
      <sub><strong>Config Backup &amp; Diff</strong> — Capture running configurations and inspect exact Before/After line changes.</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/images/themes.png" alt="Seruli Appearance settings with 65 dark and light themes and live preview" width="100%" />
      <br />
      <sub><strong>65 Themes &amp; Appearance</strong> — Switch dark and light palettes, typography, and network highlights with live preview.</sub>
    </td>
  </tr>
</table>

---

## Installation

### Download Prebuilt Installers

Download the latest installers for **macOS** and **Windows** from [GitHub Releases](https://github.com/9Kritsada/Seruli/releases).

> [!NOTE]
> - Releases may trail the latest commits on `main`.
> - On macOS, pick `-arm64.dmg` for Apple Silicon or `-x64.dmg` for Intel.
> - macOS builds are ad-hoc signed but not notarized. If macOS blocks the first launch, open **System Settings → Privacy & Security** and choose **Open Anyway**.
> - Windows installers are unsigned, so SmartScreen may show a warning on first launch.
> - From 0.13.3, Seruli checks GitHub Releases each time it starts and can update itself. It verifies the SHA-256 checksum before installing; on Windows the installer opens for you to finish. You can also check under **Settings → About**.
> - On **Windows**, capturing LLDP/CDP frames in **Cable Discovery** requires [Wireshark](https://www.wireshark.org/download.html) with [Npcap](https://npcap.com/#download).

### Run from Source

Requires **Node.js 22** or later:

```sh
git clone https://github.com/9Kritsada/Seruli.git
cd Seruli
npm ci
npm start
```

### First Run

On first launch, the setup screen lets you configure:

- **Language** — English (US) or Thai
- **Theme** — 65 dark and light themes
- **Data folder** — Use the default system location or pick a custom folder

> Language and theme can be changed anytime in **Settings**. The data folder can be opened or changed under **Settings → Data & sync**; disconnect active sessions first. Switching to a different workspace turns off a linked Site data file, without changing the file.

---

## Features

For full workflows, shortcuts, and vendor notes, read the complete **[User Guide](docs/guide.md)**.

### Serial & SSH

- **Serial console** with saved serial profiles (default `9600 8N1`) and USB adapter serial-number matching.
- **SSH client** supporting password, private-key or keyboard-interactive (including one-time code) authentication with OS-encrypted credential profiles.
- **Terminal productivity** — Multi-tab sessions, resizable split view, literal scrollback search (`Cmd/Ctrl + F`), auto-reconnect with bounded backoff, and live highlighting of IPs, MACs, interfaces, and up/down states.

### In-App SSH Host Key Verification

- On first connection — or whenever a host key changes — Seruli displays the **SHA-256 fingerprint** before sending any credentials. Verify it with your administrator or over the console before approving, and choose **Cancel** if unsure.
- Legacy SSH algorithms for older network gear require explicit per-device approval before retrying.
- Manage saved keys and reset legacy approvals anytime under **Settings → Connections → Known hosts**.

### Logs, Config Backups & Snippets

- **Automatic session logs** recorded natively in the background and rendered in the same terminal highlight colors, with clean plain-text export.
- **Config backup & diff** — Capture running configs (Cisco IOS/IOS XE, NX-OS, Aruba AOS-CX, Junos, Huawei VRP, H3C / HPE Comware, MikroTik RouterOS, Ruijie RGOS, FortiGate, or Custom) and compare **Before / After** snapshots line by line.
- **Command snippets** — Built-in vendor templates plus your own reusable command sets, always previewed before sending.

### Site Topology

- Open a site and choose **Collect neighbors** to pull LLDP/CDP tables from an active session, paste raw CLI output, or add links and endpoints manually.
- Top-down automatic layout ordered by switch port, touchpad pinch-to-zoom, interactive **Switch Port Map** modeling, visibility filters, and **PNG / SVG** export.
- Legend covers **Link Aggregation**, **Fiber 10G**, **Fiber CCTV**, and **UTP** links.

> [!NOTE]
> Cable media types (fiber vs. UTP) are **inferred** from port names, recorded speeds, and device names because LLDP/CDP do not advertise physical cabling. Always verify against actual patch cables.

### Cable Discovery

- Plug into a LAN drop, pick your network adapter, and click **Start test** to see **Switch**, **Port**, and **VLAN** from passive LLDP/CDP alongside **Link**, **IP**, **Gateway**, **DNS**, and **Internet** checks.
- Optional **Test speed** measures ping, jitter, download, and upload against Cloudflare's public endpoint (uses up to ~350 MB per run).
- **Saved results** — Create a project on the **Results** tab and choose it under **Save to**. Finished tests are saved automatically with an optional LAN port name such as `LAN-F1-01`; the number counts up, duplicate names are pointed out, and results export to CSV. Projects are not tied to Sites.

### Release Notes

- Click the version number at the bottom-left of the sidebar to browse release notes anytime. After an update, they open automatically once.

---

## Data and Security

Seruli is designed to keep all operational data locally on your machine:

| Stored in the data folder | Always local to this computer |
| --- | --- |
| `workspace.json` — sites, known hosts, appearance, snippets, serial profiles | `credentials.json` — OS-encrypted passwords & passphrases (`safeStorage`) |
| `topology.json` — network diagrams, port models, layout | `preferences.json` — language and first-run setup state |
| `cable-tests.json` — saved cable test results | The last downloaded update (`updates/`) |
| `artifacts/` — session logs and config snapshots | Data folder location and linked Site data file path |

**Default data folder:**
- **macOS:** `~/Library/Application Support/Seruli/`
- **Windows:** `%APPDATA%\Seruli\`

> [!IMPORTANT]
> - Files inside the data folder are **not encrypted**. They contain IPs, usernames, and device output (logs/configs may include echoed secrets) — review them before sharing.
> - **Export Sites** never includes passwords, known hosts, logs, or topology data.
> - To sync your site inventory across computers via Google Drive, OneDrive, or iCloud, configure **Settings → Data & sync → Site data file**. Simultaneous offline edits on two machines are not automatically merged.

---

## Limitations

- No Telnet, SFTP, built-in cloud sync, or scheduled automated backups.
- Huawei, H3C, MikroTik, Ruijie and FortiGate support has not been tested on real hardware; Ruijie topology is experimental.
- Not tested against every switch vendor or firmware version, and not yet verified on physical Windows hardware.
- Topology diagrams and LLDP/CDP results reflect what devices advertised at capture time rather than live link status.
- A computer's Ethernet port cannot test PoE delivery, cable length, or physical wire-map termination.

---

## Development

Built with **Electron**, **Vite**, **xterm.js**, **SerialPort**, and **ssh2**.

### Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Browser preview on Vite (no Serial/SSH; stores data in `localStorage`) |
| `npm run build` | Build production renderer bundle |
| `npm test` | Run Node unit test suite |
| `npm run test:ui` | Run Playwright UI tests (first time: `npx playwright install chromium`) |
| `npm run test:desktop` | Real Electron smoke test with simulated SSH server |
| `npm run test:connections` | Connection & credential workflow smoke tests |
| `npm run test:workflows` | Logging, backup, and snippet smoke tests |
| `npm run test:topology` | Site topology smoke tests |
| `npm run test:cable` | Cable discovery native inventory & PCAP smoke tests |
| `npm run test:storage` | Shared Site file & storage smoke tests |
| `npm run test:setup` | First-run setup smoke tests |

### Building Installers

```sh
npm run dist:mac        # macOS (for Intel x64: npm run dist:mac -- --x64)
npm run dist:win        # Windows (on Windows)
npm run dist:win:cross  # Windows x64 cross-build from macOS
```

Packaged outputs are written to `release/`. Pushing a `v*` tag triggers GitHub Actions to build installers as workflow artifacts (it does not publish a GitHub Release automatically).

### Releases & Localization

- To cut a new release, bump `version` in [`package.json`](package.json) and add a matching entry at the top of [`shared/release-notes.mjs`](shared/release-notes.mjs) (validated by unit tests for both English and Thai).
- English UI strings serve as translation keys passed to `tr()`; Thai translations live in [`shared/locales/th.json`](shared/locales/th.json).
- Never commit `.env` files, signing certificates, or real production site data.

---

## Credits

Seruli is designed and developed by **9krits** — [9krits.com](https://9krits.com).

## License

Seruli is open-source software licensed under the [MIT License](LICENSE). Third-party dependencies retain their respective licenses.

<details>
<summary>View full MIT License text</summary>

```text
MIT License

Copyright (c) 2026 9krits

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

</details>

---

<div align="center">
  <sub>
    <strong>Topics:</strong>
    <a href="https://github.com/topics/ssh-client">ssh-client</a> ·
    <a href="https://github.com/topics/serial-console">serial-console</a> ·
    <a href="https://github.com/topics/terminal">terminal</a> ·
    <a href="https://github.com/topics/network-engineering">network-engineering</a> ·
    <a href="https://github.com/topics/network-tools">network-tools</a> ·
    <a href="https://github.com/topics/network-topology">network-topology</a> ·
    <a href="https://github.com/topics/lldp">lldp</a> ·
    <a href="https://github.com/topics/cdp">cdp</a> ·
    <a href="https://github.com/topics/cisco">cisco</a> ·
    <a href="https://github.com/topics/electron">electron</a> ·
    <a href="https://github.com/topics/desktop-app">desktop-app</a> ·
    <a href="https://github.com/topics/macos">macos</a> ·
    <a href="https://github.com/topics/windows">windows</a> ·
    <a href="https://github.com/topics/thai">thai</a>
  </sub>
</div>
