# คู่มือการติดตั้งและตั้งค่า Votech 3D

คู่มือนี้ครอบคลุมการตั้งค่า **Google Apps Script Web App** สำหรับจัดเก็บไฟล์โมเดล 3 มิติและภาพ Slicer ลง **Google Drive** ผ่าน Supabase Edge Function (`upload-to-drive`) รวมถึงการตั้งค่า Supabase Secrets และ LINE Messaging API

---

## ส่วนที่ 1: ตั้งค่า Google Drive ผ่าน Google Apps Script Web App

> **หลักความปลอดภัย:** เบราว์เซอร์จะ**ไม่เรียก** Apps Script URL โดยตรง แต่ส่งไฟล์ไปยัง Supabase Edge Function `upload-to-drive` ก่อน เพื่อตรวจ JWT ของผู้ใช้ `@psuwit.ac.th`, ตรวจขนาดไฟล์ `<= 25 MB`, ตั้งชื่อไฟล์เป็น `{student_name}_{classroom}_{project_title}.{ext}` และซ่อน `APPS_SCRIPT_SECRET` ไว้ฝั่งเซิร์ฟเวอร์

### ขั้นตอนที่ 1: เตรียมโฟลเดอร์ Google Drive
1. เปิด Google Drive ด้วยบัญชีครูผู้ดูแล (แนะนำบัญชี Google Workspace `@psuwit.ac.th` เพื่อให้ใช้สิทธิ์แชร์ระดับโดเมนได้)
2. สร้างโฟลเดอร์ปลายทาง เช่น `Votech 3D Uploads`
3. เปิดเข้าไปในโฟลเดอร์แล้วคัดลอก **Folder ID** จากท้าย URL:
   `https://drive.google.com/drive/folders/<DRIVE_FOLDER_ID>`

### ขั้นตอนที่ 2: สร้างโปรเจกต์ Google Apps Script และวางโค้ด
1. ไปที่ [script.google.com](https://script.google.com) แล้วกด **New project**
2. ตั้งชื่อโปรเจกต์ เช่น `Votech 3D Drive Uploader`
3. ลบโค้ดตัวอย่างในไฟล์ `Code.gs` แล้วคัดลอกเนื้อหาทั้งหมดจาก [apps-script/Code.gs](apps-script/Code.gs) ไปวางแทน
4. ตรวจสอบค่าคงที่ `SHARE_ACCESS_MODE` ที่ด้านบนของ `Code.gs`:
   - ใช้ `'DOMAIN_WITH_LINK'` หาก Deploy ด้วยบัญชี `@psuwit.ac.th` (อนุญาตเฉพาะคนในโรงเรียนเปิดดูผ่านลิงก์)
   - ใช้ `'ANYONE_WITH_LINK'` หาก Deploy ด้วยบัญชี `@gmail.com` ทั่วไป (สิทธิ์เปิดดูเท่านั้น)
5. กดบันทึก (`Ctrl + S`)

### ขั้นตอนที่ 3: ตั้งค่า Script Properties (ห้ามใส่ค่าความลับในโค้ด)
1. ในเมนูด้านซ้ายของ Apps Script คลิก **Project Settings** (ไอคอนฟันเฟือง)
2. เลื่อนลงไปที่หัวข้อ **Script Properties** แล้วกด **Add script property** เพื่อเพิ่ม 2 ค่า:
   - `DRIVE_FOLDER_ID` = `<DRIVE_FOLDER_ID>` จากขั้นตอนที่ 1
   - `APPS_SCRIPT_SECRET` = `<APPS_SCRIPT_SECRET>` รหัสลับสุ่มยาวที่ตั้งเอง (ต้องตรงกับค่าที่จะใส่ใน Supabase Secrets)
3. กด **Save script properties**

### ขั้นตอนที่ 4: Deploy เป็น Web App
1. มุมขวาบนคลิก **Deploy** → **New deployment**
2. คลิกไอคอนฟันเฟืองข้าง Select type → เลือก **Web app**
3. ตั้งค่าดังนี้:
   - **Description:** `Votech 3D Uploader v1`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. กด **Deploy** → กด **Authorize access** และอนุญาตสิทธิ์ Google Drive และ Gmail/MailApp ให้เรียบร้อย
5. คัดลอก **Web app URL** (ขึ้นต้นด้วย `https://script.google.com/macros/s/.../exec`) เก็บไว้ใช้ในส่วนที่ 2

> **หมายเหตุเมื่อแก้ไขโค้ด `Code.gs` ในอนาคต:** ต้องกด **Deploy → Manage deployments → แก้ไข (ไอคอนดินสอ) → Version: New version → Deploy** เสมอเพื่อให้โค้ดใหม่มีผลบน URL เดิม

---

## ส่วนที่ 2: ตั้งค่า Supabase Secrets และ Deploy Edge Functions

### 1. ตั้งค่า Secrets สำหรับ Google Drive Upload
```bash
supabase secrets set --project-ref <SUPABASE_PROJECT_REF> \
  GOOGLE_APPS_SCRIPT_URL="<GOOGLE_APPS_SCRIPT_URL>" \
  APPS_SCRIPT_SECRET="<APPS_SCRIPT_SECRET>"
```

### 2. ตั้งค่า Secrets สำหรับ LINE Messaging API Broadcast & Retention Cleanup
```bash
supabase secrets set --project-ref <SUPABASE_PROJECT_REF> \
  LINE_CHANNEL_ID="<LINE_CHANNEL_ID>" \
  LINE_CHANNEL_SECRET="<LINE_CHANNEL_SECRET>" \
  APP_BASE_URL="<APP_BASE_URL>" \
  WEBHOOK_SECRET="<WEBHOOK_SECRET>" \
  CRON_SECRET="<CRON_SECRET>" \
  STORAGE_RETENTION_DAYS="14"
```
*(หากใช้ Long-lived Token แทน สามารถตั้ง `LINE_CHANNEL_ACCESS_TOKEN="<LINE_CHANNEL_ACCESS_TOKEN>"` แทนคู่ `LINE_CHANNEL_ID`/`LINE_CHANNEL_SECRET` ได้)*

### 3. Deploy Edge Functions
```bash
supabase functions deploy upload-to-drive --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy delete-drive-files --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy send-booking-email --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy send-pickup-email --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy notify-line-broadcast --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy cleanup-retention --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
```
*(หมายเหตุ: Edge Functions ที่เรียกจากเบราว์เซอร์ใช้ `--no-verify-jwt` เพื่อให้ `OPTIONS` CORS preflight ผ่านได้ และตรวจสอบ Supabase JWT + อีเมล `@psuwit.ac.th` + สิทธิ์เจ้าของ/ผู้ดูแลระบบอย่างเข้มงวดภายในตัวฟังก์ชันเอง)*

### 4. ตั้งค่า Supabase Vault สำหรับ Database Trigger & Cron
รันใน **Supabase Dashboard → SQL Editor**:
```sql
SELECT vault.create_secret('https://<SUPABASE_PROJECT_REF>.supabase.co', 'supabase_url');
SELECT vault.create_secret('<WEBHOOK_SECRET>', 'webhook_secret');
SELECT vault.create_secret('<CRON_SECRET>', 'cron_secret');
```

---

## ส่วนที่ 3: การรันเว็บ Frontend ในเครื่อง

1. คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY` (Publishable Key)
2. ติดตั้งแพ็กเกจและรัน Dev Server:
```bash
npm install
npm run dev
```
3. รัน Unit Tests และ Build เพื่อตรวจสอบความพร้อม:
```bash
npm test
npx tsc --noEmit
npm run build
```
