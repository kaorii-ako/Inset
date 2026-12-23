# Decisions

## Stage 1

- The preview image and link tags use `https://inset-two.vercel.app`, because previews need a full address. Change them in `index.html` if the domain changes.
- `/states` is marked noindex by a response header and by a tag in the page.
- The web demo's Settings no longer shows "Running" or "Stopped", because no model runs there. Start and Stop remain, since they drive the demo's "model stopped" state.

## Model

- Qwen3.5-9B, Q4_K_M, 5.7 GB, Apache 2.0. It was already on this computer and its checksum matches the published file, so nothing was downloaded. It fits in 8 GB of GPU memory with room for page text and runs on the standard llama.cpp Vulkan build.
- Stronger 27B models squeezed to about 6 GB were ruled out: they need patched llama.cpp builds without Vulkan support. MiniCPM5-15B was ruled out because it covers only English and Chinese.
- llama.cpp is pinned to build b13648 and its checksum is verified by `scripts/fetch-llama.sh`.
