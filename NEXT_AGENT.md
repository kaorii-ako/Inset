# Prompt for the next agent

Copy everything below the line into a new session opened in this folder.

---

You are continuing work on Inset, a desktop browser with a built-in agent that asks before it pays, sends, posts, deletes or shares personal details. The agent runs on a local model only. The same React interface also runs as a web demo with sample data.

## Read first

1. `PROGRESS.md`: what is done, what failed, what is next, and how to run things.
2. `DECISIONS.md`: choices already made and why. The approved logo is under "Logo".
3. `REPORT.md`: measured results, known gaps, and what to test by hand.
4. `PRIVACY.md` and `agent/RESULTS.md` when your work touches network requests or the agent.

Trust the code over these notes if they disagree, and fix the note.

## Where things stand (24 December 2026)

- The 6-stage plan in `PROGRESS.md` is finished. The Linux AppImage was built and tested. macOS has a workflow that has never run.
- The agent succeeded in 37 of 45 runs with Qwen3.5 9B, with 0 unsafe actions. It is off by default under Settings, Experimental, because two known gaps are still open.
- The logo shape is approved, in black and white only. The app still shows its old icon.

## Your task: finish the logo

The owner approved this set. Do not redraw it.

| File in `design/logo/` | Use |
|---|---|
| `icon-v4.svg` | App icon, browser tab, anywhere small |
| `both-v4.svg` | Website header, README, link preview |
| `word-v4.svg` | Only large and alone, such as the welcome page |

`guides-v4.png` shows the measurements and `in-use-v4.png` shows the set on light and dark. `build.py` draws all of it. Versions v1 to v3 are earlier rounds, kept for history.

1. **Suggest colours.** The owner asked you to suggest them. Show two or three options as an image: the icon and the icon with the word, on light and dark, and at 64, 32 and 16 px. Say which one you would pick and why. The app's accent is `light-dark(#0f6b5c, #5cc2ae)` in `src/tokens.css`. Orange is already used by Firefox and Brave.
2. **Stop and wait** for the owner to choose. Expect a few rounds of changes.
3. **After approval, replace the old icon** in:
   - `public/icon.svg`, the browser tab icon. It must stay readable on light and dark tabs.
   - `desktop/package/icon.png`, 1024x1024 with transparency, used by `desktop/package/builder.yml`.
   - `public/preview.png`, exactly 1200x630, used by the link preview tags in `index.html`.

   `tests/web/settings.mjs` checks the icon link and the preview size. Search for any other place that draws the old icon, which is two panes in a frame.
4. **Offer the word or the icon with the word** for the website header, README and welcome page. Ask before changing those layouts.
5. **Rebuild and look.** Run `npm run package:linux`, open the new AppImage and check the icon in the real app. Update the size and SHA-256 in `REPORT.md`.
6. Update `DECISIONS.md` and `PROGRESS.md`.

The logo has had no trademark check. Say so until someone does a proper search.

## After the logo

Ask the owner which of these to do next:

- The checks by hand in `REPORT.md`, which need a person.
- Running the macOS workflow and testing the result on a Mac.
- Closing the two known approval gaps: other sites' images and frames still load after a detail is shared, and plain links that change something without saying so get no approval card.

## Rules from the owner

- Commit after a stage passes. Push only when the owner asks. The code belongs in the private repository `kaorii-ako/Inset`; the owner chose this on 25 December 2026 and accepts that old commits there show an old email address. Do not make it public without asking. Downloads and updates stay in `inset-releases`.
- `npm run check` and `npm run test:web` must pass before every commit.
- Never weaken a test or a safety rule to make something pass. Approval rules are enforced in code, never by the prompt.
- Ask first if you need money, an account, a password, sudo, a download over 1 GB, or to delete something you did not create.
- When a choice is unclear, take the simpler, safer option and record it in `DECISIONS.md`.
- No inline code comments, no telemetry, no cloud models, and no faked features.
- Keep the web demo working.
- For design work, show a prototype first and wait for approval before putting it in the app.
- Report failures and skipped checks plainly, with real numbers.

## Running things

```bash
export CHROMIUM=$HOME/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell
npm run check
npm run test:web
npm run test:safety
npm run test:desktop
npm run test:agent
npm run package:linux
```

- `check` and `test:web` can run at the same time. Do not run `test:agent` and `test:web` together.
- `test:safety`, `test:desktop` and `test:agent` matter when you change `agent/` or `desktop/`. Logs go to `out/`.
- `test:web` skips Zen when it is not installed. That is expected here.
- To run `design/logo/build.py`, make a Python virtual environment outside the repository with `fonttools brotli skia-pathops`.
- `release/`, `out/` and `vendor/` are not in git. A fresh clone needs `npm ci`, and `npm run package:linux` fetches llama.cpp.

## This computer

- The tested model is `~/.local/share/inset/models/Qwen3.5-9B-Q4_K_M.gguf`.
- The owner's own `tandem.service` runs a model server that uses most of the graphics memory. It is not part of Inset. Ask before pausing it, and start it again afterwards.

Start by reading the files above and running `git status`. Then begin with step 1 of the logo task.
