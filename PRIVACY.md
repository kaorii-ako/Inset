# Privacy

Inset has no telemetry, no accounts, and no crash reports. Your browsing, tasks, details and model stay on your computer.

## Requests Inset makes by itself

| Request | When | Where it goes |
|---|---|---|
| Site icon | When you open a page that names an icon | The address the page gives, without cookies |
| Local model | Only while a model is running | A server on this computer (`127.0.0.1`), with a random port and key |
| Model download | Only after you press Download | `huggingface.co` and the file servers it sends Inset to, without cookies. They see your IP address |
| Update check | 15 seconds after the AppImage starts, then once a day. Off in Settings, under Updates | The Inset releases repository, at `raw.githubusercontent.com`, for `latest.json` and `latest.json.sig`. Without cookies |
| Update download | When a check finds a newer signed version | That repository's release page at `github.com`, and the file servers it sends Inset to, for the new AppImage |

That is the whole list. GitHub sees your IP address and the browser name when Inset checks, as it would for any visit. Nothing about you or your browsing is added. A clean copy of 0.1.0 left open for 40 seconds on 23 December 2026 made no network requests; the update check was added after that. The spelling dictionary that Chromium normally downloads from Google is turned off.

## Requests you cause

- Opening a page contacts that site and whatever the page itself loads.
- Text in the address bar that is not an address goes to your search engine when you press Enter. DuckDuckGo is the default. Suggestions while you type come only from your own history and tabs.
- Site names are looked up through your computer's normal name service.
- During a task, the agent opens pages in its own tab. Requests other than reading are held until an approval covers them.

## What is kept on this computer

- History, open tabs, settings and saved site permissions are plain files in Inset's own folder, readable only by your user account. You can turn off history and reopening tabs in Settings, and clear data there.
- The details you give the agent are encrypted with your system keyring when there is one. Without a keyring they are stored as plain text in the same folder.
- Bookmarks are a plain file in the same folder.
- Saved passwords are off until you turn them on. They are encrypted with your system keyring, and Inset refuses to save them without one. A copied password is cleared from the clipboard after 30 seconds, or when Inset quits, if it is still there. The agent has no access to them.
- Importing reads temporary copies of another browser's bookmarks and history files and deletes the copies. It never opens password or cookie files.
- Private windows keep cookies, site data, cache and permissions in memory and add nothing to history. Files you download and bookmarks you add there stay on the computer. The list of downloads does not.
- "Ask about this page" gives the text of the current tab to the model on your computer when you ask. What you typed into forms, hidden text and card numbers are left out. The answer is kept in memory until you close the tab or Inset.
- Ad and tracker lists come with each version of Inset. Blocking makes no requests of its own.
