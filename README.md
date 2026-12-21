# VANTA: The Invitation

An ARG prologue by μLearn. You receive an invitation code, install VANTA (a full desktop browser built with Tauri and React), and something else is already inside it.

## Download

Get the latest build for your computer from [Releases](https://github.com/tejaskm-dev/vanta-browser/releases/latest), then open it:

| Computer | File | Install |
|---|---|---|
| Mac with Apple silicon (M1 and later) | `VANTA_*_aarch64.dmg` | Open it, drag VANTA to Applications |
| Mac with Intel | `VANTA_*_x64.dmg` | Open it, drag VANTA to Applications |
| Windows (most PCs) | `VANTA_*_x64-setup.exe` | Open it: it installs and starts VANTA, no questions |
| Windows on ARM | `VANTA_*_arm64-setup.exe` | Same |
| Windows 32-bit | `VANTA_*_x86-setup.exe` | Same |
| Ubuntu, Debian, Mint (Intel/AMD) | `VANTA_*_amd64.deb` | Open it, click Install |
| Ubuntu, Debian (ARM, e.g. Raspberry Pi 5) | `VANTA_*_arm64.deb` | Open it, click Install |
| Fedora (Intel/AMD or ARM) | `VANTA-*.x86_64.rpm` / `VANTA-*.aarch64.rpm` | Open it, click Install |
| Any other Linux | `VANTA_*_amd64.AppImage` / `VANTA_*_aarch64.AppImage` | Make it executable, then run it |

Every version updates itself. When a new one is released, VANTA shows **Update now** or **Remind me later**; Update now downloads it, installs it and restarts VANTA (on Linux .deb and .rpm installs it asks for your password).

The builds aren't signed with an Apple or Microsoft certificate yet, so the first launch shows a warning:

- **macOS:** open VANTA once and close the warning. Then open System Settings → Privacy & Security, scroll down and click **Open Anyway** next to VANTA. If macOS says the app is damaged, run `xattr -dr com.apple.quarantine /Applications/VANTA.app`.
- **Windows:** if SmartScreen appears, click More info, then Run anyway.
- **Ubuntu (.deb):** if a video won't play, `sudo apt install gstreamer1.0-libav`.
- **AppImage:** `chmod +x VANTA_*.AppImage`, then run it. AppImages need FUSE: `sudo apt install libfuse2` on Ubuntu 22.04, `sudo apt install libfuse2t64` on 24.04 and later.

## Inside VANTA

Files, Terminal and Text Editor open in their own windows, like apps on a desktop. Opening a file opens it in the app for its type, each in a window of its own: pictures in Image Viewer, video and audio in Videos, PDFs in Document Viewer, text and code in Text Editor. Links opened from those windows go to the browser.

## Project

| Folder | What it is |
|---|---|
| `vanta/` | The VANTA browser: Rust (Tauri 2) and React 19 |
| `intro/` | The intro sequence (canvas and WebGL), imported by VANTA as `@intro` |
| `assets/`, `design/` | Generated art, mockups and component sheets |
| `docs/` | Planning notes |
| `archive/` | Earlier versions of the intro |

## Develop

Needs Node 20+, pnpm and Rust stable. On Linux, also the [Tauri system packages](https://v2.tauri.app/start/prerequisites/#linux).

```bash
cd vanta
pnpm install
pnpm tauri dev
```

Review switches for the web preview: `?step=code|name|import|setup`, `?stage=intro|browser`, `?noboot`. Setup is played once; Settings → Reset settings → Start over plays it again.

## Release

Bump `version` in `vanta/src-tauri/tauri.conf.json` and `vanta/package.json`, then push a tag:

```bash
git tag v0.2.0 && git push origin v0.2.0
```

GitHub Actions builds every system and processor, signs the update files, checks the Windows setup and the Linux packages install and start (Ubuntu 22.04 and 24.04, Intel and ARM), then publishes the release. Installed copies pick it up on their next check. From the Actions tab, Run workflow makes a private test build without publishing.

Adding an Apple Developer ID as repository secrets (see `.github/workflows/release.yml`) signs and notarizes the Mac builds, so they open without the warning.
