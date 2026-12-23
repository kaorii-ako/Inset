import react from '@vitejs/plugin-react'
import { builtinModules } from 'node:module'
import { defineConfig } from 'vite'
import { agentRate } from './rate.ts'

const external = ['electron', ...builtinModules, ...builtinModules.map((name) => `node:${name}`)]
const node = (entry: string, format: 'es' | 'cjs', file: string) =>
  defineConfig({
    publicDir: false,
    define: { __AGENT_RATE__: JSON.stringify(agentRate) },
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
