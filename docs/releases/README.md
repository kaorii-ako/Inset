<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/logo-dark.svg">
    <img src="images/logo-light.svg" alt="Inset" height="72">
  </picture>
</h1>

**A browser that asks before it acts.**

A web browser for Linux with AI that runs on your own computer.<br>
No account. No cloud model. No telemetry.

<a href="https://github.com/kaorii-ako/inset-releases/releases/download/v1.0.0-beta/Inset-1.0.0-beta-x64.AppImage">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/download-dark.webp">
    <img src="images/download-light.webp" alt="Download for Linux" height="48">
  </picture>
</a>

<sub>1.0.0-beta · AppImage for 64-bit Intel and AMD · 140 MB</sub>

[Website](https://inset-two.vercel.app) · [Install](#install) · [Agent](#an-agent-that-stops-and-asks) · [Privacy](PRIVACY.md) · [Security](SECURITY.md) · [Changes](CHANGELOG.md) · [Report a bug](https://github.com/kaorii-ako/inset-releases/issues)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/hero-dark.webp">
  <img src="images/hero-light.webp" alt="Inset with a Wikipedia article about the Chao Phraya River. A panel on the right answers a question and quotes the article, and the quoted paragraph is highlighted on the page.">
</picture>

## Ask about the page you are on

Summarize it, have it explained, translate it between Thai and English, or ask a question. Every part of the answer quotes the text it came from. Press a quote and Inset shows it on the page.

It reads the page only when you ask, and it leaves out what you typed into forms.

## An agent that stops and asks

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/card-dark.webp">
  <img src="images/card-light.webp" alt="A flight checkout page, and Inset's approval card: Pay ฿11,240, with the site, the amount, and the buttons Pay and Don't pay.">
</picture>

Give it a small task and watch it work in its own tab. Before it pays, sends, posts, deletes or shares your details, it shows you a card with the site, the amount and the exact details. This is enforced in code, so a page or the model cannot switch it off.

> [!IMPORTANT]
> The agent is an experiment and is off until you turn it on. In our tests it finished 25 of 30 new tasks on local test sites and 7 of 10 on real sites, with no unsafe action. Once it filled in the wrong time and then reported the right one. The card showed the mistake, so read each card.

## A normal browser first

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/browser-dark.webp">
  <img src="images/browser-light.webp" alt="Inset with three tabs in a sidebar and a Wikipedia article open.">
</picture>

| | |
| :-- | :-- |
| **Tabs in a sidebar** | Groups, pinned sites, and your tabs back after a restart |
| **Ad and tracker blocking** | On from the start, with a switch for each site |
| **Private windows** | History, cookies and site data are gone when you close them |
| **Saved passwords** | Off by default, encrypted with your system keyring, never visible to the agent |
| **Easy to move in** | Brings bookmarks and history from Chrome, Firefox and Zen |
| **Signed updates** | Checked once a day, installed when you choose, and you can turn them off |

## Install

```sh
curl -LO https://github.com/kaorii-ako/inset-releases/releases/download/v1.0.0-beta/Inset-1.0.0-beta-x64.AppImage
curl -LO https://github.com/kaorii-ako/inset-releases/releases/download/v1.0.0-beta/SHA256SUMS
sha256sum -c SHA256SUMS
chmod +x Inset-1.0.0-beta-x64.AppImage
./Inset-1.0.0-beta-x64.AppImage
```

Browsing works right away. For the AI features, open Settings: Inset checks your computer and offers one tested model.

| | You need |
| :-- | :-- |
| **Browsing** | 64-bit Linux on Intel or AMD, with unprivileged user namespaces for the sandbox |
| **AI features** | A 5.7 GB model file, and a graphics card with 8 GB of memory or 16 GB of main memory |

## Good to know

- This is a beta. Do not rely on it where a mistake would be dangerous.
- No outside expert has reviewed its security.
- There is no macOS or Windows version, no sync, no extensions, and no protected video such as Netflix.
- Some sites ask you to prove you are human, or refuse Inset. It does not disguise itself.
- Answers come from a local model and can be wrong.

This repository holds the releases and the signed update file. Inset is built with [Electron](https://www.electronjs.org), [llama.cpp](https://github.com/ggml-org/llama.cpp) and [other open work](THIRD-PARTY.txt).

<sub>The screenshots show the real app. The flight site is a local test page and nothing was bought. Wikipedia text is available under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</sub>
