# คู่มือการติดตั้งและตั้งค่า Votech 3D

คู่มือนี้ครอบคลุมการตั้งค่า **Google Drive Resumable Upload** ผ่าน OAuth2 (`init-drive-upload`), **Google Apps Script Web App** (`apps-script/Code.gs`) สำหรับส่งอีเมลแจ้งเตือน และ **LINE Messaging API Broadcast** ผ่าน Supabase Secrets

---

## ส่วนที่ 1: ตั้งค่า Google Drive OAuth2 สำหรับ Resumable Upload (สูงสุด 50 MB / 10 ไฟล์)

> **หลักความปลอดภัย:** เบราว์เซอร์จะขอสิทธิ์เปิดเซสชันผ่าน Supabase Edge Function `init-drive-upload` เท่านั้น เพื่อซ่อน `GOOGLE_DRIVE_CLIENT_SECRET` และ `GOOGLE_DRIVE_REFRESH_TOKEN` ไว้ฝั่งเซิร์ฟเวอร์ จากนั้นเบราว์เซอร์จึงสตรีมไฟล์ตรงไปยัง `uploadUrl` ของ Google Drive โดยรองรับไฟล์ละไม่เกิน `50 MB` สูงสุด `10 ไฟล์` ต่อคำขอ และตั้งชื่อไฟล์เป็น `{student_name}_{classroom}_{project_title}_{index}.{ext}` อัตโนมัติ

### ขั้นตอนที่ 1: เตรียมโฟลเดอร์ Google Drive
1. เปิด Google Drive ด้วยบัญชีครูผู้ดูแลหรือบัญชี Google Workspace `@psuwit.ac.th`
2. สร้างโฟลเดอร์ปลายทาง เช่น `Votech 3D Uploads`
3. คัดลอก **Folder ID** จากท้าย URL:
   `https://drive.google.com/drive/folders/<GOOGLE_DRIVE_FOLDER_ID>`

### ขั้นตอนที่ 2: สร้าง OAuth2 Client และขอ Refresh Token
1. ไปที่ [Google Cloud Console](https://console.cloud.google.com/) และเปิดใช้งาน **Google Drive API**
2. ในเมนู **APIs & Services → OAuth consent screen** กำหนดประเภทเป็น External หรือ Internal และเพิ่ม Test User ด้วยอีเมลเจ้าของโฟลเดอร์ Drive
3. ใน **Credentials → Create Credentials → OAuth client ID** เลือก **Web application** และเพิ่ม `https://developers.google.com/oauthplayground` ใน Authorized redirect URIs
4. คัดลอก **Client ID** และ **Client Secret**
5. เปิด [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/):
   - กดไอคอนฟันเฟืองมุมขวาบน แล้วเลือก **Use your own OAuth credentials** จากนั้นกรอก Client ID และ Client Secret
   - ช่อง Scope เลือก `https://www.googleapis.com/auth/drive.file` หรือ `https://www.googleapis.com/auth/drive` แล้วกด **Authorize APIs**
   - กด **Exchange authorization code for tokens** เพื่อรับค่า **Refresh token**

---

## ส่วนที่ 2: ตั้งค่า Google Apps Script Web App (ส่งอีเมลและสำรองลบไฟล์ Drive)

1. ไปที่ [script.google.com](https://script.google.com) แล้วสร้างโปรเจกต์ใหม่ เช่น `Votech 3D Mailer`
2. ลบโค้ดตัวอย่างใน `Code.gs` แล้ววางโค้ดทั้งหมดจาก [apps-script/Code.gs](apps-script/Code.gs)
3. ในเมนู **Project Settings → Script Properties** เพิ่ม 2 ค่า:
   - `DRIVE_FOLDER_ID` = `<GOOGLE_DRIVE_FOLDER_ID>`
   - `APPS_SCRIPT_SECRET` = `<APPS_SCRIPT_SECRET>` รหัสลับสุ่มที่ตั้งเอง (ต้องตรงกับ Supabase Secrets)
4. กด **Deploy → New deployment → Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. กด **Deploy** → **Authorize access** และคัดลอก **Web app URL** (`https://script.google.com/.../exec`)

---

## ส่วนที่ 3: ตั้งค่า Supabase Secrets และ Deploy Edge Functions

### 1. ตั้งค่า Secrets สำหรับ Google Drive Resumable Upload & Apps Script Mailer
```bash
supabase secrets set --project-ref <SUPABASE_PROJECT_REF> \
  GOOGLE_DRIVE_CLIENT_ID="<GOOGLE_DRIVE_CLIENT_ID>" \
  GOOGLE_DRIVE_CLIENT_SECRET="<GOOGLE_DRIVE_CLIENT_SECRET>" \
  GOOGLE_DRIVE_REFRESH_TOKEN="<GOOGLE_DRIVE_REFRESH_TOKEN>" \
  GOOGLE_DRIVE_FOLDER_ID="<GOOGLE_DRIVE_FOLDER_ID>" \
  GOOGLE_DRIVE_SHARE_MODE="domain" \
  GOOGLE_APPS_SCRIPT_URL="<GOOGLE_APPS_SCRIPT_URL>" \
  APPS_SCRIPT_SECRET="<APPS_SCRIPT_SECRET>"
```
*(หมายเหตุ: `GOOGLE_DRIVE_SHARE_MODE` ใช้ `"domain"` สำหรับ Google Workspace `@psuwit.ac.th` หรือ `"anyone"` เพื่อให้ผู้รับลิงก์เปิดดูได้ทุกบัญชี)*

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
*(หากใช้ Long-lived Token สามารถตั้ง `LINE_CHANNEL_ACCESS_TOKEN="<LINE_CHANNEL_ACCESS_TOKEN>"` แทนคู่ `LINE_CHANNEL_ID`/`LINE_CHANNEL_SECRET` ได้)*

### 3. Deploy Edge Functions
```bash
supabase functions deploy init-drive-upload --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy delete-drive-files --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy send-booking-email --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy send-estimate-email --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy send-pickup-email --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy notify-line-broadcast --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
supabase functions deploy cleanup-retention --project-ref <SUPABASE_PROJECT_REF> --no-verify-jwt
```
*(Edge Functions ที่เรียกจากเบราว์เซอร์ใช้ `--no-verify-jwt` เพื่อให้ `OPTIONS` CORS preflight ผ่านได้ และตรวจสอบ Supabase JWT + อีเมล `@psuwit.ac.th` + สิทธิ์ผู้ดูแลภายในตัวฟังก์ชัน)*

### 4. ตั้งค่า Supabase Vault สำหรับ Database Trigger & Cron
รันใน **Supabase Dashboard → SQL Editor**:
```sql
SELECT vault.create_secret('https://<SUPABASE_PROJECT_REF>.supabase.co', 'supabase_url');
SELECT vault.create_secret('<WEBHOOK_SECRET>', 'webhook_secret');
SELECT vault.create_secret('<CRON_SECRET>', 'cron_secret');
```

---

## ส่วนที่ 4: การรันเว็บ Frontend ในเครื่อง

1. คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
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
