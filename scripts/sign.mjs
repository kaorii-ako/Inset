import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

export function signRelease({ file, version, notes, keyPath }) {
  const bytes = readFileSync(file)
  const text = JSON.stringify({
    version,
    file: basename(file),
    size: bytes.length,
    sha512: createHash('sha512').update(bytes).digest('hex'),
    date: new Date().toISOString(),
    notes,
  })
  const key = createPrivateKey(readFileSync(keyPath))
  const folder = dirname(file)
  writeFileSync(join(folder, 'latest.json'), text)
  writeFileSync(join(folder, 'latest.json.sig'), sign(null, Buffer.from(text), key).toString('base64'))
  return { publicKey: createPublicKey(key).export({ type: 'spki', format: 'pem' }), sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length }
}
