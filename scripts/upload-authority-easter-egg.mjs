import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  throw new Error('Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before uploading.');
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
const file = await readFile(new URL('../supabase/storage/authority-page.txt', import.meta.url));
const { error } = await supabase.storage.from('easter-eggs').upload('authority-page.txt', file, {
  contentType: 'text/plain',
  upsert: true,
});
if (error) throw error;
console.log(`Uploaded authority-page.txt (${file.byteLength} bytes) to Supabase Storage.`);
