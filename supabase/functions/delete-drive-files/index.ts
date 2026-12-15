import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

async function verifyRollbackToken(
  secret: string,
  userId: string,
  fileId: string,
  token: string
): Promise<boolean> {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const expiresAtMs = Number(token.slice(0, dotIdx));
  const providedHex = token.slice(dotIdx + 1);
  if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs || !providedHex) {
    return false;
  }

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
  const expectedHex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
  return timingSafeEqual(providedHex, expectedHex);
}

function isAlreadyDeletedDriveError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('no item with the given id') ||
    lower.includes('not found') ||
    lower.includes('cannot find') ||
    lower.includes('file not found')
  );
}

async function callAppsScriptDelete(
  appsScriptUrl: string,
  payload: Record<string, unknown>
): Promise<{
  httpStatus: number;
  ok: boolean;
  deletedCount: number;
  skippedCount: number;
  error?: string;
}> {
  const gasRes = await fetch(appsScriptUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const rawText = await gasRes.text();
  let parsed: {
    ok?: boolean;
    deleted?: string[] | boolean;
    skipped?: Array<{ fileId: string; reason: string }>;
    error?: string;
  } | null = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = null;
  }

  if (gasRes.ok && parsed?.ok) {
    const deletedCount = Array.isArray(parsed.deleted)
      ? parsed.deleted.length
      : parsed.deleted
        ? 1
        : 0;
    const skippedCount = Array.isArray(parsed.skipped) ? parsed.skipped.length : 0;
    return { httpStatus: gasRes.status, ok: true, deletedCount, skippedCount };
  }

  return {
    httpStatus: gasRes.status,
    ok: false,
    deletedCount: 0,
    skippedCount: 0,
    error: parsed?.error ?? rawText.slice(0, 300),
  };
}

async function trashFilesInAppsScript(
  appsScriptUrl: string,
  appsScriptSecret: string,
  fileIds: string[],
  contextId: string
): Promise<
  | { ok: true; deletedCount: number; skippedCount: number }
  | { ok: false; status: number; error: string }
> {
  try {
    // 1. Try batch delete (passing fileId too when single file so both v1 & v2 Apps Script work)
    const batchPayload: Record<string, unknown> = {
      action: 'delete',
      secret: appsScriptSecret,
      fileIds,
      ...(fileIds.length === 1 ? { fileId: fileIds[0] } : {}),
    };

    const batchRes = await callAppsScriptDelete(appsScriptUrl, batchPayload);
    if (batchRes.ok) {
      return {
        ok: true,
        deletedCount: batchRes.deletedCount,
        skippedCount: batchRes.skippedCount,
      };
    }

    // Treat already-deleted single file as skipped success
    if (fileIds.length === 1 && batchRes.error && isAlreadyDeletedDriveError(batchRes.error)) {
      return { ok: true, deletedCount: 0, skippedCount: 1 };
    }

    // 2. Backwards-compatibility fallback for older Apps Script v1 (expects single `fileId`)
    if (
      fileIds.length > 1 &&
      batchRes.error &&
      batchRes.error.toLowerCase().includes('missing fileid')
    ) {
      let deletedCount = 0;
      let skippedCount = 0;
      for (const fileId of fileIds) {
        const singleRes = await callAppsScriptDelete(appsScriptUrl, {
          action: 'delete',
          secret: appsScriptSecret,
          fileId,
        });
        if (singleRes.ok) {
          deletedCount += 1;
        } else if (singleRes.error && isAlreadyDeletedDriveError(singleRes.error)) {
          skippedCount += 1;
        } else {
          console.error('[delete-drive-files] Apps Script single-file delete failed', {
            status: singleRes.httpStatus,
            contextId,
            fileId,
            error: singleRes.error,
          });
          return {
            ok: false,
            status: 502,
            error: 'ลบไฟล์ใน Google Drive ไม่สำเร็จ',
          };
        }
      }
      return { ok: true, deletedCount, skippedCount };
    }

    console.error('[delete-drive-files] Apps Script delete failed', {
      status: batchRes.httpStatus,
      contextId,
      error: batchRes.error,
    });
    return {
      ok: false,
      status: 502,
      error: 'ลบไฟล์ใน Google Drive ไม่สำเร็จ',
    };
  } catch (err) {
    console.error('[delete-drive-files] Unexpected error calling Apps Script', {
      contextId,
      message: err instanceof Error ? err.message : String(err),
    });
    return {
      ok: false,
      status: 502,
      error: 'ไม่สามารถเชื่อมต่อบริการลบไฟล์ Google Drive ได้',
    };
  }
}

