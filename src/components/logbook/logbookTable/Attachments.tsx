import { createContext, useContext, useEffect, useRef, useState, type MouseEvent } from 'react'
import type { Attachment } from '@/types/monev'
import { CELL_INPUT, Dash, WRAP } from '@lib/shared'
import crossIcon from '@assets/icons/cross.png'
import { fetchDriveFile, openDriveFile } from '@lib/driveApi'

const MAX_MB = 10

export type UploadFn = (file: File) => Promise<Attachment>

/** Bawaan: file jadi data URL (tersimpan di data, tanpa server) */
export const readAsDataUrl: UploadFn = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve({ label: file.name, url: String(r.result) })
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })

export const UploadContext = createContext<UploadFn>(readAsDataUrl)

const isFileUrl = (u: string) => u.startsWith('data:') || u.startsWith('blob:')
const isImageUrl = (u: string) => u.startsWith('data:image/') || /\.(png|jpe?g|gif|webp|svg|bmp)(\?.*)?$/i.test(u)

/** Browser memblokir navigasi ke data: URL, jadi dibuka lewat blob */
async function openFile(url: string, e: MouseEvent) {
  e.preventDefault()
  if (url.startsWith('blob:')) return void window.open(url, '_blank')
  const win = window.open('', '_blank') // dibuka dulu agar tidak diblokir popup blocker
  try {
    const objectUrl = URL.createObjectURL(await (await fetch(url)).blob())
    if (win) win.location.href = objectUrl
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
  } catch {
    win?.close()
  }
}

const Thumb = ({ url, alt, className = '' }: { url: string; alt: string; className?: string }) => (
  <img src={url} alt={alt} className={`max-h-16 max-w-full rounded border border-slate-200 object-cover ${className}`} />
)

function DriveImageThumb({ fileId, alt, className = '' }: { fileId: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    fetchDriveFile(fileId).then(({ blob }) => {
      if (cancelled) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    }).catch(() => {
      if (!cancelled) setUrl(null)
    })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [fileId])

  return url
    ? <Thumb url={url} alt={alt} className={className} />
    : <span className="mb-1 inline-flex h-10 items-center text-[10px] text-slate-400">Memuat pratinjau gambar…</span>
}

const isImageAttachment = (item: Attachment) =>
  Boolean(item.mimeType?.startsWith('image/')) ||
  isImageUrl(item.url) ||
  /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(item.label)

/** Mode lihat */
export function AttachmentList({ items }: { items: Attachment[] }) {
  if (!items.length) return <Dash />
  return (
    <ul className="space-y-1 min-w-0">
      {items.map((it, i) => {
        const file = Boolean(it.storagePath) || isFileUrl(it.url)
        const name = it.label || (file ? 'Berkas' : it.url)
        return (
          <li key={`${it.label}-${i}`} className="min-w-0">
            {isImageAttachment(it) && (it.storagePath
              ? <DriveImageThumb fileId={it.storagePath} alt={name} className="mb-1" />
              : <Thumb url={it.url} alt={name} className="mb-1" />)}
            <a
              href={it.storagePath ? '#' : it.url}
              target="_blank"
              rel="noreferrer"
              onClick={
                it.storagePath
                  ? (e) => {
                      e.preventDefault()
                      void openDriveFile(it.storagePath!).catch(() => undefined)
                    }
                  : file
                    ? (e) => openFile(it.url, e)
                    : undefined
              }
              className={`text-gov-600 hover:underline inline-flex items-start gap-1 max-w-full ${WRAP}`}
            >
              <i className={`fa-solid ${file ? 'fa-file' : 'fa-paperclip'} text-[10px] mt-0.5 shrink-0`} />
              <span className="min-w-0">{name}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}

const BTN = 'text-[11px] px-2 py-1 rounded font-medium transition flex items-center gap-1'

/** Mode edit: tambah link atau upload file/gambar (bisa banyak sekaligus) */
export function AttachmentEditor({
  items,
  onChange,
  upload: uploadOverride,
  onUploadBusyChange,
}: {
  items: Attachment[]
  onChange: (next: Attachment[]) => void
  upload?: UploadFn
  onUploadBusyChange?: (busy: boolean) => void
}) {
  const contextUpload = useContext(UploadContext)
  const upload = uploadOverride ?? contextUpload
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const update = (i: number, patch: Partial<Attachment>) =>
    onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)))

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    onUploadBusyChange?.(true)
    setError('')
    const added: Attachment[] = []
    const failed: string[] = []

    for (const f of Array.from(files)) {
      if (f.size > MAX_MB * 1024 * 1024) { failed.push(`${f.name} (melebihi ${MAX_MB} MB)`); continue }
      try { added.push(await upload(f)) }
      catch (err) {
        const reason = err instanceof Error ? err.message : String(err)
        failed.push(`${f.name} (${reason || 'gagal diunggah'})`)
      }
    }

    if (added.length) onChange([...items, ...added])
    if (failed.length) setError(`Tidak bisa diunggah: ${failed.join('; ')}`)
    if (fileRef.current) fileRef.current.value = '' // izinkan pilih file yang sama lagi
    setBusy(false)
    onUploadBusyChange?.(false)
  }

  return (
    <div className="space-y-2 min-w-0">
      {items.map((it, i) => {
        const file = Boolean(it.storagePath) || isFileUrl(it.url)
        return (
          <div key={i} className="space-y-1 p-1 border border-slate-200 rounded bg-white min-w-0">
            {file && isImageAttachment(it) && (it.storagePath
              ? <DriveImageThumb fileId={it.storagePath} alt={it.label} />
              : <Thumb url={it.url} alt={it.label} />)}
            <input
              type="text"
              value={it.label}
              onChange={(e) => update(i, { label: e.target.value })}
              placeholder="Nama berkas"
              className={CELL_INPUT}
            />
            <div className="flex items-center gap-1 min-w-0">
              {file ? (
                <span className="flex-1 min-w-0 text-[10px] text-slate-500 flex items-center gap-1">
                  <i className="fa-solid fa-file shrink-0" /> File terunggah
                </span>
              ) : (
                <input type="url" value={it.url} onChange={(e) => update(i, { url: e.target.value })} placeholder="https://..." className={CELL_INPUT} />
              )}
              <button
                type="button"
                onClick={() => onChange(items.filter((_, idx) => idx !== i))}
                aria-label="Hapus data dukung"
                title="Hapus data dukung"
                className="group inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
              >
                <img src={crossIcon} alt="" aria-hidden="true" className="h-4 w-4 object-contain transition duration-150 group-hover:brightness-75 group-active:brightness-50" />
              </button>
            </div>
          </div>
        )
      })}

      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={() => onChange([...items, { label: '', url: '' }])} className={`${BTN} text-emerald-700 bg-emerald-100 hover:bg-emerald-200`}>
          <i className="fa-solid fa-link" /> Tambah Link
        </button>
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={`${BTN} text-sky-700 bg-sky-100 hover:bg-sky-200 disabled:opacity-50`}>
          <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : 'fa-upload'}`} /> {busy ? 'Mengunggah...' : 'Upload File'}
        </button>
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => handleFiles(e.target.files)} />
      </div>

      {error && <p className="text-[10px] text-rose-600">{error}</p>}
    </div>
  )
}
