import { dialog, shell } from 'electron';
import { t } from './i18n.js';
import { getLogDirectory } from './logger.js';

export function openLogsFolder(): void {
  void shell.openPath(getLogDirectory()).then((error) => {
    if (!error) return;
    console.error(`[logs] failed to open the logs folder: ${error}`);
    dialog.showErrorBox(t('electron.menu.open-logs-folder-failed'), error);
  });
}