function collectDriveFileIds(booking: {
  drive_files?: unknown;
  drive_file_id?: string | null;
  slicer_drive_file_id?: string | null;
}): string[] {
  const ids = new Set<string>();
  if (Array.isArray(booking.drive_files)) {
    for (const item of booking.drive_files) {
      if (item && typeof item === 'object' && typeof (item as { fileId?: unknown }).fileId === 'string') {
        const clean = (item as { fileId: string }).fileId.trim();
        if (clean) ids.add(clean);
      }
    }
  }
  if (typeof booking.drive_file_id === 'string' && booking.drive_file_id.trim()) {
    ids.add(booking.drive_file_id.trim());
  }
  if (typeof booking.slicer_drive_file_id === 'string' && booking.slicer_drive_file_id.trim()) {
    ids.add(booking.slicer_drive_file_id.trim());
  }
  return Array.from(ids);
}

async function trashFilesViaDriveOAuth(
  fileIds: string[],
  contextId: string
): Promise<{ ok: true; deletedCount: number; skippedCount: number } | null> {
  const clientId = Deno.env.get('GOOGLE_DRIVE_CLIENT_ID')?.trim();
  const clientSecret = Deno.env.get('GOOGLE_DRIVE_CLIENT_SECRET')?.trim();
  const refreshToken = Deno.env.get('GOOGLE_DRIVE_REFRESH_TOKEN')?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    return null;
  }

  try {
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
    if (!tokenRes.ok) return null;
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson?.access_token) return null;

    let deletedCount = 0;
    let skippedCount = 0;
    for (const fileId of fileIds) {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ trashed: true }),
        }
      );
      if (res.ok) {
        deletedCount += 1;
      } else if (res.status === 404) {
        skippedCount += 1;
      } else {
        const errText = await res.text();
        console.error('[delete-drive-files] OAuth Drive trash warning', {
          contextId,
          fileId,
          status: res.status,
          error: errText.slice(0, 200),
        });
        return null;
      }
    }
    return { ok: true, deletedCount, skippedCount };
  } catch {
    return null;
  }
}

async function trashDriveFiles(
  appsScriptUrl: string | undefined,
  appsScriptSecret: string | undefined,
  fileIds: string[],
  contextId: string
): Promise<
  | { ok: true; deletedCount: number; skippedCount: number }
  | { ok: false; status: number; error: string }
