import { FunctionsHttpError } from "@supabase/supabase-js";
import {
  fetchDriveBackupManifest,
  fetchDriveBackupPart,
  fetchDriveFile,
  cancelDriveBackup,
  cleanupBackupAttachments,
  finalizeBackupAttachments,
  finishDriveBackup,
  uploadBackupAttachment,
  uploadDriveBackupPart,
  type DriveBackupSummary,
} from "@lib/driveApi";
import { supabase } from "@lib/supabase";

type JsonRecord = Record<string, unknown>;

export interface BackupFileData {
  name: string;
  mimeType: string;
  dataBase64: string;
}

export interface BackupSupportFile extends JsonRecord {
  id: string;
  kategori: "aktivitas" | "output";
  label: string;
  url: string | null;
  storage_path: string | null;
  backup_file?: BackupFileData;
}

export interface BackupReport extends JsonRecord {
  id: string;
  bulan: number;
  support_files: BackupSupportFile[];
  monthly_report_outputs: JsonRecord[];
}

export interface BackupActivity extends JsonRecord {
  id: string;
  owner_id: string;
  judul_aktivitas: string;
  tahun_pelaksanaan: number;
  bulan_mulai_pelaksanaan?: string;
  bulan_selesai_pelaksanaan?: string;
  target_outputs: JsonRecord[];
  monthly_reports: BackupReport[];
}

export interface LogbookBackupBundle extends JsonRecord {
  format: "monev-logbook-backup";
  version: 1;
  exportedAt: string;
  years: number[];
  activities: BackupActivity[];
}

export interface BackupPreview {
  incoming: BackupActivity;
  current: BackupActivity | null;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredArray<T>(value: unknown, label: string, guard: (item: unknown) => item is T): T[] {
  if (!Array.isArray(value) || !value.every(guard)) {
    throw new Error(`Struktur backup tidak valid pada ${label}.`);
  }
  return value;
}

function hasArray<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(guard);
}

export function activityOverlapsYears(activity: BackupActivity, years: number[]) {
  const yearFromDate = (value: unknown) => {
    if (typeof value !== "string") return null;
    const year = Number(value.slice(0, 4));
    return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : null;
  };
  const startYear = yearFromDate(activity.bulan_mulai_pelaksanaan) ?? activity.tahun_pelaksanaan;
  const endYear = yearFromDate(activity.bulan_selesai_pelaksanaan) ?? activity.tahun_pelaksanaan;
  return years.some((year) => year >= startYear && year <= endYear);
}

function isBackupFileData(value: unknown): value is BackupFileData {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.mimeType === "string" &&
    typeof value.dataBase64 === "string"
  );
}

function isSupportFile(value: unknown): value is BackupSupportFile {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    (value.kategori === "aktivitas" || value.kategori === "output") &&
    typeof value.label === "string" &&
    (typeof value.url === "string" || value.url === null) &&
    (typeof value.storage_path === "string" || value.storage_path === null) &&
    (value.backup_file === undefined || isBackupFileData(value.backup_file))
  );
}

function isBackupReport(value: unknown): value is BackupReport {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    Number.isInteger(value.bulan) &&
    hasArray(value.support_files, isSupportFile) &&
    hasArray(value.monthly_report_outputs, isRecord)
  );
}

function isBackupActivity(value: unknown): value is BackupActivity {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.owner_id === "string" &&
    typeof value.judul_aktivitas === "string" &&
    Number.isInteger(value.tahun_pelaksanaan) &&
    hasArray(value.target_outputs, isRecord) &&
    hasArray(value.monthly_reports, isBackupReport)
  );
}

export function parseLogbookBackup(value: unknown): LogbookBackupBundle {
  if (!isRecord(value) || value.format !== "monev-logbook-backup" || value.version !== 1) {
    throw new Error("File bukan backup logbook Monev versi yang didukung.");
  }

  const years = requiredArray(value.years, "daftar tahun", (year): year is number =>
    typeof year === "number" && Number.isInteger(year) && year >= 2000 && year <= 2100);
  const activities = requiredArray(value.activities, "aktivitas", isBackupActivity);
  if (typeof value.exportedAt !== "string") {
    throw new Error("Tanggal pembuatan backup tidak valid.");
  }
  if (activities.some((activity) => !activityOverlapsYears(activity, years))) {
    throw new Error("Backup memuat aktivitas di luar tahun yang tercantum.");
  }

  return {
    ...value,
    format: "monev-logbook-backup",
    version: 1,
    exportedAt: value.exportedAt,
    years,
    activities,
  } as LogbookBackupBundle;
}

async function functionErrorMessage(error: Error): Promise<string> {
  if (!(error instanceof FunctionsHttpError) || !(error.context instanceof Response)) {
    return error.message;
  }
  try {
    const body: unknown = await error.context.clone().json();
    if (isRecord(body) && typeof body.error === "string") return body.error;
  } catch {
    return `Permintaan backup gagal (HTTP ${error.context.status}).`;
  }
  return `Permintaan backup gagal (HTTP ${error.context.status}).`;
}

