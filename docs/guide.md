# Seruli user guide

[← Back to README](../README.md)

## Connections and main screens

- **Sites**: create a job or site with a location and notes, then add devices with IP/hostname, SSH port, username, type and notes.
- **Serial console**: lists COM ports on Windows or `/dev/cu.*` on macOS, with refresh, baud rate, data bits, stop bits, parity and flow control. The default is 9600 8N1.
- **SSH**: sign in with a password or a private key (with passphrase). On the first connection, verify the SHA-256 fingerprint with the administrator or over the serial console, then choose **Trust and connect**. Keys are remembered per site, IP/hostname, port and key type. Open **Known hosts** in the sidebar to search, copy or remove saved fingerprints (after removal, the next connection asks you to verify again). All of these questions appear inside the app; Cancel, Esc or closing the tab refuses.
- **When an SSH host key changes**, Seruli shows the saved and presented values before sending any login data. If you have confirmed that the new value is correct, choose **Replace and connect**. For a different key type, **Add and connect** keeps both. Choose **Cancel** if you cannot confirm it.
- **Older devices**: when the usual settings cannot be negotiated, the app asks before **Retry with legacy SSH**, only for the category that needs it. Older algorithms can offer weaker protection; use them only with devices you have checked. The approval applies to that tab, including Reconnect. To use it in new tabs, tick **Remember this setting for this device after login**; only the algorithms that succeeded with that key are remembered. Undo this at **Known hosts → Reset legacy settings**.
- **Terminal**: multiple tabs, ANSI terminal, resize, disconnect and saving output to a file.
- **Appearance**: open **Settings → Appearance**, or the settings icon on the terminal bar. Changes apply and save as you make them. Font size 10–24 px (default 12 px), line spacing 1.1–1.6 and 65 dark and light themes, with a live preview before **Save appearance**. Saved values apply to every tab and persist after restart.
- **Network highlights**: colours IPv4/IPv6, MAC addresses, interfaces and up/down/error states; switch it on or off in Appearance. Saved logs and config snapshots are shown in the same colours. It is a display layer only and adds no ANSI codes to device data or log files; Copy and Export stay plain text.
- **Workspace**: search sites and IPs with Cmd/Ctrl K, import and export JSON; data stays on your computer.

Appearance settings are stored under `settings` in `workspace.json`, separately from Sites, so importing or exporting Sites does not change the theme or font size. Older workspaces without settings use Seruli Dark, 12 px and 1.2 line spacing. Highlighting works in the normal console buffer; full-screen programs that use the alternate screen keep their own colours.

## Ordering devices and grouping by building

- Drag the dots in front of a device name. Drop on the upper half of a row to insert before it, or the lower half to insert after it.
- Choose **New group** in a site, name the building, floor or area, then drag devices onto the group heading, its empty space or one of its rows.
- A group can also be picked in **Building / group** in Add/Edit device, or press + on the group heading to add a device to it.
- Collapse or expand a group from its name; drag the dots on the heading to reorder buildings.
- With a drag handle focused, the up and down arrows reorder from the keyboard.
- Deleting a group moves its devices to **Ungrouped**; devices and connection settings are not deleted.
- Dragging is disabled while searching, so clear the search before reordering.
- Order and groups are saved in the workspace and in Export/Import JSON. Collapsed state lasts only while the app is open.
- Older site data keeps its device order and stays under Ungrouped until you choose a building.

## Auto log, config snapshots and snippets

**Auto Session Log** is on by default in the connection form; untick **Auto log this session** to turn it off. It records real Serial/SSH output in the backend, without the scrollback or on-screen Save log limits. It does not record authentication passwords or keystrokes from the app, but anything the device echoes back, including configs containing secrets, appears in the log.

Files are kept under `<data folder>/artifacts/logs/site-…/device-…/YYYY-MM-DD/` with start and end times and status. Open them or **Export raw log** at **Logs & backups → Session logs**. Preview is limited to the first 2 MiB; the file itself is recorded until the session ends and flushed when the app closes. If the app stops unexpectedly, that log is marked interrupted. Logs are never deleted automatically, so manage disk space yourself.

**Config backup**: on a connected terminal waiting at a prompt, choose **Backup config**, pick Cisco IOS/IOS XE, NX-OS, Aruba AOS-CX, Junos, Huawei VRP, H3C / HPE Comware, MikroTik RouterOS, Ruijie RGOS, FortiGate or Custom (FortiOS pages output by default: set `output standard` under `config system console` first, which changes a device setting), and review the commands before **Run capture**. Commands are sent one at a time, each waiting for the prompt, and the output of the last command becomes the snapshot. Review or edit it, name it Before or After, then **Save snapshot**. Disabling paging affects that session and is not restored automatically. Use the privilege level and operational/EXEC mode your device requires.

