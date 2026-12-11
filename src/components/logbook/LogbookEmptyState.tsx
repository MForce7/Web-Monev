import { ClipboardList } from 'lucide-react'

interface LogbookEmptyStateProps {
  title: string
  description: string
}

export default function LogbookEmptyState({ title, description }: LogbookEmptyStateProps) {
  return (
    <section
      role="status"
      className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-sm"
    >
      <div className="h-1 bg-gradient-to-r from-brand-navy via-brand-red to-brand-gold" />
      <div className="flex flex-col items-center px-5 py-10 text-center sm:px-8 sm:py-12">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-canvas text-brand-navy">
          <ClipboardList aria-hidden="true" size={28} strokeWidth={1.7} />
        </div>
        <h2 className="text-base font-semibold text-brand-navy sm:text-lg">{title}</h2>
        <p className="mt-2 max-w-lg text-sm leading-6 text-brand-muted">{description}</p>
      </div>
    </section>
  )
}
