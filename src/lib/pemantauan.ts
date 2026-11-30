import type { BarisPantau, StatusPantau } from "@/types/pemantauan";

export type { BarisPantau, Sel, StatusPantau } from "@/types/pemantauan";

export const BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export const daftar = (value?: string[] | string | number): string[] =>
  Array.isArray(value) ? value : value === undefined || value === "" ? [] : [String(value)];

type PdfOptions = {
  includeUnitKerja?: boolean;
};

export async function cetakPdfPemantauan(
  pusatRiset: string,
  data: BarisPantau[],
  { includeUnitKerja = true }: PdfOptions = {},
) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const lebar = doc.internal.pageSize.getWidth();
  const tinggi = doc.internal.pageSize.getHeight();
  const tanggal = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const namaFile = pusatRiset.replace(/[^\w]+/g, "-");

  doc.setFillColor(27, 63, 120);
  doc.rect(0, 0, lebar, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Rekap Pemantauan Pengisian Logbook", 14, 10);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(pusatRiset, 14, 16.5);
  doc.text(`Dicetak ${tanggal}`, lebar - 14, 16.5, { align: "right" });

  if (data.length === 0) {
    doc.setTextColor(27, 53, 96);
    doc.setFontSize(10);
    doc.text("Belum ada data pemantauan untuk pusat riset ini.", 14, 34);
    doc.save(`Rekap-Pemantauan-${namaFile}.pdf`);
    return;
  }

  const total: Record<StatusPantau, number> = {
    Lengkap: 0,
    "Belum Lengkap": 0,
    Kosong: 0,
  };
  data.forEach((row) =>
    BULAN.forEach((bulan) => {
      const status = row.bulan?.[bulan]?.status;
      if (status) total[status]++;
    }),
  );
  doc.setTextColor(27, 53, 96);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(
    `Ketua tim: ${data.length}    Lengkap: ${total.Lengkap}    Belum lengkap: ${total["Belum Lengkap"]}    Kosong: ${total.Kosong}`,
    14,
    29,
  );

  const SINGKAT: Record<string, string> = {
    Lengkap: "Lengkap",
    "Belum Lengkap": "Belum",
    Kosong: "Kosong",
  };
  const WARNA_SEL: Record<string, { fill: [number, number, number]; teks: [number, number, number] }> = {
    Lengkap: { fill: [220, 252, 231], teks: [22, 101, 52] },
    Belum: { fill: [254, 243, 199], teks: [146, 64, 14] },
    Kosong: { fill: [254, 226, 226], teks: [153, 27, 27] },
  };
  const kolomBulanAwal = includeUnitKerja ? 3 : 2;

  autoTable(doc, {
    startY: 33,
    head: [[
      "No",
      "Nama Ketua Tim",
      ...(includeUnitKerja ? ["Unit Kerja"] : []),
      ...BULAN.map((bulan) => bulan.slice(0, 3)),
    ]],
    body: data.map((row, index) => [
      String(index + 1),
      row.nama,
      ...(includeUnitKerja ? [row.pusatRiset || "-"] : []),
      ...BULAN.map((bulan) => SINGKAT[row.bulan?.[bulan]?.status ?? ""] ?? "-"),
    ]),
    styles: { fontSize: 7, cellPadding: 1.6, lineColor: [219, 230, 247], lineWidth: 0.2, textColor: [27, 53, 96], valign: "middle" },
    headStyles: { fillColor: [27, 63, 120], textColor: 255, halign: "center" },
    alternateRowStyles: { fillColor: [245, 248, 253] },
    columnStyles: includeUnitKerja
      ? { 0: { cellWidth: 9, halign: "center" }, 1: { cellWidth: 48 }, 2: { cellWidth: 38 } }
      : { 0: { cellWidth: 9, halign: "center" }, 1: { cellWidth: 60 } },
    didParseCell: (hook) => {
      if (hook.section === "body" && hook.column.index >= kolomBulanAwal) {
        hook.cell.styles.halign = "center";
        const warna = WARNA_SEL[String(hook.cell.raw)];
        if (warna) {
          hook.cell.styles.fillColor = warna.fill;
          hook.cell.styles.textColor = warna.teks;
          hook.cell.styles.fontStyle = "bold";
        }
      }
    },
  });

  const rincian: string[][] = [];
  data.forEach((row) =>
    BULAN.forEach((bulan) => {
      const status = row.bulan?.[bulan];
      if (status?.status && status.status !== "Lengkap") {
        rincian.push([
          row.nama,
          ...(includeUnitKerja ? [row.pusatRiset || "-"] : []),
          bulan,
          status.status,
          daftar(status.belumSesuai).map((value) => `• ${value}`).join("\n"),
        ]);
      }
    }),
  );

  if (rincian.length) {
    let y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 33;
    y += 10;
    if (y > tinggi - 40) {
      doc.addPage();
      y = 18;
    }
    doc.setTextColor(27, 53, 96);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Rincian yang belum sesuai", 14, y);

    autoTable(doc, {
      startY: y + 3,
      head: [[
        "Nama Ketua Tim",
        ...(includeUnitKerja ? ["Unit Kerja"] : []),
        "Bulan",
        "Status",
        "Belum diisi di logbook",
      ]],
      body: rincian,
      styles: { fontSize: 8, cellPadding: 2, lineColor: [219, 230, 247], lineWidth: 0.2, textColor: [27, 53, 96], valign: "top" },
      headStyles: { fillColor: [27, 63, 120], textColor: 255 },
      alternateRowStyles: { fillColor: [245, 248, 253] },
      columnStyles: includeUnitKerja
        ? { 0: { cellWidth: 48 }, 1: { cellWidth: 34 }, 2: { cellWidth: 22 }, 3: { cellWidth: 26 } }
        : { 0: { cellWidth: 62 }, 1: { cellWidth: 26 }, 2: { cellWidth: 30 } },
      didParseCell: (hook) => {
        const kolomStatus = includeUnitKerja ? 3 : 2;
        if (hook.section === "body" && hook.column.index === kolomStatus) {
          const warna = WARNA_SEL[SINGKAT[String(hook.cell.raw)] ?? ""];
          if (warna) {
            hook.cell.styles.fillColor = warna.fill;
            hook.cell.styles.textColor = warna.teks;
            hook.cell.styles.fontStyle = "bold";
          }
        }
      },
    });
  }

  const jumlahHalaman = doc.getNumberOfPages();
  for (let i = 1; i <= jumlahHalaman; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120, 130, 150);
    doc.text(`Halaman ${i} dari ${jumlahHalaman}`, lebar - 14, tinggi - 8, { align: "right" });
  }

  doc.save(`Rekap-Pemantauan-${namaFile}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
