// Shown inside the app. Newest first; the first entry must match the version in package.json.
const item=(type,en,th)=>({type,en,th});
export const releaseNotes=[
  {version:'0.13.4',date:'2027-01-01',items:[
    item('new','Huawei VRP, H3C / HPE Comware, MikroTik, Ruijie and FortiGate: config backup profiles and command snippets. Huawei, H3C, MikroTik and Ruijie (experimental) also in Site topology. Not yet tested on real hardware.','รองรับ Huawei VRP, H3C / HPE Comware, MikroTik, Ruijie และ FortiGate ในการ backup config และ Command snippets ส่วน Huawei, H3C, MikroTik และ Ruijie (ทดลอง) ใช้กับผังเครือข่ายได้ด้วย ยังไม่ได้ทดสอบกับอุปกรณ์จริง'),
    item('new','A build for Intel Macs.','มีตัวติดตั้งสำหรับ Mac ชิป Intel'),
    item('new','SSH keyboard-interactive login, including one-time codes.','ล็อกอิน SSH แบบ keyboard-interactive ได้ รวมถึงรหัส OTP'),
    item('new','Open or change the data folder in Settings, and delete saved logs and config snapshots.','เปิดหรือเปลี่ยนโฟลเดอร์ข้อมูลได้ในการตั้งค่า และลบ log กับ config ที่บันทึกไว้ได้'),
    item('fixed','More device error messages are refused instead of being saved as a config backup.','ข้อความ error ของอุปกรณ์ถูกปฏิเสธมากขึ้น ไม่ถูกบันทึกเป็น config backup'),
    item('fixed','Checking for updates no longer opens the macOS Keychain at startup.','การตรวจอัปเดตตอนเปิดแอปไม่เรียก macOS Keychain แล้ว'),
  ]},
  {version:'0.13.3',date:'2026-12-29',items:[
    item('improved','Easier on the eyes: the app around the terminal is now a calm neutral, while the terminal keeps the theme colours.','สบายตาขึ้น: ส่วนของแอปรอบ Terminal เป็นโทนกลาง ส่วน Terminal ยังใช้สีตาม Theme'),
    item('new','Cable discovery can save results to a project, with an optional LAN port name, and export them as CSV.','หน้าตรวจปลายสาย LAN บันทึกผลลงโปรเจกต์ได้ ใส่ชื่อพอร์ต LAN หรือไม่ก็ได้ และส่งออกเป็น CSV'),
    item('new','With a project chosen, finished tests are saved automatically, the port number counts up and duplicate names are pointed out.','เมื่อเลือกโปรเจกต์ไว้ ผลจะบันทึกเองหลังทดสอบเสร็จ เลขพอร์ตรันต่อให้ และเตือนเมื่อชื่อซ้ำ'),
    item('new','Seruli checks GitHub for a newer version and can update itself.','ตรวจเวอร์ชันใหม่จาก GitHub และอัปเดตจากในแอปได้'),
    item('improved','The speed test dial now moves smoothly.','เข็มทดสอบความเร็วขยับลื่นขึ้น'),
  ]},
  {version:'0.13.2',date:'2026-12-29',items:[
    item('fixed','The macOS download is no longer reported as damaged. On first launch, allow it with Open Anyway in System Settings → Privacy & Security.','ไฟล์ติดตั้งสำหรับ macOS ไม่ขึ้นว่าเสียหายแล้ว เมื่อเปิดครั้งแรกให้กด Open Anyway ใน System Settings → Privacy & Security'),
  ]},
  {version:'0.13.1',date:'2026-12-29',items:[
    item('new','Welcome tour on first start, with language, theme and data folder one step at a time.','หน้าต้อนรับแบบทีละขั้นเมื่อเปิดครั้งแรก: ภาษา ธีม และโฟลเดอร์ข้อมูล'),
    item('new','One Settings page for language, appearance, connections, data and About (by 9krits, 9krits.com).','รวมการตั้งค่าไว้หน้าเดียว: ภาษา การแสดงผล การเชื่อมต่อ ข้อมูล และเกี่ยวกับ (โดย 9krits, 9krits.com)'),
    item('improved','Simpler sidebar, a clearer Site data file window and short how-to steps on the main pages.','แถบซ้ายโล่งขึ้น หน้าไฟล์ข้อมูลไซต์เข้าใจง่ายขึ้น และมีขั้นตอนสั้น ๆ บอกวิธีใช้ในหน้าหลัก'),
    item('note','Connection profiles, Known hosts, Site data file and Export / Import moved into Settings.','Connection profiles, Known hosts, ไฟล์ข้อมูลไซต์ และ Export / Import ย้ายไปอยู่ในหน้าตั้งค่า'),
    item('new','Saved logs and config snapshots are coloured like the terminal: IPs, MACs, interfaces and up/down states.','หน้าดู Log และ Config ที่บันทึกไว้แสดงสีเหมือน Terminal: IP, MAC, interface และสถานะ up/down'),
    item('new','53 more themes, 65 in all, including soft low-glare palettes such as Catppuccin, Gruvbox, Everforest and One Dark.','เพิ่มธีมอีก 53 แบบ รวมเป็น 65 แบบ มีชุดสีนุ่มสบายตา เช่น Catppuccin, Gruvbox, Everforest และ One Dark'),
    item('improved','notconnect, err-disabled and Twe/Tw/Fo/Hu/Fi interfaces are highlighted too.','ไฮไลต์ notconnect, err-disabled และ interface แบบ Twe/Tw/Fo/Hu/Fi ด้วย'),
  ]},
  {version:'0.13.0',date:'2026-12-29',items:[
    item('new','First-run setup: choose the language, theme and where your work data is kept.','หน้าตั้งค่าครั้งแรก: เลือกภาษา ธีม และโฟลเดอร์เก็บข้อมูลงาน'),
    item('new','Thai language, switchable in Appearance.','รองรับภาษาไทย สลับได้ในหน้าการแสดงผล'),
    item('improved','Redesigned interface throughout the app.','ออกแบบหน้าตาใหม่ทั้งแอป'),
    item('new','Cable discovery rebuilt: link, switch port, IP, gateway, DNS and Internet checks with a speed test.','หน้าตรวจปลายสาย LAN ใหม่: ตรวจ Link, พอร์ต Switch, IP, Gateway, DNS, Internet และวัดความเร็วเน็ต'),
    item('new','Site topology starts by asking which site, then draws from the top down.','ผังเครือข่ายให้เลือกไซต์ก่อน แล้ววาดไล่จากบนลงล่าง'),
    item('new','The core is picked from model, name and uplink ports; switches below it follow port order.','เลือก Core จากรุ่น ชื่อ และพอร์ต uplink ส่วน Switch ด้านล่างเรียงตามเลขพอร์ต'),
    item('new','New device drawings, and touchpad pinch or Ctrl/Cmd + scroll to zoom the diagram.','รูปอุปกรณ์ใหม่ และซูมผังได้ด้วยการจีบนิ้วบน Touchpad หรือ Ctrl/Cmd + scroll'),
    item('improved','SSH host key and legacy SSH questions now appear inside the app instead of a system dialog.','คำถามยืนยัน host key และ SSH แบบเก่าแสดงในแอปแทนหน้าต่างของระบบ'),
    item('new','Known hosts is in the sidebar, and saved keys can be removed there.','เมนูโฮสต์ที่รู้จักอยู่ในแถบข้าง และลบคีย์ที่บันทึกไว้ได้'),
    item('improved','The diagram and its PNG/SVG export drop the title and footer; a legend shows link aggregation, fiber, CCTV fiber and UTP links, judged from port names, speed and device names.','ผังและไฟล์ PNG/SVG ตัดหัวเรื่องและข้อความท้ายออก มีคำอธิบายเส้น Link Aggregation, Fiber, Fiber CCTV และ UTP โดยอนุมานจากชื่อพอร์ต ความเร็ว และชื่ออุปกรณ์'),
    item('fixed','A device reported by both LLDP and CDP now appears once.','อุปกรณ์ที่ถูกรายงานทั้งจาก LLDP และ CDP แสดงเป็นตัวเดียวแล้ว'),
    item('note','Positions arranged by hand in the previous diagram are not carried over.','ตำแหน่งที่เคยลากจัดไว้ในผังแบบเก่าจะไม่ถูกนำมาใช้'),
    item('note','One speed test can use up to about 350 MB of data.','การวัดความเร็วหนึ่งครั้งใช้ข้อมูลได้สูงสุดประมาณ 350 MB'),
  ]},
  {version:'0.12.2',date:'2026-12-28',items:[
    item('new','Known hosts: search and copy saved SSH fingerprints.','หน้าโฮสต์ที่รู้จัก: ค้นหาและคัดลอก fingerprint ของ SSH ที่บันทึกไว้'),
    item('new','Review a changed SSH host key and replace it after verifying.','ตรวจสอบ SSH host key ที่เปลี่ยนไป และแทนที่ได้หลังยืนยันแล้ว'),
    item('new','Legacy SSH retry for older devices, only with your approval.','ลองเชื่อมต่ออุปกรณ์รุ่นเก่าด้วย SSH แบบเก่าได้ เมื่อคุณอนุญาตเท่านั้น'),
  ]},
  {version:'0.12.1',date:'2026-12-06',items:[
    item('new','Share one Site data file between computers through a synced folder.','ใช้ไฟล์ข้อมูลไซต์ร่วมกันหลายเครื่องผ่านโฟลเดอร์ที่ซิงก์ได้'),
    item('improved','Terminal highlighting and session handling.','ปรับการเน้นสีใน Terminal และการจัดการเซสชัน'),
  ]},
  {version:'0.11',items:[
    item('new','Switch port map, cameras and endpoints, and filters for the diagram.','ผังพอร์ตของ Switch บันทึกกล้องและอุปกรณ์ปลายทาง และตัวกรองในผัง'),
    item('new','Copy terminal text and export readable logs and configs.','คัดลอกข้อความใน Terminal และส่งออก log/config แบบอ่านง่าย'),
  ]},
  {version:'0.3 – 0.10',items:[
    item('new','Sites and building groups, Serial and SSH tabs, split view and search.','ไซต์และกลุ่มอาคาร แท็บ Serial/SSH แบ่งจอ และค้นหาใน Terminal'),
    item('new','Auto session log, config backup and compare, command snippets, encrypted credential profiles.','บันทึก log อัตโนมัติ สำรองและเปรียบเทียบ config คำสั่งสำเร็จรูป และโปรไฟล์รหัสผ่านแบบเข้ารหัส'),
    item('new','LLDP/CDP cable discovery and site topology.','ค้นหา Switch/Port ด้วย LLDP/CDP และผังเครือข่ายของไซต์'),
  ]},
];
