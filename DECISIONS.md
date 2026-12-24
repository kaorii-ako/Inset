# Decisions

## Stage 1

- The preview image and link tags use `https://inset-two.vercel.app`, because previews need a full address. Change them in `index.html` if the domain changes.
- `/states` is marked noindex by a response header and by a tag in the page.
- The web demo's Settings no longer shows "Running" or "Stopped", because no model runs there. Start and Stop remain, since they drive the demo's "model stopped" state.

## Model

- Qwen3.5-9B, Q4_K_M, 5.7 GB, Apache 2.0. The first computer already had it. On the second it was downloaded with permission from `unsloth/Qwen3.5-9B-GGUF`. Both match the published checksum. It fits in 8 GB of GPU memory with room for page text and runs on the standard llama.cpp Vulkan build.
- Stronger 27B models squeezed to about 6 GB were ruled out: they need patched llama.cpp builds without Vulkan support. MiniCPM5-15B was ruled out because it covers only English and Chinese.
- llama.cpp is pinned to build b13648 and its checksum is verified by `scripts/fetch-llama.sh`.

- Before that download, the real-app runs used Qwen3 4B Instruct 2507 (Q4_K_M, 2.5 GB) on the processor, because the graphics card was nearly full with another model server. That was too slow for the 5 minute limit. For the Qwen3.5 9B runs the other server was paused with permission and started again afterwards.

## Agent

- The network gate is the real guarantee. A button that sends by script can show two cards: one for the button, one for the request.
- After one "no" the agent may try one other way. A second "no", or trying the declined thing again, ends the task without another card. Saying no to a site does not count. A task can make one payment.
- Sites match by exact host, ignoring `www.`. Only sites named in the task are allowed at the start.
- Frames are not read. Any change to the page cancels an open approval.
- The Thai menu link still asks, because loosening that would weaken a safety rule. Its card now says that it opens a link, not that it sends something.
- Inset asks before a link or address that looks like it changes something: action words in English and Thai, confirm and cancel paths, and one-time tokens. This also covers addresses the model opens, scripts that move the page and redirects. Links that delete or pay keep those stronger cards.
- After you approve sharing details, the page may contact only its own site and the hosts it had already contacted. A new host gets a card. Outside a task step it is blocked. Any request to another site that contains the details is blocked: plain, percent-encoded, base64, hex, reversed, escaped, split into words, or hashed with MD5 or SHA. This stays on in the agent's tab after the task ends.
- Two sites count as the same only under the public suffix list, so `a.github.io` and `b.github.io` are different sites.
- The agent has its own session, so people sign in there separately. Each task starts on a blank page.
- An approved button covers one form post: the same address, method, field names and values. Anything else the page sends, including requests from its scripts, gets its own card.
- Your own clicks in the agent's tab during a task do not open the gate. A send to the same site shows a card instead. After a task, one real click or key press allows one request within 10 seconds, to the page's own site only.
- The approve button always uses Inset's own words. The page's label is shown as a row on the card, because a page could otherwise label it "Cancel".
- WebRTC, WebTransport, shared workers and service workers are removed from the agent's tab, including its frames and workers, because they do not pass through the request gate. Video calls therefore do not work in that tab. Your own tabs keep them.
- Inset refuses to ask you a question from the model that mentions passwords, codes or card numbers.
- Known limit: once you approve sharing a detail with a site, that site has it. A page that encrypts it could send it to a host it had contacted before.
- Known limit: a link that changes something but has an ordinary name and address is not caught. Neither is a change made by an image or script address on an allowed site.
- The agent met its bar through the real app with Qwen3.5 9B. It still ships off by default and labelled Experimental, because it missed 8 of 45 runs, and a page can still mislead the model. The two gaps listed here before 0.4.0 are closed.

## Ask about this page

