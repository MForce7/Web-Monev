interface DataLoadingProps {
  label: string;
  variant?: "page" | "inline";
  rows?: number;
}

export default function DataLoading({
  label,
  variant = "page",
  rows = 3,
}: DataLoadingProps) {
  const isPage = variant === "page";

  return (
    <section
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`${
        isPage
          ? "mx-auto min-h-[50vh] w-full max-w-7xl px-4 pb-8 pt-24 sm:px-6"
          : "w-full rounded-xl border border-brand-border bg-white p-4 sm:p-5"
      }`}
    >
      <div className="mb-5 flex items-center gap-3">
        <span
          aria-hidden="true"
          className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-brand-border border-t-brand-red motion-reduce:animate-none"
        />
        <p className="text-sm font-medium text-brand-muted">{label}</p>
      </div>

      <div aria-hidden="true" className="space-y-3">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className={`animate-pulse rounded-xl border border-brand-border bg-white p-4 motion-reduce:animate-none ${
              isPage ? "sm:p-5" : "border-brand-border bg-brand-canvas"
            }`}
          >
            <div className="mb-3 h-3 w-1/3 rounded-full bg-brand-border" />
            <div className="space-y-2">
              <div className="h-2.5 w-full rounded-full bg-brand-canvas" />
              <div className="h-2.5 w-4/5 rounded-full bg-brand-canvas" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
