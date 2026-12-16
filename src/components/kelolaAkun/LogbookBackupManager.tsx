import { useEffect, useRef, useState, type ReactNode } from "react";
import ModalPortal from "@components/ModalPortal";
import {
  fetchBackupFromDrive,
  fetchBackupYears,
  createBackupBundle,
  deleteLogbookYears,
  parseBackupBlob,
  previewBackupAgainstCurrent,
  restoreBackupActivities,
  saveBackupLocally,
  saveBackupToDrive,
  activityOverlapsYears,
  type BackupActivity,
  type BackupPreview,
  type LogbookBackupBundle,
} from "@lib/logbookBackup";
import { listDriveBackups, type DriveBackupSummary } from "@lib/driveApi";

type Props = {
  onDataChanged?: () => void;
};

function activitySummary(activity: BackupActivity) {
  const reports = activity.monthly_reports ?? [];
  return {
    researcher: String(activity.nama_ketua ?? "Periset"),
    unit: String(activity.unit_kerja ?? "-"),
    title: activity.judul_aktivitas || "(Tanpa judul)",
    status: String(activity.status_pelaksanaan ?? "-"),
    progress: Number(activity.progres_total ?? 0),
    targets: (activity.target_outputs ?? []).length,
    reports: reports.length,
    attachments: reports.reduce(
      (count, report) => count + (report.support_files ?? []).length,
      0,
    ),
  };
}

function ModalFrame({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-5"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#dbe6f7] px-4 py-3 sm:px-5">
            <h3 className="text-base font-extrabold text-[#1b3560]">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-3 py-1 text-lg font-bold text-slate-500 hover:bg-slate-100"
              aria-label="Tutup"
            >
              ×
            </button>
          </header>
          {children}
        </section>
      </div>
    </ModalPortal>
  );
}

