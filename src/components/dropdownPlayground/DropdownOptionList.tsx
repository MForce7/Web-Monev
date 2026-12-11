import { Plus, Trash2 } from 'lucide-react';
import type { DropdownOption } from './types';

interface DropdownOptionListProps {
  title: string;
  items: DropdownOption[];
  selectedId?: string;
  addLabel: string;
  onSelect?: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onAdd: () => void;
}

export default function DropdownOptionList({
  title,
  items,
  selectedId,
  addLabel,
  onSelect,
  onRename,
  onDelete,
  onAdd,
}: DropdownOptionListProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
          {items.length} opsi
        </span>
      </div>

      <div className="space-y-2">
        {items.map((item, index) => (
          <div
            key={item.id}
            className={`flex items-center gap-2 rounded-xl border p-2 transition ${
              item.id === selectedId
                ? 'border-rose-300 bg-rose-50/70 ring-1 ring-rose-100'
                : 'border-slate-200 bg-white'
            }`}
            onClick={() => onSelect?.(item.id)}
          >
            {onSelect && (
              <button
                type="button"
                aria-label={`Pilih ${item.name}`}
                onClick={() => onSelect(item.id)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#f0283c] to-[#ff5a6a] text-xs font-bold text-white"
              >
                {index + 1}
              </button>
            )}
            <input
              type="text"
              aria-label={`Nama ${title} ${index + 1}`}
              value={item.name}
              onChange={(event) => onRename(item.id, event.target.value)}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
            />
            <button
              type="button"
              disabled={items.length <= 1}
              onClick={() => onDelete(item.id)}
              aria-label={`Hapus ${item.name}`}
              title={items.length <= 1 ? 'Minimal satu opsi harus tersedia' : 'Hapus opsi'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onAdd}
        className="mt-3 inline-flex items-center gap-2 rounded-full border border-rose-200 px-4 py-2 text-xs font-bold text-rose-800 transition hover:border-rose-300 hover:bg-rose-50"
      >
        <Plus className="h-4 w-4" />
        {addLabel}
      </button>
    </section>
  );
}
