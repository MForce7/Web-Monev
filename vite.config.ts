import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const srcDir = fileURLToPath(new URL('./src', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: '@components', replacement: resolve(srcDir, 'components') },
      { find: '@lib', replacement: resolve(srcDir, 'lib') },
      { find: '@data', replacement: resolve(srcDir, 'data') },
      { find: '@config', replacement: resolve(srcDir, 'config') },
      { find: '@assets', replacement: resolve(srcDir, 'assets') },
      { find: '@hooks', replacement: resolve(srcDir, 'hooks') },
      { find: '@/', replacement: `${srcDir}/` },
    ],
  },
})
