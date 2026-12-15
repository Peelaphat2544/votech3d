# Votech 3D Printer Monitor (Bambu Lab LAN Sync)

โปรแกรมเดสก์ท็อปสำหรับเฝ้าติดตามสถานะเครื่องพิมพ์ 3 มิติ **Bambu Lab ทั้ง 4 เครื่อง** ผ่านเครือข่าย LAN พอร์ต `8883` แบบเรียลไทม์ และส่งข้อมูลขึ้นตาราง `public.printers` ของเว็บ **Votech 3D**

---

## 1. สิ่งที่ต้องเตรียมก่อนใช้งาน

### ก. ข้อมูลจากเครื่องพิมพ์ Bambu Lab ทั้ง 4 เครื่อง
บนหน้าจอของเครื่องพิมพ์ (X1C, P1S, P1P, A1, A1 mini):
1. เปิดเมนู **Settings → WLAN / Network**
2. เปิดโหมด **LAN Only Mode** (หรือใช้รหัส LAN Access Code ร่วมกับเครือข่ายเดียวกันกับคอมพิวเตอร์ในห้องปฏิบัติการ)
3. จดค่าทั้ง 3 อย่างของแต่ละเครื่อง:
   - **IP Address** เช่น `192.168.1.101`
   - **LAN Access Code** รหัสผ่าน 8 หลัก
   - **Serial Number (SN)** ดูได้ที่เมนู **Device / General**

### ข. ข้อมูลจาก Supabase ของ Votech 3D
1. เปิด Supabase Dashboard → **Project Settings → API**
2. คัดลอก:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **Service Role Key** (หรือ Secret Key — เก็บเป็นความลับไว้ในโปรแกรมบนเครื่องคอมพิวเตอร์ห้องปฏิบัติการเท่านั้น ห้ามนำไปใส่ในโค้ดเว็บ Frontend)

---

## 2. การใช้งานผ่านตัวติดตั้งบน Windows (`Votech3DMonitor-Setup.exe`)

1. นำไฟล์ **`Votech3DMonitor-Setup.exe`** ไปเปิดบนคอมพิวเตอร์ Windows ในห้องปฏิบัติการ
2. กด **Next** ตามขั้นตอนตัวติดตั้ง (มีตัวเลือกสร้างไอคอน **Votech 3D Monitor** บน Desktop และตัวเลือกเปิดอัตโนมัติเมื่อเปิดเครื่อง Windows)
3. เปิดโปรแกรม **Votech 3D Monitor** แล้วไปที่แท็บ **ตั้งค่าระบบ**:
   - กรอก **Supabase URL** และ **Service Role Key**
   - เปิดสวิตช์เครื่องพิมพ์ที่ใช้งาน (เครื่องที่ 1–4) พร้อมกรอก **IP**, **Serial Number**, และ **LAN Access Code**
   - กดปุ่ม **บันทึกการตั้งค่า** (ระบบจะบันทึกไว้ที่ `%APPDATA%\Votech3DMonitor\config.json` เฉพาะบนเครื่องนั้น)
4. กลับมาที่แท็บ **สถานะเครื่องพิมพ์** แล้วกด **ทดสอบ Supabase** จากนั้นกดปุ่ม **เริ่มซิงก์สถานะ**
5. สามารถกด **ซ่อนลงถาดระบบ** (System Tray มุมขวาล่าง) เพื่อให้โปรแกรมทำงานเบื้องหลังต่อเนื่องได้

---

## 3. การรันทดสอบและสร้างตัวติดตั้งจากซอร์สโค้ด (ใช้ `.venv` แยกเสมอ)

> **ข้อกำหนดสำคัญ:** ห้ามติดตั้งไลบรารี Python แบบ Global — ใช้ Virtual Environment ภายใน `bambu-monitor\.venv` เท่านั้น

### ขั้นที่ 1: สร้าง `.venv` และติดตั้งแพ็กเกจ
```powershell
python -m venv bambu-monitor\.venv
bambu-monitor\.venv\Scripts\pip.exe install -r bambu-monitor\requirements.txt
```

### ขั้นที่ 2: สร้างไฟล์ไอคอน Votech 3D และรัน Unit Tests
```powershell
bambu-monitor\.venv\Scripts\python.exe bambu-monitor\build\prepare_assets.py
bambu-monitor\.venv\Scripts\python.exe -m py_compile bambu-monitor\*.py bambu-monitor\tests\*.py
bambu-monitor\.venv\Scripts\python.exe -m unittest discover -s bambu-monitor\tests -v
```

### ขั้นที่ 3: เปิดทดลองใช้งานโปรแกรมจาก `.venv`
```powershell
bambu-monitor\.venv\Scripts\python.exe bambu-monitor\app.py
```

### ขั้นที่ 4: สร้าง `.exe` และไฟล์ติดตั้ง `Votech3DMonitor-Setup.exe`
1. ตรวจสอบให้แน่ใจว่าติดตั้ง **Inno Setup 6** แล้ว (สามารถติดตั้งผ่าน `winget install JRSoftware.InnoSetup`)
2. รันสคริปต์ Build อัตโนมัติ:
```bat
bambu-monitor\build\build_exe.bat
```
3. ผลลัพธ์ที่ได้:
   - โปรแกรมพร้อมรันแบบโฟลเดอร์: `bambu-monitor\dist\Votech3DMonitor\Votech3DMonitor.exe`
   - ตัวติดตั้ง Windows สำหรับเครื่องอื่น: **`bambu-monitor\build\output\Votech3DMonitor-Setup.exe`**
