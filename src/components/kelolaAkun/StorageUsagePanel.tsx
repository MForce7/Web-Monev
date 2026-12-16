import { useEffect, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { fetchDriveStorageUsage, fetchSupabaseProjectStatus, setSupabaseProjectActive, type DriveStorageUsage, type SupabaseProjectStatus } from "@lib/driveApi";
import { supabase } from "@lib/supabase";

const DATABASE_LIMIT_BYTES = 500 * 1024 ** 2;
const LOW_STORAGE_BYTES = 75 * 1024 ** 2;

async function getEdgeFunctionErrorMessage(error: Error) {
  if (!(error instanceof FunctionsHttpError) || !(error.context instanceof Response)) {
    return error.message;
  }

  const body = await error.context.clone().text();
  if (!body.trim()) return `Edge Function gagal (HTTP ${error.context.status}).`;

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return `Edge Function gagal (HTTP ${error.context.status}): ${body.slice(0, 240)}`;
  }

  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }
  return `Edge Function gagal (HTTP ${error.context.status}).`;
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${Math.round(bytes)} B`;
}

function isValidDriveUsage(usage: DriveStorageUsage) {
  return (
    usage.limitBytes > 0 &&
    [
      usage.totalUsedBytes,
      usage.appUsedBytes,
      usage.otherUsedBytes,
      usage.limitBytes,
      usage.availableBytes,
    ].every((value) => Number.isFinite(value) && value >= 0)
  );
}

async function fetchDatabaseUsageBytes() {
  const { data, error } = await supabase.functions.invoke<{ usedBytes: number | string }>(
    "storage-usage",
  );
  if (error) throw new Error(await getEdgeFunctionErrorMessage(error));
  if (!data || (typeof data.usedBytes !== "number" && typeof data.usedBytes !== "string")) {
    throw new Error("Server tidak mengembalikan ukuran database yang valid.");
  }

  const bytes = Number(data.usedBytes);
  if (!Number.isSafeInteger(bytes) || bytes < 0) {
    throw new Error("Server mengembalikan ukuran database yang tidak valid.");
  }
  return bytes;
}

async function fetchStorageSnapshot() {
  const [driveResult, databaseResult] = await Promise.allSettled([
    fetchDriveStorageUsage(),
    fetchDatabaseUsageBytes(),
  ]);
  const driveUsage =
    driveResult.status === "fulfilled" && isValidDriveUsage(driveResult.value)
      ? driveResult.value
      : null;
  const driveError = driveUsage
    ? ""
    : driveResult.status === "rejected"
      ? driveResult.reason instanceof Error
        ? driveResult.reason.message
        : String(driveResult.reason)
      : "Server mengembalikan informasi Google Drive yang tidak valid.";
  const databaseUsedBytes =
    databaseResult.status === "fulfilled" ? databaseResult.value : null;
  const databaseError =
    databaseResult.status === "rejected"
      ? databaseResult.reason instanceof Error
        ? databaseResult.reason.message
        : String(databaseResult.reason)
      : "";

  return { driveUsage, driveError, databaseUsedBytes, databaseError };
}

function WarningLabel({ remainingBytes }: { remainingBytes: number }) {
  if (remainingBytes > LOW_STORAGE_BYTES) return null;
  return (
    <span className="rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700">
      Ruang tersisa hampir habis
    </span>
  );
}

function StorageBar({
  segments,
  label,
}: {
  segments: { name: string; bytes: number; color: string }[];
  label: string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.bytes, 0);
  return (
    <div
      role="img"
      aria-label={label}
      className="flex h-3 overflow-hidden rounded-full bg-slate-100"
    >
      {segments.map((segment) => (
        <span
          key={segment.name}
          title={`${segment.name}: ${formatBytes(segment.bytes)}`}
          className={segment.color}
          style={{ width: `${total ? (segment.bytes / total) * 100 : 0}%` }}
        />
      ))}
    </div>
  );
}

function StorageLine({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 text-xs">
      <span className="flex min-w-0 items-center gap-2 text-slate-600">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${color}`} />
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 font-semibold text-slate-800">{value}</span>
    </div>
  );
}

