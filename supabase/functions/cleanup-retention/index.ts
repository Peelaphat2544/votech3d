import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

async function trashDriveFiles(fileIds: string[]): Promise<number> {
  const appsScriptUrl = Deno.env.get('GOOGLE_APPS_SCRIPT_URL')?.trim();
  const appsScriptSecret = Deno.env.get('APPS_SCRIPT_SECRET')?.trim();
  if (!appsScriptUrl || !appsScriptSecret || fileIds.length === 0) {
    return 0;
  }

  let trashedCount = 0;
  for (const fileId of fileIds) {
    try {
      const res = await fetch(appsScriptUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'delete',
          secret: appsScriptSecret,
          fileId,
        }),
      });
      const text = await res.text();
      const parsed = JSON.parse(text) as { ok?: boolean };
      if (res.ok && parsed.ok) {
        trashedCount += 1;
      } else {
        console.error('[cleanup-retention] Failed to trash Drive file', {
          fileId,
          status: res.status,
        });
      }
    } catch (err) {
      console.error('[cleanup-retention] Error trashing Drive file', {
        fileId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return trashedCount;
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

  const fileCutoff = new Date(Date.now() - retentionDays * 86_400_000).toISOString();
  const rowCutoff = new Date(Date.now() - 180 * 86_400_000).toISOString();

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
        files_deleted_at: new Date().toISOString(),
      })
      .eq('id', row.id);
  }

  // 2. Delete booking rows older than 180 days (and any remaining Storage/Drive files)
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
    await supabase.storage.from('3d-models').remove(oldStoragePaths);
  }
  trashedDriveFilesCount += await trashDriveFiles(oldDriveIds);

  if (oldIds.length > 0) {
    await supabase.from('bookings').delete().in('id', oldIds);
  }

  return new Response(
    JSON.stringify({
      ok: true,
      retentionDays,
      cleanedFileBookings: expiredFileRows?.length ?? 0,
      deletedStorageFilesCount,
      trashedDriveFilesCount,
      deletedOldRows: oldIds.length,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
