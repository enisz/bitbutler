---
name: bb-screenshot
description: Use when taking a picture of the BitButler interface - for the README, a pull request or the user - or when a change of the interface has to be looked at in the running app.
---

# Pictures of the interface

The scripts open the built interface in a headless Edge or Chrome. Its data comes from a demo server
that runs in the page in place of `window.bitbutler`, so neither Electron, Docker nor a qBittorrent is
needed. The states are fixed: one torrent has failed, one is stuck, one is at 65.7%.

They show what was built last: run `npm run build` after every change, and after switching branches.

## The README

```bash
npm run build
node .claude/skills/bb-screenshot/scripts/readme.mjs
```

This overwrites the four pictures in `readme/`; with a folder as its argument it writes them there
instead. Look at all four, and show them to the user before committing them.

The pictures are public. Use only invented data and freely available torrents, several Ubuntu images
among them, and never a picture of a real server.

## One picture

```bash
node .claude/skills/bb-screenshot/scripts/shoot.mjs <file.png> [options]
```

| Option               | Meaning                                                               |
| -------------------- | --------------------------------------------------------------------- |
| `--view <view>`      | `torrent-list` (default), `overview`, `rss` or `settings/<pane>`      |
| `--details <name>`   | Opens the details of the torrent whose name contains this             |
| `--click <selector>` | Clicks the first visible match; may be repeated, in order             |
| `--hover <selector>` | Moves the mouse there at the end, for tooltips and hover styles       |
| `--phone`            | The layout of the Android app, 412x895 in triple resolution           |
| `--size <w>x<h>`     | Size of the window, 1600x900 by default                               |
| `--scale <n>`        | Pixels per point, 1.5 by default                                      |
| `--lang <us or hu>`  | Language, `us` by default                                             |
| `--theme <family>`   | One of `THEME_FAMILIES` in `theme.service.ts`, `bitbutler` by default |
| `--mode <mode>`      | `dark` (default) or `light`                                           |

Write into the scratchpad, then open the file with the Read tool: a picture that nobody looked at
proves nothing. The script prints the errors of the page and then ends with exit code 1.

For more steps than this, write a script that imports `launch` from `app.mjs`, as `readme.mjs` does.
`page.run(expression)` evaluates in the page, and `window.__demo` there is the state of the server.
Always end with `app.close()`.

`BB_BROWSER` is the path of the browser, if it is not found.

## When something is missing

- "Not known by the demo server" lists the calls that got an empty answer. If the picture needs one
  of them, add it to `demo-server.js`; the shape is in `packages/shared/src/qb.types.ts` and
  `ipc.types.ts`.
- `preferences.json` has the defaults of a fresh qBittorrent 5.1.4, for the panes of the settings.
- Torrents, categories, colors, notes, saved filters and the columns of the list are in
  `demo-data.js`. The list has as many rows as fit without a scrollbar.

## When to use a real qBittorrent

The demo server only repeats what we believe about qBittorrent. Whether the server really behaves
that way is tried on a container that is thrown away:

```bash
docker run -d --rm --name bb-check lscr.io/linuxserver/qbittorrent:5.1.4
docker logs bb-check   # the temporary password of admin; it takes a few seconds
docker exec bb-check curl -s -H "Referer: http://localhost:8080" http://localhost:8080/api/v2/...
docker rm -f bb-check
```

Try it with the version in the README and with `latest`. Use a name of your own, publish no port that
is not needed, and leave the other containers alone: they are the user's.
