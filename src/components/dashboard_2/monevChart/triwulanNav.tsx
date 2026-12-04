export type Triwulan = "I" | "II" | "III" | "IV";

const DEFAULT_OPTIONS: Triwulan[] = ["I", "II", "III", "IV"];

interface TriwulanNavbarProps {
  value: Triwulan; // triwulan yang sedang aktif (state ada di parent)
  onChange: (triwulan: Triwulan) => void; // dipanggil saat tab diklik
  options?: Triwulan[]; // daftar tab yang ditampilkan
}

const wrapper =
  "flex w-full max-w-3xl rounded-full bg-[#f22838] p-1 shadow-[0_4px_10px_rgba(0,0,0,0.25)] sm:p-1.5";
const tabBase =
  "relative z-10 flex h-12 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent px-1 text-center text-[11px] font-bold leading-4 transition-colors sm:h-[54px] sm:px-4 sm:text-base sm:leading-5 lg:text-[20px] lg:leading-[22px]";

export default function TriwulanNavbar({
  value,
  onChange,
  options = DEFAULT_OPTIONS,
}: TriwulanNavbarProps) {
  const activeIndex = options.indexOf(value);

  return (
    <nav aria-label="Pilih triwulan" className="flex w-full justify-center">
      <div className={wrapper}>
        <div className="relative flex w-full gap-1" role="tablist">
          {activeIndex >= 0 && (
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 top-0 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-300 ease-out motion-reduce:transition-none"
              style={{
                width: `calc((100% - ${(options.length - 1) * 4}px) / ${options.length})`,
                transform: `translateX(calc(${activeIndex * 100}% + ${activeIndex * 4}px))`,
              }}
            />
          )}
          {options.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={value === t}
              className={`${tabBase} ${
                value === t ? "text-[#f22838]" : "text-white hover:bg-white/20"
              }`}
              onClick={() => onChange(t)}
            >
              <span>
                MONEV
                <br />
                Triwulan {t}
              </span>
            </button>
          ))}
        </div>
      </div>
    </nav>
  );
}