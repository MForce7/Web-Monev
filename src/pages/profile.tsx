import { useEffect, useRef, useState } from 'react'
import { PROFILE_UPDATED_EVENT, pickStockPhoto } from '@lib/useAvatar'
import type { ChangeEvent, FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@lib/supabase'
import { useSession } from '@lib/useSession'
import DataLoading from '@components/DataLoading'
/* ========================================================================== */
/*  Konstanta & tipe                                                          */
/* ========================================================================== */

const APPS_SCRIPT_URL = import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined
const MAX_ORIGINAL_BYTES = 8 * 1024 * 1024 // batas foto asli sebelum dikecilkan
const AVATAR_SIZE = 384 // foto dikecilkan jadi persegi 384 x 384 px
const PROFILE_COLUMNS = 'id, full_name, role, unit_kerja, satuan_kerja, avatar_file_id'
const PASSWORD_MIN_LENGTH = 8

// Semua gambar di src/assets/foto_profil/ otomatis terdaftar sebagai foto bawaan
// const STOCK_PHOTOS: string[] = Object.values(
//   import.meta.glob<string>('../assets/foto_profil/*.{jpg,jpeg,png,webp}', {
//     eager: true,
//     query: '?url',
//     import: 'default',
//   }),
// )

interface ProfileRow {
  id: string
  full_name: string | null
  role: 'researcher' | 'admin'
  unit_kerja: string | null
  satuan_kerja: string | null
  avatar_file_id: string | null // ID file di Google Drive
}

interface NoticeState {
  type: 'ok' | 'err'
  text: string
}

const ROLE_LABEL: Record<ProfileRow['role'], string> = {
  researcher: 'Periset',
  admin: 'Admin',
}

/* ========================================================================== */
/*  Fungsi bantu                                                              */
/* ========================================================================== */

// // Foto bawaan: "acak" per user, tapi tetap sama setiap kali halaman dibuka
// function pickStockPhoto(userId: string): string | null {
//   if (STOCK_PHOTOS.length === 0) return null
//   let hash = 0
//   for (let i = 0; i < userId.length; i++) {
//     hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
//   }
//   return STOCK_PHOTOS[hash % STOCK_PHOTOS.length]
// }

function getInitials(name: string | null, email: string | undefined): string {
  const source = (name?.trim() || email || '?').trim()
  return (
    source
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?'
  )
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

// Potong jadi persegi dari tengah, kecilkan, lalu simpan sebagai JPEG
async function resizeToSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const sx = (bitmap.width - side) / 2
  const sy = (bitmap.height - side) / 2

  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_SIZE
  canvas.height = AVATAR_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar')

  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
  bitmap.close()

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Gagal memproses gambar'))),
      'image/jpeg',
      0.85,
    )
  })
}

// Panggil Apps Script. Dipakai "text/plain" agar tidak memicu preflight CORS.
async function callScript<T>(payload: Record<string, unknown>): Promise<T> {
  if (!APPS_SCRIPT_URL) {
    throw new Error('VITE_APPS_SCRIPT_URL belum diisi di .env.local')
  }
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) throw new Error('Sesi login habis, silakan masuk lagi')

  const res = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, token: session.access_token }),
  })
  const json = await res.json()
  if (json.ok === false) throw new Error(json.error ?? 'Permintaan ke server file gagal')
  return json as T
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/* ========================================================================== */
/*  Komponen kecil                                                            */
/* ========================================================================== */

const inputClass =
  'w-full rounded-full border border-stone-300 bg-gray-50/50 px-5 py-3 text-base text-stone-800 ' +
  'placeholder:text-stone-400 transition focus:border-red-600 focus:outline-none focus:ring-2 ' +
  'focus:ring-red-600/20 disabled:cursor-not-allowed disabled:bg-stone-100 ' +
  'disabled:text-stone-500 sm:text-sm'

