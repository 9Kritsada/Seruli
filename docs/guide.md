# คู่มือการใช้งาน Seruli

[← กลับไปที่ README](../README.md)

## การเชื่อมต่อและหน้าจอหลัก

- **Sites**: สร้างงาน/ไซต์ ใส่สถานที่และบันทึก เพิ่มอุปกรณ์พร้อม IP/hostname, SSH port, username, ประเภท และ notes
- **Serial console**: ตรวจหา COM port บน Windows หรือ `/dev/cu.*` บน macOS, refresh, เลือก baud rate และ data bits / stop bits / parity / flow control; ค่าเริ่มต้น 9600 8N1
- **SSH** เชื่อมต่อด้วย password หรือ private key ที่มี passphrase ได้ เมื่อเชื่อมต่อครั้งแรกให้ตรวจ SHA-256 fingerprint กับผู้ดูแลหรือผ่าน Serial Console แล้วกด **Trust and connect** แอปจะจำกุญแจแยกตาม Site, IP/hostname, port และชนิดกุญแจ เปิด **Known hosts** ในแถบข้างเพื่อค้นหา คัดลอก หรือลบ fingerprint ที่บันทึกไว้ (เมื่อลบแล้ว การเชื่อมต่อครั้งถัดไปจะให้ตรวจยืนยันใหม่) คำถามยืนยันทั้งหมดแสดงในหน้าต่างของแอป กด Cancel, Esc หรือปิดแท็บถือเป็นการปฏิเสธ
- **เมื่อ SSH host key เปลี่ยน** Seruli จะแสดงค่าเดิมและค่าใหม่ก่อนส่งข้อมูลล็อกอิน ถ้าตรวจสอบกับผู้ดูแลหรือผ่าน Serial Console แล้วว่าค่าใหม่ถูกต้อง ให้กด **Replace and connect** หากเป็นกุญแจอีกชนิด ให้กด **Add and connect** เพื่อเก็บทั้งสองชนิด กด **Cancel** ถ้ายังยืนยันไม่ได้
- **SSH กับอุปกรณ์รุ่นเก่า** เมื่อเจรจาด้วยค่ามาตรฐานไม่สำเร็จ แอปจะขออนุญาตใช้ **Retry with legacy SSH** เฉพาะหมวดที่จำเป็น อัลกอริทึมเก่าอาจมีความปลอดภัยต่ำกว่า ใช้เฉพาะกับอุปกรณ์ที่ตรวจสอบแล้ว การอนุญาตมีผลในแท็บนั้นรวมถึง Reconnect หากต้องการใช้ในแท็บใหม่ด้วย ให้เลือก **Remember this setting for this device after login** ในหมวดที่ต้องการ แอปจะจำเฉพาะอัลกอริทึมที่ใช้สำเร็จกับกุญแจนั้น ยกเลิกได้ที่ **Known hosts → Reset legacy settings**
- **Terminal**: หลายแท็บ, ANSI terminal, resize, disconnect และบันทึก output เป็นไฟล์
- **Appearance**: เปิดจาก sidebar หรือไอคอนตั้งค่าบนแถบ Terminal ปรับฟอนต์ 10–24 px (ค่าเริ่มต้น 12 px), line spacing 1.1–1.6 และธีม 12 แบบ ทั้งมืด/สว่าง พร้อม live preview ก่อน Save appearance ค่าที่บันทึกมีผลกับทุกแท็บและจำไว้หลังปิดแอป
- **Network highlights**: เน้นสี IPv4/IPv6, MAC address, interface และสถานะ up/down/error เปิด/ปิดได้ใน Appearance สีเป็นเพียงชั้นแสดงผล ไม่แทรก ANSI เพิ่มในข้อมูลจากอุปกรณ์หรือไฟล์ log
- **Workspace**: ค้นหา Site/IP ด้วย Cmd/Ctrl K, import/export JSON และเก็บข้อมูลไว้ในเครื่อง

การตั้งค่า Appearance ถูกเก็บใน `settings` ของ `workspace.json` แยกจาก Sites การนำเข้า/ส่งออก Sites จะไม่เปลี่ยนธีมหรือขนาดตัวอักษร Workspace รุ่นเก่าที่ไม่มี settings จะใช้ Seruli Dark, 12 px และ line spacing 1.2 โดยอัตโนมัติ สีเน้นทำงานใน normal console buffer; โปรแกรมเต็มจอที่ใช้ alternate screen จะแสดงสีเดิมจากโปรแกรมนั้น

