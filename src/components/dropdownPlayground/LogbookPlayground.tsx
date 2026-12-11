import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  X,
  Lock,
  Unlock,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Check,
  Edit3,
  Layers,
  MousePointer2,
  Save,
  Pencil,
  Eye,
} from 'lucide-react';
import LogbookOutputEditor from './LogbookOutputEditor';
import OutputDropdownPreview from './OutputDropdownPreview';
import TargetOutputEditor from './TargetOutputEditor';
import CurrentDropdownState from './CurrentDropdownState';
import DataLoading from '@components/DataLoading';
import { useAuth } from '@lib/AuthContext';
import { useLogbookDropdownSettings } from '@lib/useLogbookDropdownSettings';
import type {
  FundingCategory as KategoriItem,
  FundingProgram as ProgramItem,
  FundingUnit as UnitItem,
  GlobalLogbookDropdownSettings,
  LogbookOutputType,
} from '@lib/logbookDropdownSettings';

type ActiveEditorTab = 'pendanaan' | 'target_output' | 'jenis_output';

let fundingIdSequence = 0;
const createFundingId = (prefix: string) => `${prefix}-${Date.now()}-${++fundingIdSequence}`;

// ==========================================
// INLINE EDITABLE NODE ROW COMPONENT
// ==========================================

interface NodeRowProps {
  id: string;
  name: string;
  locked?: boolean;
  isSelected: boolean;
  hasChildren?: boolean;
  onSelect: () => void;
  onRename: (newName: string) => void;
  onToggleLock: () => void;
  onDelete: () => void;
  rowRef?: (el: HTMLDivElement | null) => void;
}