> {
  const oauthResult = await trashFilesViaDriveOAuth(fileIds, contextId);
  if (oauthResult) {
    return oauthResult;
  }
  if (!appsScriptUrl || !appsScriptSecret) {
    return {
      ok: false,
      status: 500,
      error: 'ยังไม่ได้ตั้งค่าบริการลบไฟล์ Google Drive (OAuth2 หรือ Apps Script)',
    };
  }
  return trashFilesInAppsScript(appsScriptUrl, appsScriptSecret, fileIds, contextId);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  const appsScriptUrl = Deno.env.get('GOOGLE_APPS_SCRIPT_URL')?.trim();
  const appsScriptSecret = Deno.env.get('APPS_SCRIPT_SECRET')?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server configuration missing' }, 500);
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!token) {
    return jsonResponse({ error: 'กรุณาเข้าสู่ระบบก่อน' }, 401);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);
  if (userErr || !userData?.user?.email) {
    return jsonResponse({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, 401);
  }

  const callerEmail = userData.user.email.toLowerCase();
  if (!callerEmail.endsWith('@psuwit.ac.th')) {
    return jsonResponse({ error: 'อนุญาตเฉพาะบัญชี @psuwit.ac.th เท่านั้น' }, 403);
  }

  let body: {
    bookingId?: string;
    rollbackFiles?: Array<{ fileId?: string; rollbackToken?: string }>;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const rollbackSigningSecret =
    Deno.env.get('APPS_SCRIPT_SECRET')?.trim() ||
    Deno.env.get('GOOGLE_DRIVE_CLIENT_SECRET')?.trim() ||
    '';

  // Mode A: Rollback orphaned uploads from a failed submission using HMAC-signed tokens
  if (Array.isArray(body?.rollbackFiles) && body.rollbackFiles.length > 0) {
    if (!rollbackSigningSecret) {
      return jsonResponse({ error: 'Google Drive rollback service is not configured' }, 500);
    }

    const verifiedIds: string[] = [];
    for (const entry of body.rollbackFiles.slice(0, 10)) {
      const fileId = String(entry?.fileId ?? '').trim();
      const rollbackToken = String(entry?.rollbackToken ?? '').trim();
      if (!fileId || !rollbackToken) continue;
      const valid = await verifyRollbackToken(
        rollbackSigningSecret,
        userData.user.id,
        fileId,
        rollbackToken
      );
      if (valid) {
        verifiedIds.push(fileId);
      }
    }

    if (verifiedIds.length === 0) {
      return jsonResponse({ error: 'โทเค็นสำหรับยกเลิกไฟล์ไม่ถูกต้องหรือหมดอายุ' }, 403);
    }

    const result = await trashDriveFiles(
      appsScriptUrl,
      appsScriptSecret,
      verifiedIds,
      `rollback:${userData.user.id}`
    );
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status);
    }

    return jsonResponse(
      {
        ok: true,
        deletedCount: result.deletedCount,
        skippedCount: result.skippedCount,
      },
      200
    );
  }

  // Mode B: Delete Drive & legacy Storage files for an existing booking row
  const bookingId = String(body?.bookingId ?? '').trim();
  if (!bookingId) {
    return jsonResponse({ error: 'Missing bookingId' }, 400);
  }

  const [{ data: booking, error: fetchErr }, { data: roleRow }] = await Promise.all([
    supabase
      .from('bookings')
      .select(
        'id, user_id, status, drive_files, drive_file_id, slicer_drive_file_id, file_path, slicer_image_path'
      )
      .eq('id', bookingId)
      .maybeSingle(),
    supabase
      .from('users_role')
      .select('role')
      .eq('email', callerEmail)
      .maybeSingle(),
  ]);

  if (fetchErr || !booking) {
    return jsonResponse({ error: 'ไม่พบรายการจอง' }, 404);
  }

  const OWNER_DELETABLE_STATUSES = new Set(['pending', 'rejected', 'completed', 'picked_up']);
  const isAdmin = roleRow?.role === 'owner' || roleRow?.role === 'admin';
  const isOwnerDeletable =
    booking.user_id === userData.user.id && OWNER_DELETABLE_STATUSES.has(booking.status);

  if (!isAdmin && !isOwnerDeletable) {
    return jsonResponse({ error: 'ไม่มีสิทธิ์ลบไฟล์ของรายการนี้' }, 403);
  }

  const driveFileIds = collectDriveFileIds(booking);

  let deletedCount = 0;
  let skippedCount = 0;

  if (driveFileIds.length > 0) {
    const result = await trashDriveFiles(
      appsScriptUrl,
      appsScriptSecret,
      driveFileIds,
      bookingId
    );
    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status);
    }
    deletedCount = result.deletedCount;
    skippedCount = result.skippedCount;
  }

  // Also remove any legacy Storage files if present
  const legacyPaths = [booking.file_path, booking.slicer_image_path].filter(
    (p): p is string => typeof p === 'string' && p.trim().length > 0
  );
  if (legacyPaths.length > 0) {
    const { error: rmErr } = await supabase.storage.from('3d-models').remove(legacyPaths);
    if (rmErr) {
      console.error('[delete-drive-files] Legacy storage cleanup warning', {
        bookingId,
        message: rmErr.message,
      });
    }
  }

  // Clear Drive & Storage references on the booking row and stamp files_deleted_at
  const { error: updateErr } = await supabase
    .from('bookings')
    .update({
      drive_files: [],
      drive_file_id: null,
      drive_file_url: null,
      slicer_drive_file_id: null,
      slicer_drive_url: null,
      file_path: null,
      slicer_image_path: null,
      files_deleted_at: new Date().toISOString(),
    })
    .eq('id', bookingId);

  if (updateErr) {
    console.error('[delete-drive-files] Failed to update booking metadata', {
      bookingId,
      message: updateErr.message,
    });
    return jsonResponse({ error: 'อัปเดตสถานะการลบไฟล์ไม่สำเร็จ' }, 500);
  }

  return jsonResponse({ ok: true, deletedCount, skippedCount }, 200);
});