## จัดลำดับอุปกรณ์และแยกตามตึก

- จับไอคอนจุดด้านหน้าชื่ออุปกรณ์แล้วลาก วางครึ่งบนของแถวเพื่อแทรกก่อน หรือครึ่งล่างเพื่อแทรกหลัง
- กด **New group** ใน Site ตั้งชื่ออาคาร/ชั้น/พื้นที่ แล้วลากอุปกรณ์ไปที่หัวกลุ่ม พื้นที่ว่าง หรือแถวในกลุ่มนั้น
- เลือกกลุ่มได้จากช่อง **Building / group** ใน Add/Edit device และกด + ที่หัวกลุ่มเพื่อเพิ่มอุปกรณ์เข้ากลุ่มโดยตรง
- พับ/ขยายกลุ่มได้จากชื่อกลุ่ม และลากจุดด้านหน้าหัวกลุ่มเพื่อจัดลำดับตึก
- เมื่อโฟกัสจุดจับ กดลูกศรขึ้น/ลงเพื่อจัดลำดับได้ด้วยคีย์บอร์ด
- การลบกลุ่มย้ายอุปกรณ์ไป **Ungrouped** ไม่ลบอุปกรณ์หรือค่าการเชื่อมต่อ
- การลากถูกปิดชั่วคราวขณะค้นหา ให้ล้างคำค้นก่อนจัดลำดับ เพื่อไม่ให้สับสนกับแถวที่ถูกซ่อน
- ลำดับและกลุ่มบันทึกใน workspace และ Export/Import JSON; สถานะพับกลุ่มใช้เฉพาะขณะเปิดแอป
- ข้อมูล Site รุ่นเก่าจะคงลำดับอุปกรณ์เดิมทั้งหมดและอยู่ใน Ungrouped จนกว่าจะเลือกตึก

## Auto Log, Config snapshots และ Snippets

**Auto Session Log** เปิดเป็นค่าเริ่มต้นในฟอร์มเชื่อมต่อ ปิดได้โดยเอาเครื่องหมาย Auto log this session ออก บันทึก output จริงจาก Serial/SSH ใน backend โดยไม่ติดข้อจำกัด scrollback หรือบัฟเฟอร์ Save log บนหน้าจอ ไม่บันทึกรหัสผ่านที่ใช้ยืนยันตัวตนหรือ keystrokes จากแอป แต่ข้อความที่อุปกรณ์ echo กลับ รวมถึง config ที่มี secrets จะปรากฏใน log ตามจริง

ไฟล์อยู่ใต้ `<โฟลเดอร์ข้อมูล>/artifacts/logs/site-…/device-…/YYYY-MM-DD/` พร้อม metadata เวลาเริ่ม/จบและสถานะ ในเมนู **Logs & backups → Session logs** สามารถเปิดดูและ Export raw log ได้ การ Preview จำกัด 2 MiB แรก ส่วนไฟล์จริงบันทึกต่อเนื่องจนจบ session และ flush ตอนปิดแอป หากแอปหยุดผิดปกติ log ครั้งนั้นแสดงสถานะ interrupted ไม่มีระบบลบ log อัตโนมัติ ควรจัดการพื้นที่เก็บตามการใช้งาน

**Config Backup:** บน Terminal ที่เชื่อมต่อและอยู่ที่ prompt พร้อมรับคำสั่ง กด Backup config เลือก Cisco IOS/IOS XE, NX-OS, Aruba AOS-CX, Junos หรือ Custom แล้วตรวจคำสั่งก่อน Run capture แอปส่งทีละคำสั่ง รอ prompt และใช้ output ของคำสั่งสุดท้ายเป็น snapshot เปิดให้ตรวจ/แก้ไขก่อนตั้งชื่อ Before/After และ Save snapshot การปิด paging มีผลกับ session นั้น ไม่ได้ restore paging ให้อัตโนมัติ ควรใช้สิทธิ์และ operational/EXEC mode ที่เหมาะสมกับอุปกรณ์

หากเจอ pager, คำสั่งถูกปฏิเสธ, output เกิน 4 MiB, หลุด หรือรอเกิน 30 วินาทีต่อคำสั่ง จะหยุดและไม่สร้าง snapshot บางส่วน Cancel task หยุดการเก็บผล ไม่ได้ส่ง Ctrl+C ไปอุปกรณ์ อาจต้องกลับไปจัดการคำสั่ง/pager และรอ prompt ด้วยตนเอง อีกวิธีคือ New snapshot เพื่อวาง config ด้วยตนเอง

