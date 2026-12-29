# Seruli

แอปเดสก์ท็อปสำหรับ Network Engineer บน macOS และ Windows รวมอุปกรณ์แยกตามไซต์ เชื่อมต่อ Serial/SSH เก็บ log และ config วาดผังเครือข่าย และตรวจปลายสาย LAN ไว้ในที่เดียว ใช้ได้ทั้งภาษาไทยและอังกฤษ ข้อมูลเก็บในเครื่องของคุณ

![หน้ารายการไซต์](screenshots/sites.png)

## ติดตั้ง

ดาวน์โหลดตัวติดตั้งได้ที่หน้า [Releases](https://github.com/9Kritsada/Seruli/releases) (เวอร์ชันในหน้านั้นอาจเก่ากว่าโค้ดใน repository)

ตัวติดตั้งยังไม่ได้ลงลายเซ็นหรือ notarize ระบบปฏิบัติการจึงอาจเตือนก่อนเปิด

หรือรันจากโค้ด (Node.js 22 ขึ้นไป):

```sh
npm ci
npm start
```

## เปิดครั้งแรก

หน้า Setup ให้เลือก

- **ภาษา**: English (US) หรือ ไทย
- **ธีม**: 12 แบบ ทั้งมืดและสว่าง
- **โฟลเดอร์ข้อมูล**: ค่าเริ่มต้นของระบบ หรือโฟลเดอร์ที่เลือกเอง

ภาษาและธีมเปลี่ยนได้ภายหลังที่ **Appearance** ส่วนโฟลเดอร์ข้อมูลเลือกได้จากหน้า Setup เท่านั้น

## ความสามารถ

### Serial และ SSH

- Serial console พร้อมบันทึก Serial profile (ค่าเริ่มต้น 9600 8N1)
- SSH ด้วย password หรือ private key, Credential profiles ที่เข้ารหัสโดยระบบ
- หลายแท็บ, Split view, ค้นหาใน terminal, เชื่อมต่อใหม่เมื่อหลุด
- เน้นสี IP, MAC, interface และสถานะ up/down

![Terminal](screenshots/terminal.png)

### ยืนยัน SSH host key ในแอป

เชื่อมต่อครั้งแรก หรือเมื่อ key เปลี่ยน แอปจะแสดง fingerprint ให้ตรวจก่อนส่งรหัสผ่าน ให้เทียบกับผู้ดูแลหรือทาง console ก่อนกดยืนยัน ถ้าไม่แน่ใจให้กด **Cancel** อุปกรณ์รุ่นเก่าจะถูกถามก่อนใช้ legacy SSH เสมอ (เว้นแต่คุณเลือกให้จำไว้)

จัดการ key ที่บันทึกไว้ได้ที่ **Known hosts** ในแถบข้าง: ค้นหา คัดลอก ลบ และยกเลิก legacy settings

![คำเตือนเมื่อ host key เปลี่ยน](screenshots/ssh-host-key.png)

### Log, Config และคำสั่งสำเร็จรูป

- Auto Session Log
- **Backup config** แล้วเปรียบเทียบ Before/After
- Command snippets แยกตามยี่ห้อ และสร้างเองได้

### ผังเครือข่าย (Site topology)

เลือกไซต์ แล้วกด **Collect neighbors** เพื่ออ่าน LLDP/CDP จาก session ที่เปิดอยู่ หรือเพิ่มเส้นด้วยมือ ผังวาดจากบนลงล่าง เรียงตามเลขพอร์ต ซูมด้วย Touchpad ได้ และส่งออกเป็น PNG/SVG

![ผังเครือข่าย](screenshots/topology.png)

### ตรวจปลายสาย LAN (Cable discovery)

เสียบสาย เลือกการ์ดเครือข่าย กด **Start test** จะได้ชื่อ Switch, พอร์ต และ VLAN จาก LLDP/CDP พร้อมตรวจ Link, IP, Gateway, DNS, Internet และ **Test speed**

![ตรวจปลายสาย LAN](screenshots/cable-discovery.png)

การวัดความเร็วใช้ข้อมูลได้สูงสุดประมาณ 350 MB ต่อครั้ง ผ่าน endpoint สาธารณะของ Cloudflare

Windows ต้องติดตั้ง [Wireshark](https://www.wireshark.org/download.html) และ [Npcap](https://npcap.com/#download) เพื่อจับ LLDP/CDP

### บันทึกการอัปเดต

กดเลขเวอร์ชันที่มุมล่างซ้ายเพื่อดู Release notes หลังอัปเดตจะแสดงให้เองหนึ่งครั้ง

![Release notes](screenshots/release-notes.png)

รายละเอียดการใช้งานทุกส่วนอยู่ใน [คู่มือการใช้งาน](docs/guide.md)

## ข้อมูลและความปลอดภัย

| อยู่ในโฟลเดอร์ข้อมูล | อยู่ในเครื่องนี้เสมอ |
| --- | --- |
| `workspace.json`: Sites, known hosts, การแสดงผล, snippets, serial profiles | `credentials.json`: รหัสผ่าน/passphrase แบบเข้ารหัส |
| `topology.json`: ผังเครือข่าย | `preferences.json`: ภาษาและสถานะการตั้งค่า |
| `artifacts/`: session logs และ config snapshots | ตำแหน่งโฟลเดอร์ข้อมูลและไฟล์ Site ที่ลิงก์ไว้ |

ค่าเริ่มต้นของโฟลเดอร์ข้อมูลคือ `~/Library/Application Support/Seruli/` (macOS) หรือ `%APPDATA%/Seruli/` (Windows)

- ไฟล์ในโฟลเดอร์ข้อมูล **ไม่ได้เข้ารหัส** มี IP, username และอาจมีข้อมูลลับที่อุปกรณ์ส่งกลับมาใน log หรือ config ควรตรวจก่อนแชร์
- การ Export Sites ไม่รวมรหัสผ่าน, known hosts, log หรือผังเครือข่าย
- ใช้ไฟล์ Site ร่วมกันระหว่างเครื่องผ่าน Cloud drive ได้ที่ **Workspace data → Site data file** (ไม่รวมการแก้พร้อมกันสองเครื่อง)

## ข้อจำกัด

- ยังไม่มี Telnet, SFTP, cloud sync หรือ backup ตามเวลา
- ยังไม่ได้ทดสอบกับ switch จริงครบทุกยี่ห้อ/firmware และยังไม่ได้ทดสอบบนเครื่อง Windows จริง
- ผังและผล LLDP/CDP คือสิ่งที่อุปกรณ์ประกาศ ณ เวลาที่เก็บ ไม่ใช่สถานะสด
- พอร์ต LAN ของคอมพิวเตอร์วัด PoE ความยาวสาย หรือการเข้าหัวไม่ได้

ผลการทดสอบอยู่ใน [VALIDATION.md](VALIDATION.md)

## สำหรับนักพัฒนา

Electron, Vite, xterm.js, SerialPort และ ssh2

```sh
npm run dev               # browser preview (ไม่มี SSH/Serial, เก็บใน localStorage)
npm run build
npm test                  # unit tests
npm run test:ui           # ครั้งแรก: npx playwright install chromium
npm run test:desktop      # Electron จริง + SSH server จำลอง
npm run test:connections
npm run test:workflows
npm run test:topology
npm run test:cable
npm run test:storage
npm run test:setup
```

ออกเวอร์ชันใหม่: แก้ `version` ใน `package.json` และเพิ่มหัวข้อบนสุดใน `shared/release-notes.mjs` (มี test ตรวจว่าตรงกันและครบสองภาษา)

ข้อความในแอปใช้ภาษาอังกฤษเป็น key ผ่าน `tr()` และคำแปลไทยอยู่ใน `shared/locales/th.json`

### สร้างตัวติดตั้ง

```sh
npm run dist:mac                # บน macOS (Intel: เติม -- --x64)
npm run dist:win                # บน Windows
npm run dist:win:cross          # สร้าง Windows x64 จาก macOS
```

ผลอยู่ใน `release/` การ push tag `v*` จะสั่ง GitHub Actions สร้างตัวติดตั้งและเก็บเป็น artifact ของ workflow (ยังไม่สร้าง Release ให้อัตโนมัติ)

อย่า commit ไฟล์ environment, certificate หรือข้อมูลไซต์จริง
