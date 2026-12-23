import { chmod, copyFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { FuseV1Options, FuseVersion } from '@electron/fuses'

export default async function afterPack(context) {
  await context.packager.addElectronFuses(context, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: context.electronPlatformName === 'darwin',
  })
  if (context.electronPlatformName !== 'linux') return
  const program = join(context.appOutDir, 'inset-browser')
  await rename(program, `${program}.bin`)
  await copyFile(join(import.meta.dirname, 'launcher.sh'), program)
  await chmod(program, 0o755)
}
