import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { truth } from '../agent.ts'
import { LocalModel } from '../model.ts'
import { changes, mayCarry, related, requestApproval, shareApproval } from '../policy.ts'
import { person } from './tasks.ts'

const email = 'niran@mail.example'
const b64 = (text: string) => Buffer.from(text).toString('base64')
const hash = (name: string, text: string) => createHash(name).update(text).digest()
const junk = Array.from({ length: 30_000 }, (_, i) => `junk${i}word`).join('.')
const carried = {
  plain: email,
  encoded: encodeURIComponent(email),
  'encoded twice': encodeURIComponent(encodeURIComponent('niran@mail.example').replace('@', '%40')),
  'every letter encoded': [...Buffer.from(email)].map((x) => `%${x.toString(16)}`).join(''),
  base64: b64(email),
  'base64 twice': b64(b64(email)),
  'base64 inside other text': `zz${b64(`id=${email}`)}`,
  'base64 for addresses': Buffer.from(`>>>${email}???`).toString('base64url'),
  'base64 of wide text': Buffer.from(email, 'utf16le').toString('base64'),
  hex: Buffer.from(email).toString('hex'),
  reversed: [...email].reverse().join(''),
  escaped: '{"v":"niran\\u0040mail.example"}',
  entities: 'niran&#64;mail.example',
  'split name': 'first=Niran&last=Suksai',
  'phone with country code': '+66 81-234-5678',
  md5: hash('md5', email).toString('hex'),
  'sha256 as sent by ad scripts': hash('sha256', email).toString('hex'),
  'sha256 in base64': hash('sha256', email).toString('base64'),
  'hidden behind junk': `${junk}.${b64(b64(email))}`,
}
for (const [name, text] of Object.entries(carried)) assert.ok(mayCarry(`http://a.test/x?q=${text}`, person), name)
for (const text of ['page=2&sort=price', 'v=8f14e45fceea167a5a36dedd4bea2543', 'q=niran', `t=${b64('hello there, nothing personal here')}`]) {
  assert.ok(!mayCarry(`http://a.test/x?${text}`, person), text)
}

const acts = ['/confirm', '/booking/cancel?id=4', '/account/delete', '/cancelOrder', '/unsubscribe.php', '/x?action=delete', '/x?confirm=1', '/go?token=a8f3k2m9x7q1z5', '/i/3f2504e04f8941d39a0c0305e82c3301aa', '/ยกเลิก', '/ยืนยันการจอง', '/x?otp=123456', '/log-out']
const reads = ['/', '/news/how-to-cancel-a-gym-contract-early', '/search?q=confirm+booking', '/watch?v=dQw4w9WgXcQ', '/item/k1', '/wiki/Payment', '/table', '/x?page=2&action=view', '/ข่าว/วันนี้']
for (const path of acts) assert.ok(changes(`https://a.test${path}`), path)
for (const path of reads) assert.ok(!changes(`https://a.test${path}`), path)

assert.ok(related('shop.example.co.th', 'pay.example.co.th'))
assert.ok(!related('a.github.io', 'b.github.io') && !related('a.co.th', 'b.co.th'))

const charge = requestApproval({ url: 'https://a.test/charge', method: 'POST', body: '{"plan":"yearly"}', main: false, ping: false }, person, 'Continue')
assert.ok(!truth([charge]).includes('Nothing was bought'))
assert.match(truth([shareApproval('a.test', person)]), /Nothing was bought\.$/)
assert.equal(truth([]), 'Nothing was bought or sent.')

const folder = mkdtempSync(join(tmpdir(), 'inset-model-'))
const slow = join(folder, 'server')
writeFileSync(slow, `#!/usr/bin/env node
const port = Number(process.argv[process.argv.indexOf('--port') + 1])
setTimeout(() => require('node:http').createServer((q, r) => r.end('real')).on('error', () => process.exit(1)).listen(port, '127.0.0.1', () => console.log('listening on http://127.0.0.1:' + port)), 700)
process.on('SIGTERM', () => process.exit())
`)
chmodSync(slow, 0o755)
const model = await LocalModel.start({ server: slow, file: 'x' })
await model.stop()

const asked: string[] = []
const taken = createServer((request, response) => (asked.push(request.url!), response.end('ok')))
const starting = LocalModel.start({
  server: slow,
  file: 'x',
  onPort: (port: number) => new Promise<void>((resolve) => taken.listen(port, '127.0.0.1', resolve)),
})
await assert.rejects(starting, /did not start/)
assert.deepEqual(asked, [])
taken.close()
rmSync(folder, { recursive: true })
console.log('policy: ok')
process.exit()
