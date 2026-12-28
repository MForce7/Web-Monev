const P = PropertiesService.getScriptProperties();
const SUPABASE_URL = P.getProperty('SUPABASE_URL');
const SUPABASE_ANON_KEY = P.getProperty('SUPABASE_ANON_KEY');
const ROOT_FOLDER_ID = P.getProperty('ROOT_FOLDER_ID');
const SUPABASE_MANAGEMENT_API_ACCESS_TOKEN = P.getProperty('Supabase_Access_Token');
const SUPABASE_PROJECT_REF = P.getProperty('SUPABASE_PROJECT_REF');

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_BACKUP_PART_BYTES = 5 * 1024 * 1024;
const MAX_BACKUP_PARTS = 10000;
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

function manage_supabase_project_(req) {
  var missingProperties = [];
  if (!SUPABASE_MANAGEMENT_API_ACCESS_TOKEN) missingProperties.push('Supabase_Access_Token');
  if (!SUPABASE_PROJECT_REF) missingProperties.push('SUPABASE_PROJECT_REF');
  if (missingProperties.length) {
    return fail_('Script Properties belum diisi: ' + missingProperties.join(', ') + '.');
  }
  var action = req.action;
  if (action === 'supabase_pause') {
    var user = getUser_(req.token);
    if (!user || !isAdmin_(req.token, user.id)) {
      return fail_('Hanya admin yang dapat menonaktifkan proyek Supabase.');
    }
  }
  var endpoint = 'https://api.supabase.com/v1/projects/' + encodeURIComponent(SUPABASE_PROJECT_REF);
  var options = {
    method: 'get',
    muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + SUPABASE_MANAGEMENT_API_ACCESS_TOKEN },
  };
  if (action === 'supabase_pause') {
    endpoint += '/pause';
    options.method = 'post';
  } else if (action === 'supabase_restore') {
    endpoint += '/restore';
    options.method = 'post';
  } else if (action !== 'supabase_status') {
    return fail_('Aksi kontrol Supabase tidak dikenal.');
  }
  var response = UrlFetchApp.fetch(endpoint, options);
  var code = response.getResponseCode();
  var body = null;
  try { body = JSON.parse(response.getContentText()); } catch (e) {}
  if (code < 200 || code >= 300) {
    var message = body && (body.message || body.error) ? (body.message || body.error) : response.getContentText();
    if (code === 403 && action === 'supabase_status') {
      return fail_('Token Supabase tidak memiliki izin membaca status proyek (project_admin_read). Buat atau perbarui token dengan izin tersebut, lalu ganti Script Property Supabase_Access_Token.');
    }
    return fail_('Management API Supabase (' + code + '): ' + String(message).slice(0, 300));
  }
  if (action === 'supabase_status') {
    return { ok: true, status: body && body.status ? String(body.status) : 'UNKNOWN' };
  }
  return { ok: true, status: action === 'supabase_pause' ? 'PAUSING' : 'RESTORING' };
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
  if (ownerId !== user.id && !isAdmin_(token, user.id)) return fail_('Bukan laporan milikmu');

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

  const description = String(file.getDescription() || '');
  const isOwner = description === MARK + user.id ||
    description.indexOf(MARK + user.id + '|restore|') === 0;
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
  const description = String(file.getDescription() || '');
  if (description !== MARK + user.id &&
      description.indexOf(MARK + user.id + '|restore|') !== 0) return fail_('Bukan file milikmu');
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

function backupFolder_() {
  return child_(DriveApp.getFolderById(ROOT_FOLDER_ID), '_logbook_backups');
}

function backup_upload_part_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat menyimpan backup.');
  if (!UUID_RE.test(req.backupId || '')) return fail_('ID backup tidak valid');

  const partIndex = Number(req.partIndex);
  if (!Number.isInteger(partIndex) || partIndex < 0 || partIndex >= MAX_BACKUP_PARTS) {
    return fail_('Nomor bagian backup tidak valid');
  }

  const bytes = Utilities.base64Decode(req.dataBase64 || '');
  if (bytes.length === 0 || bytes.length > MAX_BACKUP_PART_BYTES) {
    return fail_('Ukuran bagian backup tidak valid (maksimal 5 MB)');
  }

  const name = req.backupId + '-' + String(partIndex).padStart(5, '0') + '.gzpart';
  const file = backupFolder_().createFile(
    Utilities.newBlob(bytes, 'application/gzip', name));
  file.setDescription(MARK + 'backup-part|' + req.backupId + '|' + partIndex);
  return { ok: true, fileId: file.getId(), bytes: bytes.length };
}