**Compare:** เปิด Logs & backups → Config snapshots เลือก Before/After แล้ว Compare สีแดงคือบรรทัดที่เอาออก สีเขียวคือเพิ่มใหม่ เปรียบเทียบรวม whitespace/indentation ไม่เปลี่ยนไฟล์ต้นฉบับ หากบล็อกที่เปลี่ยนมีขนาดใหญ่มากจะแสดงเป็นบล็อกแทนที่ Preview จำกัด 5,000 แถว สามารถ Export snapshot ฉบับเต็มได้

**Snippets:** เมนู Command snippets มีคำสั่งตัวอย่างแยก vendor และสร้าง/แก้ไข/ลบ preset ของตัวเองได้ ใน Terminal กด Snippets เลือก session ตรวจคำสั่ง แล้วกด Send commands ไม่มีการส่งคำสั่งเมื่อเพียงเปิดหน้าตัวอย่าง ระหว่าง task แอปพักการพิมพ์ลง terminal เพื่อไม่ให้คำสั่งปะปน คำสั่งที่ถามตอบแบบ interactive เช่น enable/password หรือยืนยัน reload ควรใช้ terminal โดยตรง

Snippets อยู่ใน `workspace.json` ส่วน logs/snapshots อยู่ใน `artifacts` ทั้งหมดเก็บในเครื่องและไม่ได้เข้ารหัส เนื้อหาเหล่านี้ไม่รวมใน Export Sites JSON สำรองทั้งโฟลเดอร์ข้อมูล หากต้องการย้ายประวัติและ snippets ไปเครื่องอื่น Site grouping และ known-host fingerprints ไม่เปลี่ยนตามการสร้าง snapshot

ตรวจ workflow ใหม่กับ Electron และ SSH server ชั่วคราว: `npm run test:workflows`

