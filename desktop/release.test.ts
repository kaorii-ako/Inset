import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { matches, newer, readRelease } from './release.ts'

for (const [a, b] of [['0.2.0', '0.1.9'], ['0.10.0', '0.9.9'], ['1.0.0', '1.0.0-beta'], ['1.0.0-beta.10', '1.0.0-beta.2'], ['1.0.0-beta', '0.4.0']] as const) {
  assert.ok(newer(a, b), `${a} is newer than ${b}`)
  assert.ok(!newer(b, a), `${b} is not newer than ${a}`)
}
assert.ok(!newer('0.2.0', '0.2.0'))

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  return { privateKey, publicKey: publicKey.export({ type: 'spki', format: 'pem' }) as string }
}
const ours = pair()
const theirs = pair()
const release = { version: '0.2.0', file: 'Inset-0.2.0-x64.AppImage', size: 3, sha512: 'a'.repeat(128), date: '2026-12-24T00:00:00Z', notes: 'x' }
const signed = (value: unknown, { privateKey } = ours) => {
  const text = JSON.stringify(value)
  return [text, sign(null, Buffer.from(text), privateKey).toString('base64')] as const
}
const [text, signature] = signed(release)
assert.equal(readRelease(text, signature, ours.publicKey, '0.1.9')?.version, '0.2.0')
assert.equal(readRelease(text, signature, ours.publicKey, '0.2.0'), undefined)
assert.equal(readRelease(text, signature, ours.publicKey, '0.3.0'), undefined)
assert.throws(() => readRelease(text, '', ours.publicKey, '0.1.9'), /not signed/)
assert.throws(() => readRelease(text.replace('0.2.0', '0.9.0'), signature, ours.publicKey, '0.1.9'), /not signed/)
assert.throws(() => readRelease(...signed(release, theirs), ours.publicKey, '0.1.9'), /not signed/)
for (const bad of [{ file: '../../.bashrc' }, { file: 'Inset-/../x.AppImage' }, { size: 0 }, { size: 2e9 }, { sha512: 'abc' }, { version: '9' }, { date: 'soon' }, { notes: undefined }]) {
  assert.throws(() => readRelease(...signed({ ...release, ...bad }), ours.publicKey, '0.1.9'), /not complete/, JSON.stringify(bad))
}

const folder = mkdtempSync(join(tmpdir(), 'inset-release-'))
const path = join(folder, 'file')
writeFileSync(path, 'abc')
const sha512 = 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f'
assert.ok(await matches(path, { size: 3, sha512 }))
assert.ok(!(await matches(path, { size: 4, sha512 })))
writeFileSync(path, 'abd')
assert.ok(!(await matches(path, { size: 3, sha512 })))
rmSync(folder, { recursive: true })
console.log('release ok')