export function LogbookBackupManager({ onDataChanged }: Props) {
  const [years, setYears] = useState<number[]>([]);
  const [selectedYears, setSelectedYears] = useState<number[]>([]);
  const [loadingYears, setLoadingYears] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [showDelete, setShowDelete] = useState(false);
  const [showDriveList, setShowDriveList] = useState(false);
  const [driveBackups, setDriveBackups] = useState<DriveBackupSummary[]>([]);
  const [backupBundle, setBackupBundle] = useState<LogbookBackupBundle | null>(null);
  const [restoreYears, setRestoreYears] = useState<number[]>([]);
  const [previewRows, setPreviewRows] = useState<BackupPreview[]>([]);
  const [choices, setChoices] = useState<Record<string, "incoming" | "current">>({});
  const [fileName, setFileName] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshYears = async () => {
    setLoadingYears(true);
    try {
      const available = await fetchBackupYears();
      setYears(available);
      setSelectedYears((current) => current.filter((year) => available.includes(year)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoadingYears(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchBackupYears()
      .then((available) => {
        if (!active) return;
        setYears(available);
        setSelectedYears((current) => current.filter((year) => available.includes(year)));
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => {
        if (active) setLoadingYears(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const toggleYear = (year: number) => {
    setSelectedYears((current) =>
      current.includes(year) ? current.filter((item) => item !== year) : [...current, year].sort((a, b) => b - a),
    );
    setError("");
    setMessage("");
  };

  const beginBackup = async (destination: "local" | "drive") => {
    if (!selectedYears.length || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    setProgress("Mengambil data logbook...");
    try {
      const currentYears = await fetchBackupYears();
      setYears(currentYears);
      const currentSelection = selectedYears.filter((year) => currentYears.includes(year));
      if (currentSelection.length !== selectedYears.length) {
        setSelectedYears(currentSelection);
        throw new Error("Daftar tahun berubah sejak terakhir diperiksa. Periksa pilihan tahun lalu ulangi backup.");
      }
      if (!currentSelection.length) throw new Error("Tidak ada tahun terpilih yang masih memiliki aktivitas.");
      const bundle = await createBackupBundle(currentSelection, (completed, total) => {
        setProgress(`Menyalin lampiran dari Drive ${completed}/${total}...`);
      });
      if (destination === "local") {
        await saveBackupLocally(bundle);
        setMessage(`Backup tahun ${bundle.years.join(", ")} berhasil diunduh ke perangkat.`);
      } else {
        setProgress("Menyimpan backup terkompresi ke Google Drive...");
        const saved = await saveBackupToDrive(bundle, (completed, total) => {
          setProgress(`Mengunggah bagian backup ${completed}/${total}...`);
        });
        setMessage(`Backup berhasil disimpan di Google Drive: ${saved.name}`);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const confirmDelete = async () => {
    if (!selectedYears.length || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    setProgress("Menghapus data tahun terpilih...");
    try {
      const currentYears = await fetchBackupYears();
      setYears(currentYears);
      const currentSelection = selectedYears.filter((year) => currentYears.includes(year));
      if (currentSelection.length !== selectedYears.length) {
        setSelectedYears(currentSelection);
        throw new Error("Daftar tahun berubah sejak terakhir diperiksa. Periksa pilihan tahun lalu ulangi penghapusan.");
      }
      if (!currentSelection.length) throw new Error("Tidak ada tahun terpilih yang masih memiliki aktivitas.");
      const deleted = await deleteLogbookYears(currentSelection);
      setMessage(`${deleted} aktivitas dan seluruh data logbook turunannya dihapus. Akun dan file Drive tetap disimpan.`);
      setShowDelete(false);
      await refreshYears();
      onDataChanged?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const openPreview = async (bundle: LogbookBackupBundle, sourceName: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    setProgress("Membandingkan backup dengan data saat ini...");
    try {
      const currentYears = await fetchBackupYears();
      setYears(currentYears);
      setSelectedYears((selected) => selected.filter((year) => currentYears.includes(year)));
      const rows = await previewBackupAgainstCurrent(bundle);
      setBackupBundle(bundle);
      setRestoreYears(bundle.years);
      setPreviewRows(rows);
      setFileName(sourceName);
      setChoices(
        Object.fromEntries(
          rows.filter((row) => row.current).map((row) => [row.incoming.id, "current"]),
        ),
      );
      setShowDriveList(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const readLocalBackup = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const bundle = await parseBackupBlob(file);
      await openPreview(bundle, file.name);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const openDriveBackups = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const currentYears = await fetchBackupYears();
      setYears(currentYears);
      setSelectedYears((selected) => selected.filter((year) => currentYears.includes(year)));
      setDriveBackups(await listDriveBackups());
      setShowDriveList(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const readDriveBackup = async (backup: DriveBackupSummary) => {
    setBusy(true);
    setError("");
    setProgress("Mengunduh backup dari Google Drive...");
    try {
      const bundle = await fetchBackupFromDrive(backup.fileId);
      await openPreview(bundle, backup.name);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const chooseAllConflicts = (choice: "incoming" | "current") => {
    setChoices(
      Object.fromEntries(
        previewRows
          .filter((row) => row.current && activityOverlapsYears(row.incoming, restoreYears))
          .map((row) => [row.incoming.id, choice]),
      ),
    );
  };

  const restoreSelected = async () => {
    if (!backupBundle || busy) return;
    const selected = previewRows
      .filter((row) => activityOverlapsYears(row.incoming, restoreYears))
      .filter((row) => !row.current || choices[row.incoming.id] === "incoming")
      .map((row) => row.incoming);
    if (!selected.length) {
      setShowDriveList(false);
      setBackupBundle(null);
      setRestoreYears([]);
      setMessage("Tidak ada data backup yang dipilih untuk dipulihkan.");
      return;
    }

    setBusy(true);
    setError("");
    setProgress("Memulihkan lampiran...");
    try {
      const result = await restoreBackupActivities(selected, (completed, total) => {
        setProgress(`Memulihkan lampiran ${completed}/${total}...`);
      });
      setMessage(`${result.restoredActivities} aktivitas berhasil dipulihkan dari ${fileName}.`);
      setBackupBundle(null);
      setRestoreYears([]);
      setPreviewRows([]);
      setChoices({});
      onDataChanged?.();
      await refreshYears();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const hasAllYears = years.length > 0 && selectedYears.length === years.length;
  const previewRowsForRestore = previewRows.filter((row) => activityOverlapsYears(row.incoming, restoreYears));
  const allRestoreYearsSelected = !!backupBundle && restoreYears.length === backupBundle.years.length;

  return (
    <section className="rounded-2xl border border-[#dce5f2] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-extrabold text-[#1b3560]">Backup dan pemulihan logbook</h3>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">
            Pilih tahun untuk backup atau penghapusan. Backup mencakup aktivitas, target, laporan,
            output, dan file lampiran Drive. DOI atau tautan eksternal dipertahankan sebagai tautan;
            akun periset tidak termasuk. Tahun diambil dari rentang pelaksanaan; aktivitas lintas tahun
            akan muncul pada setiap tahun yang dicakup. Penghapusan mempertahankan akun serta file Drive.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3 sm:justify-end">
          <button
            type="button"
            onClick={() => void refreshYears()}
            disabled={loadingYears || busy}
            className="text-left text-xs font-bold text-slate-600 hover:underline disabled:opacity-50 sm:text-right"
          >
            {loadingYears ? "Memeriksa..." : "Periksa tahun terbaru"}
          </button>
          {years.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedYears(hasAllYears ? [] : years)}
              className="text-left text-xs font-bold text-[#1f4e8c] hover:underline sm:text-right"
            >
              {hasAllYears ? "Batal pilih semua" : "Pilih semua tahun"}
            </button>
          )}
        </div>
      </div>

      <div className="mt-4">
        {loadingYears ? (
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" aria-label="Memuat tahun logbook" />
        ) : years.length ? (
          <div className="flex flex-wrap gap-2">
            {years.map((year) => (
              <label
                key={year}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
                  selectedYears.includes(year)
                    ? "border-[#9db8e0] bg-[#f2f6fc] text-[#1f4e8c]"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedYears.includes(year)}
                  onChange={() => toggleYear(year)}
                  disabled={busy}
                  className="accent-[#1f4e8c]"
                />
                {year}
              </label>
            ))}
          </div>
        ) : (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            Belum ada tahun yang memiliki aktivitas untuk di-backup atau dihapus.
          </p>
        )}
        {!loadingYears && years.length > 0 && (
          <p className="mt-2 text-[11px] text-slate-500">
            Tahun terdeteksi dari aktivitas yang tersimpan: {years.join(", ")}.
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void beginBackup("drive")}
          disabled={busy || selectedYears.length === 0}
          className="rounded-full bg-[#1f4e8c] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#173d70] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Backup ke Google Drive
        </button>
        <button
          type="button"
          onClick={() => void beginBackup("local")}
          disabled={busy || selectedYears.length === 0}
          className="rounded-full border border-[#9db8e0] bg-white px-4 py-2 text-xs font-bold text-[#1f4e8c] transition-colors hover:bg-[#f5f8fd] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Backup ke perangkat
        </button>
        <button
          type="button"
          onClick={() => {
            setError("");
            setShowDelete(true);
          }}
          disabled={busy || selectedYears.length === 0}
          className="rounded-full border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Hapus data tahun
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
          className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Import dari perangkat
        </button>
        <button
          type="button"
          onClick={() => void openDriveBackups()}
          disabled={busy}
          className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Import dari Google Drive
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".gz,.json,application/gzip,application/json"
          className="hidden"
          onChange={(event) => void readLocalBackup(event.target.files?.[0])}
        />
      </div>

      {busy && progress && (
        <p role="status" aria-live="polite" className="mt-3 text-xs font-medium text-[#1f4e8c]">
          {progress}
        </p>
      )}
      {message && (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 break-words rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}

      {showDelete && (
        <ModalFrame title="Hapus data logbook per tahun" onClose={() => !busy && setShowDelete(false)}>
          <div className="space-y-3 overflow-y-auto p-4 text-sm text-slate-600 sm:p-5">
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
            <p>
              Data aktivitas, target, laporan bulanan, dan output untuk tahun berikut akan dihapus
              permanen:
            </p>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Jika rentang satu aktivitas mencakup salah satu tahun terpilih, seluruh aktivitas beserta
              semua laporan tahunannya akan dihapus.
            </p>
            <p className="rounded-lg bg-red-50 px-3 py-2 font-bold text-red-800">
              Tahun {selectedYears.slice().sort((a, b) => a - b).join(", ")}
            </p>
            <p>
              Akun/profil periset dan file fisik di Google Drive tidak akan dihapus. Pastikan backup
              sudah tersedia sebelum melanjutkan.
            </p>
            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowDelete(false)}
                disabled={busy}
                className="rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={busy}
                className="rounded-full bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {busy ? "Menghapus..." : "Ya, hapus data tahun"}
              </button>
            </div>
          </div>
        </ModalFrame>
      )}

      {showDriveList && (
        <ModalFrame title="Pilih backup di Google Drive" onClose={() => !busy && setShowDriveList(false)}>
          <div className="space-y-2 overflow-y-auto p-4 sm:p-5">
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
            {busy && <p className="text-sm text-slate-500">{progress || "Memuat backup..."}</p>}
            {!busy && driveBackups.length === 0 && (
              <p className="rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-500">
                Belum ada backup logbook di Google Drive.
              </p>
            )}
            {driveBackups.map((backup) => (
              <button
                key={backup.fileId}
                type="button"
                disabled={busy}
                onClick={() => void readDriveBackup(backup)}
                className="flex w-full flex-col gap-1 rounded-xl border border-slate-200 px-3 py-3 text-left transition-colors hover:border-[#9db8e0] hover:bg-[#f5f8fd] disabled:opacity-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-bold text-[#1b3560]">{backup.name}</span>
                <span className="text-xs text-slate-500">
                  Tahun {(backup.years ?? []).join(", ")} · {backup.partCount} bagian
                </span>
              </button>
            ))}
            <p className="pt-2 text-[11px] text-slate-400">
              Impor akan menampilkan perbandingan dengan data sekarang sebelum pemulihan.
            </p>
          </div>
        </ModalFrame>
      )}

      {backupBundle && (
        <ModalFrame
          title="Tinjau dan pulihkan backup"
          onClose={() => {
            if (busy) return;
            setBackupBundle(null);
            setRestoreYears([]);
            setPreviewRows([]);
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0 border-b border-slate-100 px-4 py-3 text-xs text-slate-600 sm:px-5">
              {error && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700">{error}</p>}
              <p className="font-bold text-[#1b3560]">{fileName}</p>
              <p className="mt-1">
                Tahun {backupBundle.years.join(", ")} · {previewRows.length} aktivitas dalam backup ·{" "}
                {previewRows.filter((row) => row.current).length} konflik dengan data sekarang.
              </p>
              <div className="mt-3 rounded-lg bg-slate-50 p-3">
                <p className="mb-2 font-bold text-[#1b3560]">Pilih tahun yang akan dipulihkan</p>
                <div className="flex flex-wrap gap-2">
                  {backupBundle.years.map((year) => {
                    const alreadyExists = years.includes(year);
                    return (
                      <label key={year} className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#1f4e8c]">
                        <input
                          type="checkbox"
                          checked={restoreYears.includes(year)}
                          onChange={() => setRestoreYears((current) => current.includes(year) ? current.filter((value) => value !== year) : [...current, year].sort((a, b) => b - a))}
                          disabled={busy}
                          className="accent-[#1f4e8c]"
                        />
                        {year}
                        <span className={alreadyExists ? "text-amber-700" : "text-emerald-700"}>
                          {alreadyExists ? "sudah ada" : "tahun baru"}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <p className="text-slate-500">Status mengikuti pemeriksaan aktivitas terbaru di database.</p>
                  <button type="button" onClick={() => setRestoreYears(allRestoreYearsSelected ? [] : backupBundle.years)} disabled={busy} className="font-bold text-[#1f4e8c] hover:underline disabled:opacity-50">
                    {allRestoreYearsSelected ? "Batal pilih semua" : "Pilih semua tahun"}
                  </button>
                </div>
              </div>
              {previewRowsForRestore.some((row) => row.current) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => chooseAllConflicts("incoming")}
                    disabled={busy}
                    className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-bold text-[#1f4e8c] hover:bg-slate-100 disabled:opacity-50"
                  >
                    Pilih semua data backup
                  </button>
                  <button
                    type="button"
                    onClick={() => chooseAllConflicts("current")}
                    disabled={busy}
                    className="rounded-full border border-slate-300 bg-white px-3 py-1.5 font-bold text-[#1f4e8c] hover:bg-slate-100 disabled:opacity-50"
                  >
                    Pertahankan semua data saat ini
                  </button>
                </div>
              )}
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
              {previewRowsForRestore.map((row) => {
                const incoming = activitySummary(row.incoming);
                const current = row.current ? activitySummary(row.current) : null;
                const choice = choices[row.incoming.id] ?? "incoming";
                return (
                  <article key={row.incoming.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-bold text-[#1b3560]">{incoming.title}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {incoming.researcher} · {incoming.unit} · {row.incoming.tahun_pelaksanaan}
                        </p>
                      </div>
                      <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        row.current ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"
                      }`}>
                        {row.current ? "Konflik" : "Aktivitas baru"}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {[
                        { title: "Current", summary: current, selected: choice === "current" },
                        { title: "Incoming backup", summary: incoming, selected: choice === "incoming" },
                      ].map((side) => (
                        <div
                          key={side.title}
                          className={`rounded-lg border p-2.5 text-xs ${
                            side.selected ? "border-[#7fa2d3] bg-[#f5f8fd]" : "border-slate-100 bg-slate-50/60"
                          }`}
                        >
                          <p className="mb-1.5 font-bold text-[#1f4e8c]">{side.title}</p>
                          {side.summary ? (
                            <dl className="space-y-1 text-slate-600">
                              <div className="flex justify-between gap-2"><dt>Status</dt><dd className="text-right font-medium">{side.summary.status}</dd></div>
                              <div className="flex justify-between gap-2"><dt>Progres</dt><dd className="font-medium">{side.summary.progress}%</dd></div>
                              <div className="flex justify-between gap-2"><dt>Target / laporan</dt><dd className="font-medium">{side.summary.targets} / {side.summary.reports}</dd></div>
                              <div className="flex justify-between gap-2"><dt>Lampiran</dt><dd className="font-medium">{side.summary.attachments}</dd></div>
                            </dl>
                          ) : (
                            <p className="text-slate-400">Belum ada data saat ini.</p>
                          )}
                        </div>
                      ))}
                    </div>
                    {row.current && (
                      <fieldset className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs">
                        <legend className="sr-only">Pilih data untuk {incoming.title}</legend>
                        <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                          <input
                            type="radio"
                            name={`restore-${row.incoming.id}`}
                            checked={choice === "incoming"}
                            onChange={() => setChoices((value) => ({ ...value, [row.incoming.id]: "incoming" }))}
                            disabled={busy}
                          />
                          Gunakan data backup
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                          <input
                            type="radio"
                            name={`restore-${row.incoming.id}`}
                            checked={choice === "current"}
                            onChange={() => setChoices((value) => ({ ...value, [row.incoming.id]: "current" }))}
                            disabled={busy}
                          />
                          Pertahankan data saat ini
                        </label>
                      </fieldset>
                    )}
                  </article>
                );
              })}
            </div>
            <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
              <button
                type="button"
                onClick={() => {
                  if (busy) return;
                  setBackupBundle(null);
                  setRestoreYears([]);
                  setPreviewRows([]);
                }}
                disabled={busy}
                className="rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void restoreSelected()}
                disabled={busy || previewRowsForRestore.length === 0}
                className="rounded-full bg-[#1f4e8c] px-4 py-2 text-xs font-bold text-white hover:bg-[#173d70] disabled:opacity-50"
              >
                {busy ? progress || "Memulihkan..." : "Pulihkan pilihan"}
              </button>
            </footer>
          </div>
        </ModalFrame>
      )}
    </section>
  );
}
