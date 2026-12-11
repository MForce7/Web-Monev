import { useMemo, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  bulkUpdateActivityFunding,
  type ActivityFundingFields,
  type BulkActivityUpdateResult,
} from "@lib/supabaseAdminData";
import {
  fetchAllResearchers,
  type AktivitasRingkas,
  type PerisetRingkas,
} from "@lib/supabaseLogbookData";
import DataLoading from "@components/DataLoading";

const KATEGORI_PENDANAAN: string[] = ["Rupiah Murni", "PNBP"];
const UNIT_PENGAMPU: string[] = ["ORPA", "DFRI"];
const PROGRAM_SKEMA: Record<string, string[]> = {
  ORPA: ["RIIM", "PRIS", "Hibah"],
  DFRI: ["SBKU"],
};
const EMPTY_ACCOUNTS: PerisetRingkas[] = [];

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-800 " +
  "focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15 " +
  "disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

type Notice = { type: "success" | "error"; message: string };
type EditorAccount = PerisetRingkas;
type VisibleAccount = {
  account: EditorAccount;
  activities: AktivitasRingkas[];
};

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Terjadi kesalahan yang tidak diketahui.";
}

function ActivityCheckbox({
  activity,
  checked,
  onChange,
}: {
  activity: AktivitasRingkas;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-red-50/50">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="mt-1 h-4 w-4 rounded border-slate-300 accent-red-800 focus:ring-red-700"
        aria-label={`Pilih ${activity.judul || "kegiatan tanpa judul"}, tahun ${activity.tahunPelaksanaan ?? "tidak tersedia"}`}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-800">
          {activity.judul || "Judul kegiatan belum diatur"}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          Tahun pelaksanaan: {activity.tahunPelaksanaan ?? "Tidak tersedia"}
        </span>
      </span>
    </label>
  );
}

