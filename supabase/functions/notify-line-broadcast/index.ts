interface DriveFileRecord {
  fileId?: string;
  fileUrl?: string;
  fileName?: string;
  kind?: string;
}

interface BookingRecord {
  id?: string;
  student_name: string;
  student_class: string;
  project_title: string;
  project_name?: string | null;
  option: 'A' | 'B';
  print_mode?: 'self' | 'teacher' | null;
  requested_date?: string | null;
  requested_start_time?: string | null;
  requested_end_time?: string | null;
  estimated_minutes?: number | null;
  filament_type?: string | null;
  filament_color?: string | null;
  assigned_teacher_name?: string | null;
  assigned_teacher_email?: string | null;
  drive_files?: DriveFileRecord[] | null;
  drive_file_url?: string | null;
  slicer_drive_url?: string | null;
}

function formatShortTime(t?: string | null): string {
  if (!t) return '';
  const m = t.trim().match(/^(\d{2}:\d{2})/);
  return m ? m[1] : '';
}

function formatThaiDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
  }).format(new Date(Date.UTC(y, m - 1, d, 5, 0, 0)));
}

type TokenResult =
  | { ok: true; token: string }
  | { ok: false; status: number; body: Record<string, unknown> };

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

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function resolveLineAccessToken(): Promise<TokenResult> {
  const staticToken = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN')?.trim();
  if (staticToken) {
    return { ok: true, token: staticToken };
  }

  const channelId = Deno.env.get('LINE_CHANNEL_ID')?.trim();
  const channelSecret = Deno.env.get('LINE_CHANNEL_SECRET')?.trim();

  if (!channelId || !channelSecret) {
    console.error(
      '[notify-line-broadcast] Missing LINE credentials: set LINE_CHANNEL_ACCESS_TOKEN or both LINE_CHANNEL_ID and LINE_CHANNEL_SECRET'
    );
    return {
      ok: false,
      status: 500,
      body: {
        error:
          'Missing LINE credentials (LINE_CHANNEL_ACCESS_TOKEN or LINE_CHANNEL_ID + LINE_CHANNEL_SECRET)',
      },
    };
  }

  try {
    const tokenRes = await fetch('https://api.line.me/oauth2/v3/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: channelId,
        client_secret: channelSecret,
      }),
    });

    if (!tokenRes.ok) {
      const responseBody = await tokenRes.text();
      console.error('[notify-line-broadcast] LINE stateless token issuance failed', {
        status: tokenRes.status,
        statusText: tokenRes.statusText,
        responseBody,
      });
      return {
        ok: false,
        status: 502,
        body: {
          error: 'Failed to obtain LINE access token',
          status: tokenRes.status,
        },
      };
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: unknown };
    if (typeof tokenJson.access_token !== 'string' || !tokenJson.access_token.trim()) {
      console.error('[notify-line-broadcast] LINE token response missing access_token');
      return {
        ok: false,
        status: 502,
        body: { error: 'Invalid LINE token response' },
      };
    }

    return { ok: true, token: tokenJson.access_token.trim() };
  } catch (err) {
    console.error('[notify-line-broadcast] Unexpected LINE OAuth error', {
      message: err instanceof Error ? err.message : String(err),
    });
    return {
      ok: false,
      status: 502,
      body: { error: 'Failed to reach LINE OAuth API' },
    };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method Not Allowed' }, 405);
  }

  const webhookSecret = Deno.env.get('WEBHOOK_SECRET')?.trim();
  if (!webhookSecret) {
    console.error('[notify-line-broadcast] Missing WEBHOOK_SECRET environment variable');
    return jsonResponse({ error: 'Server webhook secret is not configured' }, 500);
  }

  const providedSecret = req.headers.get('x-webhook-secret')?.trim() ?? '';
  if (!providedSecret || !timingSafeEqual(providedSecret, webhookSecret)) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const rawBaseUrl = Deno.env.get('APP_BASE_URL')?.trim();
  if (!rawBaseUrl) {
    console.error('[notify-line-broadcast] Missing APP_BASE_URL environment variable');
    return jsonResponse({ error: 'Missing APP_BASE_URL' }, 500);
  }

  const appBaseUrl = rawBaseUrl.replace(/\/+$/, '');

  let payload: { type?: string; table?: string; record?: Partial<BookingRecord> };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const record = payload?.record;
  if (
    !record ||
    typeof record.student_name !== 'string' ||
    typeof record.student_class !== 'string' ||
    typeof record.project_title !== 'string' ||
    (record.option !== 'A' && record.option !== 'B')
  ) {
    return jsonResponse({ error: 'Missing or invalid booking record fields' }, 400);
  }

  const tokenResult = await resolveLineAccessToken();
  if (!tokenResult.ok) {
    return jsonResponse(tokenResult.body, tokenResult.status);
  }

  const optionText =
    record.option === 'A'
      ? record.estimated_minutes
        ? `ทราบเวลาพิมพ์ • ${record.estimated_minutes} นาที`
        : 'ทราบเวลาพิมพ์'
      : 'ประเมินเวลาพิมพ์ • รอประเมินเวลา';

  const printModeText =
    record.option === 'B' && record.print_mode === 'teacher'
      ? 'ให้ครูพิมพ์ให้ • ไม่รับรองเวลาเสร็จตามกำหนด'
      : 'นักเรียนมาพิมพ์ด้วยตนเองตามนัดหมาย';

  const teacherLabel =
    record.assigned_teacher_name?.trim() ||
    record.assigned_teacher_email?.trim() ||
    'ไม่ระบุ';

  const projectLabel = record.project_name?.trim() || '';

  const filamentLabel = record.filament_type?.trim()
    ? record.filament_color?.trim()
      ? `${record.filament_type.trim()} • สี${record.filament_color.trim()}`
      : record.filament_type.trim()
    : '';

  const messageLines = [
    `ผู้รับผิดชอบ: ${teacherLabel}`,
    'Votech 3D แจ้งเตือนคำขอจองคิวใหม่',
    `ชิ้นงาน: ${record.project_title.trim()}`,
    ...(projectLabel ? [`โครงการ/รายวิชา: ${projectLabel}`] : []),
    `ผู้จอง: ${record.student_name.trim()} • ${record.student_class.trim()}`,
    `รูปแบบ: ${optionText}`,
    `การพิมพ์: ${printModeText}`,
  ];

  if (filamentLabel) {
    messageLines.push(`เส้นพลาสติก: ${filamentLabel}`);
  }

  const reqDateText = formatThaiDate(record.requested_date);
  const reqStartText = formatShortTime(record.requested_start_time);
  const reqEndText = formatShortTime(record.requested_end_time);
  if (reqDateText || (reqStartText && reqEndText)) {
    const slot = [
      reqDateText,
      reqStartText && reqEndText ? `${reqStartText} – ${reqEndText} น.` : '',
    ]
      .filter(Boolean)
      .join(' • ');
    messageLines.push(`ช่วงเวลาที่จอง: ${slot}`);
  }

  const driveUrls = Array.isArray(record.drive_files)
    ? record.drive_files
        .map((f) => ({
          name: typeof f?.fileName === 'string' ? f.fileName.trim() : '',
          url: typeof f?.fileUrl === 'string' ? f.fileUrl.trim() : '',
        }))
        .filter((f) => Boolean(f.url))
    : [];

  if (driveUrls.length > 0) {
    driveUrls.forEach((f, idx) => {
      messageLines.push(`ไฟล์ ${idx + 1}${f.name ? ` (${f.name})` : ''}: ${f.url}`);
    });
  } else {
    if (typeof record.drive_file_url === 'string' && record.drive_file_url.trim()) {
      messageLines.push(`ไฟล์โมเดล: ${record.drive_file_url.trim()}`);
    }
    if (typeof record.slicer_drive_url === 'string' && record.slicer_drive_url.trim()) {
      messageLines.push(`ภาพ Slicer: ${record.slicer_drive_url.trim()}`);
    }
  }

  messageLines.push(`ตรวจสอบและอนุมัติ: ${appBaseUrl}/admin`);
  const messageText = messageLines.join('\n');

  try {
    const lineRes = await fetch('https://api.line.me/v2/bot/message/broadcast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenResult.token}`,
      },
      body: JSON.stringify({
        messages: [{ type: 'text', text: messageText }],
      }),
    });

    if (!lineRes.ok) {
      const responseBody = await lineRes.text();
      const lineRequestId = lineRes.headers.get('x-line-request-id') ?? 'unknown';
      console.error('[notify-line-broadcast] LINE API broadcast failed', {
        status: lineRes.status,
        statusText: lineRes.statusText,
        lineRequestId,
        bookingId: record.id ?? null,
        responseBody,
      });

      return jsonResponse(
        {
          error: 'LINE API broadcast failed',
          status: lineRes.status,
          lineRequestId,
        },
        502
      );
    }

    return jsonResponse({ ok: true }, 200);
  } catch (err) {
    console.error('[notify-line-broadcast] Unexpected fetch error', {
      bookingId: record.id ?? null,
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ error: 'Failed to reach LINE Messaging API' }, 502);
  }
});
