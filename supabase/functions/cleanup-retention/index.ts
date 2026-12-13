import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const DAY_MS = 86_400_000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const REJECTED_RETENTION_BUSINESS_DAYS = 5;

/**
 * Adds N business days (Monday–Friday, excluding Saturday & Sunday) in Asia/Bangkok (UTC+7).
 */
function addBusinessDaysBangkok(start: Date, businessDays: number): Date {
  let cursorMs = start.getTime() + BANGKOK_OFFSET_MS;
  let remainingMs = businessDays * DAY_MS;

  while (remainingMs > 0) {
    const dayOfWeek = new Date(cursorMs).getUTCDay(); // 0=Sun, 6=Sat in Asia/Bangkok
    const dayStartMs = Math.floor(cursorMs / DAY_MS) * DAY_MS;
    const nextDayStartMs = dayStartMs + DAY_MS;

    if (dayOfWeek === 0 || dayOfWeek === 6) {
      cursorMs = nextDayStartMs;
      continue;
    }

    const availableTodayMs = nextDayStartMs - cursorMs;
    if (remainingMs <= availableTodayMs) {
      cursorMs += remainingMs;
      remainingMs = 0;
    } else {
      remainingMs -= availableTodayMs;
      cursorMs = nextDayStartMs;
    }
  }

  return new Date(cursorMs - BANGKOK_OFFSET_MS);
}

function hasElapsedBusinessDays(
  startIso: string | null | undefined,
  businessDays: number,
  now: Date
): boolean {
  if (!startIso) return false;
  const parsed = new Date(startIso);
  if (Number.isNaN(parsed.getTime())) return false;
  return now.getTime() >= addBusinessDaysBangkok(parsed, businessDays).getTime();
}