const buttonPrimary =
  'inline-flex items-center justify-center rounded-full bg-[#8b0000] px-5 py-2.5 text-sm ' +
  'font-medium text-white shadow-sm transition-colors hover:bg-red-800 focus-visible:outline-none ' +
  'focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const buttonQuiet =
  'rounded-full px-3 py-2 text-sm font-medium text-[#8b0000] underline-offset-4 ' +
  'hover:bg-red-50 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

function Notice({ notice }: { notice: NoticeState | null }) {
  if (!notice) return null
  const tone =
    notice.type === 'ok'
      ? 'text-teal-700 dark:text-teal-400'
      : 'text-red-700 dark:text-red-400'
  return (
    <p role="status" className={`text-sm ${tone}`}>
      {notice.text}
    </p>
  )
}

interface PhotoProps {
  src: string | null
  loading: boolean
  initials: string
  label: string
}

function Photo({ src, loading, initials, label }: PhotoProps) {
  if (loading) {
    return (
      <div
        className="aspect-square w-40 animate-pulse rounded-2xl bg-stone-200 motion-reduce:animate-none dark:bg-stone-800"
        role="img"
        aria-label="Memuat foto"
      />
    )
  }
  if (src) {
    return (
      <img
        src={src}
        alt={label}
        className="aspect-square w-40 rounded-2xl bg-stone-200 object-cover dark:bg-stone-800"
      />
    )
  }
  return (
    <div
      className="flex aspect-square w-40 items-center justify-center rounded-2xl bg-teal-100 text-4xl font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200"
      role="img"
      aria-label={label}
    >
      {initials}
    </div>
  )
}

interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  placeholder?: string
}

function TextField({ id, label, value, onChange, required, placeholder }: TextFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
        {required && <span className="text-red-700 dark:text-red-400"> *</span>}
      </label>
      <input
        id={id}
        className={inputClass}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        maxLength={120}
      />
    </div>
  )
}

/* ========================================================================== */
/*  Halaman profil                                                            */
/* ========================================================================== */

