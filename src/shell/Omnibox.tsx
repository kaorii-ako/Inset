import { Globe, MousePointerClick, Search, type LucideIcon } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { brand } from '../brand.ts'
import { dismissKey } from '../keymap.ts'
import styles from './Omnibox.module.css'
import { shortUrl, toUrl } from './url.ts'

export type Intent = { kind: 'go'; url: string } | { kind: 'search' | 'ask'; text: string }
export type KnownSite = { title: string; url: string }

type Option = { icon: LucideIcon; verb: string; text: string; intent?: Intent }

export function optionsFor(input: string, sites: KnownSite[], agentBusy: boolean, canAsk = true): Option[] {
  const text = input.trim()
  const typed = toUrl(text)
  const lower = text.toLowerCase()
  const match =
    lower.length > 1 &&
    sites.find(({ title, url }) => title.toLowerCase().includes(lower) || shortUrl(url).includes(lower))
  const url = typed ?? (match ? match.url : undefined)
  const options: Option[] = [
    {
      icon: Globe,
      verb: 'Go to',
      text: url ? shortUrl(url) : 'a site. Type its address',
      intent: url ? { kind: 'go', url } : undefined,
    },
    { icon: Search, verb: 'Search for', text, intent: { kind: 'search', text } },
    {
      icon: MousePointerClick,
      verb: `Ask ${brand.name} to`,
      text: agentBusy ? 'do this after the current task' : text,
      intent: agentBusy ? undefined : { kind: 'ask', text },
    },
  ]
  return canAsk ? options : options.slice(0, 2)
}

export function Suggestions({
  id,
  options,
  index,
  onRun,
}: {
  id: string
  options: Option[]
  index: number
  onRun: (option: Option) => void
}) {
  return (
    <ul id={id} role="listbox" aria-label="Suggestions" className={styles.list}>
      {options.map((option, i) => {
        const Icon = option.icon
        return (
          <li
            key={option.verb}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === index}
            aria-disabled={!option.intent}
            className={styles.option}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onRun(option)}
          >
            <Icon />
            <span className={styles.verb}>{option.verb}</span>
            <span className={styles.text}>{option.text}</span>
          </li>
        )
      })}
    </ul>
  )
}

type Props = {
  variant: 'address' | 'page'
  label: string
  url: string
  rest: string
  sites: KnownSite[]
  agentBusy: boolean
  canAsk?: boolean
  onRun: (intent: Intent) => void
  autoFocus?: boolean
  inputRef?: RefObject<HTMLInputElement | null>
}

export function Omnibox({ variant, label, url, rest, sites, agentBusy, canAsk, onRun, autoFocus, inputRef }: Props) {
  const id = useId()
  const own = useRef<HTMLInputElement>(null)
  const input = inputRef ?? own
  const [draft, setDraft] = useState<string>()
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(1)
  const focused = draft !== undefined

  useLayoutEffect(() => {
    if (focused) input.current?.select()
  }, [focused, input])

  const options = open && draft?.trim() ? optionsFor(draft, sites, agentBusy, canAsk) : []
  const shown = options.length > 0

  const run = (option: Option | undefined) => {
    if (!option?.intent) return
    setOpen(false)
    input.current?.blur()
    onRun(option.intent)
  }

  const move = (by: number) => {
    let next = index
    do next = (next + by + options.length) % options.length
    while (!options[next]?.intent)
    setIndex(next)
  }

  return (
    <div className={styles.box} data-variant={variant}>
      <input
        ref={input}
        className={styles.input}
        role="combobox"
        aria-label={label}
        aria-expanded={shown}
        aria-controls={id}
        aria-autocomplete="list"
        aria-activedescendant={shown ? `${id}-${index}` : undefined}
        placeholder="Search, or type a URL"
        spellCheck={false}
        autoComplete="off"
        autoFocus={autoFocus}
        value={draft ?? rest}
        onMouseDown={(event) => {
          if (document.activeElement === event.currentTarget) return
          event.preventDefault()
          event.currentTarget.focus()
        }}
        onFocus={() => setDraft(url)}
        onBlur={() => {
          setDraft(undefined)
          setOpen(false)
        }}
        onChange={(event) => {
          setDraft(event.target.value)
          setOpen(true)
          setIndex(toUrl(event.target.value) ? 0 : 1)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.altKey) return
          if (event.key === dismissKey) {
            event.preventDefault()
            if (shown) setOpen(false)
            else input.current?.blur()
          }
          if (event.key === 'Enter') {
            event.preventDefault()
            const text = draft?.trim() ?? ''
            run(shown ? options[index] : optionsFor(text, sites, agentBusy)[toUrl(text) ? 0 : 1])
          }
          if (shown && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            move(event.key === 'ArrowDown' ? 1 : -1)
          }
        }}
      />
      {shown && <Suggestions id={id} options={options} index={index} onRun={run} />}
    </div>
  )
}