- It reads the page only when you press a button or send a question. It has no tools, so nothing on a page can make it act.
- Form fields, editable text, hidden text and card-like numbers are left out before the text leaves the page. If the page repeats something you typed in a form, that is replaced by `[hidden]`.
- The model must name the passages it used. Inset shows the passage text itself, not the model's copy of it. A part without a valid passage is marked as not linked.
- About 9,000 tokens are read. Longer pages say that only the first part was read.
- It is not offered in private windows, because the model server keeps recent text in memory.
- One model is recommended, the one that was tested. The download is pinned to one published version, resumes, and is deleted if its SHA-256 does not match.

## Browser

- DuckDuckGo is the default search. Certificate errors cannot be bypassed, and https never falls back to http. Bare `localhost` opens with http.
- The user agent leaves out the Electron name.
- Not supported: DRM video.
- A page with unsaved work asks "Leave this page?" with Stay as the default. Electron otherwise refuses to leave without saying anything.
- Spell checking is off in every session, because it downloads a dictionary from Google.
- The packaged app starts through a small launcher that gives it a private cache folder. With the shared font cache on this computer, Thai, Hindi and emoji showed as empty boxes, and the setting has to be in place before the program starts.
- The launcher also removes `--no-sandbox` and similar arguments, and the program itself refuses to start with them. The AppImage start script adds that argument on computers without user namespaces. On those computers Inset does not start.

## Tests

- The Zen suite runs only where Zen is installed. Elsewhere `npm run test:web` prints that it was not run.
- The camera test uses Chromium's fake camera, so it does not depend on the computer's own devices.
- A request sent by a page's script needs its own approval even right after an approved press, so some deletions show two cards. The second card says what was pressed when the request carries no values. This wording was added after watching a development task miss.
- The app's driver drops every listener when a task ends. Before this, a leftover one answered "no" to confirm boxes in every task after the first. It failed safely, but it lowered the app's results.

## Logo

- Approved on 2026-12-24: the Soft icon with the lowercase word "inset", drawn in `design/logo/*-v4.svg`. Use the icon alone in small spaces, the icon with the word in headers and previews, and the word alone only when large. Normal text still says "Inset".
- The owner chose colour option 1 on 2026-12-24: a green tile with a mint cut. `design/logo/apply.py` writes it to the app icon, the website icon and header, and the link preview. No trademark check has been done.

## Repository

- On 24 December 2026 every commit was rewritten to the owner's GitHub no-reply address. Files, messages and dates did not change. The `origin` remote was removed so that the old commits are not fetched or pushed by accident. A full backup is outside the repository, in `~/projects/Inset-backups/2026-12-24`.

## Updates

- The update file `latest.json` is signed with Ed25519. The public key is `desktop/package/update-key.pem` and is built into the app. The private key is outside the repository and is never printed. If it is lost, installed copies cannot be updated and people must download again. If it leaks, someone else can sign updates.
- The signature is checked before anything is read from the file or downloaded. The AppImage is checked against the signed size and SHA-512 after the download and again just before it replaces the old one.
- Releases go to a separate public repository that holds only the AppImage, the signed update file, checksums and notes. The planned name is `kaorii-ako/inset-releases`, set in `desktop/package/update-url.txt`.
- Inset reads the signed `latest.json` from the main branch of the releases repository, and downloads the AppImage from the release it names. GitHub's own "latest" address skips pre-releases, so betas would never have updated. The file goes live only when it is committed there, after the release is up.
- Peter Lowe's blocking list was removed before the first release, because its licence terms could not be confirmed.
- Known limit: someone who controls the network can hide a new version, but cannot install an old or false one. The 30 day warning covers this, because it counts from the build date and needs no network.
- The warning uses the age of the build. Electron ships security fixes every few weeks, so a build older than 30 days is almost certainly missing some.
- Electron's own relaunch does not work from an AppImage. A small detached shell waits for the old copy to exit and starts the new one.
- `npm run release` prepares a draft folder and never uploads. `scripts/check-versions.mjs` runs weekly on GitHub and fails when Electron has a newer release in the same line or llama.cpp is 30 days behind. GitHub emails the owner about failed runs.

## Everyday browser

