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

![The torrent list](readme/torrent-list.png)

BitButler is a remote client for **qBittorrent-nox**, for Windows, Linux and Android. Instead of a web interface in a browser tab, it gives your servers an app of their own, on your desk and in your pocket.

## Compatibility

BitButler works with **qBittorrent v4.1.0 or newer**. It is developed and tested with 5.1.4, and it has been tried with 5.2.3.

## Table of Contents

<!-- toc -->

- [The Story Behind BitButler](#the-story-behind-bitbutler)
- [What can it do?](#what-can-it-do)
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

BitButler is a hobby project born out of personal necessity. For years, I used Transmission paired with the "Transmission Remote GUI" desktop client. When I eventually made the switch to qBittorrent, I really missed having a snappy, dedicated desktop application to manage my remote server.

I built BitButler to fill that gap: to give qBittorrent-nox users a fast, native-feeling client that doesn't rely on keeping a web UI open in a browser tab. Since version 3 the same app runs on Android too.

## What can it do?

### Find your way in a long list

- **Table or cards:** sort, filter, search and choose the columns you need.
- **Saved filters:** keep a filter under a name, with its order and grouping, and get it back with one click.
- **Groups:** split the list by category, tracker, state or tag.
- **Notes and colors:** write a note to a torrent, and give your tags and categories colors.

### Look after your torrents

![The details of a torrent](readme/torrent-details.png)

- **Adding:** drop files and links on the window, pick the files and their priorities, and set the category, the tags and the folder in advance.
- **Details:** follow the pieces, files, trackers, peers and HTTP sources of a torrent.
- **Changes:** edit trackers and HTTP sources, rename files, add or ban peers, and set share and transfer limits.
- **Properties:** select any number of torrents to see what they add up to: space, ratio, states, trackers, folders and file types.

### See what matters

![The overview of a server](readme/overview.png)

- **Overview:** live speeds with a graph, what needs attention, what takes the space, how your trackers are doing and what has been idle for a long time.
- **RSS:** read the feeds of qBittorrent, and set up watches that download what you are waiting for. BitButler shows what a watch matches before you turn it on.
- **Notifications:** hear about it when a download has finished or something went wrong.

### Run the server

- **Settings:** connection, speed, queue, seeding, BitTorrent and storage settings of qBittorrent, with a search that finds them.
- **Server log:** what qBittorrent has logged, and the peers it has banned.
- **Several servers:** save them all and switch between them.
- **Export and import:** move torrents between servers, or back up the app's own settings.

### Take it with you

<p align="center">
  <img src="readme/phone.png" alt="The torrent list on a phone" width="300" />
</p>

- **On Android:** the same features in a layout made for phones and tablets. Open or share a `.torrent` file or a magnet link, and BitButler adds it.
- **On the desktop:** it opens `.torrent` files, waits in the tray and is always just an `Alt+Tab` away.
- **Your style:** 14 color themes, each light and dark.

### Your data stays yours

BitButler talks directly to your server, with nothing in between. Your passwords are stored encrypted on your device. Your notes, saved filters and colors stay there too, unless you choose to keep them on the server so that all your devices share them (qBittorrent 5.2 or newer).

## Localization

BitButler speaks multiple languages! Currently:

- 🇺🇸 **English** (`us.json`)
- 🇭🇺 **Hungarian** (`hu.json`)

### Help the Butler Learn!

Want to see BitButler in your language? We make it easy to contribute. Language files are located in `packages/app/public/i18n/`. Start by copying `us.json` to a new file and translating the values; a few code changes register the new language.

Check our [Contributing Guide](.github/CONTRIBUTING.md) for more details on how to submit a new language.

## Quick Start

1.  **Download & Install:** Grab the [latest version](https://github.com/enisz/bitbutler/releases/latest) from the Releases page:

    | System                 | Updates itself           | You install the new version         |
    | ---------------------- | ------------------------ | ----------------------------------- |
    | **Windows**            | Setup (`.exe`)           | Portable (`.exe`), Archive (`.zip`) |
    | **Linux**              | AppImage, `.deb`, `.rpm` | `.snap`, `.tar.gz`                  |
    | **Android 8 or newer** | `.apk`                   |                                     |

2.  **Connect:** Enter your qBittorrent-nox server's address and credentials.
3.  **Manage:** Start organizing your torrents immediately.

**On Windows**, you may see a "Windows protected your PC" warning, because the app is not signed with an expensive developer certificate. Click "More info" and then "Run anyway" to start the Butler.

**On Android**, open the downloaded `.apk` on your phone. The first time, Android asks you to allow your browser or file manager to install apps. After that BitButler finds and downloads new versions itself, under Settings > Updates.

## For the Developers

If you're a developer and want to play with the code or build a custom version:

### Prerequisites

- **Node.js** 22.22.3+, 24.15.0+ or 26+ (the versions the Angular CLI supports). Version 24, set in `.nvmrc`, is recommended.
- **npm**
- _(Linux Only)_: `rpm` tools installed (`sudo apt-get install rpm`) to build the `.rpm` package.
- _(Windows Only)_: the C++ build tools. The database module `better-sqlite3` comes compiled, but installing it still runs `node-gyp`, which stops without them with an error like `missing any VC++ toolset`. Install:
  - **Python** 3.x
  - **Visual Studio Build Tools** 2022 or newer, with the **Desktop development with C++** workload selected (installing Build Tools alone is not enough)

  Verify the C++ toolset is present with:

  ```powershell
  & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  ```

  If this returns no output, open the Visual Studio Installer, choose **Modify** at the Build Tools, and add the **Desktop development with C++** workload.

### Setup

```bash
# Clone the repo
git clone https://github.com/enisz/bitbutler.git
cd bitbutler

# (Optional) Use the project's Node.js version via nvm
nvm use

# Install dependencies
npm ci

# Run in development mode
npm start

# The same with the layout of a phone or a tablet, in a window on the desktop
npm run start:phone
npm run start:tablet
```

Before you send a change, please read the [Contributing Guide](.github/CONTRIBUTING.md).

### Building the App

Our build scripts automatically compile the Angular UI and package the Electron app into multiple distribution formats.

```bash
# Windows (Builds NSIS Installer, Portable, and ZIP)
npm run dist:win

# Linux (Builds AppImage, DEB, RPM, Snap, and Tarball)
npm run dist:linux

# Android (Builds the APK of BitButler Developer, needs Docker)
npm run dist:android
```

The Android build runs in a Docker container, so you need neither Java nor the Android SDK. The first run downloads what it needs, about 2 GB on the disk. "BitButler Developer" is a separate app beside the released one, and it does not update itself.

## Community & Support

BitButler is an open-source project. If you have an idea for a feature or found something that isn't working quite right, feel free to open an issue or submit a pull request. The [Contributing Guide](.github/CONTRIBUTING.md) tells how. I would love to hear how people use the "Butler."

_Built with ❤️ for the community._
