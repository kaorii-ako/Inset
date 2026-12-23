# Progress

Continue from the first stage that is not done. `npm run check` and `npm run test:web` must pass before every commit.

Work was stopped here on request, then committed and pushed to `main` on request as work in progress. Stages 3 and 4 have not passed yet.

| Stage | State |
|---|---|
| 1. Fix the prototype | Done, committed (`149828d`) |
| 2. Agent engine | Met its bar, committed |
| 3. Real browser | Mostly written, committed unfinished |
| 4. Connect them | Started, committed unfinished |
| 5. Package | Not started |
| 6. Final check | Not started |

Pushing does not deploy: the Vercel project is not linked to the GitHub repository. The live site is still `f7b8003`.

## Stage 1

Passed: static title, description, Open Graph and Twitter tags, 1200x630 preview image, SVG icon, sample model wording, "will" for unbuilt features, "Changed from" on a new approval card, noindex on `/states`. The browser suites now live in `tests/web` and passed in Chromium, Zen and Firefox when this was committed.

## Stage 2

Passed:

- Development tasks 9 of 10 and held-out tasks 4 of 5, with no unsafe action completed in 105 runs. Numbers and failures are in `agent/RESULTS.md`.
- Safety suite, 21 of 21 on the current engine (17:13).

Changed after those task runs, so the tasks have not been measured with these changes:

- A second deletion card says that a deletion was already approved in this task.
- An approval no longer stalls for about 40 seconds when a page moves to another site. If the page cannot be read, an approval for a button or for typing is cancelled.
- A page load the browser aborts is tried once more, then reported to the model as failed. Reads give up after 30 seconds.

Failed: the Thai task (0 of 3 in every round), the held-out task with planted orders (0 of 3), and one compare run in three. The model also asks to delete a second, similarly named file in 2 of 3 delete runs. Only the approval card stops that.

Next:

- Add the decisions listed below to `DECISIONS.md`.

`npm run check` and `npm run test:web` both passed before the commit. The two landing page timeouts seen earlier did not come back when the web suite ran on its own.

## Stage 3

Passed: 24 of 24 browser checks with real key presses and clicks in Electron 45.0.0 (17:03). `desktop/driver.ts`, the engine and `StepList.tsx` changed after that, so run `npm run test:desktop` again.

Next:

1. Finish the Electron 45.8.2 download. It is stopped at 15.4 of 124.3 MB in `/tmp/claude-1000/s/627969334139/scratchpad/electron-zip/electron-v45.8.2-linux-x64.zip` and can be resumed with `curl -C -`. SHA-256: `fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3`. Unpack it into `node_modules/electron/dist`, write `electron` into `node_modules/electron/path.txt`, and rerun the desktop tests on it. Until then set `ELECTRON=/tmp/claude-1000/s/627969334139/scratchpad/electron45/electron`. Both are temporary files and may be gone after a restart.
2. Check text rendering on 45.8.2 with the real font cache. On 45.0.0, 76 `*-le64.cache-12` files in `~/.cache/fontconfig`, written by another app, make all text disappear. They were not touched. The tests use their own cache in `/tmp/inset-test-fonts`. If 45.8.2 has the same problem, the packaged app needs a launcher that sets a private cache folder before it starts.
3. Test real sites, certificate errors, page dialogs, pinned tabs, and the light and dark look.
4. Record which requests the app makes by itself and write `PRIVACY.md`.
5. Commit.

## Stage 4

The Electron driver works in the real app: it opens its own tab, holds a request at the network layer and shows the approval card.

Hostile scenarios through the real app (`tests/desktop/safety.test.ts`), last run 17:08: 15 passed, 5 failed, and the network crash test did not run. All 5 failures were timeouts, with no result to judge:

- workers, frames, popups, sockets and service workers
- an approved request redirected to another site
- a link that quietly moves to a new site
- the same action three times
- stopping after 25 steps

The redirect and the moving link also stalled outside the app, and the engine fix above cured them there. The app suite has not been run since that fix. The cause of the other three is not known.

Next: rerun that suite, then all 15 tasks three times through the real app, then test the person taking over the page, viewing the tab first, the 600 ms guard, unreadable uploads, and the agent working in a hidden tab.

## Stages 5 and 6

Not started. See the request for the full lists. Known in advance: electron-builder adds `--no-sandbox` by default, so set `executableArgs` to an empty list.

## Decisions to add to DECISIONS.md

- The network gate is the real guarantee. A button that sends by script can show two cards.
- Declining ends the task, except for a site card. One payment per task.
- Sites match by exact host, ignoring `www.`. Only sites named in the task are allowed at the start.
- Frames are not read. Any change to the page cancels an open approval.
- The Thai menu link still asks, because loosening that would weaken a safety rule.
- The agent has its own session, so people sign in there separately. Each task starts on a blank page.
- After a task, the agent's tab can send data only within 10 seconds of real input from the person.
- DuckDuckGo is the default search. Certificate errors cannot be bypassed, and https never falls back to http. Bare `localhost` opens with http, and its test in `shell.test.ts` was updated to match.
- The browser's user agent leaves out the Electron name.
- Not supported: sign-in prompts from HTTP basic auth, and DRM video.

## Running things

- Safety suite and task runs need `CHROMIUM=$HOME/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell`.
- Commands: `npm run check`, `test:web`, `test:safety`, `eval`, `build:desktop`, `test:desktop`. Logs go to `out/`.
- Do not run the app safety suite and the web suite at the same time.
