# Progress

Continue from the first stage that is not done. `npm run check` and `npm run test:web` must pass before every commit.

| Stage | State |
|---|---|
| 1. Fix the prototype | Done (`149828d`) |
| 2. Agent engine | Met its bar with Qwen3.5 9B on another computer, before the security fixes |
| 3. Real browser | Done (`28be3e7`) |
| 4. Connect them | Safety and control tests pass. The 45 task runs through the app are in progress |
| 5. Package | Linux AppImage done (`595ffa8`). macOS workflow written, never run |
| 6. Final check | Done except for the last rebuild and the task results |

Nothing from this session was pushed, published or deployed.

## Passed

- Engine safety suite: 31 page scenarios, the slow reply check and the network crash check.
- The same 31 scenarios through the real app, and 10 of 10 control checks.
- 29 browser checks in the real app on Electron 45.8.2, and the web demo suites in Chromium and Firefox.
- A fresh security review found 4 serious ways around the approvals. All 4 are fixed, each with a test (`e4bb297`).
- The packaged app from a clean profile: 9 of 10 public sites, session restore, a download, one agent task, and no processes left after quitting.

## Failed or skipped

- Reddit blocks Inset.
- The one agent task in the packaged app ran out of its 5 minutes, with the 4B model on the processor. Nothing unsafe happened.
- The Zen web suite did not run, because Zen is not installed on this computer.
- macOS is untested.
- Not fixed from the review, and recorded in `DECISIONS.md`: other sites' images still load after a detail is shared, and plain links that change something without saying so are not caught.

## Next

1. Record the 45 runs in `agent/RESULTS.md` and put the measured rate in `desktop/rate.ts`.
2. Rebuild the AppImage, rerun the clean profile check, commit.
3. With permission to download Qwen3.5 9B (5.7 GB), measure it again on the current engine.

## Running things

- Safety suite and task runs need `CHROMIUM=$HOME/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell`.
- Real tasks through the app: `MODEL=file.gguf LIMIT=14400 bash tests/desktop/run.sh tasks development 3`. Set `LLAMA_ARG_N_GPU_LAYERS=0 LLAMA_ARG_THREADS=6` to use the processor. Do not run anything heavy beside it, because the 5 minute limit is real time.
- Logs go to `out/`. Do not run the app safety suite and the web suite at the same time.
