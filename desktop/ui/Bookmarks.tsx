import { Folder, Pencil, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Button } from '../../src/components/Button.tsx'
import { IconButton } from '../../src/components/IconButton.tsx'
import settings from '../../src/screens/Settings.module.css'
import type { Bookmark } from '../shared.ts'
import styles from './App.module.css'
import { bookmarks, send } from './bridge.ts'

export function BookmarksPage({ count, folders }: { count: number; folders: string[] }) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<Bookmark[]>()
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<number | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editFolder, setEditFolder] = useState('')
  const listId = useId()

  useEffect(() => {
    let current = true
    void bookmarks(query).then((found) => current && setItems(found))
    return () => {
      current = false
    }
  }, [query, count, version])

  const startEdit = (bookmark: Bookmark) => {
    setEditing(bookmark.id)
    setEditTitle(bookmark.title)
    setEditFolder(bookmark.folder)
  }

  const saveEdit = (id: number) => {
    send({ type: 'editBookmark', id, title: editTitle, folder: editFolder })
    setEditing(null)
    setVersion(version + 1)
  }

  const grouped = new Map<string, Bookmark[]>()
  for (const item of items ?? []) {
    const key = item.folder
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(item)
  }

  return (
    <div className={settings.column}>
      <h1>Bookmarks</h1>
      <input
        type="search"
        className={styles.input}
        aria-label="Search bookmarks"
        placeholder="Search bookmarks"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {items?.length === 0 && <p className={styles.empty}>{query ? 'Nothing matches that.' : 'No bookmarks yet. Press Ctrl+D on a page to add one.'}</p>}
      {[...grouped.entries()].map(([folder, group]) => (
        <div key={folder}>
          {folder && <h2 className={styles.heading}>{folder}</h2>}
          <ul className={styles.list}>
            {group.map((bookmark) => (
              <li key={bookmark.id}>
                {editing === bookmark.id ? (
                  <form
                    className={styles.edit}
                    onSubmit={(event) => {
                      event.preventDefault()
                      saveEdit(bookmark.id)
                    }}
                  >
                    <label>
                      Name
                      <input
                        className={styles.input}
                        autoFocus
                        value={editTitle}
                        onChange={(event) => setEditTitle(event.target.value)}
                      />
                    </label>
                    <label>
                      Folder
                      <input
                        className={styles.input}
                        list={listId}
                        value={editFolder}
                        onChange={(event) => setEditFolder(event.target.value)}
                      />
                      <datalist id={listId}>
                        {folders.map((f) => (
                          <option key={f} value={f} />
                        ))}
                      </datalist>
                    </label>
                    <Button type="submit" variant="primary">
                      Save
                    </Button>
                    <Button onClick={() => setEditing(null)}>Cancel</Button>
                  </form>
                ) : (
                  <>
                    <button type="button" className={styles.entry} onClick={() => send({ type: 'go', url: bookmark.url })}>
                      <span>{bookmark.title}</span>
                      <span>{bookmark.url}</span>
                    </button>
                    <IconButton
                      icon={Pencil}
                      label={`Edit ${bookmark.title}`}
                      onClick={() => startEdit(bookmark)}
                    />
                    <IconButton
                      icon={X}
                      label={`Remove ${bookmark.title}`}
                      onClick={() => {
                        send({ type: 'removeBookmark', id: bookmark.id })
                        setVersion(version + 1)
                      }}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function BookmarkBar({ bar, folders }: { bar: Bookmark[]; folders: string[] }) {
  if (!bar.length && !folders.length) {
    return (
      <nav className={styles.bookmarks} aria-label="Bookmarks">
        <span className={styles.empty}>Bookmarks you add without a folder appear here.</span>
      </nav>
    )
  }

  return (
    <nav className={styles.bookmarks} aria-label="Bookmarks">
      {bar.map((bookmark) => (
        <button
          key={bookmark.id}
          type="button"
          className={styles.bookmark}
          title={bookmark.url}
          onClick={() => send({ type: 'go', url: bookmark.url })}
        >
          {bookmark.title}
        </button>
      ))}
      {folders.map((folder) => (
        <button
          key={folder}
          type="button"
          className={styles.bookmark}
          aria-haspopup="menu"
          onClick={() => send({ type: 'folderMenu', folder })}
        >
          <Folder />
          {folder}
        </button>
      ))}
    </nav>
  )
}
