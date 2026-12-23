import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { History } from './history.ts'
import { keyCommand } from './keys.ts'
import { parseCommand, type Visit } from './shared.ts'
import { sitesIn } from './sites.ts'
import { isObject, Store } from './store.ts'

assert.deepEqual(parseCommand({ type: 'activate', id: 'tab-1' }), { type: 'activate', id: 'tab-1' })
for (const bad of [
  null,
  'newTab',
  { type: 'nope' },
  { type: 'constructor' },
  { type: 'activate' },
  { type: 'activate', id: 1 },
  { type: 'activate', id: 'tab-1', extra: true },
  { type: 'hole', x: 0, y: 0, width: Infinity, height: 1 },
  { type: 'zoom', by: NaN },
  { type: 'startTask', task: 'x'.repeat(20_001) },
  { type: 'decide', id: 1, yes: 'true' },
]) {
  assert.equal(parseCommand(bad), undefined, JSON.stringify(bad))
}

const press = (code: string, held: Partial<Record<'control' | 'meta' | 'alt' | 'shift', true>>, mac = false) =>
  keyCommand({ key: '', code, control: false, meta: false, alt: false, shift: false, ...held }, mac)
assert.equal(press('KeyT', { control: true }), 'newTab')
assert.equal(press('KeyT', { control: true, shift: true }), 'reopenTab')
assert.equal(press('KeyT', { meta: true }, true), 'newTab')
assert.equal(press('KeyT', { control: true }, true), undefined)
assert.equal(press('Digit3', { control: true }), 'tab3')
assert.equal(press('Tab', { control: true, shift: true }), 'previousTab')
assert.equal(press('KeyC', { control: true }), undefined)
assert.equal(press('KeyT', { control: true, alt: true }), undefined)

assert.deepEqual(sitesIn('Book a table at rail.example, then delete old-report.pdf from files.localhost:4000.'), ['rail.example', 'files.localhost:4000'])
assert.deepEqual(sitesIn('จองโต๊ะที่ thai.localhost:4000 สำหรับ 4 คน เวลา 18:00'), ['thai.localhost:4000'])
assert.deepEqual(sitesIn('Find me a kettle for 1,250.50 baht'), [])

const folder = mkdtempSync(join(tmpdir(), 'inset-check-'))
const store = new Store(folder, 'settings', { theme: 'system', keep: true }, isObject)
store.set({ theme: 'dark', keep: true })
store.flush()
assert.equal(statSync(join(folder, 'settings.json')).mode & 0o777, 0o600)
assert.equal(new Store(folder, 'settings', { theme: 'system', keep: true }, isObject).value.theme, 'dark')
writeFileSync(join(folder, 'settings.json'), '{"theme":')
assert.equal(new Store(folder, 'settings', { theme: 'system', keep: true }, isObject).value.theme, 'system')

const history = new History(new Store<Visit[]>(folder, 'history', [], Array.isArray), true)
history.visit('https://a.example/', 'A')
history.visit('https://b.example/', 'B')
history.visit('https://a.example/', 'A again')
history.visit('inset:settings', 'Settings')
assert.deepEqual(history.recent().map((visit) => visit.title), ['A again', 'B'])
assert.equal(history.search('b.ex').length, 1)
history.keep = false
history.visit('https://c.example/', 'C')
assert.equal(history.search('c.ex').length, 0)
history.clear()
assert.equal(readFileSync(join(folder, 'history.json'), 'utf8'), '[]')
rmSync(folder, { recursive: true })
console.log('desktop ok')
