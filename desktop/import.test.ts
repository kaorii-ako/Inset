import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Bookmarks } from './bookmarks.ts'
import { History } from './history.ts'
import { Importer } from './import.ts'
import type { Bookmark, Visit } from './shared.ts'
import { Store } from './store.ts'

const home = mkdtempSync(join(tmpdir(), 'inset-import-test-'))
const at = Date.UTC(2026, 0, 2, 3, 4, 5)
const chrome = join(home, '.config/google-chrome/Default')
const zen = join(home, '.zen/abc.Default (release)')
for (const folder of [chrome, zen, join(home, '.config/google-chrome/System Profile')]) mkdirSync(folder, { recursive: true })
const link = (name: string, url: string) => ({ type: 'url', name, url })
writeFileSync(
  join(chrome, 'Bookmarks'),
  JSON.stringify({
    roots: {
      bookmark_bar: { type: 'folder', children: [link('Top', 'https://top.example/'), link('Bad', 'javascript:alert(1)'), { type: 'folder', name: 'Work', children: [link('Deep', 'https://deep.example/'), { type: 'folder', name: 'Old', children: [link('Deeper', 'https://deeper.example/')] }] }] },
      other: { type: 'folder', children: [link('Else', 'https://else.example/')] },
    },
  }),
)
const history = new DatabaseSync(join(chrome, 'History'))
history.exec(`CREATE TABLE urls(id INTEGER, url TEXT, title TEXT); CREATE TABLE visits(url INTEGER, visit_time INTEGER);
  INSERT INTO urls VALUES (1, 'https://seen.example/', 'Seen'), (2, 'chrome://settings/', 'No');
  INSERT INTO visits VALUES (1, ${BigInt(at + 11_644_473_600_000) * 1000n}), (2, 5);`)
history.close()
writeFileSync(join(chrome, 'Login Data'), 'secret')
const places = new DatabaseSync(join(zen, 'places.sqlite'))
places.exec(`PRAGMA journal_mode=WAL; CREATE TABLE moz_places(id INTEGER, url TEXT, title TEXT); CREATE TABLE moz_historyvisits(place_id INTEGER, visit_date INTEGER);
  CREATE TABLE moz_bookmarks(id INTEGER, type INTEGER, parent INTEGER, position INTEGER, title TEXT, fk INTEGER, guid TEXT);
  INSERT INTO moz_places VALUES (1, 'https://ไทย.example/', 'ไทย'), (2, 'https://fox.example/', NULL);
  INSERT INTO moz_historyvisits VALUES (1, ${at * 1000}), (2, ${at * 1000 + 1000});
  INSERT INTO moz_bookmarks VALUES (1,2,0,0,'','','root________'), (2,2,1,0,'menu',NULL,'menu________'), (3,2,1,1,'toolbar',NULL,'toolbar_____'), (4,2,1,2,'tags',NULL,'tags________'),
    (5,2,3,0,'Recipes',NULL,'aaaaaaaaaaaa'), (6,1,5,0,'Soup',1,'bbbbbbbbbbbb'), (7,1,3,1,'Fox',2,'cccccccccccc'), (8,1,2,0,NULL,1,'dddddddddddd'), (9,2,4,0,'tag',NULL,'eeeeeeeeeeee'), (10,1,9,0,NULL,2,'ffffffffffff');`)

const data = join(home, 'data')
const bookmarks = new Bookmarks(new Store<Bookmark[]>(data, 'bookmarks', [], Array.isArray))
const visits = new History(new Store<Visit[]>(data, 'history', [], Array.isArray), true)
const importer = new Importer(bookmarks, visits, home)
assert.deepEqual(importer.sources().map(({ name }) => name), ['Chrome', 'Zen'])
const before = readFileSync(join(zen, 'places.sqlite'))
assert.equal(importer.run(chrome), 'Added 4 bookmarks and 1 visits from Chrome.')
assert.equal(importer.run(zen), 'Added 3 bookmarks and 2 visits from Zen.')
assert.equal(importer.run(zen), 'Added 0 bookmarks and 0 visits from Zen.')
assert.equal(importer.run('/etc'), 'That browser was not found.')
assert.ok(readFileSync(join(zen, 'places.sqlite')).equals(before))
const folderOf = (title: string) => bookmarks.search(title)[0]?.folder
assert.deepEqual(['Top', 'Deep.', 'Deeper', 'Else', 'Soup', 'Fox'].map((title) => folderOf(title.replace('.', ' work'))), ['', 'Work', 'Work / Old', 'Other bookmarks', 'Recipes', ''])
assert.equal(visits.search('seen')[0]?.at, at)
assert.ok(!JSON.stringify(bookmarks.all).includes('javascript:'))
bookmarks.edit(1, ' New  name ', ' Play ')
assert.deepEqual([bookmarks.all[0]!.title, bookmarks.all[0]!.folder], ['New name', 'Play'])
bookmarks.toggle('https://top.example/', 'x')
assert.ok(!bookmarks.has('https://top.example/'))
places.close()
bookmarks.flush()
visits.flush()
rmSync(home, { recursive: true })
console.log('import ok')
