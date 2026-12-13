/**
 * Votech 3D — Google Apps Script Web App for Google Drive File Upload, Cleanup & Email
 *
 * Deployment steps (see SETUP.md for full Thai guide):
 * 1. Paste this file into Google Apps Script (Code.gs).
 * 2. Open Project Settings -> Script Properties and add:
 *    - DRIVE_FOLDER_ID     : Target Google Drive Folder ID
 *    - APPS_SCRIPT_SECRET  : Strong shared random secret (must match Supabase Secret)
 * 3. Deploy -> Manage deployments -> Edit -> New version -> Deploy:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web App URL into Supabase Secret `GOOGLE_APPS_SCRIPT_URL`.
 */

// Sharing permission for uploaded files (VIEW-only):
// - 'DOMAIN_WITH_LINK' : Best for @psuwit.ac.th Google Workspace accounts
// - 'ANYONE_WITH_LINK' : Use if deployed under a personal @gmail.com account
const SHARE_ACCESS_MODE = 'DOMAIN_WITH_LINK';

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function timingSafeEquals(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  const maxLen = Math.max(strA.length, strB.length);
  let diff = strA.length ^ strB.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < strA.length ? strA.charCodeAt(i) : 0;
    const codeB = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

function resolveAccessEnum() {
  if (SHARE_ACCESS_MODE === 'ANYONE_WITH_LINK') {
    return DriveApp.Access.ANYONE_WITH_LINK;
  }
  return DriveApp.Access.DOMAIN_WITH_LINK;
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Empty request body' });
    }

    const payload = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    const expectedSecret = (props.getProperty('APPS_SCRIPT_SECRET') || '').trim();

    if (!expectedSecret) {
      return jsonResponse({ ok: false, error: 'Server secret not configured' });
    }

    if (!payload.secret || !timingSafeEquals(String(payload.secret).trim(), expectedSecret)) {
      return jsonResponse({ ok: false, error: 'Unauthorized' });
    }

    const action = payload.action || 'upload';

    // Cleanup action: move one or more Drive files to Trash gracefully
    if (action === 'delete') {
      const rawIds = Array.isArray(payload.fileIds)
        ? payload.fileIds
        : payload.fileId
          ? [payload.fileId]
          : [];
      const fileIds = rawIds
        .map(function (id) {
          return String(id || '').trim();
        })
        .filter(Boolean);

      if (fileIds.length === 0) {
        return jsonResponse({ ok: true, deleted: [], skipped: [] });
      }

      const deleted = [];
      const skipped = [];

      for (let i = 0; i < fileIds.length; i++) {
        const id = fileIds[i];
        try {
          const targetFile = DriveApp.getFileById(id);
          if (!targetFile.isTrashed()) {
            targetFile.setTrashed(true);
          }
          deleted.push(id);
        } catch (fileErr) {
          // Gracefully ignore already-deleted or missing files
          skipped.push({
            fileId: id,
            reason: fileErr && fileErr.message ? fileErr.message : String(fileErr),
          });
        }
      }

      return jsonResponse({
        ok: true,
        deleted: deleted,
        skipped: skipped,
      });
    }

    // Email notification action (supports both `sendEmail` and legacy `send_pickup_email`)
    if (action === 'sendEmail' || action === 'send_pickup_email') {
      const to = String(payload.to || '').trim();
      const subject = String(payload.subject || 'Votech 3D รหัสยืนยันรับชิ้นงาน').trim();
      const textBody = String(payload.textBody || payload.body || '').trim();
      const htmlBody = String(payload.htmlBody || '').trim();

      if (!to || !textBody) {
        return jsonResponse({ ok: false, error: 'Missing recipient or email body' });
      }

      if (!to.toLowerCase().endsWith('@psuwit.ac.th')) {
        return jsonResponse({ ok: false, error: 'Recipient domain not allowed' });
      }

      MailApp.sendEmail({
        to: to,
        subject: subject,
        body: textBody,
        htmlBody: htmlBody || undefined,
      });

      return jsonResponse({ ok: true, sent: true, to: to });
    }

    // Default upload action
    const fileName = String(payload.fileName || '').trim();
    const mimeType = String(payload.mimeType || 'application/octet-stream').trim();
    const base64Data = String(payload.base64Data || '').trim();
    const folderId = String(payload.folderId || props.getProperty('DRIVE_FOLDER_ID') || '').trim();

    if (!fileName || !base64Data) {
      return jsonResponse({ ok: false, error: 'Missing fileName or base64Data' });
    }

    if (!folderId) {
      return jsonResponse({ ok: false, error: 'Missing DRIVE_FOLDER_ID' });
    }

    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const folder = DriveApp.getFolderById(folderId);
    const file = folder.createFile(blob);

    // Apply view-only sharing so teachers can open links directly from Admin or LINE OA
    const accessMode = resolveAccessEnum();
    file.setSharing(accessMode, DriveApp.Permission.VIEW);

    return jsonResponse({
      ok: true,
      fileId: file.getId(),
      fileUrl: file.getUrl(),
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}
