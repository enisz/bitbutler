/** The states of qBittorrent in a few groups, named by `pages.main.cards.state`. */
export type StateKind =
  | 'downloading'
  | 'seeding'
  | 'stopped'
  | 'stalled'
  | 'queued'
  | 'checking'
  | 'error'
  | 'other';

export function stateKind(state: string): StateKind {
  switch (state) {
    case 'downloading':
    case 'forcedDL':
      return 'downloading';
    case 'uploading':
    case 'forcedUP':
    case 'stalledUP':
      return 'seeding';
    case 'pausedDL':
    case 'pausedUP':
    case 'stoppedDL':
    case 'stoppedUP':
      return 'stopped';
    case 'stalledDL':
      return 'stalled';
    case 'queuedDL':
    case 'queuedUP':
      return 'queued';
    case 'checkingDL':
    case 'checkingUP':
    case 'checkingResumeData':
      return 'checking';
    case 'error':
    case 'missingFiles':
      return 'error';
    default:
      return 'other';
  }
}
