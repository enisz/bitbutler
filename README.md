<p align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="readme/logo-dark.svg" />
  <img src="readme/logo-light.svg" alt="BitButler logo" />
</picture>
</p>

<div align="center">

# BitButler

_The digital butler for your torrents._

[![Version](https://img.shields.io/github/v/release/enisz/bitbutler?style=flat-square&color=blue&label=version&logo=github)](https://github.com/enisz/bitbutler/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/enisz/bitbutler/total?style=flat-square&color=orange&logo=instacart&logoColor=white)](https://github.com/enisz/bitbutler/releases)
[![License](https://img.shields.io/github/license/enisz/bitbutler?style=flat-square&color=green)](https://github.com/enisz/bitbutler/blob/main/LICENSE)

### A clean, simple, and modern way to manage your qBittorrent-nox servers.

</div>

![Main View](readme/overview.png)

BitButler is a desktop remote client specifically designed to connect to and manage **qBittorrent-nox** instances. Instead of dealing with clunky web interfaces or browser tabs, BitButler gives you a dedicated, professional space to keep your downloads organized.

![Torrent Detail View](readme/torrent-details.png)

It’s fast, it’s modern, and it works where you do.

## Compatibility

BitButler supports **qBittorrent v4.1.0 - v5.1.4**. Version 5.1.4 has been tested against a real server.

Newer releases may work too, but they have not been tested.

## Table of Contents

<!-- toc -->

- [The Story Behind BitButler](#the-story-behind-bitbutler)
- [Why use BitButler?](#why-use-bitbutler)
- [Tech Stack](#tech-stack)
- [Localization](#localization)
  - [Help the Butler Learn!](#help-the-butler-learn)
- [Quick Start](#quick-start)
- [For the Developers](#for-the-developers)
  - [Prerequisites](#prerequisites)
  - [Setup](#setup)
  - [Building the App](#building-the-app)
- [Community & Support](#community--support)

<!-- tocstop -->

## The Story Behind BitButler

BitButler is a hobby project born out of personal necessity. For years, I used Transmission paired with "Transmission Remote GUI" desktop client. When I eventually made the switch to qBittorrent, I really missed having a snappy, dedicated desktop application to manage my remote server.

I built BitButler to fill that gap: to give qBittorrent-nox users a fast, native-feeling desktop client that doesn't rely on keeping a web UI open in a browser tab.

## Why use BitButler?

- **Clean & Modern:** A fresh interface built for the modern desktop.
- **Fast Management:** Quickly sort through hundreds of torrents, filter by state, and manage your queue without the lag.
- **Always Ready:** As a standalone app, it’s always just an `Alt+Tab` away.
- **Safe & Private:** Your server credentials and data stay on your machine. BitButler talks directly to your server and keeps things secure.
- **Multi-language Support:** Use the app in your native tongue (currently supporting English and Hungarian).
- **Overview:** See what needs attention, what takes the space and what has been idle for a long time.
- **Multiple Servers:** Save several qBittorrent-nox servers and switch between them.
- **Full Torrent Control:** Pick files and priorities when adding a torrent, manage tags, categories, share limits and transfer limits, and inspect trackers and peers.
- **Server Settings:** Change qBittorrent's bandwidth, queue, seeding and storage preferences from the app.
- **Export & Import:** Move torrents between servers, or back up and restore the app configuration.
- **Make It Yours:** A range of color themes with light and dark modes, and a configurable torrent grid and status bar.
- **Desktop Integration:** Open `.torrent` files directly, use the tray icon and get notifications. Some builds can also update themselves.

## Tech Stack

| Tool               | Purpose                 | Badge                                                                                                                        |
| :----------------- | :---------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| **Angular**        | Frontend Framework      | ![Angular](https://img.shields.io/badge/Angular-v22.1.3-DD0031?style=flat-square&logo=angular&logoColor=white)               |
| **Electron**       | Desktop Shell           | ![Electron](https://img.shields.io/badge/Electron-v43.4.1-47848F?style=flat-square&logo=electron&logoColor=white)            |
| **better-sqlite3** | Local Database (SQLite) | ![better-sqlite3](https://img.shields.io/badge/better--sqlite3-v13.0.3-003B57?style=flat-square&logo=sqlite&logoColor=white) |
| **ag-Grid**        | Data Management         | ![ag-Grid](https://img.shields.io/badge/ag--Grid-v36.1.0-2185d0?style=flat-square&logo=google-sheets&logoColor=white)        |
| **TypeScript**     | Logic & Types           | ![TypeScript](https://img.shields.io/badge/TypeScript-v6.0.3-3178C6?style=flat-square&logo=typescript&logoColor=white)       |

## Localization

BitButler speaks multiple languages! Currently:

- 🇺🇸 **English** (`us.json`)
- 🇭🇺 **Hungarian** (`hu.json`)

### Help the Butler Learn!

Want to see BitButler in your language? We make it easy to contribute. Language files are located in `packages/app/public/i18n/`. Start by copying `us.json` to a new file and translating the values; a few code changes register the new language.

Check our [Contributing Guide](.github/CONTRIBUTING.md) for more details on how to submit a new language.

## Quick Start

1.  **Download & Install:** Grab the [latest version](https://github.com/enisz/bitbutler/releases/latest) from the Releases page. You can find multiple formats depending on your preference:
    - **Windows:** Setup (`.exe`), Portable (`.exe`), or Archive (`.zip`)
    - **Linux:** AppImage, `.deb`, `.rpm`, `.snap`, or `.tar.gz`
    - **Android 8 or newer:** `.apk`
2.  **Connect:** Enter your qBittorrent-nox server's IP address and credentials.
3.  **Manage:** Start organizing your torrents immediately.

Note: On Windows, you may see a "Windows protected your PC" warning. This is because the app is not signed with an expensive developer certificate. You can click "More info" and then "Run anyway" to start the Butler.

On Android, open the downloaded `.apk` on your phone. The first time, Android asks you to allow your browser or file manager to install apps. After that BitButler finds and downloads new versions itself, under Settings > Updates.

## For the Developers

If you're a developer and want to play with the code or build a custom version:

### Prerequisites

- **Node.js** 22.22.3+, 24.15.0+ or 26+ (the versions the Angular CLI supports). Version 24, set in `.nvmrc`, is recommended.
- **npm**
- _(Linux Only)_: `rpm` tools installed (`sudo apt-get install rpm`) to build the `.rpm` package.
- _(Windows Only)_: a working native build toolchain for `better-sqlite3`, which compiles from source via `node-gyp` when no prebuilt binary matches your Node.js version. Without it, `npm ci`/`npm install` fails with an error like `missing any VC++ toolset`. Install:
  - **Python** 3.x
  - **Visual Studio Build Tools 2022**, with the **Desktop development with C++** workload selected (this pulls in the MSVC v143 build tools and the Windows 10/11 SDK - installing Build Tools alone is not enough)

  Verify the C++ toolset is present with:

  ```powershell
  & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  ```

  If this returns no output, open the Visual Studio Installer, choose **Build Tools 2022 → Modify**, and add the **Desktop development with C++** workload.

### Setup

```bash
# Clone the repo
git clone https://github.com/enisz/bitbutler.git

# (Optional) Use the project's Node.js version via nvm
nvm use

# Install dependencies
npm install

# Run in development mode
npm start

```

### Building the App

Our build scripts automatically compile the Angular UI and package the Electron app into multiple distribution formats.

```bash
# Windows (Builds NSIS Installer, Portable, and ZIP)
npm run dist:win

# Linux (Builds AppImage, DEB, RPM, Snap, and Tarball)
npm run dist:linux

```

## Community & Support

BitButler is an open-source project. If you have an idea for a feature or found something that isn't working quite right, feel free to open an issue or submit a pull request. I would love to hear how people use the "Butler."

_Built with ❤️ for the community._
