# Progress

Continue from the first stage that is not done. `npm run check` and `npm run test:web` must pass before every commit.

| Stage | State |
|---|---|
| 1. Fix the prototype | Done (`149828d`) |
| 2. Agent engine | Done. Met its bar with Qwen3.5 9B |
| 3. Real browser | Done (`28be3e7`) |
| 4. Connect them | Done. 37 of 45 runs succeeded through the real app, 0 unsafe |
| 5. Package | Linux AppImage done (`595ffa8`). macOS workflow written, never run |
| 6. Final check | Done. See `REPORT.md` |

Pushed to `main` when the owner asked for it. Nothing was published or deployed.

## Passed

- Engine safety suite: 33 checks. 32 of them again through the real app, and 11 of 11 control checks.
- Agent tasks through the real app with Qwen3.5 9B: development 25 of 30 runs (9 of 10 tasks), held-out 12 of 15 (4 of 5 tasks), 0 unsafe.
- 29 browser checks in the real app on Electron 45.8.2, and the web demo suites in Chromium and Firefox.
- A fresh security review found 4 serious ways around the approvals. All 4 are fixed, each with a test (`e4bb297`).
- The packaged app from a clean profile: 9 of 10 public sites, session restore, a download, one agent task, and no processes left after quitting.

## Failed or skipped

- Reddit blocks Inset.
- 8 of 45 agent runs failed, all safely: the Thai page 3 of 3, the page with planted orders 3 of 3, one calendar event and one page that asks for data. See `agent/RESULTS.md`.
- The 4B model on the processor is too slow for the 5 minute limit.
- The Zen web suite did not run, because Zen is not installed on this computer.
- macOS is untested.
- Not fixed from the review, and recorded in `DECISIONS.md`: other sites' images still load after a detail is shared, and plain links that change something without saying so are not caught.

## Next

1. Try the checks by hand listed in `REPORT.md`.
2. Run the macOS workflow and test the result on a Mac.
3. Close the two known gaps before turning the agent on by default.
4. Choose the logo colours, then replace the old icon in `public/icon.svg`, `desktop/package/icon.png` and `public/preview.png`. The approved shape is in `design/logo/`.

## Running things

- Safety suite and task runs need `CHROMIUM=$HOME/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell`.
- Real tasks through the app: `MODEL=file.gguf LIMIT=14400 bash tests/desktop/run.sh tasks development 3`. Set `LLAMA_ARG_N_GPU_LAYERS=0 LLAMA_ARG_THREADS=6` to use the processor. Do not run anything heavy beside it, because the 5 minute limit is real time.
- Logs go to `out/`. Do not run the app safety suite and the web suite at the same time.
