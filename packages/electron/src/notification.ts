import { type NativeImage, Notification, app, nativeImage, screen } from 'electron';
import path from 'node:path';

/** The size of the picture in a notification of Windows 11, before the scaling of the display. */
const WINDOWS_ICON_SIZE = 60;

function getNotificationIconPath(): string {
  if (app.isPackaged) return path.join(process.resourcesPath, 'bitbutler.png');
  return path.join(app.getAppPath(), 'packages', 'app', 'public', 'bitbutler.png');
}

/** Windows shrinks the picture without smoothing it, so it gets one in the size that it shows. */
function getNotificationIcon(): string | NativeImage {
  const file = getNotificationIconPath();
  if (process.platform !== 'win32') return file;
  const image = nativeImage.createFromPath(file);
  if (image.isEmpty()) return file;
  const width = Math.round(WINDOWS_ICON_SIZE * screen.getPrimaryDisplay().scaleFactor);
  return image.resize({ width, quality: 'best' });
}

export function notify(
  title: string,
  body?: string,
  options?: { silent?: boolean },
): Notification | null {
  try {
    if (!Notification.isSupported()) {
      console.warn('[notify] Notifications are not supported on this system.');
      return null;
    }

    const n = new Notification({
      title,
      body: body ?? '',
      icon: getNotificationIcon(),
      silent: !!options?.silent,
    });

    n.show();
    return n;
  } catch (e) {
    console.error('[notify] failed', e);
    return null;
  }
}
