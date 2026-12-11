import { useMemo } from 'react';
import DropdownOptionList from './DropdownOptionList';
import { createDropdownOption } from './constants';
import type { LogbookOutputType } from './types';

interface LogbookOutputEditorProps {
  outputTypes: LogbookOutputType[];
  selectedTypeId: string;
  onSelectType: (id: string) => void;
  onChange: (outputTypes: LogbookOutputType[]) => void;
}

export default function LogbookOutputEditor({
  outputTypes,
  selectedTypeId,
  onSelectType,
  onChange,
}: LogbookOutputEditorProps) {
  const selectedType = useMemo(
    () => outputTypes.find((type) => type.id === selectedTypeId) || outputTypes[0],
    [outputTypes, selectedTypeId]
  );

  const renameType = (id: string, name: string) => {
    onChange(outputTypes.map((type) => (type.id === id ? { ...type, name } : type)));
  };

  const deleteType = (id: string) => {
    if (outputTypes.length <= 1) return;
    onChange(outputTypes.filter((type) => type.id !== id));
  };

  const addType = () => {
    const newType = {
      ...createDropdownOption('logbook-output', `Jenis output ${outputTypes.length + 1}`),
      statuses: [createDropdownOption('status', 'Perencanaan')],
      hasKeterangan: false,
    };
    onChange([...outputTypes, newType]);
    onSelectType(newType.id);
  };

  const renameStatus = (id: string, name: string) => {
    if (!selectedType) return;
    onChange(
      outputTypes.map((type) =>
        type.id === selectedType.id
          ? {
              ...type,
              statuses: type.statuses.map((status) =>
                status.id === id ? { ...status, name } : status
              ),
            }
          : type
      )
    );
  };

  const deleteStatus = (id: string) => {
    if (!selectedType || selectedType.statuses.length <= 1) return;
    onChange(
      outputTypes.map((type) =>
        type.id === selectedType.id
          ? {
              ...type,
              statuses: type.statuses.filter((status) => status.id !== id),
            }
          : type
      )
    );
  };

  const addStatus = () => {
    if (!selectedType) return;
    const statuses = [
      ...selectedType.statuses,
      createDropdownOption('status', `Status ${selectedType.statuses.length + 1}`),
    ];
    onChange(
      outputTypes.map((type) =>
        type.id === selectedType.id ? { ...type, statuses } : type
      )
    );
  };

  return (
    <div className="flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-800">Jenis Output dan Status Logbook</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Pilih jenis output untuk mengatur status yang tersedia khusus untuk
            jenis tersebut. Perubahan langsung tercermin pada preview logbook.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <DropdownOptionList
            title="Jenis output"
            items={outputTypes}
            selectedId={selectedType?.id}
            addLabel="Tambah jenis output"
            onSelect={onSelectType}
            onRename={renameType}
            onDelete={deleteType}
            onAdd={addType}
          />
          {selectedType ? (
            <DropdownOptionList
              title={`Status untuk ${selectedType.name || 'jenis output ini'}`}
              items={selectedType.statuses}
              addLabel="Tambah status"
              onRename={renameStatus}
              onDelete={deleteStatus}
              onAdd={addStatus}
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
              Tambahkan jenis output untuk mengatur pilihan status.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
