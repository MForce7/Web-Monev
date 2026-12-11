import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Jumbotron from "@components/dashboard_2/jumbotron.tsx";
import CalendarBox, { toKey, type Agenda } from "@components/dashboard_2/calendarbox";
import CalendarDesc from "@components/dashboard_2/calendardesc";
import TriwulanStat from "@components/dashboard_2/triwulanStat";
import Leaderboard from "@components/dashboard_2/leaderboard";
import  TabelPemantauan  from "@components/dashboard_2/pemantauan/TabelPemantauan.tsx";
import { useAuth } from "@lib/AuthContext";
import { useYear } from "@lib/YearContext";
import { fetchAgendas } from "@lib/supabaseAgendaData";
import { fetchLeaderboardData, fetchTriwulanDashboardData } from "@lib/analyticsData";

const EMPTY_AGENDAS: Agenda[] = [];

export default function DashboardV2() {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const { year: selectedYear, currentYear } = useYear();
  const dashboardYear = isAdmin ? selectedYear : currentYear;

  const today = new Date();
  const todayKey = toKey(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const agendasQuery = useQuery({
    queryKey: ["agendas"],
    queryFn: fetchAgendas,
    enabled: isAdmin,
    staleTime: 60 * 1000,
  });
  const queryClient = useQueryClient();
  const agendas = agendasQuery.data ?? EMPTY_AGENDAS;
  const setAgendas = useCallback<Dispatch<SetStateAction<Agenda[]>>>(
    (update) => {
      queryClient.setQueryData<Agenda[]>(["agendas"], (previous) => {
        const current = previous ?? EMPTY_AGENDAS;
        return typeof update === "function" ? update(current) : update;
      });
    },
    [queryClient],
  );
  const [activeId, setActiveId] = useState<string | null>(null);

  const dashboardQuery = useQuery({
    queryKey: ["dashboard-analytics", dashboardYear],
    staleTime: 60 * 1000,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const [dashboard, leaderboard] = await Promise.all([
        fetchTriwulanDashboardData(dashboardYear),
        fetchLeaderboardData(dashboardYear),
      ]);
      return { year: dashboardYear, dashboard, leaderboard };
    },
  });
  const dashboardResult = dashboardQuery.data;

  // Filter untuk tabel Pemantauan (hanya pusat riset, tanpa bulan)
  const [pusatRiset, setPusatRiset] = useState<string | null>(null);

  const dashboardData = dashboardResult?.dashboard ?? null;
  const leaderboardData = dashboardResult?.leaderboard ?? null;
  const currentLoadError = dashboardQuery.error instanceof Error
    ? dashboardQuery.error.message
    : null;
  const isLoadingDashboard =
    dashboardResult?.year !== dashboardYear && !currentLoadError;

  const byDate = useMemo(() => {
    const map: Record<string, Agenda[]> = {};
    [...agendas]
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .forEach((a) => {
        (map[a.date] ||= []).push(a);
      });
    return map;
  }, [agendas]);

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const pickDate = (key: string) => {
    setSelectedDate(key);
    setActiveId(null);
  };

  const pickAgenda = (a: Agenda) => {
    const [y, m] = a.date.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setSelectedDate(a.date);
    setActiveId(a.id);
  };

  return (
    <div className="flex min-h-dvh w-full flex-col items-center overflow-x-hidden">
      <Jumbotron />
      {isAdmin && (
      <div className="w-full bg-[#F6F6F6] px-4 py-8 font-sans text-[#353535] sm:px-8 sm:py-10">
        {agendasQuery.error instanceof Error && (
          <p role="alert" className="mx-auto mb-4 max-w-[1320px] text-sm text-red-600">
            Gagal memuat agenda: {agendasQuery.error.message}
          </p>
        )}
        <div className="mx-auto grid max-w-[1320px] items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-stretch">
          <CalendarBox
            viewYear={viewYear}
            viewMonth={viewMonth}
            selectedDate={selectedDate}
            todayKey={todayKey}
            byDate={byDate}
            onShiftMonth={shiftMonth}
            onChangeMonth={setViewMonth}
            onChangeYear={(delta) => setViewYear((y) => y + delta)}
            onPickDate={pickDate}
          />
          <CalendarDesc
            selectedDate={selectedDate}
            byDate={byDate}
            activeId={activeId}
            setActiveId={setActiveId}
            setAgendas={setAgendas}
            onPickAgenda={pickAgenda}
            isAdmin={isAdmin}
          />
        </div>
      </div>
      )}
      {currentLoadError && (
        <p role="alert" className="px-6 py-4 text-sm text-red-600">
          Gagal memuat data statistik tahun {dashboardYear}: {currentLoadError}
          {dashboardResult && dashboardResult.year !== dashboardYear &&
            ` Data tahun ${dashboardResult.year} terakhir berhasil dimuat masih ditampilkan.`}
        </p>
      )}

      <div className="relative min-h-56 w-full" aria-busy={isLoadingDashboard}>
        {dashboardData && leaderboardData && (
          <div className={`transition-all duration-300 ${isLoadingDashboard ? "scale-[0.995] opacity-45 blur-[1px]" : "scale-100 opacity-100 blur-0"}`}>
            <TriwulanStat statData={dashboardData} />
            <Leaderboard data={leaderboardData} />
          </div>
        )}
        <div
          role="status"
          aria-live="polite"
          aria-hidden={!isLoadingDashboard}
          className={`absolute inset-0 z-10 flex items-center justify-center bg-white/35 backdrop-blur-[1px] transition-opacity duration-300 ${
            isLoadingDashboard ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#1b3560] shadow-md">
            <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
            Memuat data tahun {dashboardYear}…
          </span>
        </div>
      </div>

      {/* Tabel Pemantauan (dipindah dari halaman Rekapitulasi) */}
      <div className="w-full bg-[#F6F6F6] px-4 py-8 font-sans text-[#353535] sm:px-8 sm:py-10">
        <div className="mx-auto max-w-[1320px] min-w-0">
          <div className="min-w-0">
            <TabelPemantauan tahun={dashboardYear} pusatRiset={pusatRiset} onChangePusatRiset={setPusatRiset} />
          </div>
        </div>
      </div>
    </div>
  );
}