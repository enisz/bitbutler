// What the demo server has. Runs in the page, before the app and before `demo-server.js`.
// Invented, and only names of freely available torrents: the pictures are public.
(() => {
  const KB = 1024;
  const MB = 1024 * KB;
  const GB = 1024 * MB;
  const HOUR = 3600;
  const DAY = 24 * HOUR;
  const PIECE = 4 * MB;
  const now = Math.floor(Date.now() / 1000);

  const TRACKERS = {
    ubuntu: 'https://tracker.example.org/announce',
    open: 'https://open.example.com/announce',
    linux: 'https://torrents.example.net/announce',
  };

  // Size in GB, speeds in bytes per second, ages in seconds. Without a state it seeds, and uploads
  // if it has an upload speed.
  const ROWS = [
    {
      name: 'ubuntu-26.10-desktop-amd64.iso',
      size: 6.31,
      progress: 0.657,
      state: 'downloading',
      down: 3.8 * MB,
      up: 212 * KB,
      ratio: 0.04,
      tracker: 'ubuntu',
      age: 50 * 60,
      note: 'For the new laptop',
    },
    {
      name: 'ubuntu-26.04.1-live-server-amd64.iso',
      tags: 'lts',
      size: 2.74,
      progress: 0.84,
      state: 'downloading',
      down: 1.7 * MB,
      up: 96 * KB,
      ratio: 0.06,
      tracker: 'ubuntu',
      age: 2 * HOUR,
    },
    {
      name: 'kubuntu-26.04.1-desktop-amd64.iso',
      tags: 'lts',
      size: 4.52,
      progress: 0,
      state: 'queuedDL',
      ratio: 0,
      tracker: 'ubuntu',
      age: 2.2 * HOUR,
      idle: 2.2 * HOUR,
    },
    {
      name: 'archlinux-2027.01.01-x86_64.iso',
      size: 1.42,
      up: 640 * KB,
      ratio: 1.92,
      tracker: 'linux',
      age: DAY,
    },
    {
      name: 'Tears of Steel (2012) 2160p',
      category: 'Movies',
      tags: 'open movie',
      size: 6.2,
      progress: 0.12,
      state: 'stoppedDL',
      ratio: 0,
      tracker: 'open',
      age: 4 * DAY,
      idle: 3 * DAY,
    },
    {
      name: 'europe-latest.osm.pbf',
      category: 'Archive',
      size: 30.4,
      progress: 0.04,
      state: 'stalledDL',
      ratio: 0,
      tracker: 'open',
      age: 9 * DAY,
      idle: 3 * DAY,
    },
    {
      name: 'ubuntu-26.04.1-desktop-amd64.iso',
      tags: 'lts, keep',
      size: 6.07,
      up: 1.3 * MB,
      ratio: 3.42,
      tracker: 'ubuntu',
      age: 21 * DAY,
    },
    {
      name: 'ubuntu-24.04.4-desktop-amd64.iso',
      tags: 'lts',
      size: 6.2,
      up: 410 * KB,
      ratio: 5.17,
      tracker: 'ubuntu',
      age: 66 * DAY,
    },
    {
      name: 'ubuntu-24.04.4-live-server-amd64.iso',
      tags: 'lts',
      size: 3.18,
      ratio: 4.63,
      tracker: 'ubuntu',
      age: 67 * DAY,
      idle: 5 * HOUR,
    },
    {
      name: 'LibreOffice_26.2_Linux_x86-64_deb.tar.gz',
      category: 'Software',
      size: 0.2,
      ratio: 4.4,
      tracker: 'open',
      age: 95 * DAY,
      idle: 2 * DAY,
    },
    {
      name: 'debian-13.2.0-amd64-DVD-1.iso',
      tags: 'keep',
      size: 3.72,
      ratio: 6.12,
      tracker: 'linux',
      age: 128 * DAY,
      idle: 7 * HOUR,
    },
    {
      name: 'Big Buck Bunny (2008) 2160p',
      category: 'Movies',
      tags: 'open movie',
      size: 1.12,
      ratio: 3.05,
      tracker: 'open',
      age: 160 * DAY,
      idle: 4 * DAY,
    },
    {
      name: 'wikipedia_en_all_maxi_2026-02.zim',
      category: 'Archive',
      tags: 'keep',
      size: 111.3,
      ratio: 0.38,
      tracker: 'open',
      age: 225 * DAY,
      idle: 12 * DAY,
    },
    {
      name: 'Sintel (2010) 2160p',
      category: 'Movies',
      tags: 'open movie',
      size: 4.9,
      state: 'stoppedUP',
      ratio: 0.74,
      tracker: 'open',
      age: 262 * DAY,
      idle: 214 * DAY,
    },
    {
      name: 'FreeBSD-15.0-RELEASE-amd64-dvd1.iso',
      size: 4.4,
      progress: 0,
      state: 'missingFiles',
      ratio: 1.02,
      tracker: 'linux',
      age: 290 * DAY,
      idle: 40 * DAY,
    },
    {
      name: 'ubuntu-22.04.5-desktop-amd64.iso',
      tags: 'lts',
      size: 4.44,
      ratio: 7.81,
      tracker: 'ubuntu',
      age: 318 * DAY,
      idle: 203 * DAY,
    },
  ];

  // The visible columns of the list with their widths; they fill a window of 1600 pixels.
  const COLUMNS = {
    status_dot: 48,
    name: 320,
    note: 48,
    category: 116,
    tags: 170,
    size: 104,
    progress: 116,
    dlspeed: 168,
    upspeed: 148,
    ratio: 94,
  };

  const COLORS = {
    category_Linux: 'blue',
    category_Movies: 'purple',
    category_Archive: 'amber',
    category_Software: 'green',
    tag_lts: 'cyan',
    tag_keep: 'orange',
    'tag_open movie': 'pink',
  };

  /** The same numbers at every run. */
  const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const nextHex = random(7);
  const hash = () =>
    Array.from({ length: 40 }, () => Math.floor(nextHex() * 16).toString(16)).join('');

  const torrents = ROWS.map((row, index) => {
    const { name, category = 'Linux', tags = '', progress = 1, down = 0, up = 0, idle = 0 } = row;
    const state = row.state ?? (up ? 'uploading' : 'stalledUP');
    const size = Math.round(row.size * GB);
    const completed = Math.round(size * progress);
    const downloaded = state === 'missingFiles' ? size : completed;
    const uploaded = Math.round(downloaded * row.ratio);
    const folder = `/downloads/${category.toLowerCase()}`;
    const id = hash();
    return {
      hash: id,
      infohash_v1: id,
      infohash_v2: '',
      magnet_uri: `magnet:?xt=urn:btih:${id}`,
      name,
      category,
      tags,
      state,
      size,
      total_size: size,
      progress,
      completed,
      amount_left: size - completed,
      downloaded,
      downloaded_session: down ? downloaded : 0,
      uploaded,
      uploaded_session: Math.round(uploaded / 10),
      dlspeed: Math.round(down),
      upspeed: Math.round(up),
      ratio: row.ratio,
      eta: down ? Math.round((size - completed) / down) : 8640000,
      availability: state === 'stalledDL' ? 0.62 : progress === 1 || down ? 24.6 : 0,
      num_seeds: down ? 24 - index * 7 : 0,
      num_leechs: up ? 6 : 0,
      num_complete: 120,
      num_incomplete: 14,
      tracker: TRACKERS[row.tracker],
      trackers_count: 1,
      added_on: Math.round(now - row.age),
      completion_on: progress === 1 ? Math.round(now - row.age + Math.min(row.age / 2, HOUR)) : -1,
      last_activity: Math.round(now - idle),
      seen_complete: now - 60,
      time_active: Math.round(row.age),
      seeding_time: progress === 1 ? Math.round(row.age * 0.9) : 0,
      save_path: folder,
      download_path: '',
      content_path: `${folder}/${name}`,
      priority: progress < 1 && state !== 'missingFiles' ? index + 1 : 0,
      dl_limit: 0,
      up_limit: 0,
      max_ratio: -1,
      max_seeding_time: -1,
      max_inactive_seeding_time: -1,
      ratio_limit: -2,
      seeding_time_limit: -2,
      inactive_seeding_time_limit: -2,
      auto_tmm: false,
      seq_dl: false,
      f_l_piece_prio: false,
      force_start: false,
      super_seeding: false,
    };
  });

  /** 2: downloaded, 1: downloading, 0: missing. */
  const pieces = (torrent) => {
    const next = random(99);
    return Array.from({ length: Math.ceil(torrent.size / PIECE) }, () => {
      if (next() < torrent.progress) return 2;
      return torrent.dlspeed && next() < 0.03 ? 1 : 0;
    });
  };

  const properties = (torrent) => {
    const states = pieces(torrent);
    return {
      save_path: torrent.save_path,
      creation_date: torrent.added_on - 2 * DAY,
      created_by: 'mktorrent 1.1',
      comment: '',
      is_private: false,
      piece_size: PIECE,
      pieces_num: states.length,
      pieces_have: states.filter((state) => state === 2).length,
      total_size: torrent.size,
      total_wasted: 0,
      total_downloaded: torrent.downloaded,
      total_downloaded_session: torrent.downloaded_session,
      total_uploaded: torrent.uploaded,
      total_uploaded_session: torrent.uploaded_session,
      dl_limit: -1,
      up_limit: -1,
      dl_speed: torrent.dlspeed,
      dl_speed_avg: Math.round(torrent.dlspeed * 0.55),
      up_speed: torrent.upspeed,
      up_speed_avg: Math.round(torrent.upspeed * 0.45),
      share_ratio: torrent.ratio,
      eta: torrent.eta,
      time_elapsed: torrent.time_active,
      seeding_time: torrent.seeding_time,
      addition_date: torrent.added_on,
      completion_date: torrent.completion_on,
      last_seen: torrent.seen_complete,
      reannounce: 1260,
      nb_connections: torrent.num_seeds + torrent.num_leechs,
      nb_connections_limit: 100,
      seeds: torrent.num_seeds,
      seeds_total: torrent.num_complete,
      peers: torrent.num_leechs,
      peers_total: torrent.num_incomplete,
      infohash_v1: torrent.hash,
      infohash_v2: '',
    };
  };

  const files = (torrent) => [
    {
      index: 0,
      name: torrent.name,
      size: torrent.size,
      progress: torrent.progress,
      priority: 1,
      is_seed: torrent.progress === 1,
      piece_range: [0, Math.ceil(torrent.size / PIECE) - 1],
      availability: torrent.availability,
    },
  ];

  const trackers = (torrent) => [
    {
      url: torrent.tracker,
      status: 2,
      tier: 0,
      num_peers: 50,
      num_seeds: torrent.num_complete,
      num_leeches: torrent.num_incomplete,
      num_downloaded: 900,
      msg: '',
    },
  ];

  const savedFilter = (id, name, content) => ({
    id,
    name,
    updatedAt: 1,
    content: {
      search: '',
      statusKeys: [],
      trackers: [],
      savePaths: [],
      categories: [],
      tags: [],
      special: null,
      added: null,
      sort: { key: 'added_on', desc: true },
      group: null,
      ...content,
    },
  });

  const categories = [...new Set(torrents.map((torrent) => torrent.category))].sort();

  window.__demoData = {
    torrents,
    pieces,
    properties,
    files,
    trackers,
    categories: Object.fromEntries(
      categories.map((name) => [name, { name, savePath: `/downloads/${name.toLowerCase()}` }]),
    ),
    tags: ['keep', 'lts', 'open movie'],
    totals: {
      connection_status: 'connected',
      dht_nodes: 342,
      free_space_on_disk: 412.6 * GB,
      dl_info_data: 38.4 * GB,
      up_info_data: 61.2 * GB,
      alltime_dl: 1840 * GB,
      alltime_ul: 3110 * GB,
      global_ratio: '1.69',
    },
    limits: {
      normal: { download: 0, upload: 10 * MB },
      alternative: { download: 2 * MB, upload: 1 * MB },
    },
    /** What differs from `preferences.json`, the defaults of qBittorrent 5.1.4. */
    preferences: {
      save_path: '/downloads',
      max_ratio_enabled: true,
      max_ratio: 10,
      up_limit: 10 * MB,
      alt_dl_limit: 2 * MB,
      alt_up_limit: MB,
    },
    /** The settings rows that belong to the server, by their names without its id. */
    serverSettings: {
      LabelColorsService: {
        colors: Object.fromEntries(
          Object.entries(COLORS).map(([label, color]) => [label, { color, updatedAt: 1 }]),
        ),
      },
      TorrentNotesService: {
        notes: Object.fromEntries(
          ROWS.flatMap(({ note }, index) =>
            note ? [[torrents[index].hash, { text: note, updatedAt: 1 }]] : [],
          ),
        ),
      },
      SavedFiltersService: {
        filters: [
          savedFilter('1', 'Ubuntu', { search: 'ubuntu' }),
          savedFilter('2', 'LTS', { tags: ['lts'] }),
          savedFilter('3', 'Open movies', { tags: ['open movie'] }),
        ],
      },
    },
    columns: COLUMNS,
  };
})();
