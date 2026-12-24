import react from '@vitejs/plugin-react'
import { builtinModules } from 'node:module'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { agentRate } from './rate.ts'

const fromHere = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')
const local = process.env.INSET_UPDATE_URL
const [feed, files] = local ? [local, `${local}v{version}/`] : fromHere('./package/update-url.txt').trim().split('\n')
const updates = {
  __UPDATE_URL__: JSON.stringify(feed),
  __UPDATE_FILES__: JSON.stringify(files),
  __UPDATE_KEY__: JSON.stringify(process.env.INSET_UPDATE_KEY ?? fromHere('./package/update-key.pem')),
  __BUILT_AT__: process.env.INSET_BUILT_AT ?? String(Date.now()),
}
const external = ['electron', ...builtinModules, ...builtinModules.map((name) => `node:${name}`)]
const node = (entry: string, format: 'es' | 'cjs', file: string) =>
  defineConfig({
    publicDir: false,
    define: { __AGENT_RATE__: JSON.stringify(agentRate), ...updates },
    build: {
      target: 'esnext',
      outDir: 'out/desktop',
      emptyOutDir: false,
      minify: false,
      lib: { entry, formats: [format], fileName: () => file },
      rollupOptions: { external },
    },
  })

export default defineConfig(({ mode }) => {
  if (mode === 'main') return node('desktop/main.ts', 'es', 'main.js')
  if (mode === 'preload') return node('desktop/preload.ts', 'cjs', 'preload.cjs')
  return {
    root: 'desktop/ui',
    base: './',
    publicDir: false,
    plugins: [react()],
    build: { target: 'esnext', outDir: '../../out/desktop/ui', emptyOutDir: true, assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  }
})
