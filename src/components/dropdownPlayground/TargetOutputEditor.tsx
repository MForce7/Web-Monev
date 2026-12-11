import DropdownOptionList from './DropdownOptionList';
import { createDropdownOption } from './constants';
import type { DropdownOption } from './types';

interface TargetOutputEditorProps {
  options: DropdownOption[];
  onChange: (options: DropdownOption[]) => void;
}

export default function TargetOutputEditor({
  options,
  onChange,
}: TargetOutputEditorProps) {
  const renameOption = (id: string, name: string) => {
    onChange(options.map((option) => (option.id === id ? { ...option, name } : option)));
  };

  const deleteOption = (id: string) => {
    if (options.length <= 1) return;
    onChange(options.filter((option) => option.id !== id));
  };

  const addOption = () => {
    onChange([
      ...options,
      createDropdownOption('target-output', `Target output ${options.length + 1}`),
    ]);
  };

  return (
    <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-800">Target Output Utama</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Atur pilihan untuk target output utama aktivitas. Pengaturan ini tidak
            mengubah pilihan jenis output maupun status pada logbook bulanan.
          </p>
        </div>
        <DropdownOptionList
          title="Opsi target output utama"
          items={options}
          addLabel="Tambah target output"
          onRename={renameOption}
          onDelete={deleteOption}
          onAdd={addOption}
        />
      </div>
    </div>
  );
}
