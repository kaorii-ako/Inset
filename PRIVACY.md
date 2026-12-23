# Privacy

Inset has no telemetry, no accounts, no crash reports and no update checks. Your browsing, tasks, details and model stay on your computer.

## Requests Inset makes by itself

| Request | When | Where it goes |
|---|---|---|
| Site icon | When you open a page that names an icon | The address the page gives, without cookies |
| Local model | Only while a model is running | A server on this computer (`127.0.0.1`), with a random port and key |

That is the whole list. A clean copy left open for 40 seconds on 23 December 2026 made no network requests. The spelling dictionary that Chromium normally downloads from Google is turned off.

## Requests you cause

- Opening a page contacts that site and whatever the page itself loads.
- Text in the address bar that is not an address goes to your search engine when you press Enter. DuckDuckGo is the default. Suggestions while you type come only from your own history and tabs.
- Site names are looked up through your computer's normal name service.
- During a task, the agent opens pages in its own tab. Requests other than reading are held until an approval covers them.

## What is kept on this computer

- History, open tabs, settings and saved site permissions are plain files in Inset's own folder, readable only by your user account. You can turn off history and reopening tabs in Settings, and clear data there.
- The details you give the agent are encrypted with your system keyring when there is one. Without a keyring they are stored as plain text in the same folder.
- Inset does not save passwords.
