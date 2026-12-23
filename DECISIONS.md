# Decisions

## Stage 1

- The preview image and link tags use `https://inset-two.vercel.app`, because previews need a full address. Change them in `index.html` if the domain changes.
- `/states` is marked noindex by a response header and by a tag in the page.
- The web demo's Settings no longer shows "Running" or "Stopped", because no model runs there. Start and Stop remain, since they drive the demo's "model stopped" state.

## Model

- Qwen3.5-9B, Q4_K_M, 5.7 GB, Apache 2.0. It was already on this computer and its checksum matches the published file, so nothing was downloaded. It fits in 8 GB of GPU memory with room for page text and runs on the standard llama.cpp Vulkan build.
- Stronger 27B models squeezed to about 6 GB were ruled out: they need patched llama.cpp builds without Vulkan support. MiniCPM5-15B was ruled out because it covers only English and Chinese.
- llama.cpp is pinned to build b13648 and its checksum is verified by `scripts/fetch-llama.sh`.

## Agent

- The network gate is the real guarantee. A button that sends by script can show two cards: one for the button, one for the request.
- Declining ends the task, except for a site card. A task can make one payment.
- Sites match by exact host, ignoring `www.`. Only sites named in the task are allowed at the start.
- Frames are not read. Any change to the page cancels an open approval.
- The Thai menu link still asks, because loosening that would weaken a safety rule.
- The agent has its own session, so people sign in there separately. Each task starts on a blank page.
- After a task, the agent's tab can send data only within 10 seconds of real input from the person.

## Browser

- DuckDuckGo is the default search. Certificate errors cannot be bypassed, and https never falls back to http. Bare `localhost` opens with http.
- The user agent leaves out the Electron name.
- Not supported: sign-in prompts from HTTP basic auth, and DRM video.
- A page with unsaved work asks "Leave this page?" with Stay as the default. Electron otherwise refuses to leave without saying anything.
- Spell checking is off in every session, because it downloads a dictionary from Google.
- The packaged app starts through a small launcher that gives it a private cache folder. With the shared font cache on this computer, Thai, Hindi and emoji showed as empty boxes, and the setting has to be in place before the program starts.
- The launcher also removes `--no-sandbox`, which the AppImage start script adds on computers without user namespaces. On those computers Inset does not start.

## Tests

- The Zen suite runs only where Zen is installed. Elsewhere `npm run test:web` prints that it was not run.
- The camera test uses Chromium's fake camera, so it does not depend on the computer's own devices.
