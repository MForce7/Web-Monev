import type { CSSProperties } from "react";
import TombolPanahGulir from "@components/TombolPanahGulir";

export function TombolPanah({
  arah,
  onClick,
  style,
}: {
  arah: "kiri" | "kanan";
  onClick: () => void;
  style?: CSSProperties;
}) {
  return (
    <TombolPanahGulir
      arah={arah}
      onClick={onClick}
      style={style}
      positionClassName={`top-9 z-30 -translate-y-1/2 ${arah === "kanan" ? "right-2" : "left-2"}`}
    />
  );
}