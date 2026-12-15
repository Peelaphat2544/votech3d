import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per file (Resumable Upload)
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

function getSupabaseAuthKey(): string | null {
  const anon = Deno.env.get('SUPABASE_ANON_KEY')?.trim();
  if (anon) return anon;

  const publishableJson = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')?.trim();
  if (publishableJson) {
    try {
      const parsed = JSON.parse(publishableJson) as Record<string, string>;
      if (parsed.default) return parsed.default;
    } catch {
      // ignore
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

function formatIndexedDriveFileName(
  studentName: string,
  classroom: string,
  projectTitle: string,
  ext: string,
  index: number
): string {
  const safeStudent = sanitizeSegment(studentName, 'student');
  const safeClass = sanitizeSegment(classroom, 'class');
  const safeProject = sanitizeSegment(projectTitle, 'model');
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const safeIndex = Number.isFinite(index) && index >= 1 ? Math.floor(index) : 1;
  return `${safeStudent}_${safeClass}_${safeProject}_${safeIndex}.${safeExt}`;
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

async function getGoogleAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const tokenText = await tokenRes.text();
  let tokenJson: { access_token?: string; error?: string; error_description?: string } | null = null;
  try {
    tokenJson = JSON.parse(tokenText);
  } catch {
    tokenJson = null;
  }

  if (!tokenRes.ok || !tokenJson?.access_token) {
    console.error('[init-drive-upload] Google OAuth2 token exchange failed', {
      status: tokenRes.status,
      error: tokenJson?.error ?? tokenText.slice(0, 200),
      description: tokenJson?.error_description ?? '',
    });
    throw new Error('ไม่สามารถยืนยันตัวตนกับ Google Drive ได้ กรุณาติดต่อผู้ดูแลระบบ');
  }

  return tokenJson.access_token;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const authKey = getSupabaseAuthKey();
  const clientId = Deno.env.get('GOOGLE_DRIVE_CLIENT_ID')?.trim();
  const clientSecret = Deno.env.get('GOOGLE_DRIVE_CLIENT_SECRET')?.trim();
  const refreshToken = Deno.env.get('GOOGLE_DRIVE_REFRESH_TOKEN')?.trim();
  const folderId =
    Deno.env.get('GOOGLE_DRIVE_FOLDER_ID')?.trim() ||
    Deno.env.get('DRIVE_FOLDER_ID')?.trim() ||
    '';
  const shareMode = (Deno.env.get('GOOGLE_DRIVE_SHARE_MODE')?.trim() || 'domain').toLowerCase();
  const rollbackSigningSecret =
    Deno.env.get('APPS_SCRIPT_SECRET')?.trim() || clientSecret || '';

  if (!supabaseUrl || !authKey) {
    return jsonResponse({ error: 'Server authentication is not configured' }, 500);
  }

  if (!clientId || !clientSecret || !refreshToken) {
    return jsonResponse(
      {
        error:
          'ยังไม่ได้ตั้งค่า Google Drive OAuth2 Secrets (GOOGLE_DRIVE_CLIENT_ID / CLIENT_SECRET / REFRESH_TOKEN)',
      },
      500
    );
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token) {
    return jsonResponse({ error: 'กรุณาเข้าสู่ระบบก่อนอัปโหลดไฟล์' }, 401);
  }

  const supabase = createClient(supabaseUrl, authKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user) {
    return jsonResponse({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, 401);
  }

  const email = (userData.user.email ?? '').toLowerCase();
  if (!email.endsWith('@psuwit.ac.th')) {
    return jsonResponse({ error: 'อนุญาตเฉพาะบัญชี @psuwit.ac.th เท่านั้น' }, 403);
  }

  let body: {
    action?: 'init' | 'finalize';
    kind?: 'model' | 'slicer';
    option?: 'A' | 'B';
    studentName?: string;
    classroom?: string;
    projectTitle?: string;
    originalFileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    fileIndex?: number;
    fileId?: string;
  };

  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'รูปแบบข้อมูลคำขอไม่ถูกต้อง' }, 400);
  }

  const action = body.action === 'finalize' ? 'finalize' : 'init';

  try {
    const accessToken = await getGoogleAccessToken(clientId, clientSecret, refreshToken);

    if (action === 'finalize') {
      const fileId = String(body.fileId ?? '').trim();
      if (!fileId) {
        return jsonResponse({ error: 'ไม่พบรหัสไฟล์ที่ต้องการยืนยันสิทธิ์' }, 400);
      }

      // Apply read-only permission so teachers can open directly from LINE & Admin panel
      const permissionBody =
        shareMode === 'anyone'
          ? { role: 'reader', type: 'anyone' }
          : { role: 'reader', type: 'domain', domain: 'psuwit.ac.th' };

      const permRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?supportsAllDrives=true`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(permissionBody),
        }
      );

      if (!permRes.ok && shareMode !== 'anyone') {
        // Fallback to anyone-with-link reader if Workspace domain policy differs from uploader account domain
        await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?supportsAllDrives=true`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ role: 'reader', type: 'anyone' }),
          }
        );
      }

      const metaRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,webViewLink,size&supportsAllDrives=true`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      let fileUrl = `https://drive.google.com/file/d/${fileId}/view`;
      if (metaRes.ok) {
        const metaJson = (await metaRes.json()) as { webViewLink?: string };
        if (metaJson?.webViewLink) {
          fileUrl = metaJson.webViewLink;
        }
      }

      const rollbackToken = rollbackSigningSecret
        ? await signRollbackToken(rollbackSigningSecret, userData.user.id, fileId, Date.now() + 30 * 60 * 1000)
        : undefined;

      return jsonResponse({ fileId, fileUrl, rollbackToken }, 200);
    }

    // action === 'init'
    const kind = body.kind === 'slicer' ? 'slicer' : 'model';
    const option = body.option === 'B' ? 'B' : 'A';
    const studentName = String(body.studentName ?? '').trim();
    const classroom = String(body.classroom ?? '').trim();
    const projectTitle = String(body.projectTitle ?? '').trim();
    const originalFileName = String(body.originalFileName ?? '').trim();
    const sizeBytes = Number(body.sizeBytes ?? 0);
    const fileIndex = Number(body.fileIndex ?? 1);

    if (!studentName || !classroom || !projectTitle || !originalFileName) {
      return jsonResponse({ error: 'กรุณาระบุข้อมูลผู้จองและชื่อไฟล์ให้ครบถ้วน' }, 400);
    }

    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      return jsonResponse({ error: 'ไฟล์ที่เลือกไม่มีข้อมูล' }, 400);
    }

    if (sizeBytes > MAX_FILE_SIZE_BYTES) {
      return jsonResponse({ error: 'ขนาดไฟล์ต้องไม่เกิน 50 MB' }, 413);
    }

    if (!Number.isFinite(fileIndex) || fileIndex < 1 || fileIndex > 10) {
      return jsonResponse({ error: 'สามารถแนบไฟล์ได้สูงสุด 10 ไฟล์ต่อคำขอ' }, 400);
    }

    const ext = originalFileName.split('.').pop()?.toLowerCase() ?? '';
    if (kind === 'slicer') {
      if (!ALLOWED_SLICER_EXTS.has(ext)) {
        return jsonResponse({ error: 'ภาพ Slicer รองรับเฉพาะ PNG, JPG หรือ WEBP' }, 400);
      }
    } else if (option === 'A') {
      if (!ALLOWED_MODEL_EXTS.has(ext)) {
        return jsonResponse({ error: 'โหมดทราบเวลาพิมพ์รองรับเฉพาะไฟล์ .stl หรือ .gcode' }, 400);
      }
    } else if (ext !== 'stl') {
      return jsonResponse({ error: 'โหมดประเมินเวลาพิมพ์รองรับเฉพาะไฟล์ .stl เท่านั้น' }, 400);
    }

    const fileName = formatIndexedDriveFileName(studentName, classroom, projectTitle, ext, fileIndex);
    const mimeType =
      String(body.mimeType ?? '').trim() ||
      (ext === 'png'
        ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'webp'
            ? 'image/webp'
            : 'application/octet-stream');

    const initHeaders: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType,
      'X-Upload-Content-Length': String(Math.round(sizeBytes)),
    };

    const requestOrigin = req.headers.get('origin')?.trim();
    if (requestOrigin) {
      initHeaders.Origin = requestOrigin;
    }

    const driveMetadata: Record<string, unknown> = {
      name: fileName,
      mimeType,
    };
    if (folderId) {
      driveMetadata.parents = [folderId];
    }

    const initRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
      {
        method: 'POST',
        headers: initHeaders,
        body: JSON.stringify(driveMetadata),
      }
    );

    const uploadUrl = initRes.headers.get('location')?.trim() ?? '';
    if (!initRes.ok || !uploadUrl) {
      const errBody = await initRes.text();
      console.error('[init-drive-upload] Failed to initiate resumable session', {
        status: initRes.status,
        error: errBody.slice(0, 300),
      });
      return jsonResponse(
        { error: 'ไม่สามารถเตรียมพื้นที่อัปโหลดบน Google Drive ได้ กรุณาลองใหม่อีกครั้ง' },
        502
      );
    }

    return jsonResponse({ uploadUrl, fileName, mimeType }, 200);
  } catch (err) {
    console.error('[init-drive-upload] Unexpected error', {
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อบริการ Google Drive ได้' },
      502
    );
  }
});
