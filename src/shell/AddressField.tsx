import type { RefObject } from 'react'
import { Omnibox, type Intent, type KnownSite } from './Omnibox.tsx'
import { hostOf, newTabUrl } from './url.ts'

type Props = {
  url: string
  sites: KnownSite[]
  agentBusy: boolean
  onRun: (intent: Intent) => void
  inputRef: RefObject<HTMLInputElement | null>
}

export function AddressField({ url, ...rest }: Props) {
  return (
    <Omnibox
      variant="address"
      label="Address"
      url={url === newTabUrl ? '' : url}
      rest={hostOf(url)}
      {...rest}
    />
  )
}
