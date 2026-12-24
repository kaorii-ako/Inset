import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { signRelease } from './sign.mjs'

process.chdir(join(import.meta.dirname, '..'))
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const keyPath = process.env.INSET_SIGNING_KEY ?? join(homedir(), '.config/inset-release/signing-key.pem')
const stop = (why) => {
  console.error(why)
  process.exit(1)
}
const run = (...command) => {
  console.log(`> ${command.join(' ')}`)
  if (spawnSync(command[0], command.slice(1), { stdio: 'inherit' }).status !== 0) stop(`${command.join(' ')} failed. Nothing was prepared.`)
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

if (git('status', '--porcelain')) stop('Commit your changes first.')
if (!existsSync(keyPath)) stop(`There is no signing key at ${keyPath}.`)
const changelog = readFileSync('CHANGELOG.md', 'utf8')
const notes = changelog.split(/^## /m).find((part) => part.split(/\s/)[0] === version)?.split('\n').slice(1).join('\n').trim()
if (!notes) {
  const last = spawnSync('git', ['describe', '--tags', '--abbrev=0'], { encoding: 'utf8' }).stdout.trim()
  const lines = git('log', '--no-merges', '--format=- %s', ...(last ? [`${last}..HEAD`] : []))
  writeFileSync('CHANGELOG.md', changelog.replace(/^# Changelog\n/, `# Changelog\n\n## ${version}\n\n${lines}\n`))
  stop(`Wrote a first draft for ${version} in CHANGELOG.md. Edit it, commit it and run this again.`)
}

for (const suite of ['check', 'test:safety', 'test:web', 'build:desktop', 'test:desktop', 'test:agent', 'package:linux']) run('npm', 'run', '-s', suite)

const name = `Inset-${version}-x64.AppImage`
const draft = `release/draft-${version}`
rmSync(draft, { recursive: true, force: true })
mkdirSync(draft, { recursive: true })
copyFileSync(`release/${name}`, join(draft, name))
const { publicKey, sha256, size } = signRelease({ file: join(draft, name), version, notes, keyPath })
if (publicKey !== readFileSync('desktop/package/update-key.pem', 'utf8')) {
  rmSync(draft, { recursive: true })
  stop('The signing key does not match the public key built into Inset.')
}
writeFileSync(join(draft, 'SHA256SUMS'), `${sha256}  ${name}\n`)
const source = readFileSync('desktop/package/update-url.txt', 'utf8').trim().replace('/latest/download/', '/download/')
writeFileSync('src/landing/release.json', `${JSON.stringify({ version, size, sha256, url: `${source}v${version}/${name}` }, null, 2)}\n`)
writeFileSync(join(draft, 'notes.md'), `${notes}\n`)
console.log(`\nThe draft is in ${draft} (${(size / 1e6).toFixed(0)} MB). Nothing was published.`)
console.log('src/landing/release.json now describes this file. Commit it, and deploy the website only after the release is public.')
console.log(`Upload it when you are ready. Do not mark it as a pre-release, because Inset would not find it:\n  cd ${draft} && gh release create v${version} ${name} latest.json latest.json.sig SHA256SUMS --repo OWNER/RELEASES --title "Inset ${version}" --notes-file notes.md --draft`)
