type Props = {
  halaman: number;
  ukuranHalaman: number;
  jumlahData: number;
  selesai: boolean;
  onChange: (halaman: number) => void;
};

export default function Paginasi({
  halaman,
  ukuranHalaman,
  jumlahData,
  selesai,
  onChange,
}: Props) {
  const jumlahHalaman = Math.max(1, Math.ceil(jumlahData / ukuranHalaman));
  const awal = jumlahData === 0 ? 0 : (halaman - 1) * ukuranHalaman + 1;
  const akhir = Math.min(halaman * ukuranHalaman, jumlahData);

  return (
    <nav
      aria-label="Paginasi rekapitulasi"
      className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dbe6f7] bg-white px-3 py-3 text-xs text-[#1b3560] sm:px-4"
    >
      <p>
        Menampilkan {awal}–{akhir} dari {jumlahData}{selesai ? "" : "+"} baris
      </p>
      {jumlahHalaman > 1 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(halaman - 1)}
            disabled={halaman <= 1}
            className="rounded-full border border-[#c7d7ef] px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <span aria-live="polite">
            {halaman} / {jumlahHalaman}{selesai ? "" : "+"}
          </span>
          <button
            type="button"
            onClick={() => onChange(halaman + 1)}
            disabled={halaman >= jumlahHalaman}
            className="rounded-full border border-[#c7d7ef] px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      )}
    </nav>
  );
}
