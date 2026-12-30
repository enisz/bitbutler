import { Clipboard } from '@angular/cdk/clipboard';
import { Injectable, inject } from '@angular/core';
import {
  faArrowDown,
  faArrowDownUpAcrossLine,
  faArrowLeft,
  faArrowRight,
  faArrowUp,
  faArrowsDownToLine,
  faArrowsLeftRight,
  faArrowsUpToLine,
  faBullhorn,
  faChartPie,
  faCheck,
  faCode,
  faCopy,
  faEye,
  faEyeSlash,
  faFilePen,
  faFolder,
  faFolderOpen,
  faFolderTree,
  faFont,
  faForwardFast,
  faHashtag,
  faInfoCircle,
  faMagnet,
  faNoteSticky,
  faPause,
  faPenToSquare,
  faPlaneDeparture,
  faPlay,
  faRotate,
  faShare,
  faSliders,
  faSort,
  faSortDown,
  faSortUp,
  faTableColumns,
  faTags,
  faThumbTack,
  faThumbTackSlash,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { TranslateService } from '@ngx-translate/core';
import type { Column, ColumnHeaderContextMenuEvent } from 'ag-grid-community';
import { CommandBusService } from '../../../../services/command-bus.service';
import { PathService } from '../../../../services/path.service';
import { PlatformService } from '../../../../services/platform.service';
import { QbService } from '../../../../services/qb.service';
import { ServerStoreService } from '../../../../services/server-store.service';
import { ToastService } from '../../../../services/toast.service';
import { TorrentExportService } from '../../../../services/torrent-export.service';
import { ContextMenuEntry, GridContextMenuData } from './context-menu.types';

@Injectable({ providedIn: 'root' })
export class GridContextMenuService {
  private readonly commandBusService = inject(CommandBusService);
  private readonly clipboard = inject(Clipboard);
  private readonly pathService = inject(PathService);
  private readonly platform = inject(PlatformService);
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly toastService = inject(ToastService);
  private readonly torrentExportService = inject(TorrentExportService);
  private readonly translateService = inject(TranslateService);

  public copyToClipboard(value: string, field: string): void {
    this.clipboard.copy(value);
    this.toastService.copied(value, field);
  }

  public async buildTorrentMenu(data: GridContextMenuData): Promise<ContextMenuEntry[]> {
    const isMulti = data.selected.length > 1;
    const hashes = data.selected.map((torrent) => torrent.hash);

    const allSuperSeeding = data.selected.every((torrent) => torrent.super_seeding);
    const allAutoTmm = data.selected.every((torrent) => torrent.auto_tmm);
    const allSeqDl = data.selected.every((torrent) => torrent.seq_dl);
    const allFirstLastPiecePrio = data.selected.every((torrent) => torrent.f_l_piece_prio);

    return [
      {
        kind: 'item',
        id: 'control.start',
        label: 'pages.main.grid.context-menu.item.start',
        icon: faPlay,
        variant: 'success',
        action: () => this.commandBusService.emit({ type: 'TORRENT_RESUME' }),
        hint: 'F3',
      },
      {
        kind: 'item',
        id: 'control.stop',
        label: 'pages.main.grid.context-menu.item.stop',
        icon: faPause,
        variant: 'warning',
        action: () => this.commandBusService.emit({ type: 'TORRENT_PAUSE' }),
        hint: 'F4',
      },
      {
        kind: 'item',
        id: 'control.forceResume',
        label: 'pages.main.grid.context-menu.item.force-resume',
        icon: faForwardFast,
        action: () => this.commandBusService.emit({ type: 'TORRENT_FORCE_RESUME' }),
        hint: 'Shift + F3',
      },
      { kind: 'divider' },
      ...(isMulti
        ? []
        : [
            {
              kind: 'item' as const,
              id: 'torrent.details',
              label: 'pages.main.grid.context-menu.item.torrent-details',
              icon: faInfoCircle,
              variant: 'info' as const,
              action: () =>
                this.commandBusService.emit({
                  type: 'UI_OPEN_TORRENT_DETAILS',
                  hash: data.row.hash,
                }),
            },
            {
              kind: 'item' as const,
              id: 'torrent.note',
              label: 'pages.main.grid.context-menu.item.note',
              icon: faNoteSticky,
              action: () =>
                this.commandBusService.emit({
                  type: 'UI_OPEN_TORRENT_DETAILS',
                  hash: data.row.hash,
                  focusNote: true,
                }),
            },
          ]),
      {
        kind: 'item',
        id: 'torrent.properties',
        label: 'pages.main.grid.context-menu.item.torrent-properties',
        icon: faChartPie,
        action: () => this.commandBusService.emit({ type: 'UI_OPEN_TORRENT_PROPERTIES', hashes }),
      },
      { kind: 'divider' },

      {
        kind: 'submenu',
        id: 'files',
        label: 'pages.main.grid.context-menu.submenu.files',
        icon: faFolderOpen,
        children: [
          // A single torrent's folder, where the device has a file manager to show it in.
          ...(isMulti || !this.platform.can('localFileSystem')
            ? []
            : [
                {
                  kind: 'item' as const,
                  id: 'files.openDestination',
                  label:
                    (
                      await this.qbService.torrents.files(
                        this.serverStoreService.currentServerId() as string,
                        data.row.hash,
                      )
                    ).length === 1
                      ? 'pages.main.grid.context-menu.item.show-in-folder'
                      : 'pages.main.grid.context-menu.item.open-destination',
                  icon: faFolderOpen,
                  disabled: (await this.pathService.resolveLocalPath(data.row.save_path)) === null,
                  tooltip:
                    (await this.pathService.resolveLocalPath(data.row.save_path)) === null
                      ? 'pages.main.grid.context-menu.tooltip.open-destination-unresolved'
                      : undefined,
                  action: () =>
                    this.commandBusService.emit({
                      type: 'UI_OPEN_DESTINATION',
                      remotePath: data.row.content_path,
                      hash: data.row.hash,
                    }),
                },
              ]),
          {
            kind: 'item',
            id: 'files.setSavePath',
            label: 'pages.main.grid.context-menu.item.set-save-path',
            icon: faFolder,
            action: () =>
              this.commandBusService.emit({
                type: 'UI_SET_SAVE_PATH',
                torrent: data.row,
                hashes,
              }),
          },
          {
            kind: 'item',
            id: 'files.setDownloadPath',
            label: 'pages.main.grid.context-menu.item.set-download-path',
            icon: faFolder,
            action: () =>
              this.commandBusService.emit({
                type: 'UI_SET_DOWNLOAD_PATH',
                torrent: data.row,
                hashes,
              }),
          },
          ...(isMulti
            ? []
            : [
                {
                  kind: 'item' as const,
                  id: 'files.renameFiles',
                  label: 'pages.main.grid.context-menu.item.rename-files',
                  icon: faFilePen,
                  action: () =>
                    this.commandBusService.emit({ type: 'UI_RENAME_FILES', hash: data.row.hash }),
                },
              ]),
          {
            kind: 'item',
            id: 'files.exportFile',
            label: isMulti
              ? 'pages.main.grid.context-menu.item.export-torrent-files'
              : 'pages.main.grid.context-menu.item.export-torrent-file',
            icon: faArrowDown,
            variant: 'success',
            disabled: this.serverStoreService.currentServer()?.export_available !== 1,
            tooltip:
              this.serverStoreService.currentServer()?.export_available !== 1
                ? 'pages.main.grid.context-menu.tooltip.export-unavailable'
                : undefined,
            action: () =>
              this.torrentExportService.exportTorrentFiles(
                data.selected.map((t) => ({ hash: t.hash, name: t.name })),
              ),
          },
        ],
      },

      {
        kind: 'submenu',
        id: 'manage',
        label: 'pages.main.grid.context-menu.submenu.manage',
        icon: faSliders,
        children: [
          ...(isMulti
            ? []
            : [
                {
                  kind: 'item' as const,
                  id: 'manage.renameTorrent',
                  label: 'pages.main.grid.context-menu.item.rename-torrent',
                  icon: faPenToSquare,
                  action: () =>
                    this.commandBusService.emit({ type: 'UI_RENAME_TORRENT', torrent: data.row }),
                  hint: 'F2',
                },
              ]),
          {
            kind: 'item',
            id: 'manage.category',
            label: 'pages.main.grid.context-menu.item.set-category',
            icon: faFolderTree,
            action: () =>
              this.commandBusService.emit({
                type: 'UI_SET_TORRENT_CATEGORY',
                torrent: data.row,
                hashes,
              }),
          },
          {
            kind: 'item',
            id: 'manage.tags',
            label: 'pages.main.grid.context-menu.item.set-tags',
            icon: faTags,
            action: () =>
              this.commandBusService.emit({
                type: 'UI_SET_TORRENT_TAGS',
                torrent: data.row,
                hashes,
              }),
          },
        ],
      },

      {
        kind: 'submenu',
        id: 'queue',
        label: 'pages.main.grid.context-menu.submenu.queue',
        icon: faArrowsUpToLine,
        children: [
          {
            kind: 'item',
            id: 'queue.moveTop',
            label: 'pages.main.grid.context-menu.item.move-to-top',
            icon: faArrowsUpToLine,
            variant: 'info',
            action: () => this.commandBusService.emit({ type: 'QUEUE_MOVE_TOP' }),
            hint: 'Ctrl + Home',
          },
          {
            kind: 'item',
            id: 'queue.moveUp',
            label: 'pages.main.grid.context-menu.item.move-up',
            icon: faArrowUp,
            variant: 'info',
            action: () => this.commandBusService.emit({ type: 'QUEUE_MOVE_UP' }),
            hint: 'Ctrl + Up',
          },
          {
            kind: 'item',
            id: 'queue.moveDown',
            label: 'pages.main.grid.context-menu.item.move-down',
            icon: faArrowDown,
            variant: 'info',
            action: () => this.commandBusService.emit({ type: 'QUEUE_MOVE_DOWN' }),
            hint: 'Ctrl + Down',
          },
          {
            kind: 'item',
            id: 'queue.moveBottom',
            label: 'pages.main.grid.context-menu.item.move-to-bottom',
            icon: faArrowsDownToLine,
            variant: 'info',
            action: () => this.commandBusService.emit({ type: 'QUEUE_MOVE_BOTTOM' }),
            hint: 'Ctrl + End',
          },
        ],
      },

      {
        kind: 'submenu',
        id: 'transfer',
        label: 'pages.main.grid.context-menu.submenu.transfer',
        icon: faPlaneDeparture,
        children: [
          {
            kind: 'item',
            id: 'speed.limitTransferRate',
            label: 'pages.main.grid.context-menu.item.transfer-limit',
            icon: faArrowDownUpAcrossLine,
            action: () =>
              this.commandBusService.emit({
                type: 'UI_LIMIT_TRANSFER',
                target: 'torrent',
              }),
          },
          {
            kind: 'item',
            id: 'speed.limitTorrentShare',
            label: 'pages.main.grid.context-menu.item.share-limit',
            icon: faShare,
            action: () => this.commandBusService.emit({ type: 'UI_LIMIT_SHARE' }),
          },
          {
            kind: 'item',
            id: 'speed.superSeeding',
            label: allSuperSeeding
              ? 'pages.main.grid.context-menu.item.disable-super-seeding'
              : 'pages.main.grid.context-menu.item.enable-super-seeding',
            icon: allSuperSeeding ? faCheck : undefined,
            action: () =>
              this.commandBusService.emit({
                type: 'TORRENT_SUPER_SEEDING',
                status: allSuperSeeding,
              }),
          },
          {
            kind: 'item',
            id: 'transfer.sequentialDownload',
            label: allSeqDl
              ? 'pages.main.grid.context-menu.item.disable-sequential-download'
              : 'pages.main.grid.context-menu.item.enable-sequential-download',
            icon: allSeqDl ? faCheck : undefined,
            action: () =>
              this.commandBusService.emit({ type: 'TORRENT_TOGGLE_SEQUENTIAL_DOWNLOAD' }),
          },
          {
            kind: 'item',
            id: 'transfer.firstLastPiecePrio',
            label: allFirstLastPiecePrio
              ? 'pages.main.grid.context-menu.item.disable-first-last-piece-prio'
              : 'pages.main.grid.context-menu.item.enable-first-last-piece-prio',
            icon: allFirstLastPiecePrio ? faCheck : undefined,
            action: () =>
              this.commandBusService.emit({ type: 'TORRENT_TOGGLE_FIRST_LAST_PIECE_PRIO' }),
          },
        ],
      },

      {
        kind: 'submenu',
        id: 'maintenance',
        label: 'pages.main.grid.context-menu.submenu.maintenance',
        icon: faRotate,
        children: [
          {
            kind: 'item',
            id: 'maintenance.forceRecheck',
            label: 'pages.main.grid.context-menu.item.force-recheck',
            icon: faRotate,
            action: () => this.commandBusService.emit({ type: 'TORRENT_RECHECK' }),
          },
          {
            kind: 'item',
            id: 'maintenance.forceReannounce',
            label: 'pages.main.grid.context-menu.item.force-reannounce',
            icon: faBullhorn,
            action: () => this.commandBusService.emit({ type: 'TORRENT_REANNOUNCE' }),
          },
          {
            kind: 'item',
            id: 'maintenance.autoTmm',
            label: allAutoTmm
              ? 'pages.main.grid.context-menu.item.disable-auto-tmm'
              : 'pages.main.grid.context-menu.item.enable-auto-tmm',
            icon: allAutoTmm ? faCheck : undefined,
            action: () =>
              this.commandBusService.emit({ type: 'TORRENT_AUTO_TMM', status: allAutoTmm }),
          },
        ],
      },

      {
        kind: 'submenu',
        id: 'copy',
        label: 'pages.main.grid.context-menu.submenu.copy',
        icon: faCopy,
        children: [
          {
            kind: 'item',
            id: 'torrent.copyCellValue',
            label: 'pages.main.grid.context-menu.item.copy-cell-value',
            icon: faCopy,
            disabled: data.cellValue == null,
            action: () => this.copyToClipboard(String(data.cellValue ?? ''), data.cellField ?? ''),
          },
          {
            kind: 'item',
            id: 'torrent.copyName',
            label: isMulti
              ? 'pages.main.grid.context-menu.item.copy-names'
              : 'pages.main.grid.context-menu.item.copy-name',
            icon: faFont,
            action: () =>
              this.copyToClipboard(
                isMulti
                  ? data.selected.map((torrent) => torrent.name).join('\n')
                  : String(data.row.name),
                this.translateService.instant(
                  isMulti
                    ? 'pages.main.grid.context-menu.field.names'
                    : 'pages.main.grid.context-menu.field.name',
                ),
              ),
          },
          {
            kind: 'item',
            id: 'torrent.copyMagnet',
            label: isMulti
              ? 'pages.main.grid.context-menu.item.copy-magnet-links'
              : 'pages.main.grid.context-menu.item.copy-magnet-link',
            icon: faMagnet,
            action: () =>
              this.copyToClipboard(
                isMulti
                  ? data.selected.map((torrent) => torrent.magnet_uri).join('\n')
                  : String(data.row.magnet_uri),
                this.translateService.instant(
                  isMulti
                    ? 'pages.main.grid.context-menu.field.magnet-links'
                    : 'pages.main.grid.context-menu.field.magnet-link',
                ),
              ),
          },
          {
            kind: 'item',
            id: 'torrent.copyInfoHash',
            label: isMulti
              ? 'pages.main.grid.context-menu.item.copy-info-hashes'
              : 'pages.main.grid.context-menu.item.copy-info-hash',
            icon: faHashtag,
            action: () =>
              this.copyToClipboard(
                isMulti ? hashes.join('\n') : String(data.row.hash),
                this.translateService.instant(
                  isMulti
                    ? 'pages.main.grid.context-menu.field.info-hashes'
                    : 'pages.main.grid.context-menu.field.info-hash',
                ),
              ),
          },
          {
            kind: 'item',
            id: 'torrent.copySavePath',
            label: isMulti
              ? 'pages.main.grid.context-menu.item.copy-save-paths'
              : 'pages.main.grid.context-menu.item.copy-save-path',
            icon: faFolderOpen,
            action: () =>
              this.copyToClipboard(
                isMulti
                  ? data.selected.map((torrent) => torrent.save_path).join('\n')
                  : String(data.row.save_path),
                this.translateService.instant(
                  isMulti
                    ? 'pages.main.grid.context-menu.field.save-paths'
                    : 'pages.main.grid.context-menu.field.save-path',
                ),
              ),
          },
          {
            kind: 'item',
            id: 'torrent.copyJson',
            label: 'pages.main.grid.context-menu.item.copy-as-json',
            icon: faCode,
            action: () =>
              this.copyToClipboard(
                String(JSON.stringify(data.selected, null, 2)),
                this.translateService.instant('pages.main.grid.context-menu.field.json'),
              ),
          },
        ],
      },

      {
        kind: 'submenu',
        id: 'row.pin',
        label: 'pages.main.grid.context-menu.submenu.pin-row',
        icon: faThumbTack,
        children: [
          {
            kind: 'item',
            id: 'row.pinToTop',
            icon: faArrowUp,
            label: 'pages.main.grid.context-menu.item.pin-to-top',
            disabled: data.rowPinned === 'top',
            tooltip:
              data.rowPinned === 'top'
                ? 'pages.main.grid.context-menu.tooltip.already-pinned-top'
                : undefined,
            action: () => this.commandBusService.emit({ type: 'UI_TORRENT_PIN_TOP' }),
          },
          {
            kind: 'item',
            id: 'row.pinToBottom',
            icon: faArrowDown,
            label: 'pages.main.grid.context-menu.item.pin-to-bottom',
            disabled: data.rowPinned === 'bottom',
            tooltip:
              data.rowPinned === 'bottom'
                ? 'pages.main.grid.context-menu.tooltip.already-pinned-bottom'
                : undefined,
            action: () => this.commandBusService.emit({ type: 'UI_TORRENT_PIN_BOTTOM' }),
          },
          {
            kind: 'item',
            id: 'row.unpin',
            icon: faThumbTackSlash,
            label: 'pages.main.grid.context-menu.item.unpin',
            disabled: !data.rowPinned,
            tooltip: !data.rowPinned
              ? 'pages.main.grid.context-menu.tooltip.not-pinned'
              : undefined,
            action: () => this.commandBusService.emit({ type: 'UI_TORRENT_UNPIN' }),
          },
        ],
      },

      { kind: 'divider' },
      {
        kind: 'item',
        id: 'files.remove',
        label: 'pages.main.grid.context-menu.item.remove',
        icon: faTrashCan,
        variant: 'danger',
        action: () =>
          this.commandBusService.emit({
            type: 'UI_TORRENT_DELETE_REQUEST',
            defaultRemoveFiles: false,
          }),
        hint: '(Shift +) Del',
      },
    ];
  }

  /**
   * With `openColumnPanel` the columns are chosen in that panel, otherwise from a submenu, which is
   * enough for a grid with few of them.
   */
  public buildHeaderMenu<TData>(
    event: Pick<ColumnHeaderContextMenuEvent<TData>, 'api' | 'column'>,
    openColumnPanel?: () => void,
  ): ContextMenuEntry[] {
    const api = event.api;
    const column = event.column as Column;

    const columns =
      api
        .getColumns()
        ?.map((c) => {
          const { colId, headerName } = c.getColDef();
          return { id: colId ?? '', label: headerName ?? '', visible: c.isVisible() };
        })
        .sort((a, b) => a.label.localeCompare(b.label)) ?? [];

    const fields: ContextMenuEntry[] = columns.map(({ id, label, visible }) => ({
      kind: 'item',
      id: `toggle.${id}`,
      label,
      hint: id,
      icon: visible ? faCheck : undefined,
      action: () => {
        const col = api.getColumn(id);
        if (!col) return;
        api.setColumnsVisible([id], !col.isVisible());
      },
    }));

    const payload = {
      colId: column.getId(),
      displayName: api.getDisplayNameForColumn(column, 'header'),
    };

    const items: ContextMenuEntry[] = [
      { kind: 'header', label: payload.displayName },

      {
        kind: 'submenu',
        id: `sort.${payload.colId}`,
        label: 'pages.main.grid.context-menu.submenu.sort',
        icon: faSort,
        children: [
          {
            kind: 'item',
            id: `sort.asc.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.sort-ascending',
            icon: faSortUp,
            disabled: column.getSort() === 'asc',
            tooltip:
              column.getSort() === 'asc'
                ? 'pages.main.grid.context-menu.tooltip.already-sorted-ascending'
                : undefined,
            action: () => api.applyColumnState({ state: [{ colId: payload.colId, sort: 'asc' }] }),
          },
          {
            kind: 'item',
            id: `sort.desc.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.sort-descending',
            icon: faSortDown,
            disabled: column.getSort() === 'desc',
            tooltip:
              column.getSort() === 'desc'
                ? 'pages.main.grid.context-menu.tooltip.already-sorted-descending'
                : undefined,
            action: () => api.applyColumnState({ state: [{ colId: payload.colId, sort: 'desc' }] }),
          },
          {
            kind: 'item',
            id: `sort.clear.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.clear-sort',
            icon: faXmark,
            disabled: !column.getSort(),
            tooltip: !column.getSort()
              ? 'pages.main.grid.context-menu.tooltip.no-sort-applied'
              : undefined,
            action: () => api.applyColumnState({ state: [{ colId: payload.colId, sort: null }] }),
          },
        ],
      },

      {
        kind: 'submenu',
        id: `pin.${payload.colId}`,
        label: 'pages.main.grid.context-menu.submenu.pin-column',
        icon: faThumbTack,
        children: [
          {
            kind: 'item',
            id: `pinLeft.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.pin-left',
            icon: faArrowLeft,
            disabled: column.isPinnedLeft(),
            tooltip: column.isPinnedLeft()
              ? 'pages.main.grid.context-menu.tooltip.already-pinned-left'
              : undefined,
            action: () => api.setColumnsPinned([payload.colId], 'left'),
          },
          {
            kind: 'item',
            id: `pinRight.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.pin-right',
            icon: faArrowRight,
            disabled: column.isPinnedRight(),
            tooltip: column.isPinnedRight()
              ? 'pages.main.grid.context-menu.tooltip.already-pinned-right'
              : undefined,
            action: () => api.setColumnsPinned([payload.colId], 'right'),
          },
          {
            kind: 'item',
            id: `unpinColumn.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.unpin-column',
            icon: faThumbTackSlash,
            disabled: !column.getPinned(),
            tooltip: !column.getPinned()
              ? 'pages.main.grid.context-menu.tooltip.column-not-pinned'
              : undefined,
            action: () => api.setColumnsPinned([payload.colId], null),
          },
        ],
      },

      {
        kind: 'submenu',
        id: `resize.${payload.colId}`,
        label: 'pages.main.grid.context-menu.submenu.resize',
        icon: faArrowsLeftRight,
        children: [
          {
            kind: 'item',
            id: `resize.column.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.autosize-column',
            icon: faArrowsLeftRight,
            action: () => api.autoSizeColumns([payload.colId]),
          },
          {
            kind: 'item',
            id: `resize.all.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.autosize-all-columns',
            icon: faArrowsLeftRight,
            action: () => api.autoSizeAllColumns(),
          },
        ],
      },
      { kind: 'divider' },
    ];

    if (openColumnPanel) {
      const locked = !!column.getColDef().lockVisible;
      return [
        ...items,
        {
          kind: 'item',
          id: `hide.${payload.colId}`,
          label: 'pages.main.grid.context-menu.item.hide-column',
          icon: faEyeSlash,
          disabled: locked,
          tooltip: locked ? 'pages.main.grid.context-menu.tooltip.always-visible' : undefined,
          action: () => api.setColumnsVisible([payload.colId], false),
        },
        {
          kind: 'item',
          id: 'columns.choose',
          label: 'pages.main.grid.context-menu.item.choose-columns',
          icon: faTableColumns,
          action: openColumnPanel,
        },
      ];
    }

    return [
      ...items,
      {
        kind: 'submenu',
        id: `columns.${payload.colId}`,
        label: 'pages.main.grid.context-menu.submenu.columns',
        icon: faTableColumns,
        children: [
          {
            kind: 'item',
            id: `hide.${payload.colId}`,
            label: 'pages.main.grid.context-menu.item.hide-column',
            icon: faEyeSlash,
            action: () => {
              const col = api.getColumn(payload.colId);
              if (!col) return;
              api.setColumnsVisible([payload.colId], !col.isVisible());
            },
          },
          {
            kind: 'item',
            id: 'all.show',
            label: 'pages.main.grid.context-menu.item.show-all',
            icon: faEye,
            action: () => {
              const cols = api.getColumns();
              if (!cols) return;
              api.setColumnsVisible(
                cols.map((c) => c.getColId()),
                true,
              );
            },
          },
          {
            kind: 'item',
            id: 'all.hide',
            label: 'pages.main.grid.context-menu.item.hide-all',
            icon: faEyeSlash,
            action: () => {
              const cols = api.getColumns();
              if (!cols) return;
              api.setColumnsVisible(
                cols.map((c) => c.getColId()),
                false,
              );
            },
          },
          { kind: 'divider' },
          ...fields,
        ],
      },
    ];
  }
}
