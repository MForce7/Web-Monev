import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./AuthContext";
import { fetchAvailableLogbookYears } from "./supabaseYearSettings";

const STORAGE_KEY = "tahun-aktif";

function getCurrentYear(): number {
  return new Date().getFullYear();
}

function readStoredYear(): number | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : NaN;
    return Number.isInteger(parsed) && parsed >= 2000 && parsed <= 2100 ? parsed : null;
  } catch {
    return null;
  }
}

type YearContextValue = {
  /** Tahun yang sedang dipakai semua halaman. */
  year: number;
  /** Ganti tahun aktif. Diabaikan kalau tahun itu tidak boleh diakses role ini. */
  setYear: (year: number) => void;
  /** Tahun yang memiliki data aktivitas dan dapat dipilih admin. */
  years: number[];
  /** Tahun berjalan menurut tanggal hari ini. */
  currentYear: number;
  yearsLoading: boolean;
  yearsError: string | null;
};

const YearContext = createContext<YearContextValue | null>(null);

export function YearProvider({ children }: { children: ReactNode }) {
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const currentYear = getCurrentYear();
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [yearsLoading, setYearsLoading] = useState(false);
  const [yearsError, setYearsError] = useState<string | null>(null);

  const [chosen, setChosen] = useState<number>(() => readStoredYear() ?? currentYear);

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;
    setYearsLoading(true);
    setYearsError(null);
    fetchAvailableLogbookYears()
      .then((result) => {
        if (!cancelled) setAvailableYears(result);
      })
      .catch((err: Error) => {
        if (!cancelled) setYearsError(err.message);
      })
      .finally(() => {
        if (!cancelled) setYearsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const years = useMemo(() => (isAdmin ? availableYears : []), [isAdmin, availableYears]);

  const year = years.includes(chosen) ? chosen : years[0] ?? currentYear;

  const setYear = useCallback(
    (next: number) => {
      if (!years.includes(next)) return;
      setChosen(next);
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        /* penyimpanan browser tidak tersedia, abaikan */
      }
    },
    [years],
  );

  const value = useMemo(
    () => ({ year, setYear, years, currentYear, yearsLoading, yearsError }),
    [year, setYear, years, currentYear, yearsLoading, yearsError],
  );

  return <YearContext.Provider value={value}>{children}</YearContext.Provider>;
}

export function useYear(): YearContextValue {
  const ctx = useContext(YearContext);
  if (!ctx) throw new Error("useYear harus dipakai di dalam <YearProvider>");
  return ctx;
}