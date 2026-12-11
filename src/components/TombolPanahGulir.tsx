import type { CSSProperties } from "react";

interface Props {
  arah: "kiri" | "kanan";
  onClick: () => void;
  positionClassName: string;
  style?: CSSProperties;
}

export default function TombolPanahGulir({ arah, onClick, positionClassName, style }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={arah === "kanan" ? "Geser tabel ke kanan" : "Geser tabel ke kiri"}
      title={arah === "kanan" ? "Geser ke kanan" : "Geser ke kiri"}
      style={style}
      className={`absolute ${positionClassName} flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.3)] transition hover:scale-110`}
    >
      <svg
        viewBox="0 0 12 12"
        className="h-3.5 w-3.5"
        fill="none"
        stroke="#1f468c"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {arah === "kanan" ? <path d="M4.5 2.5l3.5 3.5-3.5 3.5" /> : <path d="M7.5 2.5L4 6l3.5 3.5" />}
      </svg>
    </button>
  );
}
