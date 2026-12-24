import { generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const path = process.env.INSET_SIGNING_KEY ?? join(homedir(), '.config/inset-release/signing-key.pem')
if (existsSync(path)) throw new Error(`${path} already exists. Replacing it would lock every installed copy out of updates.`)
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
writeFileSync(path, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' })
writeFileSync(new URL('../desktop/package/update-key.pem', import.meta.url), publicKey.export({ type: 'spki', format: 'pem' }))
console.log(`Private key saved in ${path}. Public key saved in desktop/package/update-key.pem.`)