export async function fetchBackupYears(): Promise<number[]> {
  const { data, error } = await supabase.functions.invoke<unknown>("logbook-backup", {
    body: { action: "years" },
  });
  if (error) throw new Error(await functionErrorMessage(error));
  if (!isRecord(data)) throw new Error("Server tidak mengembalikan daftar tahun.");
  return requiredArray(data.years, "daftar tahun", (year): year is number =>
    typeof year === "number" && Number.isInteger(year) && year >= 2000 && year <= 2100);
}

async function exportDatabaseBundle(years: number[]): Promise<LogbookBackupBundle> {
  const { data, error } = await supabase.functions.invoke<unknown>("logbook-backup", {
    body: { action: "export", years },
  });
  if (error) throw new Error(await functionErrorMessage(error));
  return parseLogbookBackup(data);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error ?? new Error("Gagal membaca lampiran."));
    reader.readAsDataURL(blob);
  });
}

export async function createBackupBundle(
  years: number[],
  onProgress?: (completed: number, total: number) => void,
): Promise<LogbookBackupBundle> {
  if (!years.length) throw new Error("Pilih minimal satu tahun.");
  const bundle = await exportDatabaseBundle(years);
  const files = bundle.activities.flatMap((activity) =>
    activity.monthly_reports.flatMap((report) =>
      report.support_files
        .filter((file) => Boolean(file.storage_path))
        .map((file) => ({ activity, report, file })),
    ),
  );

  for (const [index, item] of files.entries()) {
    if (!item.file.storage_path) continue;
    const downloaded = await fetchDriveFile(item.file.storage_path);
    item.file.backup_file = {
      name: downloaded.name || item.file.label,
      mimeType: downloaded.blob.type || "application/octet-stream",
      dataBase64: await blobToBase64(downloaded.blob),
    };
    onProgress?.(index + 1, files.length);
  }

  return bundle;
}

export function compressBackup(bundle: LogbookBackupBundle): Promise<Blob> {
  if (typeof CompressionStream === "undefined") {
    throw new Error("Browser ini belum mendukung kompresi backup. Gunakan Chrome atau Edge terbaru.");
  }
  const stream = new Blob([JSON.stringify(bundle)]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

export async function parseBackupBlob(blob: Blob): Promise<LogbookBackupBundle> {
  const bytes = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  let jsonBlob = blob;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Browser ini belum mendukung pembukaan backup gzip. Gunakan Chrome atau Edge terbaru.");
    }
    jsonBlob = await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
  }

  let value: unknown;
  try {
    value = JSON.parse(await jsonBlob.text());
  } catch {
    throw new Error("Isi file backup bukan JSON yang valid.");
  }
  return parseLogbookBackup(value);
}

