import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Bridge } from '../../desktop/shared.ts'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'

declare global {
  interface Window {
    inset: Bridge
  }
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
export const until = async <Value>(what: string, test: () => Promise<Value> | Value, ms = 15_000): Promise<NonNullable<Value>> => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(80)) {
    const value = await (async () => test())().catch(() => undefined)
    if (value) return value as NonNullable<Value>
  }
  throw new Error(`Timed out waiting for ${what}`)
}

export async function display(): Promise<number> {
  const number = 100 + (process.pid % 800)
  const child = spawn('tests/desktop/display.sh', [String(number)], { stdio: 'ignore', detached: true })
  const stop = () => {
    try {
      process.kill(-child.pid!, 'SIGTERM')
    } catch {
      return
    }
  }
  process.on('exit', stop)
  for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => process.exit(1))
  await until('the test display', () => {
    execFileSync('xwininfo', ['-root'], { env: { ...process.env, DISPLAY: `:${number}` }, stdio: 'ignore' })
    return true
  })
  return number
}

export type App = {
  app: ElectronApplication
  ui: Page
  data: string
  number: number
  tool: (...args: (string | number)[]) => string
  shot: (name: string) => void
  close: () => Promise<void>
}

export const freshData = () => mkdtempSync(join(tmpdir(), 'inset-test-'))
const electron = process.env.ELECTRON ?? 'node_modules/electron/dist/electron'

export async function launch(number: number, { data = freshData(), args = [], env = {}, focus = true }: { data?: string; args?: string[]; env?: Record<string, string>; focus?: boolean } = {}): Promise<App> {
  const inherited = { ...process.env } as Record<string, string>
  delete inherited.WAYLAND_DISPLAY
  const app = await _electron.launch({
    executablePath: electron,
    args: ['out/desktop/main.js', '--ozone-platform=x11', ...args],
    env: { ...inherited, DISPLAY: `:${number}`, XDG_SESSION_TYPE: 'x11', INSET_TEST: data, XDG_CACHE_HOME: join(tmpdir(), 'inset-test-fonts'), ...env },
    chromiumSandbox: true,
    colorScheme: null,
  })
  const root = app.process()
  process.on('exit', () => root.exitCode === null && root.kill('SIGKILL'))
  const ui = await until('the interface', () => app.windows().find((page) => page.url().startsWith('inset-ui://')))
  await ui.waitForSelector('nav')
  if (focus) await until('window focus', () => app.evaluate(({ BaseWindow }) => !!BaseWindow.getFocusedWindow()))
  const tool = (...parts: (string | number)[]) =>
    execFileSync('xdotool', parts.map(String), { env: { ...process.env, DISPLAY: `:${number}` }, encoding: 'utf8' })
  return {
    app,
    ui,
    data,
    number,
    tool,
    shot: (name) => {
      mkdirSync('out/shots', { recursive: true })
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'x11grab', '-video_size', process.env.SCREEN ?? '1440x900', '-i', `:${number}`, '-frames:v', '1', `out/shots/${name}.png`])
    },
    close: async () => {
      const { pid } = app.process()
      const gone = until('the app to quit', () => !existsSync(`/proc/${pid}`), 8000)
      ui.evaluate(() => window.inset.send({ type: 'quit' })).catch(() => {})
      await gone
    },
  }
}
export const forget = (data: string) => data.startsWith(join(tmpdir(), 'inset-test-')) && rmSync(data, { recursive: true, force: true })
