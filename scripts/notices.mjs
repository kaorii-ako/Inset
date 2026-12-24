import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

process.chdir(join(import.meta.dirname, '..'))
const folders = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { encoding: 'utf8' }).trim().split('\n').slice(1)
const parts = [...new Set(folders)].map((folder) => {
  const { name, version, license, repository } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
  const source = (typeof repository === 'string' ? repository : repository?.url)?.replace(/^git\+/, '') ?? `https://www.npmjs.com/package/${name}`
  const file = readdirSync(folder).find((entry) => /^licen[cs]e/i.test(entry))
  if (!license) throw new Error(`${relative('.', folder)} names no license`)
  return `${name} ${version}\nLicense: ${license}\nSource: ${source}\n\n${file ? readFileSync(join(folder, file), 'utf8').trim() : `The package contains no license file. Its package.json names ${license}.`}`
})
const { source, files: pinned } = JSON.parse(readFileSync('scripts/lists.json', 'utf8'))
const lists = `Filter lists

EasyList and EasyPrivacy, by the EasyList authors, https://easylist.to
Used under the GNU General Public License, version 3. Source: https://github.com/easylist/easylist

uBlock filters, by Raymond Hill and contributors
GNU General Public License, version 3. Source: https://github.com/uBlockOrigin/uAssets

The exact versions are pinned in this list, with their checksums:
${source}
${Object.keys(pinned).map((name) => `  ${name}`).join('\n')}

Inset combines them, unchanged in meaning, into resources/app.asar/out/desktop/blocker.bin with @ghostery/adblocker, and leaves out rules that only hide parts of a page.`
const gpl = 'desktop/package/GPL-3.0.txt'
if (!existsSync(gpl)) throw new Error(`${gpl} is missing`)
const line = `\n\n${'='.repeat(80)}\n\n`
writeFileSync(
  'desktop/package/THIRD-PARTY.txt',
  [`Inset contains work by other people. Thank you.\n\nElectron and Chromium: see LICENSE.electron.txt and LICENSES.chromium.html beside the program.\nllama.cpp: see resources/llama/LICENSE.`, lists, ...parts, readFileSync(gpl, 'utf8').trim()].join(line) + '\n',
)
console.log(`${parts.length} packages`)
