# VANTA: The Invitation

An ARG prologue by μLearn. You receive an invitation code, install VANTA (a full desktop browser built with Tauri and React), and something else is already inside it.

## Download

Get the latest build for your system from [Releases](https://github.com/tejaskm-dev/vanta-browser/releases/latest):

| System | File | Updates itself |
|---|---|---|
| macOS (Apple Silicon) | `VANTA_*_aarch64.dmg` | Yes |
| macOS (Intel) | `VANTA_*_x64.dmg` | Yes |
| Windows | `VANTA_*_x64-setup.exe` | Yes |
| Ubuntu / Linux | `VANTA_*_amd64.AppImage` | Yes |
| Ubuntu / Debian | `VANTA_*_amd64.deb` | Yes (asks for your password) |
| Fedora | `VANTA-*.x86_64.rpm` | Yes (asks for your password) |

When a new version is released, VANTA shows **Update now** or **Remind me later**. Update now downloads it, installs it and restarts VANTA.

The builds are not signed with an Apple or Microsoft certificate yet:

- **macOS:** the first time, right-click VANTA in Applications and choose Open. If macOS says the app is damaged, run `xattr -dr com.apple.quarantine /Applications/VANTA.app`.
- **Windows:** if SmartScreen appears, choose More info, then Run anyway.
- **Ubuntu (AppImage):** `chmod +x VANTA_*.AppImage`, then run it. AppImages need FUSE: `sudo apt install libfuse2` on 22.04, `sudo apt install libfuse2t64` on 24.04 and later.
- **Ubuntu (.deb):** `sudo apt install ./VANTA_*_amd64.deb`. If a video won't play, `sudo apt install gstreamer1.0-libav`.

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

GitHub Actions builds every system, signs the update files and publishes the release. Installed copies pick it up on their next check.
