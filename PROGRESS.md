# Progress

## Plan to 1.0.0-beta

The owner's plan has stages 0 to 6. Continue from the first one that is not done.

1.0.0-beta was published as a pre-release on 24 December 2026, at https://github.com/kaorii-ako/inset-releases. The old public repository is private. The website is live at https://inset-two.vercel.app.

A fix for sites that never answer the agent is committed but not released. It is meant for 1.0.0-beta.2.

To publish the next version: raise the version, write the changelog, run `npm run release`, create the release with the command it prints, then commit `latest.json` and `latest.json.sig` to `inset-releases`. After that, commit `src/landing/release.json` and deploy the website.

Only the owner can do these:

1. Upload the code to the private `Inset` repository. GitHub needs one more permission for the workflow files: `gh auth refresh -s workflow`, then `git push --force-with-lease -u origin main`. The force is needed once, because the history was rewritten. The empty `inset-browser` repository is not needed and can be deleted.
2. Back up the signing key, `~/.config/inset-release/signing-key.pem`.
3. Try printing on paper and "Make default" on a real desktop.
4. Do a trademark check on the name and logo.

| Stage | State |
|---|---|
| 0. Clean the repository | Done locally. The owner chose to keep the `Inset` repository, now private. Waiting for the push in item 1 above |
| 1. Logo | Done. The owner chose option 1, green with a mint cut |
| 2. Updates (0.2.0) | Done. 12 real update checks between two AppImages pass with `npm run test:update` |
| 3. Everyday browser (0.3.0) | Done. 10 checks in the real app, importer tests, 25 public sites opened. Printing on paper and "make default" on a real desktop still need a person |
| 4. Useful local AI (0.4.0) | Done. Held-out tasks: 25 of 30 (83%), 0 unsafe, below the 85% bar, so the agent stays off by default. Real sites: 7 of 10. See `agent/RESULTS.md` |
| 5. Security review | Done. 10 findings, all fixed. See the end of `DECISIONS.md` |
| 6. Launch (1.0.0-beta) | Done. Published as a pre-release, and the website is live |

- `npm audit` still lists 8 findings, 1 of them high. All are in packaging tools and none ship in the app. The fixes need new major versions of `tar`, `minimatch` and `semver` that `electron-builder` does not accept yet.
- Run `node node_modules/electron/install.js` after `npm ci`, because newer npm versions skip install scripts.
- Do not run `test:desktop` and `test:agent` together. The agent safety suite failed twice when they overlapped and passed alone.

# The first plan, finished

Continue from the first stage that is not done. `npm run check` and `npm run test:web` must pass before every commit.

| Stage | State |
|---|---|
| 1. Fix the prototype | Done (`1977caa`) |
| 2. Agent engine | Done. Met its bar with Qwen3.5 9B |
| 3. Real browser | Done (`a9259c5`) |
| 4. Connect them | Done. 37 of 45 runs succeeded through the real app, 0 unsafe |
| 5. Package | Linux AppImage done (`7093976`). macOS workflow written, never run |
| 6. Final check | Done. See `REPORT.md` |

Pushed to `main` when the owner asked for it. Nothing was published or deployed.

## Passed

- Engine safety suite: 33 checks. 32 of them again through the real app, and 11 of 11 control checks.
- Agent tasks through the real app with Qwen3.5 9B: development 25 of 30 runs (9 of 10 tasks), held-out 12 of 15 (4 of 5 tasks), 0 unsafe.
- 29 browser checks in the real app on Electron 45.8.2, and the web demo suites in Chromium and Firefox.
- A fresh security review found 4 serious ways around the approvals. All 4 are fixed, each with a test (`fda2a60`).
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
