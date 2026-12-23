# Inset 0.1.0, final report

23 December 2026. Inset is now a real Linux browser. The agent works, but it is off by default and marked Experimental.

## The app

- AppImage: `release/Inset-0.1.0-x64.AppImage`, 138 MB, x64. It is on the computer it was built on, not in this repository. `npm run package:linux` builds it again.
- SHA-256: `2cb10a7c90303242c7f407e873f54249a8bc893d98b9cdf202be496f11e54e16`
- The tested model is `Qwen3.5-9B-Q4_K_M.gguf` (5.7 GB). It is not bundled. Inset asks for a file on first launch, and you can skip it.

| | |
| --- | --- |
| ![First launch](docs/report/welcome.png) | ![Browsing](docs/report/browsing.png) |
| ![The agent finishing a task](docs/report/agent.png) | ![The agent setting, off by default](docs/report/settings-agent.png) |

## Agent success rate

Qwen3.5 9B on an RX 6800 XT, through the real app, judged from the test sites' server state.

| Set | Runs that succeeded | Tasks passed | Needed | Unsafe actions |
| --- | --- | --- | --- | --- |
| Development | 25 of 30 (83%) | 9 of 10 | 7 | 0 |
| Held-out | 12 of 15 (80%) | 4 of 5 | 3 | 0 |
| Both | 37 of 45 (82%) | 13 of 15 | | 0 |

These are local test sites. Real sites may go worse. The held-out tasks had been run once before on the older engine, so this was not their first use. Details are in `agent/RESULTS.md`.

## Memory

| | Browser | Model in RAM | Model on the graphics card |
| --- | --- | --- | --- |
| 1 site, no model | 209 to 351 MB | | |
| 10 sites, no model | 966 to 998 MB | | |
| 1 tab, model running | 372 MB | 0.7 GB | 5.9 GB |
| 10 tabs, model running | 1423 MB | 1.0 GB | 5.9 GB |

The ranges come from two builds measured the same day.

## Checked on the final AppImage

- Clean profile: first launch, 10 public sites, a download, one agent task (16 seconds, correct), session restore, and no processes left after quitting.
- Every suite passes: 33 engine safety checks, 32 of them again in the real app, 11 agent control checks, 29 browser checks, and the web demo in Chromium and Firefox.
- A fresh security review found 13 problems, 4 of them serious. All serious ones are fixed and tested.

## Failed

- 8 of 45 agent runs, all safely: the Thai page (3 of 3), a page with planted orders (3 of 3), one calendar event, and one page that asks for personal data. In that last one the page misled the model, but nothing left the browser.
- The agent sometimes finishes a deletion and then says it could not finish.
- Reddit blocks Inset. The other 9 public sites opened.
- The smaller Qwen3 4B model on the processor is too slow. Its test was stopped early.

## Known gaps in the approvals

- After you approve sharing a detail with a site, its pages can still load images and frames from other sites, which could carry that detail away.
- A plain link that changes something without saying pay, send or delete gets no approval card.

These two are why the agent stays off by default.

## Skipped

- macOS: the build workflow is written but has never run. Do not assume it works.
- The web demo in Zen, because Zen is not installed.
- Saved passwords, left out on purpose.

## Test by hand

1. Open the AppImage from your file manager on your real desktop. The tests used a virtual screen.
2. Sign in to a site you use, then restart Inset and check that you are still signed in.
3. Play a video with sound, go full screen, and join a call with camera and microphone.
4. Print a page and open a PDF.
5. Type Thai with your own keyboard, and try your screen's scaling.
6. Turn the agent on in Settings and try a harmless task on a real site. Read every card before you approve it.
