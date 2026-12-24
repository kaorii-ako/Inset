import { useEffect, useState } from 'react'
import { Button } from '../../src/components/Button.tsx'
import { Section } from '../../src/screens/Settings.tsx'
import settings from '../../src/screens/Settings.module.css'
import type { Source, State } from '../shared.ts'
import styles from './App.module.css'
import { send, sources } from './bridge.ts'

export function EverydaySettings({ state }: { state: State }) {
  const { settings: saved, passwords, passwordsSafe, canBeDefault, isDefault, imported } = state
  const [found, setFound] = useState<Source[]>()
  useEffect(() => void sources().then(setFound), [])
  return (
    <>
      <Section title="Import">
        <p className={settings.line}>Bring bookmarks and history from another browser. Inset reads a copy of its files. Passwords and cookies are never imported.</p>
        {found?.length === 0 && <p className={settings.hint}>No Chrome, Firefox or Zen profile was found on this computer.</p>}
        {found?.map(({ id, name }) => (
          <div key={id} className={settings.row}>
            {name}
            <Button aria-label={`Import from ${name}`} onClick={() => send({ type: 'importFrom', id })}>
              Import
            </Button>
          </div>
        ))}
        <p className={settings.hint} role="status">
          {imported}
        </p>
      </Section>

      <Section title="Ads and trackers">
        <label className={settings.row}>
          <span>
            Block ads and trackers
            <span className={settings.hint}>Uses EasyList, EasyPrivacy, uBlock Origin and Peter Lowe's lists, which come with Inset. Turn it off for one site with the shield next to the address.</span>
          </span>
          <input type="checkbox" checked={saved.blockAds} onChange={(event) => send({ type: 'blockAds', on: event.target.checked })} />
        </label>
        {saved.unblocked.length > 0 && <p className={settings.hint}>Not blocking on: {saved.unblocked.join(', ')}</p>}
      </Section>

      <Section title="Passwords">
        <label className={settings.row}>
          <span>
            Save passwords
            <span className={settings.hint}>
              {passwordsSafe
                ? 'Encrypted with your system keyring. Inset fills one in only on the exact site it was saved for, after you choose it. The agent cannot read or use them.'
                : 'This computer has no system keyring that Inset can use, so it will not save passwords.'}
            </span>
          </span>
          <input type="checkbox" disabled={!passwordsSafe} checked={saved.savePasswords && passwordsSafe} onChange={(event) => send({ type: 'savePasswords', on: event.target.checked })} />
        </label>
        {passwords.map(({ id, site, name }) => (
          <div key={id} className={settings.row}>
            <div>
              {site.replace('https://', '')}
              <p className={settings.hint}>{name || 'No name'}</p>
            </div>
            <span className={styles.buttons} data-inline>
              <Button aria-label={`Copy the password for ${site}`} onClick={() => send({ type: 'copyPassword', id })}>
                Copy
              </Button>
              <Button aria-label={`Remove the password for ${site}`} onClick={() => send({ type: 'removePassword', id })}>
                Remove
              </Button>
            </span>
          </div>
        ))}
      </Section>

      {canBeDefault && (
        <Section title="Default browser">
          <div className={settings.row}>
            <p className={settings.hint} role="status">
              {isDefault ? 'Links from other apps open in Inset.' : 'Links from other apps open in another browser.'}
            </p>
            <Button disabled={isDefault} onClick={() => send({ type: 'makeDefault' })}>
              Make default
            </Button>
          </div>
        </Section>
      )}
    </>
  )
}