export default function BulkActivityEditor() {
  const accountsQuery = useQuery({
    queryKey: ["researchers"],
    queryFn: fetchAllResearchers,
    staleTime: 60 * 1000,
  });
  const accounts = accountsQuery.data ?? EMPTY_ACCOUNTS;
  const loading = accountsQuery.isPending;
  const loadError = accountsQuery.error ? errorText(accountsQuery.error) : "";
  const [query, setQuery] = useState("");
  const [selectedActivityIds, setSelectedActivityIds] = useState<string[]>([]);
  const [expandedAccountIds, setExpandedAccountIds] = useState<string[]>([]);
  const [fields, setFields] = useState<ActivityFundingFields>({
    kategoriPendanaan: "",
    unitPengampuDifa: "",
    programSkemaPendanaan: "",
  });
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const visibleAccounts = useMemo<VisibleAccount[]>(() => {
    const search = query.trim().toLocaleLowerCase("id");
    return accounts.flatMap((account) => {
      if (!search) return [{ account, activities: account.aktivitas }];

      const accountMatches = `${account.nama} ${account.unitKerja}`
        .toLocaleLowerCase("id")
        .includes(search);
      const matchingActivities = account.aktivitas.filter((activity) =>
        `${activity.judul} ${activity.tahunPelaksanaan ?? ""}`
          .toLocaleLowerCase("id")
          .includes(search),
      );

      if (accountMatches) return [{ account, activities: account.aktivitas }];
      return matchingActivities.length > 0
        ? [{ account, activities: matchingActivities }]
        : [];
    });
  }, [accounts, query]);

  const visibleActivityIds = useMemo(
    () => visibleAccounts.flatMap(({ activities }) => activities.map((activity) => activity.id)),
    [visibleAccounts],
  );
  const selectedSet = useMemo(() => new Set(selectedActivityIds), [selectedActivityIds]);
  const selectedActivities = useMemo(
    () =>
      accounts.flatMap((account) =>
        account.aktivitas
          .filter((activity) => selectedSet.has(activity.id))
          .map((activity) => ({ account, activity })),
      ),
    [accounts, selectedSet],
  );
  const selectedActivityCount = selectedActivities.length;
  const selectedAccountCount = new Set(selectedActivities.map(({ account }) => account.id)).size;
  const allVisibleSelected =
    visibleActivityIds.length > 0 &&
    visibleActivityIds.every((id) => selectedSet.has(id));
  const availablePrograms = PROGRAM_SKEMA[fields.unitPengampuDifa] ?? [];
  const fieldsAreValid =
    KATEGORI_PENDANAAN.includes(fields.kategoriPendanaan) &&
    UNIT_PENGAMPU.includes(fields.unitPengampuDifa) &&
    availablePrograms.includes(fields.programSkemaPendanaan) &&
    (fields.kategoriPendanaan !== "PNBP" || fields.unitPengampuDifa === "ORPA");

  function clearPendingConfirmation() {
    setShowConfirmation(false);
    setNotice(null);
  }

  function toggleActivity(id: string) {
    clearPendingConfirmation();
    setSelectedActivityIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
  }

  function toggleVisibleActivities() {
    clearPendingConfirmation();
    if (!allVisibleSelected) {
      const visibleExpandableAccounts = visibleAccounts
        .filter(({ account }) => account.aktivitas.length > 1)
        .map(({ account }) => account.id);
      setExpandedAccountIds((current) => [...new Set([...current, ...visibleExpandableAccounts])]);
    }
    setSelectedActivityIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        visibleActivityIds.forEach((id) => next.delete(id));
      } else {
        visibleActivityIds.forEach((id) => next.add(id));
      }
      return [...next];
    });
  }

  function toggleAccountExpansion(id: string) {
    setExpandedAccountIds((current) =>
      current.includes(id)
        ? current.filter((accountId) => accountId !== id)
        : [...current, id],
    );
  }

  function updateFields(nextFields: ActivityFundingFields) {
    setFields(nextFields);
    clearPendingConfirmation();
  }

  function reviewUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    if (selectedActivityIds.length === 0) {
      setNotice({ type: "error", message: "Pilih setidaknya satu kegiatan." });
      return;
    }
    if (!fieldsAreValid) {
      setNotice({ type: "error", message: "Lengkapi tiga pilihan pendanaan dengan kombinasi yang valid." });
      return;
    }
    setShowConfirmation(true);
  }

  async function applyUpdate() {
    setApplying(true);
    setNotice(null);
    try {
      const result: BulkActivityUpdateResult = await bulkUpdateActivityFunding(
        selectedActivityIds,
        fields,
      );
      setShowConfirmation(false);
      setNotice({
        type: "success",
        message: `${result.updatedActivities} kegiatan pada ${result.updatedAccounts} akun berhasil diperbarui.`,
      });
    } catch (error) {
      setNotice({ type: "error", message: errorText(error) });
    } finally {
      setApplying(false);
    }
  }

  if (loading) return <DataLoading label="Memuat daftar akun periset..." />;

  return (
    <main className="mx-auto mt-16 md:mt-20 min-h-[calc(100vh-4rem)] max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-red">
          Pengelolaan data
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-brand-navy sm:text-4xl">
          Editor Aktivitas Massal
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Pilih kegiatan yang akan diperbarui, lalu terapkan kategori pendanaan, Unit Pengampu DIPA,
          dan program/skema yang sama pada semua pilihan.
        </p>
      </header>

      {loadError ? (
        <section className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm" aria-label="Gagal memuat akun">
          <p role="alert" className="text-sm text-red-800">
            Daftar akun gagal dimuat: {loadError}
          </p>
          <button
            type="button"
            onClick={() => void accountsQuery.refetch()}
            className="mt-4 rounded-full bg-[#8b0000] px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
          >
            Coba lagi
          </button>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <section className="rounded-2xl border border-red-100 bg-white p-5 shadow-md shadow-red-950/[0.03] sm:p-7">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-brand-navy">1. Pilih kegiatan</h2>
              <p className="mt-1 text-sm text-slate-500">
                Akun dengan lebih dari satu kegiatan dapat dibuka untuk memilih judul dan tahunnya.
              </p>
            </div>

            <label htmlFor="account-search" className="mb-1.5 block text-sm font-medium text-slate-700">
              Cari nama, unit, judul kegiatan, atau tahun
            </label>
            <input
              id="account-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ketik nama, judul, atau tahun..."
              className={inputClass}
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-600" aria-live="polite">
                {selectedActivityCount} kegiatan dipilih · {selectedAccountCount} akun
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={toggleVisibleActivities}
                  disabled={visibleActivityIds.length === 0}
                  className="text-sm font-semibold text-[#8b0000] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {allVisibleSelected ? "Lepas check all" : "Check all kegiatan hasil"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearPendingConfirmation();
                    setSelectedActivityIds([]);
                  }}
                  disabled={selectedActivityIds.length === 0}
                  className="text-sm font-medium text-slate-500 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            <ul className="mt-3 max-h-[28rem] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {visibleAccounts.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-slate-500">
                  Tidak ada akun atau kegiatan yang cocok dengan pencarian.
                </li>
              ) : (
                visibleAccounts.map(({ account, activities }) => {
                  const activityCount = account.aktivitas.length;
                  const selectedCount = account.aktivitas.filter((activity) =>
                    selectedSet.has(activity.id),
                  ).length;
                  const expanded = expandedAccountIds.includes(account.id);
                  return (
                    <li key={account.id}>
                      {activityCount > 1 ? (
                        <>
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={`activities-${account.id}`}
                            onClick={() => toggleAccountExpansion(account.id)}
                            className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-red-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-700"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-slate-800">
                                {account.nama || "Nama belum diatur"}
                              </span>
                              <span className="mt-0.5 block truncate text-xs text-slate-500">
                                {account.unitKerja || "Unit kerja belum diatur"}
                              </span>
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                              {selectedCount}/{activityCount} dipilih
                            </span>
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 20 20"
                              className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${expanded ? "rotate-180" : ""}`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <path d="m5 7 5 5 5-5" />
                            </svg>
                          </button>
                          {expanded && (
                            <ul
                              id={`activities-${account.id}`}
                              className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/60"
                            >
                              {activities.map((activity) => (
                                <li key={activity.id}>
                                  <ActivityCheckbox
                                    activity={activity}
                                    checked={selectedSet.has(activity.id)}
                                    onChange={() => toggleActivity(activity.id)}
                                  />
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      ) : (
                        <div>
                          <div className="px-4 pb-1 pt-3">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {account.nama || "Nama belum diatur"}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {account.unitKerja || "Unit kerja belum diatur"}
                            </p>
                          </div>
                          {activities[0] ? (
                            <ActivityCheckbox
                              activity={activities[0]}
                              checked={selectedSet.has(activities[0].id)}
                              onChange={() => toggleActivity(activities[0].id)}
                            />
                          ) : (
                            <p className="px-4 pb-3 text-xs text-slate-400">
                              Akun ini belum memiliki kegiatan.
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })
              )}
            </ul>
          </section>

          <section className="rounded-2xl border border-red-100 bg-white p-5 shadow-md shadow-red-950/[0.03] sm:p-7">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-brand-navy">2. Isi nilai pendanaan</h2>
              <p className="mt-1 text-sm text-slate-500">
                Nilai di bawah ini diterapkan seragam ke setiap kegiatan pada akun terpilih.
              </p>
            </div>

            <form onSubmit={reviewUpdate} className="space-y-5">
              <div>
                <label htmlFor="bulk-category" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Kategori pendanaan
                </label>
                <select
                  id="bulk-category"
                  required
                  value={fields.kategoriPendanaan}
                  onChange={(event) =>
                    updateFields({
                      kategoriPendanaan: event.target.value,
                      unitPengampuDifa: event.target.value === "PNBP" ? "ORPA" : "",
                      programSkemaPendanaan: "",
                    })
                  }
                  className={inputClass}
                >
                  <option value="">Pilih kategori pendanaan...</option>
                  {KATEGORI_PENDANAAN.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="bulk-unit" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Unit Pengampu DIPA
                </label>
                <select
                  id="bulk-unit"
                  required
                  disabled={!fields.kategoriPendanaan}
                  value={fields.unitPengampuDifa}
                  onChange={(event) =>
                    updateFields({
                      ...fields,
                      unitPengampuDifa: event.target.value,
                      programSkemaPendanaan: event.target.value === "DFRI" ? "SBKU" : "",
                    })
                  }
                  className={inputClass}
                >
                  <option value="">Pilih unit pengampu...</option>
                  {UNIT_PENGAMPU.filter(
                    (unit) => fields.kategoriPendanaan !== "PNBP" || unit === "ORPA",
                  ).map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
                {fields.kategoriPendanaan === "PNBP" && (
                  <p className="mt-1.5 text-xs text-slate-500">PNBP hanya dapat menggunakan unit ORPA.</p>
                )}
              </div>

              <div>
                <label htmlFor="bulk-scheme" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Program / Skema Pendanaan
                </label>
                <select
                  id="bulk-scheme"
                  required
                  disabled={!fields.unitPengampuDifa}
                  value={fields.programSkemaPendanaan}
                  onChange={(event) =>
                    updateFields({ ...fields, programSkemaPendanaan: event.target.value })
                  }
                  className={inputClass}
                >
                  <option value="">Pilih program/skema...</option>
                  {availablePrograms.map((program) => (
                    <option key={program} value={program}>{program}</option>
                  ))}
                </select>
                {fields.unitPengampuDifa && (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Pilihan program/skema mengikuti unit {fields.unitPengampuDifa}.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900">
                Perhatian: nilai pendanaan yang sudah ada akan ditimpa pada setiap kegiatan yang dipilih.
              </div>

              {notice && !showConfirmation && (
                <p
                  role={notice.type === "error" ? "alert" : "status"}
                  className={`text-sm ${notice.type === "error" ? "text-red-700" : "text-emerald-700"}`}
                >
                  {notice.message}
                </p>
              )}

              <button
                type="submit"
                disabled={selectedActivityIds.length === 0 || !fieldsAreValid}
                className="w-full rounded-full bg-[#8b0000] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Tinjau penerapan massal
              </button>
            </form>

            {showConfirmation && (
              <section
                aria-labelledby="bulk-confirmation-title"
                className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4"
              >
                <h3 id="bulk-confirmation-title" className="font-semibold text-red-950">
                  Konfirmasi penerapan
                </h3>
                <p className="mt-1 text-sm leading-5 text-red-900">
                  Anda akan menimpa data pendanaan untuk {selectedActivityCount} kegiatan pada{" "}
                  {selectedAccountCount} akun terpilih.
                </p>
                <dl className="mt-3 grid gap-1 text-sm text-slate-700">
                  <div><dt className="inline font-medium">Kategori: </dt><dd className="inline">{fields.kategoriPendanaan}</dd></div>
                  <div><dt className="inline font-medium">Unit: </dt><dd className="inline">{fields.unitPengampuDifa}</dd></div>
                  <div><dt className="inline font-medium">Program/skema: </dt><dd className="inline">{fields.programSkemaPendanaan}</dd></div>
                </dl>
                {notice?.type === "error" && (
                  <p role="alert" className="mt-3 text-sm font-medium text-red-800">{notice.message}</p>
                )}
                <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => setShowConfirmation(false)}
                    className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => void applyUpdate()}
                    className="rounded-full bg-[#8b0000] px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {applying ? "Menerapkan..." : "Konfirmasi dan terapkan"}
                  </button>
                </div>
              </section>
            )}

            {notice?.type === "success" && (
              <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {notice.message}
              </p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