Capture stops without saving a partial snapshot on a pager, a rejected command, output over 4 MiB, a disconnect or more than 30 seconds waiting for one command. **Cancel task** stops collecting but does not send Ctrl+C to the device, so you may need to finish the command or pager yourself. Alternatively use **New snapshot** and paste the config.

**Compare**: open **Logs & backups → Config snapshots**, choose Before and After, then **Compare**. Red lines were removed and green lines added. Whitespace and indentation count, and the originals are not changed. Very large changed blocks are shown as a replaced block. Preview is limited to 5,000 rows; export the snapshot for the full content.

**Snippets**: **Command snippets** has vendor examples, and you can create, edit and delete your own. In a terminal choose **Snippets**, pick the session, review the commands and **Send commands**. Opening a preview sends nothing. Typing into the terminal is paused during a task. Use the terminal directly for interactive commands such as enable/password or a reload confirmation.

Snippets are stored in `workspace.json`, and logs and snapshots in `artifacts`. All stay on your computer, unencrypted, and are not part of Export Sites JSON. Back up the whole data folder to move history and snippets to another computer.

Check these workflows against a temporary SSH server with `npm run test:workflows`.

Vendor references for the command profiles: [Cisco terminal length](https://www.cisco.com/c/en/us/td/docs/ios/fundamentals/command/reference/cf_book/cf_s5.html), [Aruba AOS-CX CLI](https://www.arubanetworks.com/techdocs/AOS-CX/10.07/PDF/5200-7834.pdf), [Junos screen-length](https://www.juniper.net/documentation/us/en/software/junos/cli-reference/topics/ref/command/set-cli-screen-length-junos-cli.html) and [Junos configuration display](https://www.juniper.net/documentation/us/en/software/junos/cli/topics/topic-map/junos-configuartion-viewing.html). The profiles have not been tested on every vendor's hardware or firmware.

## Credential profiles, reconnect and terminal tools

- **Settings → Connections → New credential** saves a username with a password, or a private key path with passphrase, to share between devices from Add/Edit device or the SSH form. Saved secrets are never sent back to the window. An empty secret field when editing keeps the existing value.
- Secrets use [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage/) (Keychain on macOS, DPAPI on Windows). If system encryption is unavailable, saving is refused; there is no plaintext fallback. Profiles are tied to the OS account and computer, so create them again on a new machine. An unsigned Mac app may ask for Keychain access again after an update. This encryption does not protect against every program running as the same OS user.
- Site export contains only the credential ID, never the profile's username, password or vault. Profile name, username and key path are unencrypted metadata, so do not put secrets in a profile name. The private key file must stay at the chosen path.
- **Serial profiles** save port, baud, data bits, stop bits, parity and flow control. If the adapter has a serial number, it is used to find the port again. No other adapter is substituted when it is missing or ambiguous; choose the port yourself. Profiles live in the workspace, outside Site export.
- **Reconnect** on a dropped terminal keeps the history and uses the latest credential profile, or the manual values held in RAM. Old commands and snippets are not resent, and each attempt gets its own auto log. **Reconnect if connection drops** retries after 2, 4 and 8 seconds, up to 3 times; the count resets after 30 stable seconds. It stops on authentication or host key failure, or when you choose **Stop retry**.
- **Send break** (Serial) asks for confirmation, then sends a 250 ms break. It still needs testing with real adapters and switches.
- **Find** (Cmd/Ctrl F) searches the 10,000-line scrollback literally, with Match case, Previous/Next, Enter/Shift+Enter and Escape. Network highlights pause in that pane while searching.
- **Split view** shows two open sessions with separate input. Drag the divider, or focus it and use the arrows or Home. **Single terminal view** returns without disconnecting. Layout and search terms are not saved between launches.

## Cable discovery: find the switch and port without SSH

Open **Cable discovery**, choose a network adapter and press **Start test**. The app checks Link, Switch port, IP, Gateway, DNS and Internet in order and summarises pass or fail. The switch port comes from LLDP/CDP on the Ethernet cable; nothing is sent to the switch.

- Gateway, DNS and Internet checks send real traffic through the chosen adapter (ping, a DNS query and HTTPS to `speed.cloudflare.com`), only after you press Start.
- **Test speed** is a separate button measuring ping, jitter, download and upload against Cloudflare's public endpoint. It can use up to about 350 MB per run, and byte counters confirm that the traffic used the chosen adapter.
- Cloudflare limits volume per IP, so after several runs in a row downloads may be paused for about an hour. Before wide distribution, check their terms or use your own server (`SERVER` in `electron/network-test.cjs`).
- A computer's LAN port cannot measure PoE, cable length or termination.
- To keep results, create a project on the **Results** tab and choose it under **Save to**. Finished tests are saved in `cable-tests.json` in the data folder; a test you stop is saved only if you press **Save result**.
- The adapter list shows hardware names on macOS, and friendly name, speed and link state on Windows when the OS provides them. A wired adapter is preselected only when exactly one is connected, and your own choice is remembered. Capture never starts automatically.
- **Quick**: stops 5 seconds after the first announcement, leaving a chance to see the other protocol.
- **Full**: listens for the whole 30/60/90/120 seconds, for switches that send LLDP and CDP at different times. Results appear and are de-duplicated while listening, capped at 128 frames and 2 MiB.
- Preparing the adapter, waiting for macOS permission, listening and summarising are shown separately. Timing starts once the capture has actually opened. **Stop** keeps what was received.
- If you change pages or reload, you return to the running search; a second capture is not started.
- The main result shows **Switch / Port / VLAN**, then management IP and port description, with chassis/source MAC, platform, timestamp and TTL on demand. Missing fields show **Not advertised**, and results older than their TTL ask for a new scan.
- **Copy report** copies the advertised data, marked as a live capture or an imported file, with no passwords or credential profiles.
- **Advanced → Open LLDP/CDP PCAP** reads a classic Ethernet PCAP up to 2 MiB, even without capture permission or driver. Export PCAPNG as pcap from Wireshark first. Ethernet and 802.1Q/QinQ are supported; raw IP and loopback captures are not.

**macOS** uses the built-in tcpdump. Without BPF permission the system is asked for that run only; the app never receives or stores your password and does not permanently change `/dev/bpf*`. The helper streams only over `127.0.0.1` with a random per-search token, writes no packet files as root, has a time-limit watchdog and reads only a cancellation marker in a private temporary directory.

**Windows** needs [Wireshark](https://www.wireshark.org/download.html) with [Npcap](https://npcap.com/#download); no driver is bundled. If Npcap is restricted to administrators, give your account capture access. When OS adapter details cannot be read, adapters can still be chosen from the capture inventory.

The switch must send LLDP or CDP on that port, and the driver or dock must pass those frames. If nothing is found, check the adapter, try Full for 120 seconds and try plugging in directly. No announcements and unreadable frames are reported differently, and neither is taken to mean the cable is faulty. If you press Stop while the permission window is open, cancel that window too.

The results are what the neighbour claims about itself; they are not authenticated like an SSH host key, and may come from an IP phone or AP in between. VLAN is the advertised LLDP PVID or CDP native VLAN, not a list of all VLANs, and is not inferred from IP or 802.1Q tags. Results stay in RAM, are not part of Site export, and raw traffic is not saved. A helper that is force-closed may leave a temporary directory holding only the cancellation marker.

Testing individual wires, cable length or PoE still needs dedicated hardware.

`npm run test:cable` checks native inventory/status and fixture import through Electron without listening on a real LAN. Real switches and Windows/Npcap still need testing.

References: [dumpcap options](https://www.wireshark.org/docs/man-pages/dumpcap.html), [CDP fields](https://www.cisco.com/c/en/us/td/docs/routers/ios-xe/system-management/system-management/m_nm-cdp-discover-xe.html), [LLDP dissector](https://github.com/wireshark/wireshark/blob/master/epan/dissectors/packet-lldp.c)

## Site topology

Open **Site topology** in the sidebar and **choose a site first** (searchable), or choose **Topology** from a site page or terminal bar to open that site. The diagram reads top-down. The top device is Internet, router or firewall first, then the most core-like switch by model, name and uplink ports; change it at **View options → Top device**. Devices under a switch are ordered left to right by the port on the switch above, and APs and cameras stack in columns. LLDP and CDP records of one device are merged when MAC, IPv4 or port pair match. Pinch on a touchpad or Ctrl/Cmd + scroll to zoom.

The diagram has no title or footer; a legend names the kinds of line present:

| Line | Meaning |
| --- | --- |
| Double line with a ring | **Link Aggregation**: a port channel, or more than one link between the same two devices |
| Orange | **Fiber 10G (Access / PoE)** |
| Purple | **Fiber CCTV**: a fiber link to a device with CCTV in its name |
| Black | **UTP Uplink**: everything else |
| Dashed | **Added manually**, shown only when mixed with collected links |

LLDP and CDP do not report the cable type, so **fiber and UTP are inferred**: links to APs, cameras, endpoints and the Internet, and links entered as 100M or 1G, are UTP. Otherwise a speed of 10G or more, a Te/Twe/Fo/Hu port or a port channel means fiber. Likewise, two links between the same devices are shown as aggregation without reading the port-channel configuration. Check these against the real cabling.

1. Open SSH from a device saved in a site. A successful connection records the host ID, address and time in `topology.json`. Nothing is sent after login, and no password or key is stored there.
2. Choose **Collect neighbors**, pick the session, source device and CLI profile, and review the commands. The device must be at an EXEC prompt, outside configuration mode. For Serial or Quick SSH, pick the source device that is really connected.
3. Supported: Cisco IOS/IOS XE and NX-OS (LLDP/CDP detail), Cisco CBS/SG (LLDP summary) and Aruba AOS-CX (LLDP summary). Also Huawei VRP, H3C / HPE Comware and MikroTik RouterOS, plus Ruijie RGOS as experimental; none of these four has been tested on real hardware. Paging is disabled for the session only. The app never enables LLDP/CDP or changes network configuration. For other formats use **Paste neighbor output** or **Add link**.
4. Check **Review topology collection** before **Save to topology**. Successful data replaces only that protocol for that source device. Failed or incomplete commands keep the old data. A genuine result of 0 neighbours warns first, because it clears that protocol's entries. **Cancel task** does not send Ctrl+C.
5. Neighbours are matched by management address or a full name matching a saved device or hostname. Unclear matches appear as **Neighbor only**; click one to **Bind to device**. No domain trimming, name guessing or IP ranges, and no links are created between sites.
6. Reports from both ends, and LLDP/CDP for the same port pair, become one line; links on different ports stay separate. Click a line for protocol, time and source output. The graph combines snapshots from different times; it is not live link status.
7. **View options** selects the top device, shows or hides port names and offers **Arrange automatically**. Drag a device to move it or the background to pan; arrows move a focused device (Shift for larger steps). Positions persist. Add an Internet/WAN node with **Add → Add endpoint**.
8. **Add link** records what you know from the site: two devices and their ports. Speeds entered by hand are marked `*`. If a manual link matches a collected port pair, the evidence is combined. Delete manual data from the line's details.
9. **Export** saves PNG or SVG. PNG renders the whole graph on white, not just the visible area, at up to 2× and within 8192 px / 30 million pixels; prefer SVG for large sites. The image carries no site name, so name the file accordingly.

Topology, the latest raw neighbour outputs, visit metadata, manual links and layout are kept unencrypted in `topology.json` (up to 32 MiB), separate from Sites and credentials and not part of Export Sites JSON. Back up that file or the whole data folder. Devices whose address changed, or that were removed from a site, are not re-linked from old evidence. A deleted site no longer shows its topology, but the history stays in the file.

The browser preview supports pasted output, manual links, layout and image downloads, stored separately in localStorage. Collecting from real sessions needs the desktop app. Exported images contain network information, so check names and IPs before sharing.

`npm run test:topology` checks the workflow against Electron and a simulated SSH server. Real switches and firmware, and the Windows installer, still need testing.

Vendor references: [Cisco LLDP](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/cether/command/ce-cr-book/ce-s1.html), [Cisco CDP](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/cdp/command/cdp-cr-book/cdp-cr-a1.html), [CBS LLDP](https://www.cisco.com/c/en/us/td/docs/switches/lan/csbms/CBS_250_350/CLI/cbs-350-cli-/lldp-commands.html), [CBS paging](https://www.cisco.com/c/en/us/td/docs/switches/lan/csbms/CBS_250_350/CLI/cbs-350-cli-/user-interface-commands.html), [Aruba LLDP](https://arubanetworking.hpe.com/techdocs/AOS-CX/10.13/HTML/fundamentals_6200/Content/Chp_Dev_disc/LLDP_cmds/sho-lld-nei-inf-10.htm)

## Switch port map, cameras and visibility

- Click a Switch in Site topology to open its recorded port map. Click a port to see the peer device and remote port, with LLDP/CDP/manual evidence. The port map includes connections to hidden devices too.
- Set **Modeled ports** and **Modeled port prefix** for a physical front-panel sketch, e.g. `24` and `Gi1/0/`. `0` shows only recorded ports. The count/prefix are user-entered, not detected from the hardware. Unknown ports are **No data**, never assumed free, Up, or Down. Extra observed uplink ports remain visible.
- **Add endpoint** records a camera/CCTV, endpoint, AP or other device without creating an SSH connection. Then **Add link** selects its Switch, local port and endpoint port. These links are explicitly Manual. Edit/delete the endpoint through its graph node; deleting removes its manual links too.
- An LLDP/CDP neighbor can be classified using **Device category** in its node dialog. Devices that do not advertise neighbors are not discovered automatically; a complete camera/endpoint inventory still needs manual or verified external information. No MAC-table/ARP endpoint scan is performed by this feature.
- Open **View options** and tick/untick categories or individual devices. This changes the diagram and PNG/SVG export; original captures/endpoints/links remain saved. **Show everything** restores the full view. Filters, classifications and port models persist per Site in `topology.json` and remain separate from Export Sites JSON.

## Copy and readable Log / Config export

Select terminal output and click **Copy**, or use **⌘C** on Mac / **Ctrl+Shift+C** on Windows. **Ctrl+C** copies when text is selected; with no selection it still sends the interrupt to the device. **Select all** selects the terminal scrollback. Archive previews also have **Copy text** (or **Copy preview** for a truncated preview).

**Save log** and **Export text** create readable UTF-8 text, removing terminal color/control sequences and resolving common carriage-return/backspace line edits. Config indentation and plain-text tabs are retained. With auto logging enabled, Save log exports the full native archive (including earlier reconnect logs), rather than the last 2 million characters in memory. Preview limits do not truncate exported files. Without auto logging, only the in-memory session tail is available.

Original files remain in the archive. In **Logs & backups → View**, use **Export raw log** / **Export original** for the unchanged original. Complex full-screen terminal applications may need the raw recording; readable output is intended for line-oriented network CLI transcripts.

## Shared Site file

Open **Settings → Data & sync → Site data file**. On the first computer, choose **Create Site file** and save `seruli-sites.json` in your Google Drive / OneDrive / iCloud synced folder. On the second computer, choose **Open Site file** and select its synced copy. An existing Export file works directly. Linking takes effect immediately, without restarting.

This file uses exactly the Export/Import shape: `{ "version": 1, "sites": [...] }`. It contains Site names, building groups, device names/IPs, ports, usernames, notes and credential references. Settings, known hosts, logs, configuration backups, topology, encrypted passwords and private keys are not part of this file. Set up credentials separately on each computer.

Site edits save directly to the linked JSON file. Seruli checks for incoming changes every two seconds and when the window regains focus, then refreshes the displayed Site list. If an editor is open, incoming changes wait until it closes and stale saves are rejected. Missing, partial or invalid files retain the last cached Site list and pause writes until the file is available and valid. Use **Refresh** to check immediately, or **Use local data** to unlink while retaining the latest cached Sites; the Cloud file is preserved.

Google Drive handles transport; Seruli cannot control its delay or merge simultaneous edits made offline on two computers. Let Cloud sync complete before switching computers and avoid concurrent editing. The app checks the current file revision before saving, which protects against already-delivered incoming updates.

For users of 0.12.0’s whole-workspace folder option, startup restores the previously selected data to this computer, keeps the Cloud originals and backs up existing local data in `before-sites-file-*`. Link a separate Site export JSON using the new screen. If the previous workspace is unavailable, reconnect it first; Seruli preserves the files instead of starting an empty workspace.

## Data and security

- A fingerprint is saved only after a successful login. Entries from earlier versions with no site or key type show as **Earlier workspace** and attach to the first site that connects successfully. Quick SSH keys are kept separately under **Quick connections**. Known hosts and legacy SSH approvals are in `workspace.json` and are not part of Site export.
- Credential profiles store encrypted secrets in `credentials.json`, separate from work data, using the OS through Electron safeStorage. Passwords typed by hand stay in RAM until the tab or app closes, and are not saved in Sites or exports. Private key contents are never copied.
- Workspace and export files contain IPs, usernames and notes; keep them somewhere appropriate.
- **Import replaces the Site list** after confirmation and keeps known hosts. Export a backup first.
- Session logs are whatever the device sends back and may include configs or echoed secrets. Check before sharing.
- Limits: 16 sessions at once, 10,000 lines of scrollback, and about 2 million characters in the in-memory log.
- USB serial needs the adapter's driver and port permission. Close other programs using the same port.
