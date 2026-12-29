import { stateKind } from './state-kind';

describe('stateKind', () => {
  it('groups qBittorrent states into a short label kind', () => {
    expect(stateKind('downloading')).toBe('downloading');
    expect(stateKind('forcedDL')).toBe('downloading');
    expect(stateKind('uploading')).toBe('seeding');
    expect(stateKind('stalledUP')).toBe('seeding');
    expect(stateKind('pausedDL')).toBe('stopped');
    expect(stateKind('stoppedUP')).toBe('stopped');
    expect(stateKind('stalledDL')).toBe('stalled');
    expect(stateKind('queuedDL')).toBe('queued');
    expect(stateKind('checkingUP')).toBe('checking');
    expect(stateKind('error')).toBe('error');
    expect(stateKind('missingFiles')).toBe('error');
    expect(stateKind('metaDL')).toBe('other');
  });
});
