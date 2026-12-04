const P = PropertiesService.getScriptProperties();
const SUPABASE_URL = P.getProperty('SUPABASE_URL');
const SUPABASE_ANON_KEY = P.getProperty('SUPABASE_ANON_KEY');
const ROOT_FOLDER_ID = P.getProperty('ROOT_FOLDER_ID');

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = {
  'image/jpeg': true,
  'image/png': true,
  'image/webp': true,
  'application/pdf': true,
};
const MARK = 'monev|';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
function fail_(msg) { return { ok: false, error: msg }; }

function sb_(path, token) {
  const res = UrlFetchApp.fetch(SUPABASE_URL + path, {
    method: 'get',
    muteHttpExceptions: true,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token },
  });
  let body = null;
  try { body = JSON.parse(res.getContentText()); } catch (e) {}
  return { code: res.getResponseCode(), body: body };
}

function getUser_(token) {
  if (!token || typeof token !== 'string') return null;
  const r = sb_('/auth/v1/user', token);
  return r.code === 200 && r.body && r.body.id ? r.body : null;
}

function isAdmin_(token, userId) {
  const r = sb_('/rest/v1/profiles?id=eq.' + userId + '&select=role', token);
  return r.code === 200 && r.body && r.body[0] && r.body[0].role === 'admin';
}

function child_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function safeName_(name) {
  return String(name || 'file').replace(/[^\w.\-() ]/g, '_').slice(0, 120);
}

function loadMarked_(fileId) {
  try {
    const f = DriveApp.getFileById(fileId);
    if (f.isTrashed()) return null;
    if (String(f.getDescription() || '').indexOf(MARK) !== 0) return null;
    return f;
  } catch (e) {
    return null;
  }
}

function markedBytesInFolder_(folder) {
  let bytes = 0;
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (!file.isTrashed() && String(file.getDescription() || '').indexOf(MARK) === 0) {
      bytes += file.getSize();
    }
  }

  const folders = folder.getFolders();
  while (folders.hasNext()) {
    bytes += markedBytesInFolder_(folders.next());
  }
  return bytes;
}

function driveQuota_() {
  const response = UrlFetchApp.fetch(
    'https://www.googleapis.com/drive/v3/about?fields=storageQuota(limit,usageInDrive)',
    {
      method: 'get',
      muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    },
  );
  if (response.getResponseCode() !== 200) {
    throw new Error('Google Drive tidak dapat memberikan informasi kuota.');
  }

  const body = JSON.parse(response.getContentText());
  const quota = body && body.storageQuota;
  const limitBytes = Number(quota && quota.limit);
  const totalUsedBytes = Number(quota && quota.usageInDrive);
  if (!Number.isFinite(limitBytes) || limitBytes <= 0 ||
      !Number.isFinite(totalUsedBytes) || totalUsedBytes < 0) {
    throw new Error('Informasi kuota Google Drive tidak lengkap.');
  }
  return { limitBytes: limitBytes, totalUsedBytes: totalUsedBytes };
}

function storage_usage_(user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat melihat pemakaian storage.');

  const quota = driveQuota_();
  const appUsedBytes = markedBytesInFolder_(DriveApp.getFolderById(ROOT_FOLDER_ID));
  const otherUsedBytes = Math.max(0, quota.totalUsedBytes - appUsedBytes);
  return {
    ok: true,
    totalUsedBytes: quota.totalUsedBytes,
    appUsedBytes: appUsedBytes,
    otherUsedBytes: otherUsedBytes,
    limitBytes: quota.limitBytes,
    availableBytes: Math.max(0, quota.limitBytes - quota.totalUsedBytes),
  };
}

function upload_(req, user, token) {
  if (!UUID_RE.test(req.reportId || '')) return fail_('reportId tidak valid');

  const r = sb_(
    '/rest/v1/monthly_reports?id=eq.' + req.reportId +
    '&select=id,bulan,activity_id,activities(owner_id)', token);
  const row = r.code === 200 && r.body && r.body[0];
  if (!row) return fail_('Laporan tidak ditemukan');

  const acts = row.activities;
  const ownerId = Array.isArray(acts) ? (acts[0] && acts[0].owner_id) : (acts && acts.owner_id);
  if (ownerId !== user.id) return fail_('Bukan laporan milikmu');

  if (!ALLOWED[req.mimeType]) return fail_('Tipe file tidak diizinkan');

  const bytes = Utilities.base64Decode(req.dataBase64 || '');
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    return fail_('Ukuran file tidak valid (maksimal 10 MB)');
  }

  const name = safeName_(req.fileName);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
    const folder = child_(child_(child_(root, user.id), row.activity_id), 'bulan-' + row.bulan);
    const file = folder.createFile(Utilities.newBlob(bytes, req.mimeType, name));
    file.setDescription(MARK + user.id);
    return { ok: true, fileId: file.getId(), name: name, mimeType: req.mimeType, bytes: bytes.length };
  } finally {
    lock.releaseLock();
  }
}

function get_(req, user, token) {
  const file = loadMarked_(req.fileId);
  if (!file) return fail_('File tidak ditemukan');

  const isOwner = file.getDescription() === MARK + user.id;
  if (!isOwner && !isAdmin_(token, user.id)) return fail_('Tidak diizinkan');

  const blob = file.getBlob();
  return {
    ok: true,
    name: file.getName(),
    mimeType: blob.getContentType(),
    dataBase64: Utilities.base64Encode(blob.getBytes()),
  };
}

function delete_(req, user) {
  const file = loadMarked_(req.fileId);
  if (!file) return fail_('File tidak ditemukan');
  if (file.getDescription() !== MARK + user.id) return fail_('Bukan file milikmu');
  file.setTrashed(true);
  return { ok: true };
}

function upload_avatar_(req, user) {
  if (req.mimeType !== 'image/jpeg') return fail_('Foto harus berformat JPEG');

  const bytes = Utilities.base64Decode(req.dataBase64 || '');
  if (bytes.length === 0 || bytes.length > 1024 * 1024) {
    return fail_('Ukuran foto tidak valid (maksimal 1 MB)');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
    const folder = child_(child_(root, user.id), 'profil');
    const file = folder.createFile(
      Utilities.newBlob(bytes, 'image/jpeg', 'avatar-' + Date.now() + '.jpg'));
    file.setDescription(MARK + user.id);
    return { ok: true, fileId: file.getId(), bytes: bytes.length, mimeType: 'image/jpeg' };
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return json_({ ok: true, service: 'monev-storage-api' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const user = getUser_(req.token);
    if (!user) return json_(fail_('Belum login atau sesi kedaluwarsa'));

    switch (req.action) {
      case 'upload': return json_(upload_(req, user, req.token));
      case 'upload_avatar': return json_(upload_avatar_(req, user));
      case 'get': return json_(get_(req, user, req.token));
      case 'delete': return json_(delete_(req, user));
      case 'usage': return json_(storage_usage_(user, req.token));
      default: return json_(fail_('Aksi tidak dikenal'));
    }
  } catch (err) {
    return json_(fail_(String(err && err.message ? err.message : err)));
  }
}

function authorize_() {
  DriveApp.getFolderById(ROOT_FOLDER_ID).getName();
  UrlFetchApp.fetch(SUPABASE_URL + '/auth/v1/health', { muteHttpExceptions: true });
  const response = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=storageQuota', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) {
    throw new Error('Google Drive API belum terotorisasi dengan benar.');
  }
  Logger.log('Izin OK');
}
