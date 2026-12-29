# Validation — 24 November 2026 — Seruli 0.11.1

## Automated checks

- Production Vite build.
- 50 unit/model tests: inventory/group migrations and ordering, settings/highlights, OS-encrypted credential storage, Serial profiles, logs/config snapshots/command runner/diffs, LLDP/CDP/PCAP decoding, capture adapter metadata, bounded helper and cancellation behavior.
- 39 browser tests: existing workspace CRUD, group drag/drop, themes, SSH/Serial terminal tools and reviewed workflows; 8 Cable discovery tests cover removal of the old finder, explicit start/stop, wired adapter recommendation/remembering, full scan parameters, live state/stale revisions/navigation, clipboard report provenance, escaped import data and small light-theme layout.
- Native Electron cable integration: real macOS capture inventory and friendly metadata, status IPC, unknown adapter rejection without capture, binary PCAP import through main/preload and advertised switch/port/VLAN UI without SSH.
- Prior native connection/workflow coverage remains available through test:desktop, test:connections and test:workflows. The removed ARP/MAC-table finder and its IPC, source and dedicated tests are no longer part of the app.

## Capture transport

- Quick mode keeps receiving for a five-second grace period after the first neighbor. Full mode continues through the selected window. Tests prove that the first packet does not prematurely terminate full scans and both protocol records remain visible before completion.
- macOS privileged capture uses a fixed tcpdump command, bounded watchdog and a one-time authenticated TCP stream bound only to 127.0.0.1. The helper does not open a user-controlled output file with privilege. Tests reject incorrect transport tokens.
- The actual shell pipeline, watchdog, local socket transport, incremental PCAP parsing and cancellation are exercised with a generated fake capture process as the current user, without privilege or LAN traffic. The generated permission-request AppleScript compiles with the OS dictionary without executing it.
- Protocol fixtures are decoded offline; malformed/truncated TLVs, TTL zero, non-Ethernet PCAP and size bounds are covered. Optional fields are never inferred from unrelated values.

## Build and scope

macOS ARM64 is packaged and checked with an isolated userData profile. Windows x64 NSIS is cross-built; its source resources and Windows SerialPort native prebuild are inspected. Installers are unsigned and macOS is not notarized.

Live LLDP/CDP against a physical switch, the actual administrator-dialog-to-BPF capture flow, Windows dumpcap/Npcap runtime and Mac Intel runtime have not been tested on target hardware. A successful simulator/fixture test does not establish hardware compatibility. No wiremap, cable length, PoE measurement or protocol authenticity guarantee is claimed.

Output logs/config snapshots remain local and unencrypted and can contain device secrets. Capture results remain in memory; raw discovery traffic is not automatically written to disk. Imported PCAP is explicitly labeled as historical data, and live advertisements past their TTL are marked for rescan.

## Site topology (0.10)

- Nine new model/storage tests cover IOS/NX-OS detail and CBS/Aruba summary formats, zero versus unrecognized/partial output, reciprocal protocol deduplication while retaining parallel links, exact/ambiguous neighbor matching, explicit binding, protocol-specific refresh, stale preview protection, isolated Site data, atomic reopen persistence, branch/cycle/disconnected layouts and unsafe saved-coordinate rejection.
- Four browser tests exercise reviewed paste/save, manual provenance and speed annotation, persistent node dragging, Site and terminal shortcuts, Site isolation, safe labels in a small light theme, and actual PNG/SVG downloads with file signatures/content verified.
- Native Electron + localhost SSH integration verifies successful saved-host login records visits without issuing commands; reviewed collection of LLDP/CDP from two switch sessions; unsupported CDP without loss of successful saved data; Site/session binding; manual annotations and layout; PNG/SVG files through native Save dialogs; absence of the SSH authentication secret in topology data; and full restart persistence.
- Exported PNG is visually inspected. The SVG uses local vector paths/text only; local SVG Blob rasterization is allowed by the narrow image CSP, without enabling remote image/script sources. PNG scales the complete diagram within a memory/pixel bound; SVG remains the preferred format for very large drawings.
- These checks use fixtures and a simulated SSH CLI, not physical switches. Automatic visit recording is metadata only. Neighbor commands require explicit collection/review, outside configuration mode. Speed annotations and manually added links are labeled as manual, and the graph does not claim real-time physical link status.

