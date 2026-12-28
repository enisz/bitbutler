import { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faCircle,
  faCircleExclamation,
  faCircleInfo,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { QbLogEntry, QbLogMessageType } from '../../../models/qbittorrent.model';

export interface LogLevel {
  type: QbLogMessageType;
  id: 'normal' | 'info' | 'warning' | 'critical';
  labelKey: string;
  icon: IconDefinition;
}

const level = (type: QbLogMessageType, id: LogLevel['id'], icon: IconDefinition): LogLevel => ({
  type,
  id,
  icon,
  labelKey: `pages.settings.tab.server-log.level.${id}`,
});

export const LOG_LEVELS: readonly LogLevel[] = [
  level(QbLogMessageType.Normal, 'normal', faCircle),
  level(QbLogMessageType.Info, 'info', faCircleInfo),
  level(QbLogMessageType.Warning, 'warning', faTriangleExclamation),
  level(QbLogMessageType.Critical, 'critical', faCircleExclamation),
];

export function logLevel(type: QbLogMessageType): LogLevel {
  return LOG_LEVELS.find((candidate) => candidate.type === type) ?? LOG_LEVELS[0];
}

/** Older qBittorrent versions send milliseconds, newer ones seconds. */
export function toSeconds(timestamp: number): number {
  return timestamp > 1e11 ? Math.floor(timestamp / 1000) : timestamp;
}

export function filterLog(
  entries: QbLogEntry[],
  levels: ReadonlySet<QbLogMessageType>,
  text: string,
): QbLogEntry[] {
  const needle = text.trim().toLowerCase();
  if (!needle && levels.size === LOG_LEVELS.length) return entries;
  return entries.filter(
    (entry) =>
      levels.has(logLevel(entry.type).type) && entry.message.toLowerCase().includes(needle),
  );
}

// Only as a parameter with a value: the bare word "key" is in too many torrent names.
const SECRET = /\w*(?:key|pass|password|token|secret)=[^\s&'"]/i;

/** Whether a message seems to hold a secret, such as the passkey in an RSS address. */
export function mayHoldSecret(message: string): boolean {
  return SECRET.test(message);
}

/** Dragging over a text to select a part of it ends in a click, which must not copy it all. */
export function isSelectingText(): boolean {
  return !!window.getSelection()?.toString();
}
