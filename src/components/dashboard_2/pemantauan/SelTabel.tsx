import type { PointerEvent } from "react";
import { th, td } from "./styles";
import { WARNA_STATUS } from "./tampilanStatus";
import { daftar } from "./types";
import type { StatusPantau } from "./types";

export function FragmentHead({
  onResize,
  startColumn,
}: {
  onResize: (column: number, event: PointerEvent<HTMLButtonElement>) => void;
  startColumn: number;
}) {
  return (
    <>
      <th className={`${th} relative bg-white/10 border-b`}>
        Status
        <ResizeHandle column={startColumn} label="Status" onResize={onResize} />
      </th>
      <th className={`${th} relative bg-white/10 border-b`}>
        Belum Sesuai
        <ResizeHandle column={startColumn + 1} label="Belum Sesuai" onResize={onResize} />
      </th>
    </>
  );
}

export function ResizeHandle({
  column,
  label,
  onResize,
}: {
  column: number;
  label: string;
  onResize: (column: number, event: PointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Ubah lebar kolom ${label}`}
      title={`Seret untuk mengubah lebar kolom ${label}`}
      onPointerDown={(event) => onResize(column, event)}
      className="absolute inset-y-0 right-0 z-30 w-2 cursor-col-resize touch-none bg-transparent transition-colors hover:bg-white/35 active:bg-white/55"
    />
  );
}

export function FragmentSel({
  ada,
  status,
  belum,
}: {
  ada: boolean;
  status?: StatusPantau;
  belum?: string[] | string | number;
}) {
  const item = daftar(belum);
  return (
    <>
      <td className={td}>
        {ada &&
          (status ? (
            <span
              className={`inline-block whitespace-normal break-words rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${WARNA_STATUS[status]}`}
            >
              {status}
            </span>
          ) : (
            <span className="text-slate-400">–</span>
          ))}
      </td>
      <td className={`${td} text-left text-[11px]`}>
        {item.length > 0 && (
          <ul className="space-y-0.5">
            {item.map((x) => (
              <li key={x} className="flex gap-1.5">
                <span aria-hidden className="text-[#2a5aa8]">•</span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        )}
      </td>
    </>
  );
}