export function StorageUsagePanel() {
  const [driveUsage, setDriveUsage] = useState<DriveStorageUsage | null>(null);
  const [databaseUsedBytes, setDatabaseUsedBytes] = useState<number | null>(null);
  const [driveError, setDriveError] = useState("");
  const [databaseError, setDatabaseError] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [projectStatus, setProjectStatus] = useState<SupabaseProjectStatus | null>(null);
  const [projectControlLoading, setProjectControlLoading] = useState(false);
  const [projectControlError, setProjectControlError] = useState("");
  const [projectControlMessage, setProjectControlMessage] = useState("");

  const checkProjectStatus = async () => {
    setProjectControlLoading(true);
    setProjectControlError("");
    setProjectControlMessage("");
    try {
      const result = await fetchSupabaseProjectStatus();
      setProjectStatus(result.status);
    } catch (error) {
      setProjectControlError(error instanceof Error ? error.message : "Gagal membaca status proyek.");
    } finally {
      setProjectControlLoading(false);
    }
  };

  const toggleProject = async (active: boolean) => {
    const action = active ? "mengaktifkan kembali" : "menonaktifkan";
    if (!window.confirm(`Yakin ingin ${action} proyek Supabase? ${active ? "Pemulihan dapat memerlukan beberapa menit." : "Semua pengguna akan kehilangan akses ke aplikasi dan database sampai proyek dipulihkan."}`)) return;
    setProjectControlLoading(true);
    setProjectControlError("");
    setProjectControlMessage("");
    try {
      const result = await setSupabaseProjectActive(active);
      setProjectStatus(result.status);
      setProjectControlMessage(active ? "Permintaan pemulihan dikirim. Periksa status kembali beberapa saat lagi." : "Permintaan penonaktifan dikirim.");
    } catch (error) {
      setProjectControlError(error instanceof Error ? error.message : `Gagal ${action} proyek.`);
    } finally {
      setProjectControlLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadInitialStorage = async () => {
      const snapshot = await fetchStorageSnapshot();
      if (!active) return;
      setDriveUsage(snapshot.driveUsage);
      setDriveError(snapshot.driveError);
      setDatabaseUsedBytes(snapshot.databaseUsedBytes);
      setDatabaseError(snapshot.databaseError);
      setLastUpdated(new Date());
      setLoading(false);
    };
    void loadInitialStorage();
    return () => {
      active = false;
    };
  }, []);

  const refresh = async () => {
    setLoading(true);
    setDriveError("");
    setDatabaseError("");
    const snapshot = await fetchStorageSnapshot();
    setDriveUsage(snapshot.driveUsage);
    setDriveError(snapshot.driveError);
    setDatabaseUsedBytes(snapshot.databaseUsedBytes);
    setDatabaseError(snapshot.databaseError);
    setLastUpdated(new Date());
    setLoading(false);
  };

  const databaseAvailableBytes =
    databaseUsedBytes === null ? null : Math.max(0, DATABASE_LIMIT_BYTES - databaseUsedBytes);
  const driveRemainingBytes = driveUsage?.availableBytes ?? null;
  const driveAppBytes =
    driveUsage === null ? 0 : Math.min(driveUsage.appUsedBytes, driveUsage.limitBytes);
  const driveOtherBytes =
    driveUsage === null
      ? 0
      : Math.min(
          driveUsage.otherUsedBytes,
          Math.max(0, driveUsage.limitBytes - driveAppBytes),
        );
  const driveFreeBytes =
    driveUsage === null
      ? 0
      : Math.max(0, driveUsage.limitBytes - driveAppBytes - driveOtherBytes);
  const databaseUsedForBar =
    databaseUsedBytes === null ? 0 : Math.min(databaseUsedBytes, DATABASE_LIMIT_BYTES);
  const databaseFreeForBar =
    databaseAvailableBytes === null ? 0 : databaseAvailableBytes;

  return (
    <section aria-label="Pemakaian penyimpanan" className="grid gap-3 lg:grid-cols-2">
      <article className="min-w-0 rounded-2xl border border-[#dce5f2] bg-white p-4 shadow-sm sm:p-5 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#1b3560]">Status proyek Supabase</h3>
            <p className="mt-1 text-xs text-slate-500">Kontrol pause dan pemulihan proyek melalui Supabase Management API.</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${projectStatus === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : projectStatus === "INACTIVE" ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-600"}`}>
            {projectStatus === "ACTIVE" ? "Nyala" : projectStatus === "INACTIVE" ? "Mati" : projectStatus ?? "Belum diperiksa"}
          </span>
        </div>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <button type="button" disabled={projectControlLoading} onClick={() => void checkProjectStatus()} className="rounded-full border border-[#9db8e0] px-4 py-2 text-xs font-bold text-[#1f4e8c] disabled:opacity-50">{projectControlLoading ? "Memproses…" : "Periksa status"}</button>
          <button type="button" disabled={projectControlLoading || projectStatus === "INACTIVE"} onClick={() => void toggleProject(false)} className="rounded-full border border-red-200 px-4 py-2 text-xs font-bold text-red-700 disabled:opacity-50">Nonaktifkan</button>
          <button type="button" disabled={projectControlLoading || projectStatus === "ACTIVE"} onClick={() => void toggleProject(true)} className="rounded-full bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Aktifkan</button>
        </div>
        {projectControlError && <p role="alert" className="mt-2 text-xs text-red-700">{projectControlError}</p>}
        {projectControlMessage && <p role="status" className="mt-2 text-xs text-emerald-800">{projectControlMessage}</p>}
      </article>
      <article className="min-w-0 rounded-2xl border border-[#dce5f2] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#1b3560]">Google Drive</h3>
            <p className="mt-1 text-xs text-slate-500">
              File Monev dibandingkan dengan pemakaian Drive lainnya.
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            {driveRemainingBytes !== null && (
              <WarningLabel remainingBytes={driveRemainingBytes} />
            )}
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="text-xs font-bold text-[#1f4e8c] hover:underline disabled:cursor-wait disabled:opacity-50"
            >
              {loading ? "Memuat..." : "Muat ulang"}
            </button>
          </div>
        </div>

        {loading && !driveUsage ? (
          <div className="space-y-3" aria-live="polite">
            <div className="h-3 animate-pulse rounded-full bg-slate-100" />
            <p className="text-xs text-slate-500">Memuat pemakaian Google Drive...</p>
          </div>
        ) : driveError ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            Gagal memuat storage Google Drive: {driveError}
          </p>
        ) : driveUsage ? (
          <>
            <StorageBar
              label={`Drive: Monev ${formatBytes(driveAppBytes)}, lainnya ${formatBytes(driveOtherBytes)}, tersedia ${formatBytes(driveFreeBytes)}`}
              segments={[
                { name: "Monev", bytes: driveAppBytes, color: "bg-[#1f4e8c]" },
                { name: "Di luar Monev", bytes: driveOtherBytes, color: "bg-[#8b7bd8]" },
                { name: "Tersedia", bytes: driveFreeBytes, color: "bg-slate-100" },
              ]}
            />
            <div className="mt-3 space-y-2">
              <StorageLine
                color="bg-[#1f4e8c]"
                label="Dipakai Monev"
                value={formatBytes(driveUsage.appUsedBytes)}
              />
              <StorageLine
                color="bg-[#8b7bd8]"
                label="Drive di luar Monev"
                value={formatBytes(driveUsage.otherUsedBytes)}
              />
              <StorageLine
                color={driveUsage.availableBytes <= LOW_STORAGE_BYTES ? "bg-red-500" : "bg-slate-100"}
                label={`Sisa dari ${formatBytes(driveUsage.limitBytes)}`}
                value={formatBytes(driveUsage.availableBytes)}
              />
            </div>
          </>
        ) : null}
      </article>

      <article className="min-w-0 rounded-2xl border border-[#dce5f2] bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex min-h-10 items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#1b3560]">Database Supabase</h3>
            <p className="mt-1 text-xs text-slate-500">Pemakaian database dan kuota Free tier.</p>
          </div>
          {databaseAvailableBytes !== null && (
            <WarningLabel remainingBytes={databaseAvailableBytes} />
          )}
        </div>

        {loading && databaseUsedBytes === null ? (
          <div className="space-y-3" aria-live="polite">
            <div className="h-3 animate-pulse rounded-full bg-slate-100" />
            <p className="text-xs text-slate-500">Memuat pemakaian database...</p>
          </div>
        ) : databaseError ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            Gagal memuat storage database: {databaseError}
          </p>
        ) : databaseUsedBytes !== null && databaseAvailableBytes !== null ? (
          <>
            <StorageBar
              label={`Database: dipakai ${formatBytes(databaseUsedBytes)} dari ${formatBytes(DATABASE_LIMIT_BYTES)}`}
              segments={[
                {
                  name: "Terpakai",
                  bytes: databaseUsedForBar,
                  color:
                    databaseAvailableBytes <= LOW_STORAGE_BYTES
                      ? "bg-red-500"
                      : "bg-[#1f4e8c]",
                },
                { name: "Tersedia", bytes: databaseFreeForBar, color: "bg-slate-100" },
              ]}
            />
            <div className="mt-3 space-y-2">
              <StorageLine
                color={
                  databaseAvailableBytes <= LOW_STORAGE_BYTES ? "bg-red-500" : "bg-[#1f4e8c]"
                }
                label="Dipakai database"
                value={formatBytes(databaseUsedBytes)}
              />
              <StorageLine
                color="bg-slate-100"
                label={`Sisa dari ${formatBytes(DATABASE_LIMIT_BYTES)}`}
                value={formatBytes(databaseAvailableBytes)}
              />
            </div>
          </>
        ) : null}
      </article>

      {lastUpdated && (
        <p className="text-right text-[11px] text-slate-400 lg:col-span-2">
          Diperbarui {lastUpdated.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
        </p>
      )}
    </section>
  );
}
