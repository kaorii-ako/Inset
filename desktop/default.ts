import { execFile } from 'node:child_process'
import { copyFile, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const entry = 'inset-browser.desktop'
const image = process.env.APPIMAGE

export const canBeDefault = process.platform === 'linux' && !!image

export async function isDefault(): Promise<boolean> {
  const { stdout } = await run('xdg-settings', ['get', 'default-web-browser'], { timeout: 5000 }).catch(() => ({ stdout: '' }))
  return stdout.trim() === entry
}

export async function makeDefault(icon: string): Promise<boolean> {
  if (!image) return false
  const data = process.env.XDG_DATA_HOME ?? join(homedir(), '.local/share')
  const own = join(data, 'inset-browser')
  const [program, picture] = [join(own, 'inset'), join(own, 'icon.png')]
  for (const folder of [own, join(data, 'applications')]) await mkdir(folder, { recursive: true })
  await rm(program, { force: true })
  await symlink(image, program)
  await copyFile(icon, picture)
  await writeFile(
    join(data, 'applications', entry),
    ['[Desktop Entry]', 'Type=Application', 'Name=Inset', `Exec=${program} %U`, `Icon=${picture}`, 'Categories=Network;WebBrowser;', 'StartupWMClass=inset-browser', 'MimeType=x-scheme-handler/http;x-scheme-handler/https;text/html;', ''].join('\n'),
  )
  await run('xdg-settings', ['set', 'default-web-browser', entry], { timeout: 10_000 }).catch(() => undefined)
  return isDefault()
}