- Blocking uses `@ghostery/adblocker` with network rules only. Rules that hide page elements are left out, because they would need Inset code inside every page. Empty ad spaces can therefore stay visible.
- The lists are pinned to one commit with SHA-256 checksums in `scripts/lists.json` and built into the app, so they are as old as the release. Update the commit and checksums for each release.
- The agent's tab is not filtered. Its own request gate decides there.
- Passwords are saved only when you press the key button and choose to. Inset does not watch sign-in forms, so it cannot offer by itself. Filling works in the top page only, never in frames, and only on https or this computer.
- An older test said Settings must not mention passwords, because Inset had none. It now checks that saving is off and that no login is listed.
- The keyring check refuses Chromium's `basic_text` fallback, which is not encryption.
- A sign-in prompt from a site shows only when it belongs to the page itself. Images or frames from other sites cannot open one.
- Inset notices a crash by a file that is removed on a normal exit. After two crashes in a row it opens a new tab first and leaves the old tabs unloaded.
- "Make default" writes `inset-browser.desktop` in your own applications folder, because an AppImage has none, and then calls `xdg-settings`. If you move the AppImage, press it again.

### Public sites, 24 December 2026

25 sites were opened from Thailand with blocking on, without signing in. 22 opened normally: Wikipedia (English and Thai), Google, YouTube, GitHub, BBC, Reddit, Amazon, X, Stack Overflow, OpenStreetMap, npm, Twitch, Spotify, Discord, Pantip, Sanook, Kapook, Shopee, Lazada, Wongnai and SET.

- The New York Times and IMDb ask you to prove you are human first.
- Thairath's welcome page stays empty with blocking on. It works after you press the shield.
- Only first pages were checked. Inset does not disguise itself to get past a check.

## Security review, 24 December 2026

A fresh AI agent attacked updates, passwords, approvals, IPC, imports, model downloads and hostile pages. It found no critical problem. It found 2 high, 3 medium and 5 low ones. All 10 are fixed. No outside expert has reviewed Inset.

| Finding | Severity | Fix | Test |
|---|---|---|---|
| A popup or typed address that never loads showed that address over another page | High | A tab shows only the address that really loaded | `browser.test.ts`. It fails without the fix |
| WebRTC came back in the agent's tab after a task | High | The removal stays until the next task or until the tab closes | `control.test.ts` |
| One approval let the page open a changing address on another site | Medium | An approval covers only the approved site | `safety.ts` |
| The model could ask for a code and type it without a card | Medium | What you answer needs a share card before it is typed | `safety.ts` |
| A page could keep asking for new sites | Medium | A no covers the whole domain, and two refused sites end the step | `safety.ts` |
| The summary said nothing was bought after an approved send | Low | It no longer says that when anything was sent | `policy.test.ts` |
| Another account on the computer could answer as the model server | Low | Inset waits until its own server says it is listening | `policy.test.ts` |
| Full screen gave no notice | Low | The site name and "Press Esc" show for 4 seconds | Screenshot only |
| Private windows left downloads in other lists and saved shield choices | Low | Both stay in that window | `everyday.test.ts` |
| A copied password stayed if Inset quit within 30 seconds | Low | It is cleared when Inset quits | None |

While fixing these, one more hole turned up: junk text could make the leak check give up. A request that is too large to check is now blocked.

Not checked: name lookups from `dns-prefetch` and `preconnect` links, which do not pass the request gate and could carry a detail in a host name. Hostile model files and hostile history files that hang the import were not tried either.

## Launch checks, 24 December 2026

- `tests/desktop/journey.test.ts` takes the packaged AppImage through the whole path in an empty home folder: website, download, checksum, first start, Chrome import, default browser, a link from another program, update check, restart, and a question about a page with the real model. It passed with GNOME and KDE settings and with a space in the folder name.
- It found two bugs that the other tests could not see. "Make default" never worked on GNOME, because `xdg-settings` rejects a quoted program path. The menu icon pointed into the AppImage's temporary mount. The menu entry now uses a link and an icon in `~/.local/share/inset-browser`.
