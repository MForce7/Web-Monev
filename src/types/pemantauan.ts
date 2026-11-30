export type StatusPantau = "Lengkap" | "Belum Lengkap" | "Kosong";

export type Sel = {
  status?: StatusPantau;
  belumSesuai?: string[] | string | number;
};

export type BarisPantau = {
  id: string | number;
  nama: string;
  judul?: string;
  pusatRiset?: string;
  bulan?: Record<string, Sel>;
};
