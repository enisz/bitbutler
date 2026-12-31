import {
  inNewTiers,
  isTrackerAddress,
  maskTracker,
  newTrackers,
  trackerChanges,
  trackerHost,
  trackerSource,
} from './trackers';

describe('trackers', () => {
  it('knows DHT, PeX and LSD from real trackers', () => {
    expect(trackerSource('** [DHT] **')).toBe('DHT');
    expect(trackerSource('udp://a.example:1/announce')).toBeNull();
  });

  it.each([
    ['http://a.example/announce', true],
    ['UDP://a.example:6969', true],
    ['wss://a.example', true],
    ['ftp://a.example/', false],
    ['a.example/announce', false],
    ['http://a.example/x y', false],
    ['http://', false],
  ])('%s is an address: %s', (text, valid) => expect(isTrackerAddress(text)).toBe(valid));

  it('takes the host, or the text when it is no address', () => {
    expect(trackerHost('udp://Tracker.Example:1/announce')).toBe('tracker.example');
    expect(trackerHost('nonsense')).toBe('nonsense');
  });

  it('finds the new ones, each once, whatever the spelling', () => {
    expect(
      newTrackers(
        ['udp://A.example:1/x', 'http://b.example'],
        [
          'udp://a.example:1/x',
          'http://b.example:80/',
          'udp://c.example:1',
          'udp://C.example:1',
          'x',
        ],
      ),
    ).toEqual(['udp://c.example:1']);
  });

  it('a public torrent only gets more trackers', () => {
    expect(trackerChanges(['http://a.example/1'], ['http://a.example/2'], false)).toEqual({
      replace: [],
      add: ['http://a.example/2'],
    });
  });

  it('in a private torrent an address of the same host replaces the old one, once', () => {
    expect(
      trackerChanges(
        ['http://a.example/1', 'http://b.example/1'],
        ['http://a.example/2', 'http://a.example/3', 'http://c.example/1'],
        true,
      ),
    ).toEqual({
      replace: [{ from: 'http://a.example/1', to: 'http://a.example/2' }],
      add: ['http://a.example/3', 'http://c.example/1'],
    });
  });

  it('does not replace an address that the file has too', () => {
    const known = ['http://a.example/1'];
    expect(trackerChanges(known, [...known, 'http://a.example/2'], true)).toEqual({
      replace: [],
      add: ['http://a.example/2'],
    });
  });

  it('puts new trackers in tiers of their own after the present ones', () => {
    expect(inNewTiers(['a', 'b'], [{ tier: -1 }, { tier: 1 }])).toEqual(['', '', 'a', '', 'b']);
    expect(inNewTiers(['a'], [])).toEqual(['a']);
  });

  it('hides passkeys in the path and in the query, not the host', () => {
    expect(maskTracker('https://a-very-long-host-name.example/0123456789abcdef4f2a/announce')).toBe(
      'https://a-very-long-host-name.example/••••4f2a/announce',
    );
    expect(maskTracker('https://a.example/announce?passkey=0123456789abcdef91c7')).toBe(
      'https://a.example/announce?passkey=••••91c7',
    );
  });
});
