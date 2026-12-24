# Changelog

## 1.0.0-beta.2 (not released yet)

- The agent stops waiting after 30 seconds when a site does not answer. Before, it could wait until the task's 5 minute limit.

## 1.0.0-beta

- The first public beta, for 64-bit Linux. It brings together everything from 0.1.0 to 0.4.0.
- Beta versions can now find updates.
- Licence notices for the software and lists that Inset uses are in the package.
- "Make default" now works on GNOME, and the menu entry keeps its icon.
- The agent stays off until you turn it on. It finished 25 of 30 new tasks (83%), and our bar for turning it on by default is 85%.
- No outside expert has reviewed Inset. Do not use the agent for anything you cannot undo.

## 0.4.0

- Ask about this page: summarize, explain, translate between Thai and English, or ask a question. Each part links to the text it came from.
- Model setup: Inset checks your memory and graphics card, recommends one tested model and can download it.
- The agent asks before it opens links that look like they change something, in English and Thai.
- After you share details, a page cannot send them to another site, or contact a new site without asking.
- After you say no, the agent may try one other way. It never asks for the same thing again.
- Security fixes from a review: false addresses in popups, direct connections after a task, and approvals that covered more than you agreed to.
- Pages with thousands of images no longer freeze in the agent's tab.
- A new icon.

## 0.3.0

- Bookmarks with folders, search and a bar you can hide.
- Import bookmarks and history from Chrome, Chromium, Firefox and Zen. Passwords and cookies are never imported.
- Private windows that leave nothing on disk.
- Ad and tracker blocking, with a switch for each site.
- Saved passwords, off by default and encrypted with your system keyring.
- Sign-in prompts from sites, PDF viewing, "Make default" and your tabs back after a crash.

## 0.2.0

- Inset updates itself. It checks once a day, downloads new versions and installs them when you press "Restart to update". You can turn this off in Settings.
- Only files signed with the Inset key are installed. Altered, unsigned and older versions are refused.
- Inset warns you when it is more than 30 days old and probably missing security fixes.

## 0.1.0

- First version: tabs, groups, pinned sites, history, downloads, find in page and session restore, with an experimental local agent.
