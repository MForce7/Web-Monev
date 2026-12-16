import { supabase } from './supabase'

const APPS_SCRIPT_URL = import.meta.env.VITE_APPS_SCRIPT_URL

interface ApiError { ok: false; error?: string }

// Apps Script tidak mendukung preflight CORS, jadi kita pakai request "sederhana":
// Content-Type text/plain, tanpa header khusus, dan token dikirim di body.
async function call<T>(payload: Record<string, unknown>): Promise<T> {
  if (!APPS_SCRIPT_URL) throw new Error('VITE_APPS_SCRIPT_URL belum diisi')

  const { data: { session } } = await supabase.auth.getSession()
  const publicSupabaseAction = ['supabase_status', 'supabase_restore'].includes(String(payload.action))
  if (!session && !publicSupabaseAction) throw new Error('Silakan login dulu')

  const res = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, ...(session ? { token: session.access_token } : {}) }),
  })
  const json = (await res.json()) as T | ApiError
  if ((json as ApiError).ok === false) {
    throw new Error((json as ApiError).error ?? 'Permintaan gagal')
  }
  return json as T
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64)
  const arr = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
  return new Blob([arr], { type: mime })
}

export interface DriveUploadResult {
  ok: true
  fileId: string
  name: string
  mimeType: string
  bytes: number
}

export interface DriveStorageUsage {
  ok: true
  totalUsedBytes: number
  appUsedBytes: number
  otherUsedBytes: number
  limitBytes: number
  availableBytes: number
}

export interface DriveBackupManifest {
  format: 'monev-logbook-backup'
  version: 1
  backupId: string
  name: string
  years: number[]
  exportedAt: string
  partFileIds: string[]
}

export interface DriveBackupSummary {
  fileId: string
  name: string
  years: number[]
  exportedAt: string
  partCount: number
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}

export async function fetchDriveStorageUsage() {
  return call<DriveStorageUsage>({ action: 'usage' })
}

export type SupabaseProjectStatus = 'ACTIVE' | 'INACTIVE' | 'COMING_UP' | 'PAUSING' | 'RESTORING' | 'UNKNOWN' | string

export async function fetchSupabaseProjectStatus() {
  return call<{ ok: true; status: SupabaseProjectStatus }>({ action: 'supabase_status' })
}

export async function setSupabaseProjectActive(active: boolean) {
  return call<{ ok: true; status: SupabaseProjectStatus }>({
    action: active ? 'supabase_restore' : 'supabase_pause',
  })
}

export async function uploadDriveBackupPart(
  backupId: string,
  partIndex: number,
  bytes: Uint8Array,
) {
  return call<{ ok: true; fileId: string; bytes: number }>({
    action: 'backup_upload_part',
    backupId,
    partIndex,
    dataBase64: bytesToBase64(bytes),
  })
}

export async function finishDriveBackup(input: {
  backupId: string
  name: string
  years: number[]
  exportedAt: string
  partFileIds: string[]
}) {
  return call<{ ok: true; fileId: string; name: string; partCount: number }>({
    action: 'backup_finish',
    ...input,
  })
}

export async function cancelDriveBackup(backupId: string) {
  await call<{ ok: true; deleted: number }>({ action: 'backup_cancel', backupId })
}

export async function listDriveBackups() {
  const result = await call<{ ok: true; backups: DriveBackupSummary[] }>({
    action: 'backup_list',
  })
  return result.backups
}

export async function fetchDriveBackupManifest(fileId: string) {
  const result = await call<{ ok: true; manifest: DriveBackupManifest }>({
    action: 'backup_read_manifest',
    fileId,
  })
  return result.manifest
}

export async function fetchDriveBackupPart(fileId: string) {
  const result = await call<{ ok: true; dataBase64: string }>({
    action: 'backup_read_part',
    fileId,
  })
  return base64ToBlob(result.dataBase64, 'application/gzip')
}

export async function uploadBackupAttachment(input: {
  restoreId: string
  ownerId: string
  activityId: string
  bulan: number
  fileName: string
  mimeType: string
  dataBase64: string
}) {
  return call<DriveUploadResult>({
    action: 'backup_attachment',
    ...input,
  })
}

export async function finalizeBackupAttachments(
  restoreId: string,
  files: { fileId: string; ownerId: string }[],
) {
  return call<{ ok: true; finalized: number }>({
    action: 'finalize_restore_files',
    restoreId,
    files,
  })
}

export async function cleanupBackupAttachments(restoreId: string, fileIds: string[]) {
  return call<{ ok: true; deleted: number }>({
    action: 'cleanup_restore_files',
    restoreId,
    fileIds,
  })
}

export async function uploadToDrive(file: File, reportId: string) {
  return call<DriveUploadResult>({
    action: 'upload',
    reportId,
    fileName: file.name,
    mimeType: file.type,
    dataBase64: await fileToBase64(file),
  })
}

export async function fetchDriveFile(fileId: string) {
  const r = await call<{ ok: true; name: string; mimeType: string; dataBase64: string }>({
    action: 'get',
    fileId,
  })
  return { name: r.name, blob: base64ToBlob(r.dataBase64, r.mimeType) }
}

export async function deleteFromDrive(fileId: string) {
  await call<{ ok: true }>({ action: 'delete', fileId })
}

// Buka file di tab baru (tab dibuka dulu agar tidak diblokir popup blocker)
export async function openDriveFile(fileId: string) {
  const w = window.open('', '_blank')
  try {
    const { blob } = await fetchDriveFile(fileId)
    const url = URL.createObjectURL(blob)
    if (w) w.location.href = url
    else window.location.href = url
  } catch (e) {
    w?.close()
    throw e
  }
}
