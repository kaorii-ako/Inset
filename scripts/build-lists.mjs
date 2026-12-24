import { FiltersEngine } from '@ghostery/adblocker'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const { source, files } = JSON.parse(readFileSync(new URL('./lists.json', import.meta.url), 'utf8'))
const entries = Object.entries(files)
const folder = new URL('../vendor/lists/', import.meta.url)
mkdirSync(folder, { recursive: true })
const texts = await Promise.all(
  entries.map(async ([name, sum]) => {
    const saved = new URL(name.replaceAll('/', '-'), folder)
    const right = (text) => createHash('sha256').update(text).digest('hex') === sum
    if (existsSync(saved)) {
      const text = readFileSync(saved, 'utf8')
      if (right(text)) return text
    }
    const response = await fetch(source + name, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`${name} answered ${response.status}`)
    const text = await response.text()
    if (!right(text)) throw new Error(`${name} does not match its checksum`)
    writeFileSync(saved, text)
    return text
  }),
)
mkdirSync(new URL('../out/desktop/', import.meta.url), { recursive: true })
const isResources = (index) => entries[index][0].endsWith('/resources.json')
const engine = FiltersEngine.parse(texts.filter((_, index) => !isResources(index)).join('\n'), { loadCosmeticFilters: false })
const resources = texts.find((_, index) => isResources(index))
engine.updateResources(resources, String(resources.length))
writeFileSync(new URL('../out/desktop/blocker.bin', import.meta.url), engine.serialize())
