import type { RefObject } from 'react'
import { Omnibox, type Intent, type KnownSite } from './Omnibox.tsx'
import { hostOf, isInternal } from './url.ts'

type Props = {
  url: string
  sites: KnownSite[]
  agentBusy: boolean
  canAsk?: boolean
  insecure?: boolean
  onRun: (intent: Intent) => void
  inputRef: RefObject<HTMLInputElement | null>
}

export function AddressField({ url, insecure, ...rest }: Props) {
  return (
    <Omnibox
      variant="address"
      label="Address"
      url={isInternal(url) ? '' : url}
      rest={insecure ? `${hostOf(url)} · Not secure` : hostOf(url)}
      {...rest}
    />
  )
}
