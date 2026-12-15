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

function formatThaiDateTime(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

  if (!appsScriptUrl || !appsScriptSecret) {
    return jsonResponse({ error: 'Google Apps Script mail service is not configured' }, 500);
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
  const { data: roleRow } = await supabase
    .from('users_role')
    .select('role')
    .eq('email', callerEmail)
    .maybeSingle();

  if (roleRow?.role !== 'owner' && roleRow?.role !== 'admin') {
    return jsonResponse({ error: 'อนุญาตเฉพาะผู้ดูแลระบบเท่านั้น' }, 403);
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

  const { data: booking, error: fetchErr } = await supabase
    .from('bookings')
    .select(
      'id, student_email, student_name, project_title, option, print_mode, printer_id, start_time, end_time, pickup_code, status'
    )
    .eq('id', bookingId)
    .maybeSingle();

  if (fetchErr || !booking) {
    return jsonResponse({ error: 'ไม่พบรายการจอง' }, 404);
  }

  if (booking.status !== 'approved' || !booking.pickup_code) {
    return jsonResponse({ error: 'รายการนี้ยังไม่ได้รับการอนุมัติหรือไม่มีรหัสรับชิ้นงาน' }, 400);
  }

  const subject = `Votech 3D รหัสยืนยันรับชิ้นงาน: ${booking.pickup_code}`;
  const scheduleText = `${formatThaiDateTime(booking.start_time)} – ${formatThaiDateTime(booking.end_time)}`;
  const isTeacherPrint = booking.option === 'B' && booking.print_mode === 'teacher';
  const printModeLabel = isTeacherPrint
    ? 'ให้ครูพิมพ์ให้ • ไม่รับรองเวลาเสร็จตามกำหนด'
    : 'มาพิมพ์ด้วยตนเองตามวันเวลาที่จอง';

  const textBody = [
    `สวัสดี ${booking.student_name}`,
    '',
    'คำขอจองคิวพิมพ์ 3 มิติของท่านได้รับการอนุมัติแล้ว',
    `ชิ้นงาน: ${booking.project_title}`,
    `การดำเนินการพิมพ์: ${printModeLabel}`,
    `เครื่องพิมพ์: เครื่องที่ ${booking.printer_id ?? '-'}`,
    `ช่วงเวลาพิมพ์: ${scheduleText}`,
    '',
    `รหัสยืนยันรับชิ้นงาน: ${booking.pickup_code}`,
    isTeacherPrint
      ? 'กรณีให้ครูพิมพ์ให้ ระบบไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด กรุณาแสดงรหัสนี้ต่อครูผู้ดูแลเมื่อมารับชิ้นงาน'
      : 'กรุณามาใช้เครื่องพิมพ์ด้วยตนเองตามวันเวลาที่กำหนด และแสดงรหัสนี้ต่อครูผู้ดูแลเมื่อรับชิ้นงานเพื่อปิดงาน',
    '',
    'Votech 3D',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: 'Google Sans', 'Noto Sans Thai', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; color: #0f172a;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px;">
        <h2 style="margin: 0 0 8px; font-size: 20px; color: #1d4ed8;">Votech 3D</h2>
        <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">สวัสดี <strong>${escapeHtml(booking.student_name)}</strong> คำขอจองคิวพิมพ์ 3 มิติของท่านได้รับการอนุมัติแล้ว</p>
        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 16px; text-align: center; margin: 16px 0;">
          <div style="font-size: 12px; color: #1e40af; font-weight: 600;">รหัสยืนยันรับชิ้นงาน</div>
          <div style="font-size: 28px; font-weight: 800; letter-spacing: 0.08em; color: #1d4ed8; margin-top: 4px;">${escapeHtml(booking.pickup_code)}</div>
        </div>
        <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
          <tr><td style="padding: 4px 0; color: #64748b;">ชิ้นงาน</td><td style="padding: 4px 0; font-weight: 600;">${escapeHtml(booking.project_title)}</td></tr>
          <tr><td style="padding: 4px 0; color: #64748b;">การดำเนินการพิมพ์</td><td style="padding: 4px 0; font-weight: 600;">${escapeHtml(printModeLabel)}</td></tr>
          <tr><td style="padding: 4px 0; color: #64748b;">เครื่องพิมพ์</td><td style="padding: 4px 0; font-weight: 600;">เครื่องที่ ${booking.printer_id ?? '-'}</td></tr>
          <tr><td style="padding: 4px 0; color: #64748b;">เวลาพิมพ์</td><td style="padding: 4px 0; font-weight: 600;">${escapeHtml(scheduleText)}</td></tr>
        </table>
        <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">${
          isTeacherPrint
            ? 'กรณีให้ครูพิมพ์ให้ ระบบไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด กรุณาแสดงรหัสนี้ต่อครูผู้ดูแลเมื่อมารับชิ้นงาน'
            : 'กรุณามาใช้เครื่องพิมพ์ด้วยตนเองตามวันและเวลาที่กำหนด และแสดงรหัสนี้ต่อครูผู้ดูแลเมื่อรับชิ้นงานเพื่อปิดงาน'
        }</p>
      </div>
    </div>
  `.trim();

  try {
    const gasRes = await fetch(appsScriptUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'sendEmail',
        secret: appsScriptSecret,
        to: booking.student_email,
        subject,
        textBody,
        htmlBody,
      }),
    });

    const rawText = await gasRes.text();
    let parsed: { ok?: boolean; error?: string } | null = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!gasRes.ok || !parsed?.ok) {
      console.error('[send-pickup-email] Apps Script mail failed', {
        status: gasRes.status,
        bookingId,
        error: parsed?.error ?? rawText.slice(0, 300),
      });
      return jsonResponse({ error: 'ส่งอีเมลรหัสรับชิ้นงานไม่สำเร็จ' }, 502);
    }

    return jsonResponse({ ok: true, to: booking.student_email, pickupCode: booking.pickup_code }, 200);
  } catch (err) {
    console.error('[send-pickup-email] Unexpected error', {
      bookingId,
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ error: 'ไม่สามารถเชื่อมต่อบริการส่งอีเมลได้' }, 502);
  }
});