async function trashDriveFiles(fileIds: string[]): Promise<number> {
  const appsScriptUrl = Deno.env.get('GOOGLE_APPS_SCRIPT_URL')?.trim();
  const appsScriptSecret = Deno.env.get('APPS_SCRIPT_SECRET')?.trim();
  const uniqueIds = Array.from(new Set(fileIds.map((id) => id.trim()).filter(Boolean)));
  if (!appsScriptUrl || !appsScriptSecret || uniqueIds.length === 0) {
    return 0;
  }

  try {
    const res = await fetch(appsScriptUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete',
        secret: appsScriptSecret,
        fileIds: uniqueIds,
        ...(uniqueIds.length === 1 ? { fileId: uniqueIds[0] } : {}),
      }),
    });
    const text = await res.text();
    const parsed = JSON.parse(text) as { ok?: boolean; deleted?: string[] | boolean; error?: string };
    if (res.ok && parsed.ok) {
      return Array.isArray(parsed.deleted) ? parsed.deleted.length : uniqueIds.length;
    }

    // Backwards-compatibility fallback for older Apps Script v1
    if (uniqueIds.length > 1 && parsed?.error?.toLowerCase().includes('missing fileid')) {
      let trashed = 0;
      for (const fileId of uniqueIds) {
        const singleRes = await fetch(appsScriptUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'delete',
            secret: appsScriptSecret,
            fileId,
          }),
        });
        const singleText = await singleRes.text();
        try {
          const singleParsed = JSON.parse(singleText) as { ok?: boolean };
          if (singleRes.ok && singleParsed.ok) trashed += 1;
        } catch {
          // ignore
        }
      }
      return trashed;
    }

    console.error('[cleanup-retention] Failed to trash Drive files', {
      count: uniqueIds.length,
      status: res.status,
      error: parsed?.error ?? text.slice(0, 200),
    });
  } catch (err) {
    console.error('[cleanup-retention] Error trashing Drive files', {
      count: uniqueIds.length,
      message: err instanceof Error ? err.message : String(err),
    });
  }
  return 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const cronSecret = Deno.env.get('CRON_SECRET')?.trim();
  if (!cronSecret || req.headers.get('x-cron-secret')?.trim() !== cronSecret) {
    return new Response('Unauthorized', { status: 401 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const rawRetention = Number(Deno.env.get('STORAGE_RETENTION_DAYS') ?? '14');
  const retentionDays = Math.min(30, Math.max(14, Number.isFinite(rawRetention) ? rawRetention : 14));

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const now = new Date();
  const fileCutoff = new Date(now.getTime() - retentionDays * DAY_MS).toISOString();
  const rowCutoff = new Date(now.getTime() - 180 * DAY_MS).toISOString();

  // 1. Delete Storage & Drive files 14-30d post-completion (keep booking row)
  const { data: expiredFileRows, error: fetchFilesErr } = await supabase
    .from('bookings')
    .select('id, file_path, slicer_image_path, drive_file_id, slicer_drive_file_id')
    .eq('status', 'completed')
    .lt('completed_at', fileCutoff)
    .is('files_deleted_at', null);

  if (fetchFilesErr) {
    return new Response(JSON.stringify({ error: fetchFilesErr.message }), { status: 500 });
  }

  let deletedStorageFilesCount = 0;
  let trashedDriveFilesCount = 0;

  for (const row of expiredFileRows ?? []) {
    const storagePaths = [row.file_path, row.slicer_image_path].filter((p): p is string => Boolean(p));
    if (storagePaths.length > 0) {
      const { error: rmErr } = await supabase.storage.from('3d-models').remove(storagePaths);
      if (!rmErr) deletedStorageFilesCount += storagePaths.length;
    }

    const driveIds = [row.drive_file_id, row.slicer_drive_file_id].filter((id): id is string => Boolean(id));
    trashedDriveFilesCount += await trashDriveFiles(driveIds);

    await supabase
      .from('bookings')
      .update({
        file_path: null,
        slicer_image_path: null,
        drive_file_id: null,
        drive_file_url: null,
        slicer_drive_file_id: null,
        slicer_drive_url: null,
        files_deleted_at: now.toISOString(),
      })
      .eq('id', row.id);
  }

  // 2. Delete rejected bookings after 5 business days (Mon-Fri Asia/Bangkok) since rejected_at
  //    (mirror trigger automatically removes deleted bookings from booking_queue_public)
  const { data: rejectedRows, error: fetchRejectedErr } = await supabase
    .from('bookings')
    .select('id, rejected_at, created_at, file_path, slicer_image_path, drive_file_id, slicer_drive_file_id')
    .eq('status', 'rejected');

  if (fetchRejectedErr) {
    return new Response(JSON.stringify({ error: fetchRejectedErr.message }), { status: 500 });
  }

  const expiredRejectedIds: string[] = [];
  const rejectedStoragePaths: string[] = [];
  const rejectedDriveIds: string[] = [];

  for (const row of rejectedRows ?? []) {
    const referenceTimestamp = row.rejected_at ?? row.created_at;
    if (!hasElapsedBusinessDays(referenceTimestamp, REJECTED_RETENTION_BUSINESS_DAYS, now)) {
      continue;
    }
    expiredRejectedIds.push(row.id);
    if (row.file_path) rejectedStoragePaths.push(row.file_path);
    if (row.slicer_image_path) rejectedStoragePaths.push(row.slicer_image_path);
    if (row.drive_file_id) rejectedDriveIds.push(row.drive_file_id);
    if (row.slicer_drive_file_id) rejectedDriveIds.push(row.slicer_drive_file_id);
  }

  if (rejectedStoragePaths.length > 0) {
    const { error: rmErr } = await supabase.storage.from('3d-models').remove(rejectedStoragePaths);
    if (!rmErr) deletedStorageFilesCount += rejectedStoragePaths.length;
  }
  trashedDriveFilesCount += await trashDriveFiles(rejectedDriveIds);

  if (expiredRejectedIds.length > 0) {
    await supabase.from('bookings').delete().in('id', expiredRejectedIds);
  }

  // 3. Delete booking rows older than 180 days (and any remaining Storage/Drive files)
  const { data: oldRows, error: fetchOldErr } = await supabase
    .from('bookings')
    .select('id, file_path, slicer_image_path, drive_file_id, slicer_drive_file_id')
    .lt('created_at', rowCutoff);

  if (fetchOldErr) {
    return new Response(JSON.stringify({ error: fetchOldErr.message }), { status: 500 });
  }

  const oldIds: string[] = [];
  const oldStoragePaths: string[] = [];
  const oldDriveIds: string[] = [];

  for (const row of oldRows ?? []) {
    oldIds.push(row.id);
    if (row.file_path) oldStoragePaths.push(row.file_path);
    if (row.slicer_image_path) oldStoragePaths.push(row.slicer_image_path);
    if (row.drive_file_id) oldDriveIds.push(row.drive_file_id);
    if (row.slicer_drive_file_id) oldDriveIds.push(row.slicer_drive_file_id);
  }

  if (oldStoragePaths.length > 0) {
    const { error: rmErr } = await supabase.storage.from('3d-models').remove(oldStoragePaths);
    if (!rmErr) deletedStorageFilesCount += oldStoragePaths.length;
  }
  trashedDriveFilesCount += await trashDriveFiles(oldDriveIds);

  if (oldIds.length > 0) {
    await supabase.from('bookings').delete().in('id', oldIds);
  }

  return new Response(
    JSON.stringify({
      ok: true,
      retentionDays,
      rejectedBusinessDays: REJECTED_RETENTION_BUSINESS_DAYS,
      cleanedFileBookings: expiredFileRows?.length ?? 0,
      deletedRejectedRows: expiredRejectedIds.length,
      deletedStorageFilesCount,
      trashedDriveFilesCount,
      deletedOldRows: oldIds.length,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
