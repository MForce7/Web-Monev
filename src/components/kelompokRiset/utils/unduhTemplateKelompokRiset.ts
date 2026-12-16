import * as XLSX from "@e965/xlsx";
import { HEADER_WAJIB } from "./parseImportFile";

export function unduhTemplateKelompokRiset() {
  const workbook = XLSX.utils.book_new();
  const dataSheet = XLSX.utils.aoa_to_sheet([ [...HEADER_WAJIB] ]);
  dataSheet["!cols"] = [8, 32, 30, 22, 20, 30, 32].map((wch) => ({ wch }));
  dataSheet["!autofilter"] = { ref: `A1:G1` };
  XLSX.utils.book_append_sheet(workbook, dataSheet, "Data Kelompok Riset");

  const instructions = [
    ["PETUNJUK TEMPLATE KELOMPOK RISET"],
    [""],
    ["Isi data pada sheet Data Kelompok Riset. Jangan mengubah nama atau urutan header."],
    ["Satu baris untuk satu periset. Ulangi Nama Kelompok Riset dan Pusat Riset pada setiap baris anggota."],
    ["NO hanya nomor urut dan tidak digunakan dalam proses impor."],
    ["Nama Kelompok Riset, Nama Periset, dan Pusat Riset wajib diisi untuk setiap baris data."],
    ["NIP dan Jabatan Fungsional boleh dikosongkan jika tidak tersedia."],
    ["KETERANGAN diisi Koordinator, Ketua, atau Anggota. Nilai selain Koordinator/Ketua akan dianggap Anggota."],
    ["Simpan sebagai .xlsx, .xls, atau .csv; ukuran file maksimal 10 MB."],
  ];
  const instructionSheet = XLSX.utils.aoa_to_sheet(instructions);
  instructionSheet["!cols"] = [{ wch: 105 }];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, "Petunjuk");

  XLSX.writeFile(workbook, "template-kelompok-riset.xlsx");
}