export async function saveBackupLocally(bundle: LogbookBackupBundle) {
  const compressed = await compressBackup(bundle);
  const suffix = bundle.years.join("-");
  const url = URL.createObjectURL(compressed);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `backup-logbook-${suffix}.json.gz`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveBackupToDrive(
  bundle: LogbookBackupBundle,
  onProgress?: (completed: number, total: number) => void,
) {
  const compressed = await compressBackup(bundle);
  const bytes = new Uint8Array(await compressed.arrayBuffer());
  const partSize = 5 * 1024 * 1024;
  const partCount = Math.ceil(bytes.length / partSize);
  const backupId = crypto.randomUUID();
  const partFileIds: string[] = [];

  for (let index = 0; index < partCount; index += 1) {
    const part = bytes.subarray(index * partSize, Math.min(bytes.length, (index + 1) * partSize));
    try {
      const result = await uploadDriveBackupPart(backupId, index, part);
      partFileIds.push(result.fileId);
      onProgress?.(index + 1, partCount);
    } catch (error) {
      await cancelDriveBackup(backupId);
      throw error;
    }
  }

  try {
    return await finishDriveBackup({
      backupId,
      name: `backup-logbook-${bundle.years.join("-")}`,
      years: bundle.years,
      exportedAt: bundle.exportedAt,
      partFileIds,
    });
  } catch (error) {
    await cancelDriveBackup(backupId);
    throw error;
  }
}

export async function fetchBackupFromDrive(fileId: string): Promise<LogbookBackupBundle> {
  const manifest = await fetchDriveBackupManifest(fileId);
  if (
    manifest.format !== "monev-logbook-backup" ||
    manifest.version !== 1 ||
    !Array.isArray(manifest.partFileIds) ||
    manifest.partFileIds.length === 0
  ) {
    throw new Error("Manifest backup Google Drive tidak valid.");
  }

  const parts: Uint8Array[] = [];
  let totalBytes = 0;
  for (const partFileId of manifest.partFileIds) {
    const blob = await fetchDriveBackupPart(partFileId);
    const part = new Uint8Array(await blob.arrayBuffer());
    parts.push(part);
    totalBytes += part.length;
  }

  const archive = new Uint8Array(totalBytes);
  let offset = 0;
  for (const part of parts) {
    archive.set(part, offset);
    offset += part.length;
  }
  return parseBackupBlob(new Blob([archive]));
}

export function matchBackupActivities(
  incoming: BackupActivity[],
  current: BackupActivity[],
): BackupPreview[] {
  const currentById = new Map(current.map((activity) => [activity.id, activity]));
  const currentByIdentity = new Map(
    current.map((activity) => [
      `${activity.owner_id}|${activity.tahun_pelaksanaan}|${activity.judul_aktivitas.trim().toLocaleLowerCase()}`,
      activity,
    ]),
  );

  return incoming.map((activity) => ({
    incoming: activity,
    current:
      currentById.get(activity.id) ??
      currentByIdentity.get(
        `${activity.owner_id}|${activity.tahun_pelaksanaan}|${activity.judul_aktivitas.trim().toLocaleLowerCase()}`,
      ) ??
      null,
  }));
}

export async function restoreBackupActivities(
  activities: BackupActivity[],
  onProgress?: (completed: number, total: number) => void,
) {
  const updatedActivities = structuredClone(activities);
  const attachments = updatedActivities.flatMap((activity) =>
    activity.monthly_reports.flatMap((report) =>
      report.support_files
        .filter((file) => Boolean(file.backup_file))
        .map((file) => ({ activity, report, file })),
    ),
  );

  for (const item of updatedActivities.flatMap((activity) =>
    activity.monthly_reports.flatMap((report) =>
      report.support_files
        .filter((file) => Boolean(file.storage_path) && !file.backup_file)
        .map((file) => file.label),
    ),
  )) {
    throw new Error(`Backup tidak menyertakan isi lampiran "${item}". Buat backup ulang dengan versi terbaru.`);
  }

  const restoreId = crypto.randomUUID();
  const uploadedFiles: { fileId: string; ownerId: string }[] = [];
  let shouldCleanupAttachments = true;
  try {
    for (const [index, item] of attachments.entries()) {
      const backupFile = item.file.backup_file;
      if (!backupFile) continue;
      const uploaded = await uploadBackupAttachment({
        restoreId,
        ownerId: item.activity.owner_id,
        activityId: item.activity.id,
        bulan: item.report.bulan,
        fileName: backupFile.name,
        mimeType: backupFile.mimeType,
        dataBase64: backupFile.dataBase64,
      });
      uploadedFiles.push({ fileId: uploaded.fileId, ownerId: item.activity.owner_id });
      item.file.storage_path = uploaded.fileId;
      delete item.file.backup_file;
      onProgress?.(index + 1, attachments.length);
    }

    if (uploadedFiles.length) {
      await finalizeBackupAttachments(restoreId, uploadedFiles);
    }

    const { data, error } = await supabase.functions.invoke<unknown>("logbook-backup", {
      body: { action: "restore", activities: updatedActivities },
    });
    if (error) {
      const message = await functionErrorMessage(error);
      if (!(error instanceof FunctionsHttpError)) {
        shouldCleanupAttachments = false;
        throw new Error(
          `${message} Permintaan pemulihan mungkin sudah diproses; file lampiran tetap disimpan agar tautan data tidak rusak.`,
          { cause: error },
        );
      }
      throw new Error(message, { cause: error });
    }
    if (!isRecord(data) || typeof data.restoredActivities !== "number") {
      shouldCleanupAttachments = false;
      throw new Error(
        "Respons pemulihan tidak valid. Permintaan mungkin sudah diproses; file lampiran tetap disimpan agar tautan data tidak rusak.",
      );
    }
    return { restoredActivities: data.restoredActivities };
  } catch (error) {
    if (uploadedFiles.length && shouldCleanupAttachments) {
      try {
        await cleanupBackupAttachments(restoreId, uploadedFiles.map((file) => file.fileId));
      } catch (cleanupError) {
        const detail = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
        const original = error instanceof Error ? error.message : String(error);
        throw new Error(
          `${original} File lampiran sementara juga gagal dibersihkan: ${detail}`,
          { cause: cleanupError },
        );
      }
    }
    throw error;
  }
}

export async function deleteLogbookYears(years: number[]) {
  const { data, error } = await supabase.functions.invoke<unknown>("logbook-backup", {
    body: { action: "delete_years", years },
  });
  if (error) throw new Error(await functionErrorMessage(error));
  if (!isRecord(data) || typeof data.deletedActivities !== "number") {
    throw new Error("Server tidak mengembalikan hasil penghapusan yang valid.");
  }
  return data.deletedActivities;
}

export async function previewBackupAgainstCurrent(bundle: LogbookBackupBundle) {
  const current = await exportDatabaseBundle(bundle.years);
  return matchBackupActivities(bundle.activities, current.activities);
}

export type { DriveBackupSummary };
