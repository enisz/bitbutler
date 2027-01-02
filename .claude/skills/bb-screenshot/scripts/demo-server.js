// `window.bitbutler` of a desktop or a phone that is connected to the demo server. Runs in the page,
// after `demo-data.js`, with what `openApp()` in `app.mjs` puts into `window.__demoOptions`.
// What the app calls and this does not know gets an empty answer, and its name goes into
// `window.__demo.unknown`.
(() => {
  const options = window.__demoOptions;
  const data = window.__demoData;
  const MB = 1024 * 1024;
  const POLL_MS = 2000;
  /** Polls before the page is shown, so that the graph of the speeds is full. */
  const HISTORY = 150;
  const SERVER_ID = 'demo';

  const server = {
    id: SERVER_ID,
    name: 'Demo server',
    host: 'demo.example.org',
    port: 443,
    protocol: 'https',
    username: 'admin',
    auto_login: true,
    has_password: true,
    created_at: '',
    export_available: 1,
    webapi_version: '2.11.4',
    qb_version: '5.1.4',
  };

  const byHash = Object.fromEntries(data.torrents.map((torrent) => [torrent.hash, torrent]));

  const settings = {
    GeneralSettingsService: {
      language: { language: options.lang },
      appearance: { family: options.theme, mode: options.mode },
      behavior: { startView: options.view },
    },
    TorrentListGridSettingsService: {
      // A column that is left out would be visible.
      columnState: [
        ...Object.entries(data.columns).map(([colId, width]) => ({ colId, width, hide: false })),
        ...options.columns
          .filter((colId) => !(colId in data.columns))
          .map((colId) => ({ colId, hide: true })),
      ],
    },
  };
  for (const [name, value] of Object.entries(data.serverSettings))
    settings[`${name}.${SERVER_ID}`] = value;

  const demo = (window.__demo = { unknown: [], alternative: false });
  const limits = () => (demo.alternative ? data.limits.alternative : data.limits.normal);

  let listener = () => {};
  let paused = false;
  let polls = 0;
  let timer;

  /** The sum of the torrents, with waves in the past that end at it. */
  const speed = (key, ...waves) => {
    const sum = data.torrents.reduce((total, torrent) => total + torrent[key], 0);
    const at = Math.min(polls - HISTORY, 0);
    const swing = waves.reduce(
      (total, [height, length]) => total + height * Math.sin(at / length),
      0,
    );
    return Math.round(sum + (at / (at - 8)) * swing * MB);
  };

  const poll = () => {
    const full = polls === 0;
    polls++;
    const { download, upload } = limits();
    listener({
      type: 'maindata',
      serverId: SERVER_ID,
      data: {
        rid: polls,
        full_update: full,
        ...(full && { torrents: byHash, categories: data.categories, tags: data.tags }),
        server_state: {
          ...(full && data.totals),
          dl_info_speed: speed('dlspeed', [1.3, 14], [0.6, 4.1]),
          up_info_speed: speed('upspeed', [0.5, 9], [0.25, 3.7]),
          dl_rate_limit: download,
          up_rate_limit: upload,
          use_alt_speed_limits: demo.alternative,
        },
      },
    });
  };

  const pollHistory = () => {
    const realNow = Date.now;
    const now = realNow();
    for (let i = 0; i < HISTORY; i++) {
      Date.now = () => now - (HISTORY - i) * POLL_MS;
      poll();
    }
    Date.now = realNow;
  };

  /** Any path of names is a function: `calls` has the known ones, `other` gets the rest. */
  const api = (calls, other) => {
    const node = (path) =>
      new Proxy(() => {}, {
        // `then` would make a promise of it.
        get: (_, key) =>
          typeof key === 'symbol' || key === 'then' ? undefined : node([...path, key]),
        apply: (_, __, args) => {
          const name = path.join('.');
          return name in calls ? calls[name](...args) : other(name, path.at(-1));
        },
      });
    return (first) => node([first]);
  };

  const unknown = (name) => {
    if (!demo.unknown.includes(name)) demo.unknown.push(name);
  };

  const qbCalls = {
    'qb.auth.login': () => ({ loggedIn: true }),
    'qb.app.version': () => server.qb_version,
    'qb.app.webapiVersion': () => server.webapi_version,
    'qb.app.preferences': () => ({ ...options.preferences, ...data.preferences }),
    'qb.clientData.load': () => ({}),
    'qb.poll.start': () => {
      if (polls === 0) pollHistory();
      clearInterval(timer);
      timer = setInterval(() => !paused && poll(), POLL_MS);
    },
    'qb.poll.stop': () => clearInterval(timer),
    'qb.poll.configure': (config) => {
      paused = config.paused;
    },
    'qb.transfer.speedLimitsMode': () => demo.alternative,
    'qb.transfer.toggleSpeedLimitsMode': () => {
      demo.alternative = !demo.alternative;
    },
    'qb.transfer.downloadLimit': () => limits().download,
    'qb.transfer.uploadLimit': () => limits().upload,
    'qb.torrents.categories': () => data.categories,
    'qb.torrents.tags': () => data.tags,
    'qb.torrents.info': (_, hash) => byHash[hash],
    'qb.torrents.properties': (_, hash) => data.properties(byHash[hash]),
    'qb.torrents.pieceStates': (_, hash) => data.pieces(byHash[hash]),
    'qb.torrents.files': (_, hash) => data.files(byHash[hash]),
    'qb.torrents.trackers': (_, hash) => data.trackers(byHash[hash]),
    'qb.torrents.webseeds': () => ({ seeds: [], editable: true }),
    'qb.rss.items': () => ({}),
    'qb.rss.rules': () => ({}),
  };
  const ok =
    (call) =>
    async (...args) => ({ ok: true, data: call(...args) });
  const qb = api(
    Object.fromEntries(Object.entries(qbCalls).map(([name, call]) => [name, ok(call)])),
    async (name) => {
      unknown(name);
      return { ok: true, data: [] };
    },
  );

  const rest = api(
    {
      'server.list': async () => [server],
      'server.getById': async () => server,
      'server.setActive': () => {},
      'settings.get': async ({ id }) => settings[id] ?? null,
      'settings.upsert': async ({ id, value }) => {
        settings[id] = value;
        return { ok: true };
      },
      'electron.checkForUpdate': async () => ({ hasUpdate: false }),
      'electron.isDev': async () => false,
      'electron.getPlatform': async () => 'win32',
      'localNetwork.getState': async () => 'granted',
      'torrentQueue.list': async () => [],
      'window.drainOpenFiles': async () => [],
      'window.drainOpenTorrents': async () => [],
      'window.drainOpenBbe': async () => [],
      'log.write': () => {},
      'view.setActive': () => {},
      'window.setOpenFilesEnabled': async () => {},
      'i18n.languageChanged': async () => {},
      'updater.getCapability': async () => ({ mode: 'self', installKind: 'nsis' }),
      'qbPoll.onEvent': (callback) => {
        listener = callback;
        return () => {};
      },
    },
    (name, method) => {
      // The events that nothing sends here.
      if (/^on[A-Z]/.test(method)) return () => {};
      unknown(name);
      return Promise.resolve(null);
    },
  );

  window.bitbutler = new Proxy(
    {},
    {
      get: (_, key) => {
        if (key === 'appPlatform') return options.phone ? 'mobile' : 'desktop';
        if (key === 'systemConfirmsCopy') return false;
        return key === 'qb' ? qb('qb') : rest(key);
      },
    },
  );
})();
