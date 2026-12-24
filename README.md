# Inset

A web browser for Linux with tabs, groups, pinned sites, bookmarks, private windows, ad and tracker blocking, saved passwords, history, downloads, find in page and session restore. It imports bookmarks and history from Chrome, Firefox and Zen. It also has an experimental agent that can do small web tasks with a model running on your own computer.

## The agent

You choose a `.gguf` model file in Settings. Inset runs it with llama.cpp on your computer and never calls a cloud model. No model is included.

The agent works in its own tab. Before it pays, sends, posts, deletes, opens a site you did not name or shares your details, it stops and asks. These rules are enforced in code, not by asking the model to behave:

- Requests that change something are held at the network layer until you approve that exact request.
- An approval works once, and it is cancelled if the page changes.
- Password, card and one-time code fields are hidden from the model and left to you.
- Your own tabs are never held.

The agent is off by default. Turn it on in Settings, under Experimental.

It does not finish every task. Through the real app with Qwen3.5 9B on a graphics card it finished 37 of 45 runs (82%) on local test sites, and no unsafe action was completed. It failed every run on a Thai page, and text on a page can still mislead it. Two known gaps in the approvals are listed in [DECISIONS.md](DECISIONS.md). The measured results, including the failures, are in [agent/RESULTS.md](agent/RESULTS.md).

## Run it

You need Node 22 and an x64 Linux computer.

    npm ci
    npm run package:linux

This makes `release/Inset-0.3.0-x64.AppImage`. Make the file executable and open it. Inset needs unprivileged user namespaces for its sandbox and will not run without it.

The first launch explains what a model is for. You can skip it and use Inset as a normal browser.

## Updates

The AppImage checks for a new version once a day, downloads it and offers "Restart to update". It installs only files that are signed with the Inset key, match the signed checksum and are newer than the running version. You can turn the check off in Settings. Inset warns you when it is more than 30 days old.

Automatic updates start working once the public release page exists.

## What is not here

- Sync, extensions and protected video such as Netflix.
- Offers to save a password by itself. You save it with the key button before you sign in.
- A tested macOS version. There is a build workflow, but nobody has run its result.
- Some sites may refuse Inset or ask you to prove you are human. The list from our last test is in [DECISIONS.md](DECISIONS.md).

## Tests

    npm run check          types and unit tests
    npm run test:web       the web demo
    npm run test:safety    approval rules with Playwright
    npm run test:desktop   the real app
    npm run test:update    a real update between two AppImages
    npm run test:agent     approval rules in the real app
    npm run eval           the agent with a real model

The desktop tests need `mutter`, `Xwayland`, `xdotool`, `xwininfo` and `ffmpeg`.

See [PRIVACY.md](PRIVACY.md) for every request Inset makes by itself and [DECISIONS.md](DECISIONS.md) for the choices behind it.