คำสั่งต้นแบบอ้างอิงเอกสารผู้ผลิต: [Cisco terminal length](https://www.cisco.com/c/en/us/td/docs/ios/fundamentals/command/reference/cf_book/cf_s5.html), [Aruba AOS-CX CLI](https://www.arubanetworks.com/techdocs/AOS-CX/10.07/PDF/5200-7834.pdf), [Junos screen-length](https://www.juniper.net/documentation/us/en/software/junos/cli-reference/topics/ref/command/set-cli-screen-length-junos-cli.html) และ [Junos configuration display](https://www.juniper.net/documentation/us/en/software/junos/cli/topics/topic-map/junos-configuartion-viewing.html) โปรไฟล์ยังไม่ได้ทดสอบกับ switch จริงทุกยี่ห้อ/เวอร์ชัน

## Credential Profiles, Reconnect และ Terminal tools

- เปิด **Connection profiles → New credential** เพื่อบันทึก username/password หรือ private key path พร้อม passphrase แล้วเลือกใช้ร่วมกับหลายอุปกรณ์ได้จาก Add/Edit device หรือหน้าต่าง SSH ไม่ส่ง secret ที่บันทึกกลับไปยัง renderer ช่อง secret ว่างตอนแก้ไขหมายถึงใช้ค่าเดิม
- Secret ใช้ [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage/) ซึ่งอาศัย Keychain บน macOS และ DPAPI บน Windows หากระบบเข้ารหัสไม่พร้อมจะไม่อนุญาตให้บันทึก ไม่มี plaintext fallback โปรไฟล์ผูกกับ OS account/เครื่อง ไม่สามารถนำ ciphertext ไปปลดล็อกบนเครื่องใหม่ได้ ให้สร้าง credentials ใหม่เมื่อย้ายเครื่อง แอป Mac ที่ยังไม่ signed อาจถามสิทธิ์ Keychain อีกครั้งเมื่ออัปเดต การเข้ารหัสนี้ไม่ได้ป้องกันทุกโปรแกรมที่ทำงานด้วย OS user เดียวกัน
- Site export มีเพียง credential ID อ้างอิง ไม่รวม username/password ของ profile หรือ encrypted vault ข้อมูลชื่อ profile/username/key path เป็น metadata ที่ไม่ได้เข้ารหัส จึงไม่ควรตั้งชื่อ profile เป็นข้อมูลลับ ไฟล์ private key ต้นฉบับยังต้องอยู่ที่ path ที่เลือก
- บันทึก **Serial profiles** จากหน้าต่าง Serial ได้ทั้ง port, baud, data bits, stop bits, parity และ flow control หาก adapter มี serial number แอปใช้ตัวตน USB นั้นค้นหา port ใหม่ ไม่เลือก adapter อื่นแทนเมื่อหาไม่พบหรือซ้ำกัน ให้เลือก port เองอย่างชัดเจน โปรไฟล์อยู่ใน workspace แยกจาก Sites export
- กด **Reconnect** บน terminal ที่หลุดเพื่อเชื่อมต่อใหม่โดยเก็บประวัติเดิม ใช้ credential profile ล่าสุด หรือค่า manual ใน RAM ไม่ส่งคำสั่ง/snippet เก่าซ้ำ แต่ละครั้งมี Auto log แยกใหม่ เลือก **Reconnect if connection drops** ก่อน Connect เพื่อทดลองใหม่หลัง 2/4/8 วินาที สูงสุด 3 ครั้ง นับใหม่เมื่อเชื่อมต่อเสถียรครบ 30 วินาที หยุดเมื่อ authentication/host-key verification ผิดพลาด กด **Stop retry** เพื่อยกเลิกได้
- **Send break** สำหรับ Serial ต้องกดยืนยันก่อนส่งสัญญาณ break 250 ms; ยังต้องทดสอบกับ adapter และ switch จริง
- **Find** หรือ Cmd/Ctrl F ค้นหาข้อความแบบ literal ใน terminal scrollback 10,000 บรรทัด มี Match case, Previous/Next, Enter/Shift Enter และ Escape สีค้นหาพัก network highlights ของ pane นั้นชั่วคราว ไม่แก้ output หรือ log
- **Split view** เลือกสอง session ที่เปิดอยู่ แยก input ของแต่ละ pane ลากเส้นแบ่งเพื่อปรับความกว้าง หรือโฟกัสเส้นแบ่งแล้วกดลูกศร/Home กด **Single terminal view** เพื่อกลับโดยไม่ตัดการเชื่อมต่อ การแบ่งหน้าจอและคำค้นไม่ถูกบันทึกข้ามการเปิดแอป

## Cable discovery — ค้นหา Switch/Port โดยไม่ใช้ SSH

เปิด **Cable discovery** → เลือกการ์ดเครือข่าย → กด **Start test / เริ่มทดสอบ** แอปตรวจตามลำดับ Link, Switch port, IP, Gateway, DNS และ Internet พร้อมสรุปผ่าน/ไม่ผ่าน ส่วน Switch port ใช้ LLDP/CDP จากสาย Ethernet โดยตรง ไม่ส่งคำสั่งไป Switch

- การตรวจ Gateway/DNS/Internet ส่งข้อมูลจริงผ่านการ์ดที่เลือก (ping, DNS query และ HTTPS ไป `speed.cloudflare.com`) เฉพาะเมื่อกดเริ่ม
- **Test speed** แยกปุ่ม วัด Ping, Jitter, Download, Upload กับ endpoint สาธารณะของ Cloudflare ใช้ข้อมูลสูงสุดประมาณ 350 MB ต่อครั้ง และตรวจ byte counter ว่าข้อมูลผ่านการ์ดที่เลือกจริง
- Cloudflare จำกัดปริมาณต่อ IP หากทดสอบติดกันหลายครั้ง ดาวน์โหลดอาจถูกพักราว 1 ชั่วโมง ก่อนแจกจ่ายในวงกว้างควรตรวจเงื่อนไขการใช้บริการ หรือเปลี่ยนเป็น server ของตัวเอง (`SERVER` ใน `electron/network-test.cjs`)
- พอร์ต LAN ของคอมพิวเตอร์วัด PoE, ความยาวสาย และการเข้าหัวไม่ได้

- รายการ adapter แสดงชื่อ hardware บน macOS และ friendly name/ความเร็ว/link state บน Windows เมื่อ OS ให้ข้อมูลได้ แนะนำการ์ดแบบมีสายให้อัตโนมัติเฉพาะเมื่อพบตัวที่เชื่อมต่ออยู่เพียงตัวเดียว และจำตัวที่เลือกเองไว้ ไม่เริ่มจับข้อมูลอัตโนมัติ
- **Quick**: เมื่อได้ประกาศแรก จะเก็บข้อมูลต่ออีก 5 วินาทีแล้วจบ เพื่อให้มีโอกาสเห็นอีก protocol
- **Full**: ฟังจนครบ 30/60/90/120 วินาที เหมาะกับการเก็บทั้ง LLDP และ CDP ที่ส่งประกาศคนละช่วงเวลา ผลทยอยแสดงและ deduplicate ระหว่างฟัง โดยมีเพดาน 128 เฟรมและขนาดข้อมูล 2 MiB ต่อครั้ง
- แยกสถานะเตรียม adapter, รอสิทธิ์จาก macOS, กำลังฟัง และกำลังสรุปผล เริ่มนับเวลาหลังได้รับ PCAP header ซึ่งแสดงว่าตัวรับเปิดสำเร็จแล้ว Stop เก็บผลที่รับได้ก่อนหยุดไว้
- เปลี่ยนหน้าหรือ reload renderer แล้วกลับมาควบคุมการค้นหาที่ยังทำงานอยู่ได้จากสถานะใน backend ไม่สร้างตัวจับแพ็กเก็ตซ้อน
- ผลหลักแสดง **Switch / Port / VLAN** ส่วน management IP และ port description อยู่ถัดลงมา รายละเอียด chassis/source MAC, platform, timestamp และ TTL เปิดดูเพิ่มได้ ข้อมูลที่ไม่ได้ประกาศแสดง Not advertised; ผล live ที่เกิน TTL จะแสดงให้สแกนใหม่
- **Copy report** คัดลอกข้อมูลประกาศพร้อมระบุว่าเป็น live capture หรือ historical import ไม่มีรหัสผ่าน/credential profile รวมอยู่
- **Advanced → Open LLDP/CDP PCAP** อ่าน classic Ethernet PCAP สูงสุด 2 MiB ได้แม้เครื่องยังไม่มีสิทธิ์/driver สำหรับจับข้อมูลสด สำหรับ PCAPNG ให้ export เป็น pcap ใน Wireshark ก่อน รองรับ Ethernet, 802.1Q/QinQ ไม่รับ raw IP/loopback captures

**macOS** ใช้ tcpdump ที่มากับ OS หากบัญชีไม่มีสิทธิ์ BPF จะขอสิทธิ์จากระบบเฉพาะครั้งนั้น แอปไม่รับ/เก็บ password และไม่แก้สิทธิ์ `/dev/bpf*` ถาวร ตัวช่วยส่งข้อมูลผ่าน TCP บน `127.0.0.1` เท่านั้น พร้อม token สุ่มเฉพาะการค้นหาที่ backend ตรวจสอบก่อนอ่าน PCAP ไม่มีการส่งออกไปเครือข่ายภายนอกหรือเขียนไฟล์ packet ด้วย root ตัวช่วยมี watchdog จำกัดเวลาและอ่านเพียง cancellation marker ใน private temporary directory

**Windows** ต้องติดตั้ง [Wireshark](https://www.wireshark.org/download.html) พร้อม [Npcap](https://npcap.com/#download) แอปไม่ได้ bundle driver หากติดตั้ง Npcap แบบจำกัดเฉพาะผู้ดูแล ต้องจัดสิทธิ์ capture ให้บัญชีหรือใช้สิทธิ์ที่เหมาะสม เมื่อ metadata จาก OS อ่านไม่ได้ จะยังเลือก adapter จาก capture inventory ได้

Switch ต้องเปิด LLDP transmit หรือ CDP บนพอร์ตนั้น และ driver/dock ต้องรับเฟรมดังกล่าวได้ หากไม่พบ ให้ตรวจ adapter, ลอง Full 120 วินาที และลองเสียบตรง ข้อความจะแยกกรณีไม่มีประกาศกับมีเฟรมที่อ่านไม่ได้ ไม่สรุปว่าสายเสีย หากกด Stop ขณะหน้าต่างขอสิทธิ์ยังเปิดอยู่ ให้กด Cancel ในหน้าต่างนั้นด้วย

ข้อมูลคือสิ่งที่อุปกรณ์ประกาศเอง ไม่ได้ยืนยันตัวตนแบบ SSH host key อาจเป็น IP phone/AP ที่คั่นกลาง VLAN คือ PVID ของ LLDP หรือ Native VLAN ของ CDP ที่ประกาศ ไม่ใช่รายการ VLAN ทั้งหมด ไม่อนุมาน VLAN จาก IP/802.1Q tag ผลอยู่ใน RAM ไม่รวมใน Site export และไม่บันทึก raw traffic ไว้บน disk ตัวช่วยที่ถูกบังคับปิดอาจเหลือ private temporary directory ที่มีเพียง cancellation marker

การทดสอบหัวสาย/เส้น 1–8 ความยาวสาย หรือการวัด PoE ยังต้องใช้ฮาร์ดแวร์เฉพาะ

ตรวจอัตโนมัติ: `npm run test:cable` ตรวจ native inventory/status และ binary fixture import ผ่าน Electron โดยไม่ฟัง LAN จริง ตัวช่วยจับข้อมูลทดสอบด้วย packet producer จำลองผ่าน local TCP stream ยังต้องลองกับ Switch จริงและ Windows/Npcap จริง

อ้างอิง: [dumpcap options](https://www.wireshark.org/docs/man-pages/dumpcap.html), [CDP fields](https://www.cisco.com/c/en/us/td/docs/routers/ios-xe/system-management/system-management/m_nm-cdp-discover-xe.html), [LLDP dissector reference](https://github.com/wireshark/wireshark/blob/master/epan/dissectors/packet-lldp.c)

## Site topology

เปิด **Site topology** ใน sidebar แล้ว**เลือกไซต์ก่อน** (ค้นหาได้) หรือกด Topology จากหน้า Site/แถบ Terminal เพื่อเข้าไซต์นั้นโดยตรง ผังไล่จากบนลงล่าง โดยเลือกอุปกรณ์บนสุดจาก Internet/router/firewall ก่อน แล้วดูรุ่น (chassis/aggregation), ชื่อ (core/dist) และพอร์ต uplink ของ Switch เปลี่ยนเองได้ที่ View options → Top device อุปกรณ์ใต้ Switch เรียงซ้ายไปขวาตามเลขพอร์ตของ Switch ตัวบน ส่วน AP/กล้องเรียงเป็นคอลัมน์ ข้อมูล LLDP และ CDP ของอุปกรณ์เดียวกันจะถูกรวมเมื่อ MAC, IPv4 หรือคู่พอร์ตตรงกัน สีเส้นมาจากความเร็วที่กรอกไว้เท่านั้น ไม่เดาจากชื่อพอร์ต และไม่ได้บันทึกว่าเป็น Fiber หรือ UTP ซูมได้ด้วยการจีบนิ้วบน Touchpad หรือ Ctrl/Cmd + scroll

1. เปิด SSH จากอุปกรณ์ที่บันทึกใน Site เมื่อเชื่อมต่อสำเร็จจะจำ host ID, address และเวลาเข้าใช้งานใน `topology.json` ให้อัตโนมัติ ไม่ส่งคำสั่งหลัง login เอง และไม่เก็บ password/key ใน topology
2. กด **Collect neighbors** เลือก session, source device และ CLI profile ตรวจคำสั่งก่อนเริ่ม ต้องอยู่ที่ EXEC prompt นอก configuration mode สำหรับ Serial/Quick SSH ต้องเลือก source device ให้ตรงกับเครื่องที่ต่อจริง
3. รองรับ Cisco IOS/IOS XE และ NX-OS แบบ LLDP/CDP detail, Cisco CBS/SG แบบ LLDP summary และ Aruba AOS-CX แบบ LLDP summary คำสั่งปิด paging เฉพาะ session และไม่ restore อัตโนมัติ ไม่มีการเปิด LLDP/CDP หรือเปลี่ยน network configuration ให้เอง หาก format ไม่รองรับ ใช้ Paste neighbor output หรือ Add link ด้วยตนเองได้
4. ตรวจ **Review topology collection** ก่อนกด **Save to topology** ข้อมูลสำเร็จจะแทนเฉพาะ protocol ของ source device นั้น คำสั่งที่ล้มเหลว/ข้อมูลไม่ครบจะไม่ล้างข้อมูลเดิม ผล 0 neighbors ที่อ่านได้จริงจะแสดงคำเตือนก่อน Save เพราะจะล้างรายการเดิมของ protocol นั้น Cancel task หยุดการเก็บ ไม่ส่ง Ctrl+C ไป Switch
5. ระบบจับคู่ neighbor ด้วย management address หรือชื่อเต็มที่ตรงกับอุปกรณ์/hostname ที่เคยเก็บใน Site ถ้าจับคู่ไม่ชัดเจนจะแสดงเป็น **Neighbor only** คลิกแล้ว Bind to device ได้ ไม่ตัด domain/เดาชื่อ/IP range และไม่สร้างเส้นระหว่าง Site โดยอัตโนมัติ
6. รายงานสองฝั่งและ LLDP/CDP ที่เป็นคู่พอร์ตเดียวกันจะรวมเป็นเส้นเดียว ส่วน parallel links คนละพอร์ตยังแสดงแยก คลิกเส้นเพื่อดู protocol, เวลาและ output ที่ใช้เป็นหลักฐาน กราฟเป็น snapshots หลายเวลารวมกัน ไม่ใช่สถานะ link แบบสดหรือการยืนยันสภาพสายจริง
7. ใน **View options** เลือกอุปกรณ์บนสุด แสดง/ซ่อนชื่อพอร์ต และกด Arrange automatically ได้ ลากอุปกรณ์เพื่อย้ายหรือลากพื้นหลังเพื่อเลื่อน ใช้ลูกศรเมื่อโฟกัสอุปกรณ์เพื่อขยับ (Shift เพิ่มระยะ) ตำแหน่งบันทึกข้ามการเปิดแอป (ตำแหน่งที่จัดไว้ในผังแนวนอนรุ่นก่อนจะไม่ถูกนำมาใช้) เพิ่ม Internet/WAN ได้จาก Add → Add endpoint และส่งออก PNG/SVG จากเมนู Export
8. **Add link** เพิ่มการเชื่อมต่อจากความรู้หน้างาน โดยระบุสองอุปกรณ์และพอร์ต เส้น manual เป็นเส้นประเมื่อผังมีเส้นที่เก็บจากอุปกรณ์ปนอยู่ด้วย ความเร็วที่กรอกเองมี `*` สี 1G เป็นน้ำเงิน, 10G ขึ้นไปเป็นส้ม ไม่มีการอนุมาน speed จากชื่อ Te/Gi หรือความสามารถสูงสุดของ interface หากข้อมูล manual ตรงกับคู่พอร์ตที่เก็บได้ จะรวมหลักฐานไว้ด้วยกัน ลบข้อมูล manual ได้จากรายละเอียดเส้น
9. เมนู **Export** เลือก PNG หรือ SVG แล้วเลือกที่บันทึก PNG จะเรนเดอร์ทั้งกราฟบนพื้นขาวพร้อมชื่อ/IP/พอร์ต ไม่ใช่ screenshot ของ viewport จึงไม่ตัดส่วนที่เลื่อนออกนอกจอ ขยายสูงสุด 2 เท่าและจำกัดด้าน 8192px/30ล้าน pixels; Site ใหญ่หรือเลื่อน node ห่างมากควรใช้ SVG เพื่อซูม/พิมพ์ต่อโดยไม่เสียความคมชัด

Topology, latest raw neighbor outputs, visit metadata, manual links และ layout อยู่ใน `topology.json` แยกจาก Sites/credentials และเก็บในเครื่องแบบไม่เข้ารหัส (สูงสุด 32 MiB) ไม่รวมใน Export Sites JSON ให้สำรองไฟล์นี้หรือทั้งโฟลเดอร์ข้อมูล หากต้องการเก็บข้อมูล topology ต่อ อุปกรณ์ที่เปลี่ยน address หรือลบจาก Site จะไม่ใช้หลักฐานเก่าผูกเส้นให้ใหม่โดยอัตโนมัติ Site ที่ลบจะไม่แสดง topology เดิม แต่ประวัติไฟล์ยังคงอยู่สำหรับการสำรอง

Browser preview รองรับวาง output, manual links, layout และ image downloads โดยเก็บใน localStorage แยกจาก desktop; เก็บข้อมูลจาก session จริงต้องใช้ desktop ภาพที่ export มีข้อมูลเครือข่าย ควรตรวจชื่อ/IP ก่อนแชร์

ตรวจ workflow กับ Electron และ SSH server จำลอง: `npm run test:topology` รวมการจำ visits โดยไม่ส่งคำสั่ง, reviewed capture, reciprocal merge, partial command failure, PNG/SVG ที่เขียนไฟล์จริง และ restart persistence ยังต้องตรวจ CLI กับ Switch/firmware จริงและ installer บน Windows

อ้างอิงคำสั่งผู้ผลิต: [Cisco LLDP](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/cether/command/ce-cr-book/ce-s1.html), [Cisco CDP](https://www.cisco.com/c/en/us/td/docs/ios-xml/ios/cdp/command/cdp-cr-book/cdp-cr-a1.html), [CBS LLDP](https://www.cisco.com/c/en/us/td/docs/switches/lan/csbms/CBS_250_350/CLI/cbs-350-cli-/lldp-commands.html), [CBS paging](https://www.cisco.com/c/en/us/td/docs/switches/lan/csbms/CBS_250_350/CLI/cbs-350-cli-/user-interface-commands.html), [Aruba LLDP](https://arubanetworking.hpe.com/techdocs/AOS-CX/10.13/HTML/fundamentals_6200/Content/Chp_Dev_disc/LLDP_cmds/sho-lld-nei-inf-10.htm)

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

Open **Workspace data → Site data file**. On the first computer, choose **Create Site file** and save `seruli-sites.json` in your Google Drive / OneDrive / iCloud synced folder. On the second computer, choose **Open Site file** and select its synced copy. An existing Export file works directly. Linking takes effect immediately, without restarting.

This file uses exactly the Export/Import shape: `{ "version": 1, "sites": [...] }`. It contains Site names, building groups, device names/IPs, ports, usernames, notes and credential references. Settings, known hosts, logs, configuration backups, topology, encrypted passwords and private keys are not part of this file. Set up credentials separately on each computer.

Site edits save directly to the linked JSON file. Seruli checks for incoming changes every two seconds and when the window regains focus, then refreshes the displayed Site list. If an editor is open, incoming changes wait until it closes and stale saves are rejected. Missing, partial or invalid files retain the last cached Site list and pause writes until the file is available and valid. Use **Refresh** to check immediately, or **Use local data** to unlink while retaining the latest cached Sites; the Cloud file is preserved.

Google Drive handles transport; Seruli cannot control its delay or merge simultaneous edits made offline on two computers. Let Cloud sync complete before switching computers and avoid concurrent editing. The app checks the current file revision before saving, which protects against already-delivered incoming updates.

For users of 0.12.0’s whole-workspace folder option, startup restores the previously selected data to this computer, keeps the Cloud originals and backs up existing local data in `before-sites-file-*`. Link a separate Site export JSON using the new screen. If the previous workspace is unavailable, reconnect it first; Seruli preserves the files instead of starting an empty workspace.

## ข้อมูลและความปลอดภัย

- Seruli บันทึก fingerprint หลังล็อกอินสำเร็จเท่านั้น รายการจากรุ่นเดิมที่ยังไม่มี Site และชนิดกุญแจจะแสดงเป็น **Earlier workspace** และผูกกับ Site ที่เชื่อมต่อสำเร็จครั้งแรกหลังอัปเดต การใช้ Quick SSH นอก Site จะแยกเก็บใน **Quick connections** ข้อมูล Known hosts และการอนุญาต SSH รุ่นเก่าอยู่ใน `workspace.json` และไม่รวมในไฟล์ส่งออก Site
- Credential profiles เก็บ secret แบบเข้ารหัสใน `credentials.json` แยกจากข้อมูลงานโดยใช้ระบบของ OS ผ่าน Electron safeStorage รหัสผ่านที่กรอกเองเก็บเฉพาะใน RAM จนปิดแท็บหรือแอป ไม่บันทึกใน Site หรือไฟล์ส่งออก และเนื้อหา private key ไม่ถูกคัดลอกเข้าฐานข้อมูล
- ไฟล์ workspace และไฟล์ส่งออกมี IP, username และ notes จึงควรเก็บในพื้นที่ที่เหมาะสม
- **Import จะแทนที่รายการ Site** หลังยืนยัน โดยคง known hosts เดิมไว้ ควร Export สำรองก่อน
- Session log คือ output ที่อุปกรณ์ส่งกลับ อาจมี config หรือข้อมูลลับที่ echo กลับ ควรตรวจก่อนแชร์
- ขีดจำกัด: เปิดพร้อมกันสูงสุด 16 sessions, scrollback 10,000 บรรทัด และบัฟเฟอร์ log ในหน่วยความจำเก็บข้อความล่าสุดไม่เกินประมาณ 2 ล้านตัวอักษร
- USB Serial ต้องมี driver ของ adapter และสิทธิ์เข้าถึง port ปิดโปรแกรมอื่นที่ใช้ port เดียวกันก่อนเชื่อมต่อ