## Ports and endpoints (0.11)

- Three additional model/storage tests verify local/remote port pairs, modeled unknown ports, manual cameras, category and individual filtering without deleting evidence, filtered SVG, legacy migration, bounds, and persistence isolated by Site.
- Two additional browser workflows exercise camera creation/manual wiring, 24-port sketches and port selection, hidden peers retained in port maps, reload persistence, category/individual checkboxes and actual filtered SVG download at a small window size.
- Native Electron integration verifies camera/manual link/model/filter IPC, a hidden camera visible in the complete switch port map, native SVG filtering and persistence after a second app restart. Hardware link states, physical port counts and endpoint identity are not inferred.

## Clipboard and readable exports (0.11.1)

- New parser/archive tests cover split escape sequences and UTF-8, Thai, line erasure, backspace editing, carriage-return redraws, config tabs/indentation and line endings, complete exports beyond the 2 MiB preview, combined logs, and byte-exact raw originals. A line-oriented transcript parser handles common CLI controls; raw export retains the original evidence for full-screen applications.
- Browser checks cover Copy/Select all, Cmd+C/Ctrl+Shift+C/Ctrl+C with selection without remote input, Ctrl+C without selection retaining the interrupt, full native archive selection across reconnects, and readable text when auto logging is off. The appearance export assertion now expects readable default output.
- Native Mac + SSH simulator checks the actual OS clipboard with toolbar/Cmd+C, actual readable text/raw/config files, Thai and config indentation. Automatic archives retain original bytes. Windows packages are inspected but Windows clipboard/runtime is not tested here.

## Windows menu bar patch (0.11.2 — 24 November 2026)

- Windows-only native menu removal is applied before window creation and to the main window. Other platforms retain the existing menu.
- JavaScript syntax and production build are checked; Windows x64 installer sources/version/native SerialPort prebuild are inspected. Windows visual runtime has not been exercised on this Mac. No application data migration is involved.

## Integrated macOS header (0.11.3 — 24 November 2026)

- macOS-only hidden title bar and inset native traffic lights; platform-scoped renderer drag regions with interactive controls excluded. Windows retains its prior menu-bar fix.
- Native Mac window/content bounds and traffic-light placement, theme changes, About button and small-window clearance are inspected with an isolated profile; the Mac installer is packaged and checked.

## Integrated Windows header (0.11.4 — 25 November 2026)

- Production build and JavaScript syntax; shared palette/header configuration checked for all themes. Windows-style renderer Header is inspected for light/dark themes and reserved control space at minimum width.
- Windows x64 installer resources/version/native SerialPort prebuild inspected. Native Windows title-bar rendering, Snap layouts and pointer dragging require verification on a Windows machine. Mac native header is checked for regression with an isolated profile.

## First-run setup, redesign, in-app SSH approvals and release notes (0.13.0 — 29 December 2026)

- Run on macOS: 97 unit tests, 54 browser tests and the seven Electron smoke scripts (desktop, connections, workflows, topology, cable, storage, setup) pass.
- SSH approvals are answered by clicking the in-app buttons against local SSH servers: first trust, changed key, added key type, legacy algorithms with and without "remember", expiry during review, two queued questions, closing a session while asked, a question over an open form, and removing a saved key so that it is asked again. No SSH question uses a system dialog.
- The page only answers yes or no; the main process keeps the key under review. The approval surface is now the app window rather than an OS dialog.
- Release notes: not shown to a new user; shown once to a profile with an older or missing `lastSeenVersion`.
- Not exercised: physical switches, a Windows machine, packaged installers for this version.
- Network diagram: no title or footer; the line legend and link colours are covered by unit tests. Cable type (fiber or UTP) is inferred from port names, entered speed and device names, and has not been checked against physical cabling.

## More themes and coloured saved logs (0.13.1 — 29 December 2026)

- Themes: 65 presets; a unit test checks text and colour contrast for each, and a browser test selects and saves every one.
- Saved logs and config snapshots use the terminal's highlight colours. Markup in a log stays text, and copy and export are unchanged plain text.
- Run on macOS: 99 unit tests, 56 browser tests and the seven Electron smoke scripts.
- Welcome tour, Settings page and Site data file window (29 December 2026): 99 unit tests, 56 browser tests and the seven Electron smoke scripts pass on macOS; screens checked in English and Thai at 1000×700.
