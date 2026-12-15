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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatThaiDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
  }).format(new Date(Date.UTC(y, m - 1, d, 5, 0, 0)));
}

function isWeekendYmd(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dow = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
  return dow === 0 || dow === 6;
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
    .select('role, full_name')
    .eq('email', callerEmail)
    .maybeSingle();

  if (roleRow?.role !== 'owner' && roleRow?.role !== 'admin') {
    return jsonResponse({ error: 'อนุญาตเฉพาะผู้ดูแลระบบเท่านั้น' }, 403);
  }

  let body: {
    bookingId?: string;
    estimatedMinutes?: number;
    printDate?: string;
    pickupDate?: string;
    note?: string;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400);
  }

  const bookingId = String(body.bookingId ?? '').trim();
  const estimatedMinutes = Number(body.estimatedMinutes ?? 0);
  const printDate = String(body.printDate ?? '').trim();
  const pickupDate = String(body.pickupDate ?? '').trim();
  const extraNote = String(body.note ?? '').trim();

  if (!bookingId || !Number.isFinite(estimatedMinutes) || estimatedMinutes <= 0 || !printDate || !pickupDate) {
    return jsonResponse(
      { error: 'กรุณาระบุระยะเวลาพิมพ์ วันที่กำหนดพิมพ์ และวันที่นัดรับชิ้นงานให้ครบถ้วน' },
      400
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(printDate) || !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) {
    return jsonResponse({ error: 'รูปแบบวันที่ไม่ถูกต้อง' }, 400);
  }

  if (isWeekendYmd(printDate) || isWeekendYmd(pickupDate)) {
    return jsonResponse({ error: 'ไม่สามารถกำหนดวันเสาร์หรือวันอาทิตย์ได้' }, 400);
  }

  const { data: booking, error: fetchErr } = await supabase
    .from('bookings')
    .select(
      'id, student_email, student_name, student_class, project_title, option, print_mode, filament_type, filament_color, assigned_teacher_name, pickup_code'
    )
    .eq('id', bookingId)
    .maybeSingle();

  if (fetchErr || !booking) {
    return jsonResponse({ error: 'ไม่พบรายการจอง' }, 404);
  }

  const nowIso = new Date().toISOString();
  const { error: updateErr } = await supabase
    .from('bookings')
    .update({
      estimated_minutes: Math.round(estimatedMinutes),
      estimated_print_date: printDate,
      estimated_pickup_date: pickupDate,
      estimate_sent_at: nowIso,
    })
    .eq('id', bookingId);

  if (updateErr) {
    return jsonResponse({ error: updateErr.message }, 400);
  }

  const teacherDisplay =
    roleRow?.full_name?.trim() || booking.assigned_teacher_name?.trim() || callerEmail;
  const printDateLabel = formatThaiDate(printDate);
  const pickupDateLabel = formatThaiDate(pickupDate);
  const filamentDisplay = booking.filament_type
    ? booking.filament_color
      ? `${booking.filament_type} (${booking.filament_color})`
      : booking.filament_type
    : 'ไม่ระบุ';
  const subject = `Votech 3D แจ้งผลการประเมินเวลาพิมพ์และกำหนดรับชิ้นงาน: ${booking.project_title}`;

  const textBody = [
    `สวัสดี ${booking.student_name}`,
    '',
    'ครูผู้ดูแลได้ประเมินเวลาพิมพ์สำหรับคำขอจองโหมดประเมินเวลาพิมพ์ของท่านเรียบร้อยแล้ว',
    `ชื่อชิ้นงาน: ${booking.project_title}`,
    `ชั้น / ห้อง: ${booking.student_class}`,
    `เส้นพลาสติก: ${filamentDisplay}`,
    `ระยะเวลาพิมพ์โดยประมาณ: ${Math.round(estimatedMinutes)} นาที`,
    `วันที่กำหนดพิมพ์: ${printDateLabel}`,
    `วันที่นัดรับชิ้นงาน: ${pickupDateLabel}`,
    `ผู้ประเมิน: ${teacherDisplay}`,
    extraNote ? `หมายเหตุจากครูผู้ดูแล: ${extraNote}` : '',
    '',
    booking.pickup_code ? `รหัสยืนยันรับชิ้นงาน: ${booking.pickup_code}` : '',
    'กรุณาตรวจสอบรายละเอียดและนำรหัสยืนยันรับชิ้นงานมาแสดงต่อครูผู้ดูแลในวันที่นัดรับชิ้นงาน',
    '',
    'Votech 3D',
  ]
    .filter(Boolean)
    .join('\n');

  const htmlBody = `
    <div style="font-family: 'Google Sans', 'Noto Sans Thai', Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; color: #0f172a;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px;">
        <h2 style="margin: 0 0 8px; font-size: 20px; color: #1d4ed8;">Votech 3D</h2>
        <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">สวัสดี <strong>${escapeHtml(booking.student_name)}</strong> ครูผู้ดูแลได้ประเมินเวลาพิมพ์และกำหนดนัดหมายสำหรับชิ้นงานของท่านแล้ว</p>
        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 14px 16px; margin: 16px 0;">
          <div style="font-size: 13px; color: #1e40af; font-weight: 700;">กำหนดการพิมพ์และรับชิ้นงาน</div>
          <div style="margin-top: 8px; font-size: 14px; color: #0f172a;">
            <div>ระยะเวลาพิมพ์โดยประมาณ: <strong>${Math.round(estimatedMinutes)} นาที</strong></div>
            <div style="margin-top: 4px;">วันที่กำหนดพิมพ์: <strong>${escapeHtml(printDateLabel)}</strong></div>
            <div style="margin-top: 4px;">วันที่นัดรับชิ้นงาน: <strong style="color: #1d4ed8;">${escapeHtml(pickupDateLabel)}</strong></div>
          </div>
        </div>
        <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
          <tr><td style="padding: 5px 0; color: #64748b;">ชื่อชิ้นงาน</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(booking.project_title)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">ชั้น / ห้อง</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(booking.student_class)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">เส้นพลาสติก</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(filamentDisplay)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">ครูผู้ประเมิน</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(teacherDisplay)}</td></tr>
          ${booking.pickup_code ? `<tr><td style="padding: 5px 0; color: #64748b;">รหัสยืนยันรับชิ้นงาน</td><td style="padding: 5px 0; font-weight: 700; color: #1d4ed8;">${escapeHtml(booking.pickup_code)}</td></tr>` : ''}
        </table>
        ${
          extraNote
            ? `<div style="margin-top: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; font-size: 12px; color: #334155;"><strong>หมายเหตุจากครูผู้ดูแล:</strong> ${escapeHtml(extraNote)}</div>`
            : ''
        }
        <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">กรุณาตรวจสอบสถานะในหน้างานของฉันและนำรหัสยืนยันมาแสดงต่อครูผู้ดูแลในวันที่นัดรับชิ้นงาน</p>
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
      console.error('[send-estimate-email] Apps Script mail failed', {
        status: gasRes.status,
        bookingId,
        error: parsed?.error ?? rawText.slice(0, 300),
      });
      return jsonResponse({ error: 'ส่งอีเมลแจ้งผลประเมินเวลาไม่สำเร็จ' }, 502);
    }

    return jsonResponse(
      { ok: true, to: booking.student_email, estimateSentAt: nowIso },
      200
    );
  } catch (err) {
    console.error('[send-estimate-email] Unexpected error', {
      bookingId,
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ error: 'ไม่สามารถเชื่อมต่อบริการส่งอีเมลได้' }, 502);
  }
});
