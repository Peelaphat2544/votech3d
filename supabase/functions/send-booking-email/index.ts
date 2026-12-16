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

function formatShortTime(t?: string | null): string {
  if (!t) return '';
  const m = t.trim().match(/^(\d{2}:\d{2})/);
  return m ? m[1] : '';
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

  const { data: booking, error: fetchErr } = await supabase
    .from('bookings')
    .select(
      'id, user_id, student_email, student_name, student_class, project_title, project_name, option, print_mode, requested_date, requested_start_time, requested_end_time, estimated_minutes, filament_type, filament_color, assigned_teacher_email, assigned_teacher_name, drive_files, drive_file_url, slicer_drive_url, pickup_code'
    )
    .eq('id', bookingId)
    .maybeSingle();

  if (fetchErr || !booking) {
    return jsonResponse({ error: 'ไม่พบรายการจอง' }, 404);
  }

  // Only the booking owner or an admin can trigger confirmation email
  if (booking.user_id !== userData.user.id) {
    const { data: roleRow } = await supabase
      .from('users_role')
      .select('role')
      .eq('email', callerEmail)
      .maybeSingle();

    if (roleRow?.role !== 'owner' && roleRow?.role !== 'admin') {
      return jsonResponse({ error: 'ไม่มีสิทธิ์เข้าถึงรายการจองนี้' }, 403);
    }
  }

  if (!booking.pickup_code) {
    return jsonResponse({ error: 'ไม่พบรหัสยืนยันรับชิ้นงาน' }, 400);
  }

  const optionLabel = booking.option === 'A' ? 'ทราบเวลาพิมพ์' : 'ประเมินเวลาพิมพ์';
  const isTeacherPrint = booking.option === 'B' && booking.print_mode === 'teacher';
  const printModeLabel = isTeacherPrint
    ? 'ให้ครูพิมพ์ให้ • ไม่รับรองเวลาเสร็จตามกำหนด'
    : 'มาพิมพ์ด้วยตนเองตามวันเวลาที่จอง';
  const teacherDisplay =
    booking.assigned_teacher_name?.trim() ||
    booking.assigned_teacher_email?.trim() ||
    'ไม่ระบุ';
  const projectDisplay = booking.project_name?.trim() || '';
  const filamentDisplay = booking.filament_type?.trim()
    ? booking.filament_color?.trim()
      ? `${booking.filament_type.trim()} • สี${booking.filament_color.trim()}`
      : booking.filament_type.trim()
    : 'ไม่ระบุ';
  const requestedDateLabel = formatThaiDate(booking.requested_date);
  const startHHMM = formatShortTime(booking.requested_start_time);
  const endHHMM = formatShortTime(booking.requested_end_time);
  const requestedSlotLabel =
    startHHMM && endHHMM
      ? `${requestedDateLabel} • ${startHHMM} – ${endHHMM} น.`
      : requestedDateLabel;
  const subject = `Votech 3D ยืนยันคำขอจองคิว • รหัส ${booking.pickup_code}`;

  const textBody = [
    `สวัสดี ${booking.student_name}`,
    '',
    'ระบบ Votech 3D ได้รับคำขอจองคิวพิมพ์ 3 มิติของท่านเรียบร้อยแล้ว',
    `ชื่อชิ้นงาน: ${booking.project_title}`,
    ...(projectDisplay ? [`โครงการ/รายวิชา: ${projectDisplay}`] : []),
    `ชั้น / ห้อง: ${booking.student_class}`,
    `รูปแบบการจอง: ${optionLabel}`,
    `การดำเนินการพิมพ์: ${printModeLabel}`,
    `เส้นพลาสติก: ${filamentDisplay}`,
    `ครูผู้รับผิดชอบ: ${teacherDisplay}`,
    `วันและช่วงเวลาที่จอง: ${requestedSlotLabel}`,
    '',
    `รหัสยืนยันรับชิ้นงานของท่าน: ${booking.pickup_code}`,
    isTeacherPrint
      ? 'หมายเหตุ: กรณีให้ครูพิมพ์ให้ ระบบไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด กรุณาเก็บรหัสนี้ไว้เพื่อแสดงต่อครูผู้ดูแลเมื่อมารับชิ้นงาน'
      : 'กรุณามาใช้งานเครื่องพิมพ์ด้วยตนเองตามวันและเวลาที่ได้รับการอนุมัติ และเก็บรหัสนี้ไว้แสดงต่อครูผู้ดูแลเมื่อปิดงานรับชิ้นงาน',
    '',
    'Votech 3D',
  ].join('\n');

  const htmlBody = `
    <div style="font-family: 'Google Sans', 'Noto Sans Thai', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; color: #0f172a;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px;">
        <h2 style="margin: 0 0 8px; font-size: 20px; color: #1d4ed8;">Votech 3D</h2>
        <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">สวัสดี <strong>${escapeHtml(booking.student_name)}</strong> ระบบได้รับคำขอจองคิวพิมพ์ 3 มิติของท่านเรียบร้อยแล้ว</p>
        <div style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 16px; text-align: center; margin: 16px 0;">
          <div style="font-size: 12px; color: #1e40af; font-weight: 600;">รหัสยืนยันรับชิ้นงาน</div>
          <div style="font-size: 30px; font-weight: 800; letter-spacing: 0.16em; color: #1d4ed8; margin-top: 6px;">${escapeHtml(booking.pickup_code)}</div>
        </div>
        <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
          <tr><td style="padding: 5px 0; color: #64748b;">ชื่อชิ้นงาน</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(booking.project_title)}</td></tr>
          ${
            projectDisplay
              ? `<tr><td style="padding: 5px 0; color: #64748b;">โครงการ/รายวิชา</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(projectDisplay)}</td></tr>`
              : ''
          }
          <tr><td style="padding: 5px 0; color: #64748b;">ชั้น / ห้อง</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(booking.student_class)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">รูปแบบการจอง</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(optionLabel)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">การดำเนินการพิมพ์</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(printModeLabel)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">เส้นพลาสติก</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(filamentDisplay)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">ครูผู้รับผิดชอบ</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(teacherDisplay)}</td></tr>
          <tr><td style="padding: 5px 0; color: #64748b;">วันและช่วงเวลาที่จอง</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(requestedSlotLabel)}</td></tr>
        </table>
        <p style="margin: 16px 0 0; font-size: 12px; color: #64748b;">${
          isTeacherPrint
            ? 'กรณีให้ครูพิมพ์ให้ ระบบไม่สามารถรับรองว่าจะได้รับชิ้นงานตรงตามวันและเวลาที่กำหนด กรุณาเก็บรหัสนี้ไว้แสดงต่อครูผู้ดูแลเมื่อมารับชิ้นงาน'
            : 'กรุณามาใช้งานเครื่องพิมพ์ด้วยตนเองตามวันและเวลาที่ได้รับการอนุมัติ และเก็บรหัสนี้ไว้แสดงต่อครูผู้ดูแลเมื่อปิดงานรับชิ้นงาน'
        }</p>
      </div>
    </div>
  `.trim();

  const appBaseUrl = (Deno.env.get('APP_BASE_URL')?.trim() || '').replace(/\/+$/, '');
  const adminPortalUrl = appBaseUrl ? `${appBaseUrl}/admin` : '/admin';

  const fileEntries: Array<{ fileName: string; fileUrl: string }> = Array.isArray(booking.drive_files)
    ? (booking.drive_files as Array<{ fileName?: string; fileUrl?: string }>)
        .filter((f) => typeof f?.fileUrl === 'string' && f.fileUrl.trim())
        .map((f, i) => ({
          fileName: f.fileName?.trim() || `ไฟล์ที่ ${i + 1}`,
          fileUrl: f.fileUrl!.trim(),
        }))
    : [];

  if (fileEntries.length === 0) {
    if (booking.slicer_drive_url) {
      fileEntries.push({ fileName: 'ภาพ Slicer', fileUrl: booking.slicer_drive_url });
    }
    if (booking.drive_file_url) {
      fileEntries.push({ fileName: 'ไฟล์โมเดล', fileUrl: booking.drive_file_url });
    }
  }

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
      console.error('[send-booking-email] Apps Script mail failed', {
        status: gasRes.status,
        bookingId,
        error: parsed?.error ?? rawText.slice(0, 300),
      });
      return jsonResponse({ error: 'ส่งอีเมลยืนยันการจองไม่สำเร็จ' }, 502);
    }

    let teacherEmailSent = false;
    const teacherEmail = booking.assigned_teacher_email?.trim().toLowerCase() ?? '';
    if (teacherEmail && teacherEmail.endsWith('@psuwit.ac.th')) {
      const teacherSubject = `Votech 3D แจ้งเตือนคิวใหม่ถึงผู้รับผิดชอบ: ${booking.project_title}`;
      const teacherText = [
        `ผู้รับผิดชอบ: ${teacherDisplay}`,
        '',
        'มีคำขอจองคิวพิมพ์ 3 มิติใหม่ที่ระบุท่านเป็นผู้รับผิดชอบ',
        `ชิ้นงาน: ${booking.project_title}`,
        ...(projectDisplay ? [`โครงการ/รายวิชา: ${projectDisplay}`] : []),
        `ผู้จอง: ${booking.student_name} • ${booking.student_class} (${booking.student_email})`,
        `รูปแบบ: ${optionLabel}${booking.estimated_minutes ? ` • ${booking.estimated_minutes} นาที` : ''}`,
        `การดำเนินการพิมพ์: ${printModeLabel}`,
        `เส้นพลาสติก: ${filamentDisplay}`,
        `วันและช่วงเวลาที่ขอจอง: ${requestedSlotLabel}`,
        ...fileEntries.map((f, idx) => `ไฟล์ ${idx + 1} (${f.fileName}): ${f.fileUrl}`),
        '',
        `ตรวจสอบและดำเนินการอนุมัติ: ${adminPortalUrl}`,
      ].join('\n');

      const teacherFilesHtml = fileEntries
        .map(
          (f) =>
            `<li style="margin: 4px 0;"><a href="${escapeHtml(f.fileUrl)}" target="_blank" rel="noopener noreferrer" style="color: #2563eb;">${escapeHtml(f.fileName)}</a></li>`
        )
        .join('');

      const teacherHtml = `
        <div style="font-family: 'Google Sans', 'Noto Sans Thai', Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 16px; color: #0f172a;">
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px;">
            <p style="margin: 0 0 6px; font-size: 13px; font-weight: 700; color: #1d4ed8;">ผู้รับผิดชอบ: ${escapeHtml(teacherDisplay)}</p>
            <h2 style="margin: 0 0 14px; font-size: 19px; color: #0f172a;">คำขอจองคิวพิมพ์ 3 มิติใหม่</h2>
            <table style="width: 100%; font-size: 13px; color: #334155; border-collapse: collapse;">
              <tr><td style="padding: 5px 0; color: #64748b;">ชื่อชิ้นงาน</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(booking.project_title)}</td></tr>
              ${
                projectDisplay
                  ? `<tr><td style="padding: 5px 0; color: #64748b;">โครงการ/รายวิชา</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(projectDisplay)}</td></tr>`
                  : ''
              }
              <tr><td style="padding: 5px 0; color: #64748b;">ผู้จอง</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(booking.student_name)} • ${escapeHtml(booking.student_class)}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;">อีเมลผู้จอง</td><td style="padding: 5px 0;">${escapeHtml(booking.student_email)}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;">รูปแบบ</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(optionLabel)}${booking.estimated_minutes ? ` • ${booking.estimated_minutes} นาที` : ''}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;">การดำเนินการพิมพ์</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(printModeLabel)}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;">เส้นพลาสติก</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(filamentDisplay)}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;">วันและช่วงเวลา</td><td style="padding: 5px 0; font-weight: 600;">${escapeHtml(requestedSlotLabel)}</td></tr>
            </table>
            ${
              teacherFilesHtml
                ? `<div style="margin-top: 14px;"><div style="font-size: 12px; font-weight: 700; color: #475569;">ไฟล์แนบ Google Drive:</div><ul style="margin: 6px 0 0; padding-left: 18px; font-size: 13px;">${teacherFilesHtml}</ul></div>`
                : ''
            }
            <div style="margin-top: 18px;">
              <a href="${escapeHtml(adminPortalUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 13px; padding: 10px 18px; border-radius: 10px;">เปิดหน้าผู้ดูแลระบบเพื่อตรวจสอบ</a>
            </div>
          </div>
        </div>
      `.trim();

      try {
        const teacherRes = await fetch(appsScriptUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'sendEmail',
            secret: appsScriptSecret,
            to: teacherEmail,
            subject: teacherSubject,
            textBody: teacherText,
            htmlBody: teacherHtml,
          }),
        });
        const teacherRaw = await teacherRes.text();
        const teacherParsed = JSON.parse(teacherRaw) as { ok?: boolean } | null;
        teacherEmailSent = Boolean(teacherRes.ok && teacherParsed?.ok);
      } catch {
        teacherEmailSent = false;
      }
    }

    return jsonResponse(
      {
        ok: true,
        to: booking.student_email,
        pickupCode: booking.pickup_code,
        teacherEmailSent,
      },
      200
    );
  } catch (err) {
    console.error('[send-booking-email] Unexpected error', {
      bookingId,
      message: err instanceof Error ? err.message : String(err),
    });
    return jsonResponse({ error: 'ไม่สามารถเชื่อมต่อบริการส่งอีเมลได้' }, 502);
  }
});