function ProfileContent({ user }: { user: User }) {
  const [profile, setProfile] = useState<ProfileRow | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // isi form
  const [fullName, setFullName] = useState('')
  const [unitKerja, setUnitKerja] = useState('')
  const [satuanKerja, setSatuanKerja] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<NoticeState | null>(null)

  // keamanan akun
  const [newEmail, setNewEmail] = useState('')
  const [emailSaving, setEmailSaving] = useState(false)
  const [emailNotice, setEmailNotice] = useState<NoticeState | null>(null)
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState<NoticeState | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // foto
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [avatarLoading, setAvatarLoading] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoNotice, setPhotoNotice] = useState<NoticeState | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const emailConfirmationStarted = useRef(false)

  const stockUrl = pickStockPhoto(user.id)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('email_change_confirmation') !== '1' || emailConfirmationStarted.current) {
      return
    }

    emailConfirmationStarted.current = true
    let cancelled = false

    ;(async () => {
      try {
        const { data, error } = await supabase.functions.invoke('email-change', {
          body: { action: 'confirm' },
        })
        if (cancelled) return

        if (error || data?.ok !== true) {
          setEmailNotice({
            type: 'err',
            text: 'Konfirmasi perubahan email gagal: ' + (data?.error ?? error?.message ?? 'respons server tidak valid'),
          })
          return
        }

        const { error: refreshError } = await supabase.auth.refreshSession()
        if (cancelled) return

        params.delete('email_change_confirmation')
        const query = params.toString()
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}${query ? `?${query}` : ''}`,
        )
        setEmailNotice({
          type: 'ok',
          text: refreshError
            ? `Email berhasil diubah menjadi ${data.email}. Muat ulang halaman untuk memperbarui tampilan.`
            : `Email berhasil diubah menjadi ${data.email}.`,
        })
      } catch (err) {
        if (!cancelled) {
          setEmailNotice({
            type: 'err',
            text: 'Konfirmasi perubahan email gagal: ' + errorMessage(err),
          })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  /* ---- 1. Muat profil milik user yang sedang login ---- */
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', user.id)
        .single()

      if (cancelled) return
      if (error || !data) {
        setLoadError(error?.message ?? 'Profil tidak ditemukan')
      } else {
        const row = data as ProfileRow
        setProfile(row)
        setFullName(row.full_name ?? '')
        setUnitKerja(row.unit_kerja ?? '')
        setSatuanKerja(row.satuan_kerja ?? '')
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [user.id])

  /* ---- 2. Muat foto dari Drive bila user punya foto sendiri ---- */
  const avatarFileId = profile?.avatar_file_id ?? null
  useEffect(() => {
    if (!avatarFileId) {
      setAvatarUrl(null)
      return
    }
    let cancelled = false
    let objectUrl: string | null = null
    setAvatarLoading(true)
    ;(async () => {
      try {
        const res = await callScript<{ mimeType: string; dataBase64: string }>({
          action: 'get',
          fileId: avatarFileId,
        })
        if (cancelled) return
        objectUrl = URL.createObjectURL(base64ToBlob(res.dataBase64, res.mimeType))
        setAvatarUrl(objectUrl)
      } catch {
        if (!cancelled) setAvatarUrl(null) // gagal -> jatuh ke foto bawaan
      } finally {
        if (!cancelled) setAvatarLoading(false)
      }
    })()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [avatarFileId])

  /* ---- 3. Simpan data diri ---- */
  async function onSave(e: FormEvent) {
    e.preventDefault()
    setNotice(null)

    if (!fullName.trim()) {
      setNotice({ type: 'err', text: 'Isi nama lengkap dulu.' })
      return
    }

    setSaving(true)
    // "role" sengaja tidak dikirim: tidak boleh diubah dari halaman ini
    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        unit_kerja: unitKerja.trim() || null,
        satuan_kerja: satuanKerja.trim() || null,
      })
      .eq('id', user.id)
      .select(PROFILE_COLUMNS)
      .single()
    setSaving(false)

    if (error || !data) {
      setNotice({
        type: 'err',
        text: 'Perubahan belum tersimpan: ' + (error?.message ?? 'tidak ada baris yang berubah'),
      })
      return
    }
    setProfile(data as ProfileRow)
    window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT))
    setNotice({ type: 'ok', text: 'Perubahan tersimpan.' })
  }

  async function onRequestEmailChange(e: FormEvent) {
    e.preventDefault()
    setEmailNotice(null)

    const email = newEmail.trim().toLowerCase()
    if (!user.email) {
      setEmailNotice({ type: 'err', text: 'Akun ini tidak memiliki email untuk diverifikasi.' })
      return
    }
    if (email === user.email.toLowerCase()) {
      setEmailNotice({ type: 'err', text: 'Email baru harus berbeda dari email saat ini.' })
      return
    }

    setEmailSaving(true)
    try {
      const { data, error } = await supabase.functions.invoke('email-change', {
        body: {
          action: 'request',
          newEmail: email,
          redirectTo: `${window.location.origin}/profile?email_change_confirmation=1`,
        },
      })
      if (error || data?.ok !== true) {
        setEmailNotice({
          type: 'err',
          text: 'Permintaan perubahan email gagal: ' + (data?.error ?? error?.message ?? 'respons server tidak valid'),
        })
        return
      }

      setNewEmail('')
      setEmailNotice({
        type: 'ok',
        text: `Link konfirmasi dikirim ke email lama (${user.email}). Buka link tersebut untuk mengganti email menjadi ${email}.`,
      })
    } catch (err) {
      setEmailNotice({ type: 'err', text: 'Permintaan perubahan email gagal: ' + errorMessage(err) })
    } finally {
      setEmailSaving(false)
    }
  }

  async function onUpdatePassword(e: FormEvent) {
    e.preventDefault()
    setPasswordNotice(null)

    if (!user.id) {
      setPasswordNotice({ type: 'err', text: 'Sesi login tidak tersedia. Silakan masuk kembali.' })
      return
    }
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setPasswordNotice({ type: 'err', text: `Password baru minimal ${PASSWORD_MIN_LENGTH} karakter.` })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordNotice({ type: 'err', text: 'Konfirmasi password baru tidak cocok.' })
      return
    }

    setPasswordSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) {
        setPasswordNotice({ type: 'err', text: 'Permintaan perubahan password gagal: ' + error.message })
        return
      }

      setNewPassword('')
      setConfirmPassword('')
      setPasswordNotice({
        type: 'ok',
        text: 'Password berhasil diperbarui.',
      })
    } catch (err) {
      setPasswordNotice({ type: 'err', text: 'Permintaan perubahan password gagal: ' + errorMessage(err) })
    } finally {
      setPasswordSaving(false)
    }
  }

  /* ---- 4. Ganti foto ---- */
  async function onPickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // supaya file yang sama bisa dipilih lagi
    if (!file || !profile) return

    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setPhotoNotice({ type: 'err', text: 'Pilih foto berformat JPG, PNG, atau WebP.' })
      return
    }
    if (file.size > MAX_ORIGINAL_BYTES) {
      setPhotoNotice({ type: 'err', text: 'Ukuran foto maksimal 8 MB.' })
      return
    }

    setPhotoBusy(true)
    setPhotoNotice(null)
    let newFileId: string | null = null
    try {
      const resized = await resizeToSquareJpeg(file)
      const up = await callScript<{ fileId: string }>({
        action: 'upload_avatar',
        mimeType: 'image/jpeg',
        dataBase64: await blobToBase64(resized),
      })
      newFileId = up.fileId

      const { data, error } = await supabase
        .from('profiles')
        .update({ avatar_file_id: newFileId })
        .eq('id', user.id)
        .select(PROFILE_COLUMNS)
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Foto belum tersimpan di profil')

      const oldFileId = profile.avatar_file_id
      newFileId = null // sudah terpakai, jangan dibersihkan
      setProfile(data as ProfileRow)
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT))
      if (oldFileId) callScript({ action: 'delete', fileId: oldFileId }).catch(() => {})
      setPhotoNotice({ type: 'ok', text: 'Foto diperbarui.' })
    } catch (err) {
      // jangan tinggalkan file yatim di Drive
      if (newFileId) callScript({ action: 'delete', fileId: newFileId }).catch(() => {})
      setPhotoNotice({ type: 'err', text: 'Foto gagal diunggah: ' + errorMessage(err) })
    } finally {
      setPhotoBusy(false)
    }
  }

  /* ---- 5. Hapus foto sendiri (kembali ke foto bawaan) ---- */
  async function onRemovePhoto() {
    if (!profile?.avatar_file_id) return
    setPhotoBusy(true)
    setPhotoNotice(null)
    try {
      const oldFileId = profile.avatar_file_id
      const { data, error } = await supabase
        .from('profiles')
        .update({ avatar_file_id: null })
        .eq('id', user.id)
        .select(PROFILE_COLUMNS)
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Foto belum terhapus dari profil')

      setProfile(data as ProfileRow)
      window.dispatchEvent(new Event(PROFILE_UPDATED_EVENT))
      callScript({ action: 'delete', fileId: oldFileId }).catch(() => {})
      setPhotoNotice({ type: 'ok', text: 'Foto dihapus. Menampilkan foto bawaan.' })
    } catch (err) {
      setPhotoNotice({ type: 'err', text: 'Foto gagal dihapus: ' + errorMessage(err) })
    } finally {
      setPhotoBusy(false)
    }
  }

  /* ---- Tampilan ---- */
  if (loading) {
    return <DataLoading label="Memuat data profil..." />
  }
  if (!profile) {
    return (
      <p className="mx-auto max-w-3xl px-4 py-8 text-sm text-red-700 sm:px-6 dark:text-red-400">
        Profil belum bisa dimuat: {loadError}
      </p>
    )
  }

  const hasOwnPhoto = Boolean(profile.avatar_file_id)
  const shownPhoto = avatarUrl ?? stockUrl
  const photoLabel = `Foto profil ${profile.full_name || user.email || ''}`.trim()

  let photoCaption: string
  if (hasOwnPhoto && avatarUrl) {
    photoCaption = 'Foto kamu sendiri.'
  } else if (hasOwnPhoto && !avatarLoading) {
    photoCaption = 'Foto tersimpan belum bisa dimuat. Sementara memakai foto bawaan.'
  } else if (!hasOwnPhoto && stockUrl) {
    photoCaption = 'Foto bawaan. Unggah fotomu sendiri untuk menggantinya.'
  } else {
    photoCaption = 'Belum ada foto.'
  }

  return (
    <main className="mx-auto mt-23 min-h-[calc(100vh-4rem)] max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-red">
          Pengaturan akun
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#8b0000] sm:text-4xl">
          Profil saya
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">
          Kelola informasi profil dan keamanan akun Anda.
        </p>
      </header>

      <section
        id="foto-profil"
        aria-label="Ringkasan akun"
        className="scroll-mt-24 rounded-2xl border border-red-100 bg-white p-5 shadow-md shadow-red-950/[0.03] sm:p-7"
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <Photo
            src={shownPhoto}
            loading={avatarLoading}
            initials={getInitials(profile.full_name, user.email)}
            label={photoLabel}
          />

          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
              Akun aktif
            </p>
            <h2 className="mt-1 truncate text-xl font-semibold text-[#8b0000]">
              {profile.full_name || 'Nama belum diatur'}
            </h2>
            <p className="mt-1 break-all text-sm text-stone-600">{user.email}</p>
            <span className="mt-3 inline-flex rounded-full bg-brand-red-soft px-3 py-1 text-xs font-semibold text-brand-red-dark">
              {ROLE_LABEL[profile.role]}
            </span>
          </div>

          <div className="sm:max-w-xs sm:text-right">
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={onPickPhoto}
            />
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <button
                type="button"
                className={buttonPrimary}
                disabled={photoBusy}
                onClick={() => fileInput.current?.click()}
              >
                {photoBusy ? 'Memproses...' : hasOwnPhoto ? 'Ganti foto' : 'Unggah foto'}
              </button>
              {hasOwnPhoto && (
                <button
                  type="button"
                  className={buttonQuiet}
                  disabled={photoBusy}
                  onClick={onRemovePhoto}
                >
                  Hapus
                </button>
              )}
            </div>
            <p className="mt-2 text-xs leading-5 text-stone-500">{photoCaption}</p>
            <div className="mt-1">
              <Notice notice={photoNotice} />
            </div>
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start">
        <nav
          aria-label="Menu profil"
          className="sticky top-20 z-10 -mx-4 overflow-x-auto border-y border-red-100 bg-white/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-24 lg:mx-0 lg:rounded-xl lg:border lg:bg-white lg:p-3"
        >
          <p className="hidden px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wider text-stone-400 lg:block">
            Menu profil
          </p>
          <div className="flex min-w-max gap-1 lg:min-w-0 lg:flex-col">
            {[
              { href: '#data-diri', label: 'Data diri' },
              { href: '#email-akun', label: 'Email akun' },
              { href: '#password-akun', label: 'Password' },
              { href: '#foto-profil', label: 'Foto profil' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(event) => {
                  event.preventDefault()
                  const target = document.getElementById(item.href.slice(1))
                  if (!target) return

                  window.history.replaceState(null, '', item.href)
                  target.scrollIntoView({
                    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                      ? 'auto'
                      : 'smooth',
                    block: 'start',
                  })
                }}
                className="rounded-lg px-3 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-brand-red-soft hover:text-brand-red-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red"
              >
                {item.label}
              </a>
            ))}
          </div>
        </nav>

        <div className="space-y-5">
          <section
            id="data-diri"
            aria-labelledby="personal-info-heading"
            className="scroll-mt-36 rounded-2xl border border-red-100 bg-white p-5 shadow-md shadow-red-950/[0.03] sm:p-7"
          >
            <div className="mb-6 border-b border-red-100 pb-5">
              <h2 id="personal-info-heading" className="text-lg font-semibold text-[#8b0000]">
                Data diri
              </h2>
              <p className="mt-1 text-sm text-stone-500">
                Pastikan informasi identitas dan unit kerja Anda selalu terbaru.
              </p>
            </div>
            <form onSubmit={onSave} className="space-y-5" aria-label="Data diri">
              <TextField
                id="full_name"
                label="Nama lengkap"
                value={fullName}
                onChange={setFullName}
                required
                placeholder="Contoh: Dr. Nama Ketua, M.Si."
              />
              <TextField
                id="unit_kerja"
                label="Unit kerja"
                value={unitKerja}
                onChange={setUnitKerja}
                placeholder="Contoh: Pusat Riset Teknologi"
              />
              <TextField
                id="satuan_kerja"
                label="Satuan kerja"
                value={satuanKerja}
                onChange={setSatuanKerja}
                placeholder="Contoh: Direktorat Penelitian"
              />

              <div className="flex flex-wrap items-center gap-4 border-t border-red-100 pt-5">
                <button type="submit" className={buttonPrimary} disabled={saving}>
                  {saving ? 'Menyimpan...' : 'Simpan perubahan'}
                </button>
                <Notice notice={notice} />
              </div>
            </form>
          </section>

          <section
            id="email-akun"
            aria-labelledby="change-email-heading"
            className="scroll-mt-36 rounded-2xl border border-red-100 bg-white p-5 shadow-md shadow-red-950/[0.03] sm:p-7"
          >
            <div className="mb-6 border-b border-red-100 pb-5">
              <h2 id="change-email-heading" className="text-lg font-semibold text-[#8b0000]">
                Email akun
              </h2>
              <p className="mt-1 text-sm leading-6 text-stone-500">
                Email saat ini: <span className="font-medium text-stone-700">{user.email}</span>.
                Link persetujuan akan dikirim ke email lama saja.
              </p>
            </div>
            <form onSubmit={onRequestEmailChange} className="space-y-4" aria-label="Ganti email">
              <div>
                <label htmlFor="new_email" className="mb-1.5 block text-sm font-medium text-stone-700">
                  Email baru
                </label>
                <input
                  id="new_email"
                  type="email"
                  autoComplete="email"
                  className={inputClass}
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                  maxLength={254}
                  placeholder="nama@contoh.id"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button type="submit" className={buttonPrimary} disabled={emailSaving}>
                  {emailSaving ? 'Mengirim...' : 'Kirim permintaan'}
                </button>
                <Notice notice={emailNotice} />
              </div>
            </form>
          </section>

          <section
            id="password-akun"
            aria-labelledby="change-password-heading"
            className="scroll-mt-36 rounded-2xl border border-red-100 bg-white p-5 shadow-md shadow-red-950/[0.03] sm:p-7"
          >
            <div className="mb-6 border-b border-red-100 pb-5">
              <h2 id="change-password-heading" className="text-lg font-semibold text-[#8b0000]">
                Password
              </h2>
              <p className="mt-1 text-sm leading-6 text-stone-500">
                Perubahan password langsung diproses oleh Supabase selama Anda masih masuk. Untuk lupa password, gunakan tautan “Lupa password?” pada halaman masuk.
              </p>
            </div>
            <form onSubmit={onUpdatePassword} className="space-y-4" aria-label="Ganti password">
              <div>
                <label htmlFor="new_password" className="mb-1.5 block text-sm font-medium text-stone-700">Password baru</label>
                <input id="new_password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required className={inputClass} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div>
                <label htmlFor="confirm_password" className="mb-1.5 block text-sm font-medium text-stone-700">Konfirmasi password baru</label>
                <input id="confirm_password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required className={inputClass} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button type="submit" className={buttonPrimary} disabled={passwordSaving}>
                  {passwordSaving ? 'Menyimpan...' : 'Perbarui password'}
                </button>
                <Notice notice={passwordNotice} />
              </div>
            </form>
          </section>
        </div>
      </div>
    </main>
  )
}



export default function Profile() {
  const { session } = useSession()
  if (!session) return null // sudah dijaga ProtectedRoute, ini hanya pengaman
  return <ProfileContent user={session.user} />
}