function backup_finish_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat menyimpan backup.');
  if (!UUID_RE.test(req.backupId || '')) return fail_('ID backup tidak valid');
  if (!Array.isArray(req.years) || req.years.length === 0) return fail_('Pilih minimal satu tahun');
  if (!Array.isArray(req.partFileIds) || req.partFileIds.length === 0 ||
      req.partFileIds.length >= MAX_BACKUP_PARTS) return fail_('Bagian backup tidak valid');

  const partFileIds = req.partFileIds.map(function (id, index) {
    const file = DriveApp.getFileById(String(id));
    const expected = MARK + 'backup-part|' + req.backupId + '|' + index;
    if (file.isTrashed() || file.getDescription() !== expected) {
      throw new Error('Bagian backup ' + (index + 1) + ' tidak ditemukan atau tidak cocok.');
    }
    return file.getId();
  });

  const manifest = {
    format: 'monev-logbook-backup',
    version: 1,
    backupId: req.backupId,
    name: safeName_(req.name || 'backup-logbook'),
    years: req.years,
    exportedAt: req.exportedAt || new Date().toISOString(),
    partFileIds: partFileIds,
  };
  const file = backupFolder_().createFile(
    Utilities.newBlob(JSON.stringify(manifest), 'application/json', manifest.name + '.monev-backup.json'));
  file.setDescription(MARK + 'backup-manifest|' + req.backupId);
  return { ok: true, fileId: file.getId(), name: file.getName(), partCount: partFileIds.length };
}

function backup_cancel_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat menghapus backup sementara.');
  if (!UUID_RE.test(req.backupId || '')) return fail_('ID backup tidak valid');

  let deleted = 0;
  const files = backupFolder_().getFiles();
  while (files.hasNext()) {
    const file = files.next();
    const description = String(file.getDescription() || '');
    if (!file.isTrashed() &&
        (description.indexOf(MARK + 'backup-part|' + req.backupId + '|') === 0 ||
         description === MARK + 'backup-manifest|' + req.backupId)) {
      file.setTrashed(true);
      deleted += 1;
    }
  }
  return { ok: true, deleted: deleted };
}

function backup_list_(user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat melihat backup.');
  const results = [];
  const files = backupFolder_().getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed() || String(file.getDescription() || '').indexOf(MARK + 'backup-manifest|') !== 0) continue;

    let manifest;
    try {
      manifest = JSON.parse(file.getBlob().getDataAsString());
    } catch (e) {
      continue;
    }
    if (!manifest || manifest.format !== 'monev-logbook-backup' || manifest.version !== 1) continue;
    results.push({
      fileId: file.getId(),
      name: file.getName(),
      years: manifest.years,
      exportedAt: manifest.exportedAt,
      partCount: Array.isArray(manifest.partFileIds) ? manifest.partFileIds.length : 0,
    });
  }
  results.sort(function (a, b) { return String(b.exportedAt).localeCompare(String(a.exportedAt)); });
  return { ok: true, backups: results };
}

function backup_read_manifest_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat membaca backup.');
  const file = loadMarked_(req.fileId);
  if (!file || String(file.getDescription() || '').indexOf(MARK + 'backup-manifest|') !== 0) {
    return fail_('Manifest backup tidak ditemukan');
  }
  const manifest = JSON.parse(file.getBlob().getDataAsString());
  if (manifest.format !== 'monev-logbook-backup' || manifest.version !== 1 ||
      !Array.isArray(manifest.partFileIds) || manifest.partFileIds.length === 0) {
    return fail_('Manifest backup tidak valid');
  }
  return { ok: true, manifest: manifest };
}

function backup_read_part_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat membaca backup.');
  const file = loadMarked_(req.fileId);
  if (!file || String(file.getDescription() || '').indexOf(MARK + 'backup-part|') !== 0) {
    return fail_('Bagian backup tidak ditemukan');
  }
  return {
    ok: true,
    dataBase64: Utilities.base64Encode(file.getBlob().getBytes()),
  };
}

