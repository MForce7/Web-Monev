import { readFile } from 'node:fs/promises'

const apply = process.argv.includes('--apply')
let adminAccessToken = ''
let adminAccessExpiresAt = 0
let adminRefreshToken = cleanValue(process.env.MONEV_ADMIN_REFRESH_TOKEN)

function cleanValue(value) {
  return String(value ?? '').trim().replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted)
}

async function readLocalEnv(name) {
  try {
    const contents = await readFile(new URL('../.env.local', import.meta.url), 'utf8')
    const line = contents.split(/\r?\n/).find((item) => {
      const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(item)
      return match?.[1] === name
    })
    if (!line) return ''
    return cleanValue(line.slice(line.indexOf('=') + 1))
  } catch {
    return ''
  }
}

async function resolveUrl(name) {
  const candidates = [cleanValue(process.env[name]), await readLocalEnv(name)]
  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString().replace(/\/$/, '')
    } catch {
      // Try the value from .env.local before reporting a configuration error.
    }
  }
  throw new Error(`${name} harus berisi URL lengkap yang diawali https:// atau http://. Skrip sudah mencoba nilai dari .env.local juga.`)
}

const supabaseUrl = await resolveUrl('VITE_SUPABASE_URL')
const appsScriptUrl = await resolveUrl('VITE_APPS_SCRIPT_URL')
const anonKey = cleanValue(process.env.VITE_SUPABASE_ANON_KEY) || await readLocalEnv('VITE_SUPABASE_ANON_KEY')
if (!anonKey) {
  throw new Error('VITE_SUPABASE_ANON_KEY tidak ditemukan di .env.local; skrip memerlukannya bersama sesi admin untuk mengakses Supabase.')
}
if (!adminRefreshToken) {
  throw new Error('Login ke aplikasi sebagai admin lalu set MONEV_ADMIN_REFRESH_TOKEN dari sesi tersebut. Skrip ini menggunakan autentikasi admin dan RLS sementara.')
}
async function getCurrentAdminAccessToken() {
  if (adminAccessToken && adminAccessExpiresAt > Date.now() + 120_000) return adminAccessToken
  if (!adminRefreshToken) return adminAccessToken
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anonKey },
    body: JSON.stringify({ refresh_token: adminRefreshToken }),
  })
  const session = await response.json()
  if (!response.ok || !session.access_token || !session.refresh_token) {
    throw new Error('Sesi admin tidak bisa diperbarui. Login ulang ke aplikasi, lalu salin refresh_token yang baru.')
  }
  adminAccessToken = session.access_token
  adminRefreshToken = session.refresh_token
  adminAccessExpiresAt = Number(session.expires_at ?? 0) * 1000 || Date.now() + Number(session.expires_in ?? 3600) * 1000
  return adminAccessToken
}

async function supabaseRequest(path, init = {}) {
  const token = await getCurrentAdminAccessToken()
  const response = await fetch(`${supabaseUrl}${path}`, {
    ...init,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  })
  let result
  try { result = await response.json() } catch { result = null }
  if (!response.ok) {
    const message = result?.message || result?.error_description || result?.error || `HTTP ${response.status}`
    if (/count_inline_image_support_files|list_inline_image_support_files/i.test(String(message))) {
      throw new Error('Helper migrasi database belum ada. Jalankan SQL helper dan SQL RLS sementara yang disebut di README, lalu ulangi.')
    }
    throw new Error(String(message))
  }
  return result
}

const count = await supabaseRequest('/rest/v1/rpc/count_inline_image_support_files', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: '{}',
})
const total = Number(count ?? 0)
console.log(`Ditemukan ${total} gambar inline di support_files.`)
if (!apply) {
  console.log('Mode pemeriksaan saja. Tinjau hasil lalu jalankan ulang dengan --apply untuk memindahkan file.')
  process.exit(0)
}

let moved = 0
let failed = 0
let afterId = null
let processed = 0

while (processed < total) {
  const batch = await supabaseRequest('/rest/v1/rpc/list_inline_image_support_files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_after_id: afterId, p_limit: 10 }),
  })
  if (!batch?.length) break

  for (const row of batch) {
    afterId = row.id
    processed += 1
    try {
      const currentAdminAccessToken = await getCurrentAdminAccessToken()
      const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/]+=*)$/i.exec(row.url ?? '')
      if (!match) throw new Error('Format data URL tidak valid')
      const bytes = Buffer.from(match[2], 'base64')
      if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw new Error('Ukuran file kosong atau melebihi 10 MB')

      const response = await fetch(appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'upload',
          token: currentAdminAccessToken,
          reportId: row.monthly_report_id,
          fileName: row.label || `gambar-${row.id}`,
          mimeType: match[1].toLowerCase(),
          dataBase64: bytes.toString('base64'),
        }),
      })
      const uploaded = await response.json()
      if (!response.ok || uploaded.ok !== true || !uploaded.fileId) {
        throw new Error(uploaded.error || `Apps Script HTTP ${response.status}`)
      }

      const updated = await supabaseRequest(
        `/rest/v1/support_files?id=eq.${encodeURIComponent(row.id)}&storage_path=is.null`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({ storage_path: uploaded.fileId, url: null, mime_type: uploaded.mimeType }),
        },
      )
      if (!Array.isArray(updated) || updated.length === 0) {
        throw new Error('Baris tidak berubah; file Drive dibiarkan untuk pemeriksaan admin')
      }
      moved += 1
      console.log(`[${processed}/${total}] Dipindahkan: ${row.label || row.id}`)
    } catch (error) {
      failed += 1
      console.error(`[GAGAL ${processed}/${total}] ${row.label || row.id}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

console.log(`Selesai. Berhasil: ${moved}; gagal: ${failed}; belum terproses: ${Math.max(0, total - processed)}.`)
if (failed) process.exitCode = 1
