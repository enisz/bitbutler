// Opens the built interface with the demo server in a headless browser.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const root = join(here, '../../../..');
const dist = join(root, 'dist/bitbutler/browser');

/** Every column of the torrent list. */
const COLUMNS = [
  ...readFileSync(join(root, 'packages/app/src/app/pages/main/grid/grid.lib.ts'), 'utf8').matchAll(
    /colId: '(\w+)'/g,
  ),
].map(([, colId]) => colId);

const PREFERENCES = JSON.parse(readFileSync(join(here, 'preferences.json'), 'utf8'));

const MIME = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

const BROWSERS = [
  process.env.BB_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The first truthy result of `check`. */
async function until(what, check, timeout = 15_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await sleep(100);
  }
  throw new Error(`Waited ${timeout / 1000} seconds for ${what}`);
}

async function serveApp() {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = join(
      dist,
      normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname)),
    );
    if (!file.startsWith(dist) || !existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    response.end(readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

/** The DevTools protocol of the first tab. */
async function connect(port) {
  const tab = await until('a tab', async () => {
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return tabs.find(({ type }) => type === 'page');
  });
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let lastId = 0;
  const waiting = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const { id, error, result, method, params } = JSON.parse(data);
    if (id) {
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      if (error) reject(new Error(error.message));
      else resolve(result);
    } else if (method === 'Runtime.exceptionThrown') {
      const { exception, text } = params.exceptionDetails;
      errors.push(exception?.description ?? text);
    } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      errors.push(params.args.map((arg) => arg.value ?? arg.description).join(' '));
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      waiting.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  return { send, errors };
}

/** Starts the browser. `close()` ends it and removes its profile. */
export async function launch() {
  if (!existsSync(join(dist, 'index.html')))
    throw new Error('There is no built interface. Run `npm run build` first.');
  const browser = BROWSERS.find((path) => path && existsSync(path));
  if (!browser) throw new Error('No Edge or Chrome found. Set BB_BROWSER to the path of one.');

  const server = await serveApp();
  const profile = mkdtempSync(join(tmpdir(), 'bb-screenshot-'));
  const child = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--force-color-profile=srgb',
      '--no-first-run',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const ended = new Promise((resolve) => child.once('exit', resolve));
  const stop = async () => {
    server.close();
    server.closeAllConnections();
    await Promise.race([ended, sleep(5000)]);
    child.kill();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };

  try {
    const portFile = join(profile, 'DevToolsActivePort');
    const port = await until(
      'the browser',
      () => existsSync(portFile) && readFileSync(portFile, 'utf8').split('\n')[0],
    );
    const { send, errors } = await connect(port);
    await send('Page.enable');
    await send('Runtime.enable');
    const url = `http://127.0.0.1:${server.address().port}/`;
    const close = async () => {
      await send('Browser.close').catch(() => {});
      await stop();
    };
    return { open: opener(send, errors, url), close };
  } catch (error) {
    child.kill();
    await stop();
    throw error;
  }
}

function opener(send, errors, url) {
  let script;

  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };

  /**
   * Signs in to the demo server and waits for the view.
   * @param view `torrent-list`, `overview` or `rss`, or a path such as `settings/appearance`
   * @param theme one of `THEME_FAMILIES`
   */
  return async function open({
    view = 'torrent-list',
    phone = false,
    width = phone ? 412 : 1600,
    height = phone ? 895 : 900,
    scale = phone ? 3 : 1.5,
    lang = 'us',
    theme = 'bitbutler',
    mode = 'dark',
  } = {}) {
    const isMain = ['torrent-list', 'overview', 'rss'].includes(view);
    const startView = isMain ? view : 'torrent-list';
    errors.length = 0;
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: scale,
      mobile: phone,
    });
    await send('Emulation.setTouchEmulationEnabled', { enabled: phone });
    await send('Emulation.setScrollbarsHidden', { hidden: phone });
    if (script) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
    const options = {
      view: startView,
      phone,
      lang,
      theme,
      mode,
      columns: COLUMNS,
      preferences: PREFERENCES,
    };
    ({ identifier: script } = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: [
        `window.__demoOptions = ${JSON.stringify(options)};`,
        readFileSync(join(here, 'demo-data.js'), 'utf8'),
        readFileSync(join(here, 'demo-server.js'), 'utf8'),
      ].join('\n'),
    }));
    // Another address every time: only the part after the # would not load the page again.
    await send('Page.navigate', { url: `${url}?${Date.now()}` });

    const settled = (path) =>
      until(path, () =>
        run(`location.hash === '#/pages/${path}' && !document.querySelector('ngb-modal-window')
            && document.fonts.status === 'loaded'`).catch(() => false),
      );
    await settled(startView);
    if (!isMain) {
      await run(`location.hash = '#/pages/${view}'`);
      await settled(view);
    }
    await sleep(1000);

    /** The middle of the first element of the selector that has the text, scrolled into view. */
    const find = (selector, text = '') =>
      until(`${selector} ${text}`.trim(), () =>
        run(`(() => {
          const element = [...document.querySelectorAll(${JSON.stringify(selector)})]
            .find((e) => e.checkVisibility() && e.textContent.includes(${JSON.stringify(text)}));
          if (!element) return null;
          element.scrollIntoView({ block: 'nearest' });
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x: x + width / 2, y: y + height / 2 };
        })()`),
      );

    const click = async (selector, { text, count = 1, button = 'left' } = {}) => {
      const point = await find(selector, text);
      if (phone) {
        // As a finger does it: the app tells touch and mouse apart.
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        for (let clickCount = 1; clickCount <= count; clickCount++)
          for (const type of ['mousePressed', 'mouseReleased'])
            await send('Input.dispatchMouseEvent', { type, ...point, button, clickCount });
      }
      await sleep(800);
    };

    return {
      run,
      click,
      /** Moves the mouse there, for what shows on hover. */
      hover: async (selector, { text } = {}) => {
        const point = await find(selector, text);
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
        await sleep(800);
      },
      /** Opens the details of the torrent whose name contains the text. */
      details: async (name) => {
        if (phone) await click('.bb-item .bb-name', { text: name });
        else await click('.ag-cell[col-id="name"]', { text: name, count: 2 });
        await until('the details', () => run(`!!document.querySelector('.bb-hero-pieces')`));
        await sleep(800);
      },
      shot: async (file) => {
        const { data } = await send('Page.captureScreenshot');
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      /** What went wrong in the page, and the calls that the demo server does not know. */
      problems: async () => ({
        errors: [...new Set(errors)],
        unknown: await run('window.__demo.unknown'),
      }),
    };
  };
}
