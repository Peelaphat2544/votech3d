import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB (safe for Apps Script Base64 payload)
const ALLOWED_MODEL_EXTS = new Set(['stl', 'gcode']);
const ALLOWED_SLICER_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

async function cancelBodyAndJson(
  req: Request,
  body: Record<string, unknown>,
  status: number
): Promise<Response> {
  if (req.body && !req.bodyUsed) {
    try {
      await req.body.cancel();
    } catch {
      // Ignore stream cancel errors
    }
  }
  return jsonResponse(body, status);
}

function getSupabaseAuthKey(): string | null {
  const anon = Deno.env.get('SUPABASE_ANON_KEY')?.trim();
  if (anon) return anon;

  const publishableJson = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')?.trim();
  if (publishableJson) {
    try {
      const parsed = JSON.parse(publishableJson) as Record<string, string>;
      if (parsed.default) return parsed.default;
    } catch {
      // fall through
    }
  }

  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? null;
}

function sanitizeSegment(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .replace(/[/\\]+/g, '-')
    .replace(/[:*?"<>|]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[_-]+|[_-]+$/g, '');

  return cleaned || fallback;
}

function formatDriveFileName(
  studentName: string,
  classroom: string,
  projectTitle: string,
  ext: string
): string {
  const safeStudent = sanitizeSegment(studentName, 'student');
  const safeClass = sanitizeSegment(classroom, 'class');
  const safeProject = sanitizeSegment(projectTitle, 'model');
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  return `${safeStudent}_${safeClass}_${safeProject}.${safeExt}`;
}

/**
 * Fast chunked Base64 encoder (chunk size is a multiple of 3 and safely below
 * V8 argument limits so 25 MB files encode within Supabase Edge CPU limits).
 */
function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 24_576; // 3 * 8_192
  const parts: string[] = [];

  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    const end = Math.min(offset + CHUNK_SIZE, bytes.length);
    const chunk = bytes.subarray(offset, end);
    parts.push(btoa(String.fromCharCode(...chunk)));
  }

  return parts.join('');
}