function backup_attachment_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat memulihkan lampiran.');
  if (!UUID_RE.test(req.restoreId || '')) return fail_('ID proses pemulihan tidak valid');
  if (!UUID_RE.test(req.ownerId || '') || !UUID_RE.test(req.activityId || '')) {
    return fail_('Identitas pemilik atau aktivitas tidak valid');
  }

  const bulan = Number(req.bulan);
  if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) return fail_('Bulan laporan tidak valid');
  if (!ALLOWED[req.mimeType]) return fail_('Tipe file lampiran tidak diizinkan');

  const bytes = Utilities.base64Decode(req.dataBase64 || '');
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    return fail_('Ukuran lampiran tidak valid (maksimal 10 MB)');
  }

  const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
  const folder = child_(child_(child_(root, req.ownerId), req.activityId), 'bulan-' + bulan);
  const name = safeName_(req.fileName);
  const file = folder.createFile(Utilities.newBlob(bytes, req.mimeType, name));
  file.setDescription(MARK + 'restore-temp|' + user.id + '|' + req.restoreId + '|' + req.ownerId);
  return { ok: true, fileId: file.getId(), name: name, mimeType: req.mimeType, bytes: bytes.length };
}

function finalize_restore_files_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat menyelesaikan pemulihan lampiran.');
  if (!UUID_RE.test(req.restoreId || '') || !Array.isArray(req.files)) {
    return fail_('Data finalisasi file pemulihan tidak valid');
  }

  const finalized = [];
  req.files.forEach(function (item) {
    const fileId = item && item.fileId;
    const ownerId = item && item.ownerId;
    if (!UUID_RE.test(fileId || '') || !UUID_RE.test(ownerId || '')) {
      throw new Error('Identitas file pemulihan tidak valid');
    }

    const file = DriveApp.getFileById(fileId);
    const expected = MARK + 'restore-temp|' + user.id + '|' + req.restoreId + '|' + ownerId;
    if (file.isTrashed() || file.getDescription() !== expected) {
      throw new Error('File pemulihan sementara tidak cocok');
    }
    file.setDescription(MARK + ownerId + '|restore|' + req.restoreId);
    finalized.push(fileId);
  });
  return { ok: true, finalized: finalized.length };
}

function cleanup_restore_files_(req, user, token) {
  if (!isAdmin_(token, user.id)) return fail_('Hanya admin yang dapat membersihkan file pemulihan.');
  if (!UUID_RE.test(req.restoreId || '') || !Array.isArray(req.fileIds)) {
    return fail_('Data pembersihan file pemulihan tidak valid');
  }

  let deleted = 0;
  req.fileIds.forEach(function (fileId) {
    const file = loadMarked_(fileId);
    if (!file) return;
    const ownerDescription = String(file.getDescription() || '');
    const temporaryDescription = ownerDescription.indexOf(
      MARK + 'restore-temp|' + user.id + '|' + req.restoreId + '|',
    ) === 0;
    const finalizedDescription = ownerDescription.indexOf('|restore|' + req.restoreId) > 0;
    if (temporaryDescription || finalizedDescription) {
      file.setTrashed(true);
      deleted += 1;
    }
  });
  return { ok: true, deleted: deleted };
}

function doGet() {
  return json_({ ok: true, service: 'monev-storage-api' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    if (['supabase_status', 'supabase_pause', 'supabase_restore'].indexOf(req.action) >= 0) {
      return json_(manage_supabase_project_(req));
    }
    const user = getUser_(req.token);
    if (!user) return json_(fail_('Belum login atau sesi kedaluwarsa'));

    switch (req.action) {
      case 'upload': return json_(upload_(req, user, req.token));
      case 'upload_avatar': return json_(upload_avatar_(req, user));
      case 'get': return json_(get_(req, user, req.token));
      case 'delete': return json_(delete_(req, user));
      case 'usage': return json_(storage_usage_(user, req.token));
      case 'backup_upload_part': return json_(backup_upload_part_(req, user, req.token));
      case 'backup_finish': return json_(backup_finish_(req, user, req.token));
      case 'backup_cancel': return json_(backup_cancel_(req, user, req.token));
      case 'backup_list': return json_(backup_list_(user, req.token));
      case 'backup_read_manifest': return json_(backup_read_manifest_(req, user, req.token));
      case 'backup_read_part': return json_(backup_read_part_(req, user, req.token));
      case 'backup_attachment': return json_(backup_attachment_(req, user, req.token));
      case 'finalize_restore_files': return json_(finalize_restore_files_(req, user, req.token));
      case 'cleanup_restore_files': return json_(cleanup_restore_files_(req, user, req.token));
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
