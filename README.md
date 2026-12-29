# Seruli

A desktop app for network engineers on macOS and Windows. It keeps devices organised by site, connects over Serial and SSH, stores logs and configs, draws network diagrams and tests LAN drops in one place. The interface is available in English and Thai, and your data stays on your computer.

## Install

Download installers from [Releases](https://github.com/9Kritsada/Seruli/releases). The latest release there may be older than the code in this repository.

The macOS build is ad-hoc signed and not notarized, and the Windows installer is unsigned, so your operating system may warn before opening them. On macOS, open **System Settings → Privacy & Security** and choose **Open Anyway**.

### Updates

Seruli checks GitHub Releases each time it starts and offers a newer version in a dialog. **Update and restart** downloads it, verifies its SHA-256 checksum and installs it. On Windows the installer opens for you to finish. You can also check under **Settings → About**.

Or run from source (Node.js 22 or later):

```sh
npm ci
npm start
```

## First run

The setup screen asks for:

- **Language**: English (US) or Thai
- **Theme**: 65 dark and light themes
- **Data folder**: the system default, or a folder you choose

Language and theme can be changed later in **Settings**. The data folder can only be chosen on the setup screen.

## Features

### Serial and SSH

- Serial console with saved serial profiles (default 9600 8N1)
- SSH with password or private key, and credential profiles encrypted by the operating system
- Tabs, split view, terminal search and reconnect after a drop
- Highlighting of IPs, MACs, interfaces and up/down states

### SSH host key checks inside the app

On the first connection, or when a key changes, the app shows the fingerprint before any password is sent. Compare it with your administrator or the console before approving, and choose **Cancel** if unsure. Older devices are asked about before legacy SSH is used, unless you chose to remember it.

Manage saved keys under **Settings → Connections → Known hosts**: search, copy, remove and reset legacy settings.

### Logs, configs and snippets

- Automatic session logs, shown in the same colours as the terminal
- **Backup config**, then compare Before and After
- Command snippets by vendor, plus your own

### Site topology

Choose a site, then **Collect neighbors** to read LLDP/CDP from an open session, or add links by hand. The diagram is laid out top-down in port order, zooms with a touchpad and exports to PNG or SVG.

The legend shows link aggregation, fiber, CCTV fiber and UTP. The cable type is **inferred** from port names, entered speed and device names, so check it against the real cabling.

### Cable discovery

Plug in the cable, choose the network adapter and press **Start test**. You get the switch name, port and VLAN from LLDP/CDP, checks for link, IP, gateway, DNS and Internet, and **Test speed**.

#### Saving results

Create a project on the **Results** tab, then choose it under **Save to** on the **Test** tab. Projects are your own folders and are not tied to Sites. Finished tests are saved automatically, with an optional LAN port name such as `LAN-F1-01`. The number counts up for the next test and duplicate names are pointed out. Results can be copied, deleted or exported as CSV.

A speed test can use up to about 350 MB per run, against Cloudflare's public endpoint.

Windows needs [Wireshark](https://www.wireshark.org/download.html) and [Npcap](https://npcap.com/#download) to capture LLDP/CDP.

### Release notes

Click the version number at the bottom left. After an update they open once by themselves.

Full details are in the [user guide](docs/guide.md).

## Data and security

| In the data folder | Always on this computer |
| --- | --- |
| `workspace.json`: sites, known hosts, appearance, snippets, serial profiles | `credentials.json`: encrypted passwords and passphrases |
| `topology.json`: network diagrams | `preferences.json`: language and setup state |
| `cable-tests.json`: saved cable test results | `updates/`: the last downloaded update |
| `artifacts/`: session logs and config snapshots | the data folder location and the linked Site file |

The default data folder is `~/Library/Application Support/Seruli/` (macOS) or `%APPDATA%/Seruli/` (Windows).

- Files in the data folder are **not encrypted**. They hold IPs and usernames, and logs or configs may contain secrets echoed by a device. Check before sharing.
- Export Sites does not include passwords, known hosts, logs or topology.
- To share the Site file between computers through a cloud drive, use **Settings → Data & sync → Site data file**. Simultaneous edits on two computers are not merged.

## Limitations

- No Telnet, SFTP, cloud sync or scheduled backups
- Not tested on every switch vendor or firmware, and not tested on a real Windows machine
- The diagram and LLDP/CDP results are what devices advertised when collected, not live status
- A computer's LAN port cannot measure PoE, cable length or termination

## Development

Electron, Vite, xterm.js, SerialPort and ssh2.

```sh
npm run dev               # browser preview (no SSH/Serial, data in localStorage)
npm run build
npm test                  # unit tests
npm run test:ui           # first time: npx playwright install chromium
npm run test:desktop      # real Electron + simulated SSH server
npm run test:connections
npm run test:workflows
npm run test:topology
npm run test:cable
npm run test:storage
npm run test:setup
```

To release a new version, change `version` in `package.json` and add an entry at the top of `shared/release-notes.mjs`. A test checks that they match and that both languages are filled in.

The English text in the code is the translation key passed to `tr()`; Thai translations are in `shared/locales/th.json`.

### Building installers

```sh
npm run dist:mac                # on macOS (Intel: add -- --x64)
npm run dist:win                # on Windows
npm run dist:win:cross          # Windows x64 from macOS
```

Output goes to `release/`. Pushing a `v*` tag makes GitHub Actions build the installers and keep them as workflow artifacts; it does not create a Release.

Do not commit environment files, certificates or real site data.

## Topics

[ssh-client](https://github.com/topics/ssh-client) · [serial-console](https://github.com/topics/serial-console) · [terminal](https://github.com/topics/terminal) · [network-engineering](https://github.com/topics/network-engineering) · [network-tools](https://github.com/topics/network-tools) · [network-topology](https://github.com/topics/network-topology) · [lldp](https://github.com/topics/lldp) · [cdp](https://github.com/topics/cdp) · [cisco](https://github.com/topics/cisco) · [electron](https://github.com/topics/electron) · [desktop-app](https://github.com/topics/desktop-app) · [macos](https://github.com/topics/macos) · [windows](https://github.com/topics/windows) · [thai](https://github.com/topics/thai)

## Credits

Seruli is designed and developed by **9krits** — [9krits.com](https://9krits.com).

## License

Seruli is released under the [MIT License](LICENSE). Third-party components keep their own licenses.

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
