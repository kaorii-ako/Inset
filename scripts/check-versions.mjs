import { readFileSync } from 'node:fs'

const allowed = 30
const day = 86_400_000
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const order = (a, b) => a.localeCompare(b, 'en', { numeric: true })

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response.json()
}

const electron = JSON.parse(read('package-lock.json')).packages['node_modules/electron'].version
const { versions, time, 'dist-tags': tags } = await get('https://registry.npmjs.org/electron')
const line = Object.keys(versions).filter((version) => !version.includes('-') && version.split('.')[0] === electron.split('.')[0]).sort(order)
const missed = line.slice(line.indexOf(electron) + 1)
const waited = missed.length ? Math.floor((Date.now() - Date.parse(time[missed[0]])) / day) : 0
console.log(`Electron ${electron}: ${missed.length ? `${missed.at(-1)} is out, first missed release was ${waited} days ago` : 'newest in its line'}. Newest of all is ${tags.latest}.`)

const llama = /^tag=(\S+)$/m.exec(read('scripts/fetch-llama.sh'))[1]
const releases = 'https://api.github.com/repos/ggml-org/llama.cpp/releases'
const [pinned, latest] = await Promise.all([get(`${releases}/tags/${llama}`), get(`${releases}/latest`)])
const behind = Math.floor((Date.parse(latest.published_at) - Date.parse(pinned.published_at)) / day)
console.log(`llama.cpp ${llama}: ${latest.tag_name} is the newest, published ${Math.max(0, behind)} days later.`)

if (missed.length || behind > allowed) process.exitCode = 1
