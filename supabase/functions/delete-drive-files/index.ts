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

  let bookingId = '';
  try {
    const body = (await req.json()) as { bookingId?: string };
    bookingId = String(body?.bookingId ?? '').trim();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  if (!bookingId) {
    return jsonResponse({ error: 'Missing bookingId' }, 400);
  }

  const [{ data: booking, error: fetchErr }, { data: roleRow }] = await Promise.all([
    supabase
      .from('bookings')
      .select('id, user_id, status, drive_file_id, slicer_drive_file_id, file_path, slicer_image_path')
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
  const isAdmin = roleRow?.role === 'admin';
  const isOwnerDeletable =
    booking.user_id === userData.user.id && OWNER_DELETABLE_STATUSES.has(booking.status);

  if (!isAdmin && !isOwnerDeletable) {
    return jsonResponse({ error: 'ไม่มีสิทธิ์ลบไฟล์ของรายการนี้' }, 403);
  }

  const driveFileIds = [booking.drive_file_id, booking.slicer_drive_file_id]
    .map((id) => (typeof id === 'string' ? id.trim() : ''))
    .filter(Boolean);

  let deletedDriveIds: string[] = [];
  let skippedDriveIds: Array<{ fileId: string; reason: string }> = [];

  if (driveFileIds.length > 0) {
    if (!appsScriptUrl || !appsScriptSecret) {
      return jsonResponse({ error: 'Google Apps Script cleanup service is not configured' }, 500);
    }

    try {
      const gasRes = await fetch(appsScriptUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          secret: appsScriptSecret,
          fileIds: driveFileIds,
        }),
      });

      const rawText = await gasRes.text();
      let parsed: {
        ok?: boolean;
        deleted?: string[];
        skipped?: Array<{ fileId: string; reason: string }>;
        error?: string;
      } | null = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      if (!gasRes.ok || !parsed?.ok) {
        console.error('[delete-drive-files] Apps Script delete failed', {
          status: gasRes.status,
          bookingId,
          error: parsed?.error ?? rawText.slice(0, 300),
        });
        return jsonResponse({ error: 'ลบไฟล์ใน Google Drive ไม่สำเร็จ' }, 502);
      }

      deletedDriveIds = Array.isArray(parsed.deleted) ? parsed.deleted : [];
      skippedDriveIds = Array.isArray(parsed.skipped) ? parsed.skipped : [];
    } catch (err) {
      console.error('[delete-drive-files] Unexpected error calling Apps Script', {
        bookingId,
        message: err instanceof Error ? err.message : String(err),
      });
      return jsonResponse({ error: 'ไม่สามารถเชื่อมต่อบริการลบไฟล์ Google Drive ได้' }, 502);
    }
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

  return jsonResponse(
    {
      ok: true,
      deletedCount: deletedDriveIds.length,
      skippedCount: skippedDriveIds.length,
    },
    200
  );
});
