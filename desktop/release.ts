import { createHash, verify } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'

export type Release = { version: string; file: string; size: number; sha512: string; date: string; notes: string }

const largest = 1_000_000_000

export function newer(a: string, b: string): boolean {
  const [x, y] = [a, b].map((version) => version.split('-')[0]!.split('.').map(Number))
  for (let i = 0; i < 3; i++) if (x![i] !== y![i]) return x![i]! > y![i]!
  const [early, late] = [a, b].map((version) => version.split('-').slice(1).join('-'))
  if (!early || !late) return !early && !!late
  return early.localeCompare(late, 'en', { numeric: true }) > 0
}

export function readRelease(text: string, signature: string, publicKey: string, current: string): Release | undefined {
  const signed = verify(null, Buffer.from(text), publicKey, Buffer.from(signature.trim(), 'base64'))
  if (!signed) throw new Error('The update file is not signed by Inset.')
  const { version, file, size, sha512, date, notes } = JSON.parse(text) as Release
  const valid =
    /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version) &&
    /^Inset-[\w.-]+\.AppImage$/.test(file) &&
    Number.isSafeInteger(size) && size > 0 && size < largest &&
    /^[0-9a-f]{128}$/.test(sha512) &&
    !Number.isNaN(Date.parse(date)) &&
    typeof notes === 'string'
  if (!valid) throw new Error('The update file is not complete.')
  return newer(version, current) ? { version, file, size, sha512, date, notes: notes.slice(0, 4000) } : undefined
}

export async function matches(path: string, { size, sha512 }: Pick<Release, 'size' | 'sha512'>): Promise<boolean> {
  if ((await stat(path)).size !== size) return false
  const hash = createHash('sha512')
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest('hex') === sha512
}