const NodeRow: React.FC<NodeRowProps> = ({
  name,
  locked = false,
  isSelected,
  hasChildren,
  onSelect,
  onRename,
  onToggleLock,
  onDelete,
  rowRef,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const commitRename = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== name) {
      onRename(trimmed);
    } else {
      setDraft(name);
    }
    setIsEditing(false);
  };

  const startEditing = () => {
    setDraft(name);
    setIsEditing(true);
  };

  return (
    <div
      ref={rowRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (!locked) startEditing();
      }}
      className={`group relative flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-medium cursor-pointer transition-all border ${
        isSelected
          ? 'bg-rose-100 border-rose-300 text-slate-900 shadow-sm ring-1 ring-rose-200'
          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
      }`}
    >
      <div className="flex-1 min-w-0">
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setDraft(name);
                setIsEditing(false);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white px-1.5 py-0.5 rounded border border-rose-300 text-xs text-slate-900 focus:outline-none"
          />
        ) : (
          <div className="flex items-center gap-1.5">
            <span className="truncate leading-snug" title={name}>
              {name}
            </span>
            {hasChildren && (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isSelected ? 'bg-rose-500' : 'bg-slate-400'
                }`}
              />
            )}
          </div>
        )}
      </div>

      {/* Action Controls: Edit, Lock, Delete */}
      <div className="flex items-center gap-1 shrink-0">
        {!locked && !isEditing && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              startEditing();
            }}
            title="Edit teks (atau double click)"
            className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-50 text-slate-600 transition-opacity"
          >
            <Edit3 className="w-3 h-3" />
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLock();
          }}
          title={locked ? 'Buka kunci item' : 'Kunci item agar tidak terhapus'}
          className={`p-1 rounded transition-colors ${
            locked
              ? 'text-amber-700 bg-amber-100/80 hover:bg-amber-200'
              : 'opacity-0 group-hover:opacity-100 text-slate-500 hover:bg-rose-50'
          }`}
        >
          {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        </button>

        <button
          type="button"
          disabled={locked}
          onClick={(e) => {
            e.stopPropagation();
            if (!locked) onDelete();
          }}
          title={locked ? 'Item terkunci' : 'Hapus opsi'}
          className={`p-1 rounded transition-colors ${
            locked
              ? 'text-slate-300 cursor-not-allowed'
              : 'text-slate-600 hover:text-rose-700 hover:bg-rose-50'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

// ==========================================
// 4. FIGJAM-STYLE INTERACTIVE CANVAS EDITOR
// ==========================================

interface PendanaanCanvasProps {
  data: KategoriItem[];
  onChange: (newData: KategoriItem[]) => void;
  selectedKatId: string;
  selectedUnitId: string;
  onSelectKat: (id: string) => void;
  onSelectUnit: (id: string) => void;
}

const PendanaanFigJamCanvas: React.FC<PendanaanCanvasProps> = ({
  data,
  onChange,
  selectedKatId,
  selectedUnitId,
  onSelectKat,
  onSelectUnit,
}) => {
  // Pan & Zoom Canvas States
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  // Refs untuk menggambar garis konektor SVG dinamis antar node
  const canvasContentRef = useRef<HTMLDivElement>(null);
  const katHeaderRef = useRef<HTMLDivElement>(null);
  const katCardRef = useRef<HTMLDivElement>(null);
  const katRowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const unitHeaderRef = useRef<HTMLDivElement>(null);
  const unitCardRef = useRef<HTMLDivElement>(null);
  const unitRowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const progHeaderRef = useRef<HTMLDivElement>(null);
  const progCardRef = useRef<HTMLDivElement>(null);

  const [connectors, setConnectors] = useState<string[]>([]);

  // Active branch derived from selection
  const activeKategori = useMemo(
    () => data.find((k) => k.id === selectedKatId) || data[0],
    [data, selectedKatId]
  );

  const activeUnit = useMemo(() => {
    if (!activeKategori) return undefined;
    return (
      activeKategori.units.find((u) => u.id === selectedUnitId) ||
      activeKategori.units[0]
    );
  }, [activeKategori, selectedUnitId]);

  // Hitung ulang koordinat kurva Bezier SVG saat struktur atau pilihan berubah
  const recalculateConnectors = useCallback(() => {
    const container = canvasContentRef.current;
    if (!container) return;

    const cRect = container.getBoundingClientRect();
    const getRelPos = (el: HTMLElement | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        top: (r.top - cRect.top) / zoom,
        bottom: (r.bottom - cRect.top) / zoom,
        left: (r.left - cRect.left) / zoom,
        right: (r.right - cRect.left) / zoom,
        centerX: (r.left + r.width / 2 - cRect.left) / zoom,
        centerY: (r.top + r.height / 2 - cRect.top) / zoom,
      };
    };

    const paths: string[] = [];

    // 1. Konektor: Header "Kategori Pendanaan" -> Kartu Opsi Kategori
    const kHead = getRelPos(katHeaderRef.current);
    const kCard = getRelPos(katCardRef.current);
    if (kHead && kCard) {
      const x1 = kHead.centerX;
      const y1 = kHead.bottom;
      const x2 = kCard.centerX;
      const y2 = kCard.top;
      paths.push(`M ${x1} ${y1} C ${x1} ${y1 + 20}, ${x2} ${y2 - 20}, ${x2} ${y2}`);
    }

    // 2. Konektor: Row Kategori Terpilih -> Header "Unit Pengampu Dipa"
    const activeKatRow = activeKategori
      ? getRelPos(katRowRefs.current[activeKategori.id])
      : null;
    const uHead = getRelPos(unitHeaderRef.current);
    if (activeKatRow && uHead) {
      const x1 = activeKatRow.right;
      const y1 = activeKatRow.centerY;
      const x2 = uHead.centerX;
      const y2 = uHead.top;
      paths.push(`M ${x1} ${y1} C ${x1 + 55} ${y1}, ${x2} ${y2 - 40}, ${x2} ${y2}`);
    }

    // 3. Konektor: Header "Unit Pengampu Dipa" -> Kartu Opsi Unit
    const uCard = getRelPos(unitCardRef.current);
    if (uHead && uCard) {
      const x1 = uHead.centerX;
      const y1 = uHead.bottom;
      const x2 = uCard.centerX;
      const y2 = uCard.top;
      paths.push(`M ${x1} ${y1} C ${x1} ${y1 + 20}, ${x2} ${y2 - 20}, ${x2} ${y2}`);
    }

    // 4. Konektor: Row Unit Terpilih -> Header "Program / Skema Pendanaan"
    const activeUnitRow = activeUnit
      ? getRelPos(unitRowRefs.current[activeUnit.id])
      : null;
    const pHead = getRelPos(progHeaderRef.current);
    if (activeUnitRow && pHead) {
      const x1 = activeUnitRow.right;
      const y1 = activeUnitRow.centerY;
      const x2 = pHead.centerX;
      const y2 = pHead.top;
      paths.push(`M ${x1} ${y1} C ${x1 + 55} ${y1}, ${x2} ${y2 - 40}, ${x2} ${y2}`);
    }

    // 5. Konektor: Header "Program / Skema Pendanaan" -> Kartu Opsi Program
    const pCard = getRelPos(progCardRef.current);
    if (pHead && pCard) {
      const x1 = pHead.centerX;
      const y1 = pHead.bottom;
      const x2 = pCard.centerX;
      const y2 = pCard.top;
      paths.push(`M ${x1} ${y1} C ${x1} ${y1 + 20}, ${x2} ${y2 - 20}, ${x2} ${y2}`);
    }

    setConnectors(paths);
  }, [activeKategori, activeUnit, zoom]);

  useEffect(() => {
    const timer = requestAnimationFrame(recalculateConnectors);
    window.addEventListener('resize', recalculateConnectors);
    return () => {
      cancelAnimationFrame(timer);
      window.removeEventListener('resize', recalculateConnectors);
    };
  }, [recalculateConnectors]);

  // ==========================================
  // CRUD HANDLERS UNTUK 3 LEVEL RELASI
  // ==========================================

  // Level 1: Kategori Pendanaan
  const handleAddKategori = () => {
    const newId = createFundingId('kat');
    const newUnitId = createFundingId('unit');
    const newProgramId = createFundingId('prog');
    const newKat: KategoriItem = {
      id: newId,
      name: `Kategori Baru ${data.length + 1}`,
      value: newId,
      locked: false,
      units: [
        {
          id: newUnitId,
          name: 'Unit Pengampu Default',
          value: newUnitId,
          locked: false,
          programs: [
            { id: newProgramId, name: 'Skema Program Baru', value: newProgramId, locked: false },
          ],
        },
      ],
    };
    onChange([...data, newKat]);
    onSelectKat(newId);
    onSelectUnit(newKat.units[0].id);
  };

  const handleRenameKategori = (katId: string, newName: string) => {
    onChange(data.map((k) => (k.id === katId ? { ...k, name: newName } : k)));
  };

  const handleToggleLockKategori = (katId: string) => {
    onChange(data.map((k) => (k.id === katId ? { ...k, locked: !k.locked } : k)));
  };

  const handleDeleteKategori = (katId: string) => {
    if (data.length <= 1) return; // Sisakan minimal 1 kategori
    const filtered = data.filter((k) => k.id !== katId);
    onChange(filtered);
    if (selectedKatId === katId && filtered[0]) {
      onSelectKat(filtered[0].id);
      if (filtered[0].units[0]) onSelectUnit(filtered[0].units[0].id);
    }
  };

  // Level 2: Unit Pengampu DIPA (berdasarkan activeKategori)
  const handleAddUnit = () => {
    if (!activeKategori) return;
    const newUnitId = createFundingId('unit');
    const newProgramId = createFundingId('prog');
    const newUnit: UnitItem = {
      id: newUnitId,
      name: `Unit Pengampu Baru ${activeKategori.units.length + 1}`,
      value: newUnitId,
      locked: false,
      programs: [
        { id: newProgramId, name: 'Program Riset Baru', value: newProgramId, locked: false },
      ],
    };
    onChange(
      data.map((k) =>
        k.id === activeKategori.id ? { ...k, units: [...k.units, newUnit] } : k
      )
    );
    onSelectUnit(newUnitId);
  };

  const handleRenameUnit = (unitId: string, newName: string) => {
    if (!activeKategori) return;
    onChange(
      data.map((k) =>
        k.id === activeKategori.id
          ? {
              ...k,
              units: k.units.map((u) => (u.id === unitId ? { ...u, name: newName } : u)),
            }
          : k
      )
    );
  };

  const handleToggleLockUnit = (unitId: string) => {
    if (!activeKategori) return;
    onChange(
      data.map((k) =>
        k.id === activeKategori.id
          ? {
              ...k,
              units: k.units.map((u) =>
                u.id === unitId ? { ...u, locked: !u.locked } : u
              ),
            }
          : k
      )
    );
  };

  const handleDeleteUnit = (unitId: string) => {
    if (!activeKategori) return;
    const updatedUnits = activeKategori.units.filter((u) => u.id !== unitId);
    onChange(
      data.map((k) => (k.id === activeKategori.id ? { ...k, units: updatedUnits } : k))
    );
    if (selectedUnitId === unitId && updatedUnits[0]) {
      onSelectUnit(updatedUnits[0].id);
    }
  };

  // Level 3: Program / Skema Pendanaan (berdasarkan activeUnit)
  const handleAddProgram = () => {
    if (!activeKategori || !activeUnit) return;
    const newProgramId = createFundingId('prog');
    const newProg: ProgramItem = {
      id: newProgramId,
      name: `Skema Pendanaan ${activeUnit.programs.length + 1}`,
      value: newProgramId,
      locked: false,
    };
    onChange(
      data.map((k) =>
        k.id === activeKategori.id
          ? {
              ...k,
              units: k.units.map((u) =>
                u.id === activeUnit.id
                  ? { ...u, programs: [...u.programs, newProg] }
                  : u
              ),
            }
          : k
      )
    );
  };

  const handleRenameProgram = (progId: string, newName: string) => {
    if (!activeKategori || !activeUnit) return;
    onChange(
      data.map((k) =>
        k.id === activeKategori.id
          ? {
              ...k,
              units: k.units.map((u) =>
                u.id === activeUnit.id
                  ? {
                      ...u,
                      programs: u.programs.map((p) =>
                        p.id === progId ? { ...p, name: newName } : p
                      ),
                    }
                  : u
              ),
            }
          : k
      )
    );
  };

  const handleToggleLockProgram = (progId: string) => {
    if (!activeKategori || !activeUnit) return;
    onChange(
      data.map((k) =>
        k.id === activeKategori.id
          ? {
              ...k,
              units: k.units.map((u) =>
                u.id === activeUnit.id
                  ? {
                      ...u,
                      programs: u.programs.map((p) =>
                        p.id === progId ? { ...p, locked: !p.locked } : p
                      ),
                    }
                  : u
              ),
            }
          : k
      )
    );
  };

  const handleDeleteProgram = (progId: string) => {
    if (!activeKategori || !activeUnit) return;
    onChange(
      data.map((k) =>
        k.id === activeKategori.id
          ? {
              ...k,
              units: k.units.map((u) =>
                u.id === activeUnit.id
                  ? { ...u, programs: u.programs.filter((p) => p.id !== progId) }
                  : u
              ),
            }
          : k
      )
    );
  };

  // Mouse Drag Panning Handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsPanning(true);
    panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setPan({
      x: e.clientX - panStartRef.current.x,
      y: e.clientY - panStartRef.current.y,
    });
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden select-none rounded-lg border border-slate-200 bg-white">
      {/* FigJam Dotted Grid Background */}
      <div
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{
          backgroundImage: 'radial-gradient(#d7dde5 1px, transparent 1px)',
          backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
        className={`relative flex-1 overflow-hidden ${
          isPanning ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Transformable Board Layer */}
        <div
          ref={canvasContentRef}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
          className="relative w-[880px] h-[640px] transition-transform duration-75 ease-out"
        >
          {/* SVG Layer untuk Garis Panah Koneksi */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none z-0">
            <defs>
              <marker
                id="arrowhead"
                markerWidth="8"
                markerHeight="6"
                refX="7"
                refY="3"
                orient="auto"
              >
                <polygon points="0 0, 8 3, 0 6" fill="#b84a58" />
              </marker>
            </defs>
            {connectors.map((d, idx) => (
              <path
                key={idx}
                d={d}
                fill="none"
                stroke="#b84a58"
                strokeWidth="1.75"
                strokeLinecap="round"
                markerEnd="url(#arrowhead)"
              />
            ))}
          </svg>

          {/* ====================================================
              NODE 1: KATEGORI PENDANAAN (Kiri Atas)
             ==================================================== */}
          <div className="absolute left-4 top-4 z-10 flex flex-col items-start">
            {/* Header Sticky Note */}
            <div
              ref={katHeaderRef}
              className="bg-white border border-slate-200 px-4 py-2.5 rounded-lg shadow-sm mb-7"
            >
              <span className="text-xs font-bold text-[#1e293b] tracking-tight">
                Kategori Pendanaan
              </span>
            </div>

            {/* Options Card */}
            <div
              ref={katCardRef}
              className="w-60 bg-white border border-slate-200 p-2.5 rounded-xl shadow-md flex flex-col gap-1.5"
            >
              {data.map((kat) => (
                <NodeRow
                  key={kat.id}
                  id={kat.id}
                  name={kat.name}
                  locked={kat.locked}
                  isSelected={activeKategori?.id === kat.id}
                  hasChildren={kat.units.length > 0}
                  onSelect={() => {
                    onSelectKat(kat.id);
                    if (kat.units[0]) onSelectUnit(kat.units[0].id);
                  }}
                  onRename={(val) => handleRenameKategori(kat.id, val)}
                  onToggleLock={() => handleToggleLockKategori(kat.id)}
                  onDelete={() => handleDeleteKategori(kat.id)}
                  rowRef={(el) => {
                    katRowRefs.current[kat.id] = el;
                  }}
                />
              ))}

              {/* Add Option Button (+) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddKategori();
                }}
                title="Tambah Kategori Pendanaan"
                className="mt-1 self-center flex items-center justify-center w-7 h-7 rounded-full bg-white hover:bg-rose-50 text-[#1e293b] border border-slate-200 shadow-xs transition-transform active:scale-95"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* ====================================================
              NODE 2: UNIT PENGAMPU DIPA (Tengah)
             ==================================================== */}
          <div className="absolute left-[295px] top-[145px] z-10 flex flex-col items-start">
            {/* Header Sticky Note */}
            <div
              ref={unitHeaderRef}
              className="bg-white border border-slate-200 px-4 py-2.5 rounded-lg shadow-sm mb-7 flex items-center gap-2"
            >
              <span className="text-xs font-bold text-[#1e293b] tracking-tight">
                Unit Pengampu Dipa
              </span>
              {activeKategori && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-800">
                  {activeKategori.name}
                </span>
              )}
            </div>

            {/* Options Card */}
            <div
              ref={unitCardRef}
              className="w-72 bg-white border border-slate-200 p-2.5 rounded-xl shadow-md flex flex-col gap-1.5"
            >
              {activeKategori && activeKategori.units.length > 0 ? (
                activeKategori.units.map((unit) => (
                  <NodeRow
                    key={unit.id}
                    id={unit.id}
                    name={unit.name}
                    locked={unit.locked}
                    isSelected={activeUnit?.id === unit.id}
                    hasChildren={unit.programs.length > 0}
                    onSelect={() => onSelectUnit(unit.id)}
                    onRename={(val) => handleRenameUnit(unit.id, val)}
                    onToggleLock={() => handleToggleLockUnit(unit.id)}
                    onDelete={() => handleDeleteUnit(unit.id)}
                    rowRef={(el) => {
                      unitRowRefs.current[unit.id] = el;
                    }}
                  />
                ))
              ) : (
                <div className="text-[11px] text-slate-600 italic px-2 py-3 text-center bg-white/50 rounded">
                  Belum ada Unit Pengampu untuk kategori ini
                </div>
              )}

              {/* Add Option Button (+) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddUnit();
                }}
                title="Tambah Unit Pengampu DIPA"
                className="mt-1 self-center flex items-center justify-center w-7 h-7 rounded-full bg-white hover:bg-rose-50 text-[#1e293b] border border-slate-200 shadow-xs transition-transform active:scale-95"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* ====================================================
              NODE 3: PROGRAM / SKEMA PENDANAAN (Kanan Bawah)
             ==================================================== */}
          <div className="absolute left-[565px] top-[360px] z-10 flex flex-col items-start">
            {/* Header Sticky Note */}
            <div
              ref={progHeaderRef}
              className="bg-white border border-slate-200 px-4 py-2.5 rounded-lg shadow-sm mb-7 flex items-center gap-2"
            >
              <span className="text-xs font-bold text-[#1e293b] tracking-tight">
                Program / Skema Pendanaan
              </span>
            </div>

            {/* Options Card */}
            <div
              ref={progCardRef}
              className="w-72 bg-white border border-slate-200 p-2.5 rounded-xl shadow-md flex flex-col gap-1.5"
            >
              {activeUnit && activeUnit.programs.length > 0 ? (
                activeUnit.programs.map((prog) => (
                  <NodeRow
                    key={prog.id}
                    id={prog.id}
                    name={prog.name}
                    locked={prog.locked}
                    isSelected={false}
                    onSelect={() => {}}
                    onRename={(val) => handleRenameProgram(prog.id, val)}
                    onToggleLock={() => handleToggleLockProgram(prog.id)}
                    onDelete={() => handleDeleteProgram(prog.id)}
                  />
                ))
              ) : (
                <div className="text-[11px] text-slate-600 italic px-2 py-3 text-center bg-white/50 rounded">
                  Pilih atau tambah Unit Pengampu terlebih dahulu
                </div>
              )}

              {/* Add Option Button (+) */}
              <button
                type="button"
                disabled={!activeUnit}
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddProgram();
                }}
                title="Tambah Program / Skema Pendanaan"
                className="mt-1 self-center flex items-center justify-center w-7 h-7 rounded-full bg-white hover:bg-rose-50 disabled:opacity-40 text-[#1e293b] border border-slate-200 shadow-xs transition-transform active:scale-95"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>

        {/* Floating FigJam Canvas Controls (Bottom Bar) */}
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none z-20"
        >
          {/* Hint Pill */}
          <div className="pointer-events-auto flex items-center gap-2 bg-white/95 backdrop-blur px-3 py-1.5 rounded-full shadow-sm border border-slate-200 text-[11px] text-slate-600">
            <MousePointer2 className="w-3.5 h-3.5 text-rose-600" />
            <span>
              Klik opsi untuk melihat cabang • <b>Double-click</b> untuk ubah nama • Drag kanvas untuk geser
            </span>
          </div>

          {/* Zoom Toolbar */}
          <div className="pointer-events-auto flex items-center gap-1 bg-white/95 backdrop-blur px-2 py-1 rounded-full shadow-sm border border-slate-200">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
              className="p-1 hover:bg-slate-100 rounded-full text-slate-700"
              title="Perkecil"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-semibold text-slate-700 w-10 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
              className="p-1 hover:bg-slate-100 rounded-full text-slate-700"
              title="Perbesar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-slate-200 mx-0.5" />
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 24, y: 24 });
              }}
              className="p-1 hover:bg-slate-100 rounded-full text-slate-700"
              title="Reset posisi kanvas"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 5. MAIN PAGE COMPONENT: LOGBOOK PLAYGROUND
// ==========================================

export default function LogbookPlayground() {
  const { settings, isLoading, isSaving, saveSettings } = useLogbookDropdownSettings()
  const { role } = useAuth()

  if (isLoading) return <DataLoading label="Memuat konfigurasi dropdown..." />

  return (
    <LogbookPlaygroundEditor
      initialSettings={settings}
      isSaving={isSaving}
      canSave={role === 'admin'}
      onSave={saveSettings}
    />
  )
}

function LogbookPlaygroundEditor({
  initialSettings,
  isSaving,
  canSave,
  onSave,
}: {
  initialSettings: GlobalLogbookDropdownSettings
  isSaving: boolean
  canSave: boolean
  onSave: (settings: GlobalLogbookDropdownSettings) => Promise<void>
}) {
  // Tampilkan kondisi konfigurasi sebelum mengaktifkan mode edit.
  const [activeEditor, setActiveEditor] = useState<ActiveEditorTab>('pendanaan');
  const [isEditingDropdown, setIsEditingDropdown] = useState(false);

  // Master State untuk 3 Cascading Dropdown Pendanaan
  const [pendanaanTree, setPendanaanTree] = useState<KategoriItem[]>(initialSettings.fundingTree);

  // Sinkronisasi Node yang sedang dipilih di Canvas Editor
  const [editorKatId, setEditorKatId] = useState<string>(initialSettings.fundingTree[1]?.id ?? initialSettings.fundingTree[0]?.id ?? '');
  const [editorUnitId, setEditorUnitId] = useState<string>(initialSettings.fundingTree[1]?.units[0]?.id ?? initialSettings.fundingTree[0]?.units[0]?.id ?? '');

  // State Form pada Logbook Preview (Kiri)
  const [formKatId, setFormKatId] = useState<string>(initialSettings.fundingTree[0]?.id ?? '');
  const [formUnitId, setFormUnitId] = useState<string>(initialSettings.fundingTree[0]?.units[0]?.id ?? '');
  const [formProgId, setFormProgId] = useState<string>(initialSettings.fundingTree[0]?.units[0]?.programs[0]?.id ?? '');
  const [targetOutputOptions, setTargetOutputOptions] = useState(initialSettings.targetOutputOptions);
  const [selectedTargetOutputId, setSelectedTargetOutputId] = useState(initialSettings.targetOutputOptions[0]?.id || '');
  const [logbookOutputTypes, setLogbookOutputTypes] = useState<LogbookOutputType[]>(initialSettings.outputTypes);
  const [selectedLogbookTypeId, setSelectedLogbookTypeId] = useState(initialSettings.outputTypes[0]?.id || '');
  const [selectedLogbookStatusId, setSelectedLogbookStatusId] = useState(initialSettings.outputTypes[0]?.statuses[0]?.id || '');
  const [tahunPelaksanaan, setTahunPelaksanaan] = useState<string>('2026');
  const [judulAktivitas, setJudulAktivitas] = useState<string>(
    'Penelitian Dasar Kebencanaan'
  );
  const [saveToast, setSaveToast] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Derived options untuk 3 Dropdown di Form Logbook Preview
  const previewSelectedKat = useMemo(
    () => pendanaanTree.find((k) => k.id === formKatId) || pendanaanTree[0],
    [pendanaanTree, formKatId]
  );

  const previewAvailableUnits = useMemo(
    () => previewSelectedKat?.units || [],
    [previewSelectedKat]
  );

  const previewSelectedUnit = useMemo(
    () =>
      previewAvailableUnits.find((u) => u.id === formUnitId) ||
      previewAvailableUnits[0],
    [previewAvailableUnits, formUnitId]
  );

  const previewAvailablePrograms = useMemo(
    () => previewSelectedUnit?.programs || [],
    [previewSelectedUnit]
  );

  const previewSelectedProgram = useMemo(
    () =>
      previewAvailablePrograms.find((program) => program.id === formProgId) ||
      previewAvailablePrograms[0],
    [previewAvailablePrograms, formProgId]
  );

  const previewTargetOutput = useMemo(
    () =>
      targetOutputOptions.find((option) => option.id === selectedTargetOutputId) ||
      targetOutputOptions[0],
    [targetOutputOptions, selectedTargetOutputId]
  );

  const previewLogbookType = useMemo(
    () =>
      logbookOutputTypes.find((type) => type.id === selectedLogbookTypeId) ||
      logbookOutputTypes[0],
    [logbookOutputTypes, selectedLogbookTypeId]
  );

  const previewLogbookStatus = useMemo(
    () =>
      previewLogbookType?.statuses.find(
        (status) => status.id === selectedLogbookStatusId
      ) || previewLogbookType?.statuses[0],
    [previewLogbookType, selectedLogbookStatusId]
  );

  const selectFundingCategory = (id: string) => {
    const category = pendanaanTree.find((item) => item.id === id);
    const unit = category?.units[0];
    setFormKatId(id);
    setEditorKatId(id);
    setFormUnitId(unit?.id || '');
    setEditorUnitId(unit?.id || '');
    setFormProgId(unit?.programs[0]?.id || '');
  };

  const selectFundingUnit = (id: string) => {
    const unit = pendanaanTree
      .flatMap((category) => category.units)
      .find((item) => item.id === id);
    setFormUnitId(id);
    setEditorUnitId(id);
    setFormProgId(unit?.programs[0]?.id || '');
  };

  const selectLogbookOutputType = (id: string) => {
    const type = logbookOutputTypes.find((item) => item.id === id);
    setSelectedLogbookTypeId(id);
    setSelectedLogbookStatusId(type?.statuses[0]?.id || '');
  };

  const selectEditorTab = (tab: ActiveEditorTab) => {
    setActiveEditor(tab);
    setIsEditingDropdown(false);
  };

  const handleSaveConfig = async () => {
    setSaveError(null);
    setSaveToast(false);
    try {
      await onSave({
        fundingTree: pendanaanTree,
        targetOutputOptions,
        outputTypes: logbookOutputTypes,
      });
      setSaveToast(true);
      setTimeout(() => setSaveToast(false), 2500);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Gagal menyimpan konfigurasi dropdown.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      {/* ====================================================
          TOP NAVBAR (Sesuai Mockup)
         ==================================================== */}
      <header className="h-14 bg-gradient-to-r from-[#f0283c] to-[#ff5a6a] text-white px-6 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-full bg-white/15 ring-1 ring-white/30 flex items-center justify-center font-bold text-xs tracking-tighter text-white">
            BRIN
          </div>
          <span className="text-xs font-semibold tracking-wider text-white/85 uppercase">
            ORPA Monev
          </span>
        </div>

        <nav className="flex items-center gap-8 text-xs font-medium">
          <button
            type="button"
            className="text-white font-bold border-b-2 border-white py-4"
          >
            Dashboard
          </button>
          <button type="button" className="text-white/85 hover:text-white py-4">
            Login
          </button>
          <button type="button" className="text-white/85 hover:text-white py-4">
            Logbook
          </button>
        </nav>

        <div className="w-7 h-7 rounded-full bg-white/10 border border-white/50 flex items-center justify-center">
          <div className="w-3.5 h-3.5 rounded-full bg-white/80" />
        </div>
      </header>

      {/* ====================================================
          PAGE TITLE
         ==================================================== */}
      <div className="py-5 text-center">
        <h1 className="text-xl font-bold text-slate-800 tracking-tight">
          Logbook Playground
        </h1>
      </div>

      {/* ====================================================
          TWO-COLUMN WORKSPACE
         ==================================================== */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* ----------------------------------------------------
            LEFT PANEL: LOGBOOK PREVIEW (5 Columns)
           ---------------------------------------------------- */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-800">Logbook Preview</h2>
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" /> Live Form Sync
            </span>
          </div>

          {/* 3 Selector Tabs untuk Memilih Dropdown yang Diedit */}
          <div className="grid grid-cols-3 gap-2.5 mb-5">
            <button
              type="button"
              onClick={() => selectEditorTab('pendanaan')}
              className={`px-3 py-2.5 text-left text-[11px] font-bold leading-tight rounded-xs transition-all border ${
                activeEditor === 'pendanaan'
                  ? 'bg-white text-rose-800 border-rose-200 shadow-sm ring-2 ring-rose-100'
                  : 'bg-slate-50 hover:bg-rose-50 text-slate-600 border-slate-200'
              }`}
            >
              Dropdown Pendanaan
            </button>

            <button
              type="button"
              onClick={() => selectEditorTab('target_output')}
              className={`px-3 py-2.5 text-left text-[11px] font-bold leading-tight rounded-xs transition-all border ${
                activeEditor === 'target_output'
                  ? 'bg-white text-rose-800 border-rose-200 shadow-sm ring-2 ring-rose-100'
                  : 'bg-slate-50 hover:bg-rose-50 text-slate-600 border-slate-200'
              }`}
            >
              Dropdown Target Output
            </button>

            <button
              type="button"
              onClick={() => selectEditorTab('jenis_output')}
              className={`px-3 py-2.5 text-left text-[11px] font-bold leading-tight rounded-xs transition-all border ${
                activeEditor === 'jenis_output'
                  ? 'bg-white text-rose-800 border-rose-200 shadow-sm ring-2 ring-rose-100'
                  : 'bg-slate-50 hover:bg-rose-50 text-slate-600 border-slate-200'
              }`}
            >
              Jenis Output &amp; Status Logbook
            </button>
          </div>

          {/* Embedded Form Card (Detail Aktivitas & Progres Kegiatan) */}
          <div className="bg-white rounded-2xl shadow-md border border-slate-200 overflow-hidden">
            {/* Form Card Header */}
            <div className="bg-[#1e3a8a] text-white px-4 py-3 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold">
                  Detail Aktivitas &amp; Progres Kegiatan
                </h3>
                <p className="text-[10px] text-blue-100">
                  Informasi aktivitas dan capaian program mitra
                </p>
              </div>
              <span className="text-[10px] bg-white/15 px-2 py-0.5 rounded font-medium">
                Pratinjau
              </span>
            </div>

            {/* Form Body */}
            <div className="space-y-4 p-3 sm:p-4">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[360px] table-fixed border-collapse text-xs">
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <td className="w-[34%] bg-slate-50 px-3 py-2 font-medium text-slate-500">Kategori Pendanaan</td>
                      <td className={`px-3 py-2 ${activeEditor === 'pendanaan' ? 'bg-rose-50/50' : ''}`}>
                        <select
                          aria-label="Kategori Pendanaan"
                          value={previewSelectedKat?.id || ''}
                          onChange={(e) => selectFundingCategory(e.target.value)}
                          className="w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                        >
                          {pendanaanTree.length === 0 && <option value="">-- Tidak ada kategori tersedia --</option>}
                          {pendanaanTree.map((kat) => <option key={kat.id} value={kat.id}>{kat.name}</option>)}
                        </select>
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="bg-slate-50 px-3 py-2 font-medium text-slate-500">Unit Pengampu DIPA</td>
                      <td className={`px-3 py-2 ${activeEditor === 'pendanaan' ? 'bg-rose-50/50' : ''}`}>
                        <select
                          aria-label="Unit Pengampu DIPA"
                          value={previewSelectedUnit?.id || ''}
                          disabled={previewAvailableUnits.length === 0}
                          onChange={(e) => selectFundingUnit(e.target.value)}
                          className="w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 disabled:bg-slate-100"
                        >
                          {previewAvailableUnits.length === 0
                            ? <option value="">-- Tidak ada unit tersedia --</option>
                            : previewAvailableUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
                        </select>
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="bg-slate-50 px-3 py-2 font-medium text-slate-500">Program / Skema Pendanaan</td>
                      <td className={`px-3 py-2 ${activeEditor === 'pendanaan' ? 'bg-rose-50/50' : ''}`}>
                        <select
                          aria-label="Program / Skema Pendanaan"
                          value={previewSelectedProgram?.id || ''}
                          disabled={previewAvailablePrograms.length === 0}
                          onChange={(e) => setFormProgId(e.target.value)}
                          className="w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100 disabled:bg-slate-100"
                        >
                          {previewAvailablePrograms.length === 0
                            ? <option value="">-- Tidak ada skema program --</option>
                            : previewAvailablePrograms.map((program) => <option key={program.id} value={program.id}>{program.name}</option>)}
                        </select>
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="bg-slate-50 px-3 py-2 font-medium text-slate-500">Tahun Pelaksanaan</td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={tahunPelaksanaan}
                          onChange={(e) => setTahunPelaksanaan(e.target.value)}
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                        />
                      </td>
                    </tr>
                    <tr className="border-b border-slate-100">
                      <td className="bg-slate-50 px-3 py-2 font-medium text-slate-500">Judul Aktivitas</td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={judulAktivitas}
                          onChange={(e) => setJudulAktivitas(e.target.value)}
                          className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                        />
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 px-3 py-2 font-medium text-slate-500">Progres Total Aktivitas</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                            <div className="h-full w-[35%] rounded-full bg-emerald-500" />
                          </div>
                          <span className="shrink-0 font-semibold text-emerald-700">35%</span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <OutputDropdownPreview
                targetOutputOptions={targetOutputOptions}
                selectedTargetOutputId={previewTargetOutput?.id || ''}
                onTargetOutputChange={setSelectedTargetOutputId}
                outputTypes={logbookOutputTypes}
                selectedOutputType={previewLogbookType}
                selectedStatus={previewLogbookStatus}
                onOutputTypeChange={selectLogbookOutputType}
                onStatusChange={setSelectedLogbookStatusId}
              />

              {/* Footer Form */}
              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  className="px-3 py-1.5 rounded border border-slate-300 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handleSaveConfig}
                  disabled={isSaving || !canSave}
                  className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#f0283c] to-[#ff5a6a] text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-sm transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="w-3 h-3" /> {isSaving ? 'Menyimpan...' : 'Simpan & Terapkan'}
                </button>
              </div>
            </div>
          </div>

          {saveError && (
            <div role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              Gagal menyimpan konfigurasi: {saveError}
            </div>
          )}

          {saveToast && (
            <div className="mt-3 flex items-center gap-2 bg-rose-50 text-rose-800 border border-rose-100 text-xs px-3 py-2 rounded-xl shadow-sm">
              <Check className="w-4 h-4" />
              <span>Konfigurasi tersimpan dan diterapkan pada logbook seluruh periset dan admin.</span>
            </div>
          )}
        </section>

        {/* ----------------------------------------------------
            RIGHT PANEL: DROP DOWN EDITOR (7 Columns)
           ---------------------------------------------------- */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col min-h-[620px] shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-800">
              {activeEditor === 'pendanaan'
                ? 'Drop down pendanaan'
                : activeEditor === 'target_output'
                  ? 'Drop down target output'
                  : 'Drop down jenis output dan capaian'}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {activeEditor === 'pendanaan' && (
                <div className="flex items-center gap-2 text-[11px] text-slate-600">
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-medium">
                    {pendanaanTree.length} Kategori
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-medium">
                    {pendanaanTree.reduce((acc, category) => acc + category.units.length, 0)} Unit DIPA
                  </span>
                </div>
              )}
              <button
                type="button"
                aria-pressed={isEditingDropdown}
                onClick={() => setIsEditingDropdown((editing) => !editing)}
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold shadow-sm transition ${
                  isEditingDropdown
                    ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    : 'bg-gradient-to-r from-[#f0283c] to-[#ff5a6a] text-white hover:brightness-105'
                }`}
              >
                {isEditingDropdown ? <Eye className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                {isEditingDropdown ? 'Tinjau kondisi' : 'Mulai edit'}
              </button>
            </div>
          </div>

          {!isEditingDropdown ? (
            <CurrentDropdownState
              activeEditor={activeEditor}
              fundingTree={pendanaanTree}
              targetOutputOptions={targetOutputOptions}
              outputTypes={logbookOutputTypes}
            />
          ) : activeEditor === 'pendanaan' ? (
            <PendanaanFigJamCanvas
              data={pendanaanTree}
              onChange={setPendanaanTree}
              selectedKatId={editorKatId}
              selectedUnitId={editorUnitId}
              onSelectKat={selectFundingCategory}
              onSelectUnit={selectFundingUnit}
            />
          ) : activeEditor === 'target_output' ? (
            <TargetOutputEditor
              options={targetOutputOptions}
              onChange={setTargetOutputOptions}
            />
          ) : (
            <LogbookOutputEditor
              outputTypes={logbookOutputTypes}
              selectedTypeId={selectedLogbookTypeId}
              onSelectType={selectLogbookOutputType}
              onChange={setLogbookOutputTypes}
            />
          )}
        </section>
      </main>
    </div>
  );
}