async function signRollbackToken(
  secret: string,
  userId: string,
  fileId: string,
  expiresAtMs: number
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const message = `${userId}:${fileId}:${expiresAtMs}`;
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${expiresAtMs}.${hex}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return await cancelBodyAndJson(req, { error: 'Method Not Allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const authKey = getSupabaseAuthKey();
  const appsScriptUrl = Deno.env.get('GOOGLE_APPS_SCRIPT_URL')?.trim();
  const appsScriptSecret = Deno.env.get('APPS_SCRIPT_SECRET')?.trim();

  if (!supabaseUrl || !authKey) {
    console.error('[upload-to-drive] Missing SUPABASE_URL or auth API key');
    return await cancelBodyAndJson(req, { error: 'Server authentication is not configured' }, 500);
  }

  if (!appsScriptUrl || !appsScriptSecret) {
    console.error('[upload-to-drive] Missing GOOGLE_APPS_SCRIPT_URL or APPS_SCRIPT_SECRET');
    return await cancelBodyAndJson(
      req,
      { error: 'Google Drive upload service is not configured' },
      500
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token) {
    return await cancelBodyAndJson(req, { error: 'กรุณาเข้าสู่ระบบก่อนอัปโหลดไฟล์' }, 401);
  }

  const supabase = createClient(supabaseUrl, authKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user) {
    return await cancelBodyAndJson(req, { error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, 401);
  }

  const email = (userData.user.email ?? '').toLowerCase();
  if (!email.endsWith('@psuwit.ac.th')) {
    return await cancelBodyAndJson(req, { error: 'อนุญาตเฉพาะบัญชี @psuwit.ac.th เท่านั้น' }, 403);
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch (err) {
    console.error('[upload-to-drive] Failed to parse FormData payload', {
      contentType: req.headers.get('content-type') ?? '',
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ error: 'รูปแบบข้อมูลอัปโหลดไม่ถูกต้อง' }, 400);
  }

  const fileEntry = formData.get('file');
  const kind = String(formData.get('kind') ?? 'model').trim();
  const studentName = String(formData.get('student_name') ?? '').trim();
  const classroom = String(formData.get('classroom') ?? '').trim();
  const projectTitle = String(formData.get('project_title') ?? '').trim();

  if (!(fileEntry instanceof File)) {
    return jsonResponse({ error: 'ไม่พบไฟล์ที่ต้องการอัปโหลด' }, 400);
  }

  if (!studentName || !classroom || !projectTitle) {
    return jsonResponse({ error: 'กรุณาระบุชื่อผู้จอง ห้องเรียน และชื่อชิ้นงานให้ครบถ้วน' }, 400);
  }

  if (fileEntry.size <= 0) {
    return jsonResponse({ error: 'ไฟล์ที่เลือกไม่มีข้อมูล' }, 400);
  }

  if (fileEntry.size > MAX_FILE_SIZE_BYTES) {
    return jsonResponse({ error: 'ขนาดไฟล์ต้องไม่เกิน 25 MB' }, 413);
  }

  const ext = fileEntry.name.split('.').pop()?.toLowerCase() ?? '';
  if (kind === 'slicer') {
    if (!ALLOWED_SLICER_EXTS.has(ext)) {
      return jsonResponse({ error: 'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP' }, 400);
    }
  } else if (kind === 'model') {
    if (!ALLOWED_MODEL_EXTS.has(ext)) {
      return jsonResponse({ error: 'ไฟล์โมเดลรองรับเฉพาะ .stl หรือ .gcode' }, 400);
    }
  } else {
    return jsonResponse({ error: 'ประเภทไฟล์ไม่ถูกต้อง' }, 400);
  }

  const fileName = formatDriveFileName(studentName, classroom, projectTitle, ext);
  const mimeType =
    fileEntry.type ||
    (ext === 'png'
      ? 'image/png'
      : ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'webp'
          ? 'image/webp'
          : 'application/octet-stream');

  try {
    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    const base64Data = uint8ArrayToBase64(bytes);

    const gasRes = await fetch(appsScriptUrl, {
      method: 'POST',
      redirect: 'follow',
      signal: AbortSignal.timeout(90_000),
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'upload',
        secret: appsScriptSecret,
        fileName,
        mimeType,
        base64Data,
      }),
    });

    const rawText = await gasRes.text();
    let parsed: { ok?: boolean; fileId?: string; fileUrl?: string; error?: string } | null = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!gasRes.ok || !parsed?.ok || !parsed.fileId || !parsed.fileUrl) {
      console.error('[upload-to-drive] Google Apps Script upload failed', {
        status: gasRes.status,
        statusText: gasRes.statusText,
        error: parsed?.error ?? rawText.slice(0, 300),
      });
      return jsonResponse(
        { error: 'อัปโหลดไฟล์ไปยัง Google Drive ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' },
        502
      );
    }

    const rollbackToken = await signRollbackToken(
      appsScriptSecret,
      userData.user.id,
      parsed.fileId,
      Date.now() + 15 * 60 * 1000
    );

    return jsonResponse(
      {
        fileId: parsed.fileId,
        fileUrl: parsed.fileUrl,
        fileName,
        rollbackToken,
      },
      200
    );
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error('[upload-to-drive] Unexpected upload error', {
      name: err instanceof Error ? err.name : 'Unknown',
      message: err instanceof Error ? err.message : String(err),
    });
    if (isTimeout) {
      return jsonResponse({ error: 'Google Drive ตอบสนองช้ากว่าปกติ กรุณาลองใหม่อีกครั้ง' }, 504);
    }
    return jsonResponse({ error: 'ไม่สามารถเชื่อมต่อบริการจัดเก็บไฟล์ได้' }, 502);
  }
});
