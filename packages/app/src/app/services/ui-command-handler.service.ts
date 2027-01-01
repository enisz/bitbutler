import { DestroyRef, Injectable, Type, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { TranslateService } from '@ngx-translate/core';
import {
  catchError,
  combineLatest,
  concatMap,
  exhaustMap,
  filter,
  firstValueFrom,
  map,
  of,
  pairwise,
  startWith,
  timeout,
} from 'rxjs';
import { AppLoader } from '../components/app-loader/app-loader';
import { AppCommand, UiCommand } from '../models/command.model';
import { GuardableModal } from '../models/guardable-modal.interface';
import { QbTorrentContent } from '../models/torrent.model';
import { activeViewId } from '../utils/active-view-id';
import { setModalInput } from '../utils/modal-input';
import { CommandBusService } from './command-bus.service';
import { ConfigurationService } from './configuration.service';
import { ConfirmService } from './confirm.service';
import { CredentialPromptService } from './credential-prompt.service';
import { ElectronService } from './electron.service';
import { LocalNetworkService } from './local-network.service';
import { ModalLauncherService } from './modal-launcher.service';
import { ModalLeaveService } from './modal-leave.service';
import { OpenFilesService } from './open-files.service';
import { PathService } from './path.service';
import { PlatformService } from './platform.service';
import { QbPollingService } from './qb-polling.service';
import { QbService } from './qb.service';
import { SelectionStoreService } from './selection-store.service';
import { ServerStoreService } from './server-store.service';
import { ServerService } from './server.service';
import { ToastService } from './toast.service';
import { TorrentListGridSettingsService } from './torrent-list-grid.settings.service';

/** The commands that change the view. */
const VIEW_COMMANDS: ReadonlySet<UiCommand['type']> = new Set<UiCommand['type']>([
  'UI_OPEN_SETTINGS',
  'UI_MANAGE_TAGS',
  'UI_MANAGE_CATEGORIES',
  'UI_MANAGE_SERVERS',
  'UI_VIEW_SELECT',
]);

@Injectable({ providedIn: 'root' })
export class UiCommandHandlerService {
  private readonly modalService = inject(NgbModal);
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly localNetwork = inject(LocalNetworkService);
  private readonly modalLeaveService = inject(ModalLeaveService);
  private readonly commandBusService = inject(CommandBusService);
  private readonly credentialPromptService = inject(CredentialPromptService);
  private readonly selectionStoreService = inject(SelectionStoreService);
  private readonly openFilesService = inject(OpenFilesService);
  private readonly pathService = inject(PathService);
  private readonly platformService = inject(PlatformService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  private readonly serverService = inject(ServerService);
  private readonly electronService = inject(ElectronService);
  private readonly qbService = inject(QbService);
  private readonly serverStoreService = inject(ServerStoreService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly torrentListGridSettingsService = inject(TorrentListGridSettingsService);
  private readonly qbPollingService = inject(QbPollingService);
  private readonly confirmService = inject(ConfirmService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly router = inject(Router);
  private pauseToken: symbol | null = null;

  private activeModals: NgbModalRef[] = [];

  public start(): void {
    this.modalService.activeInstances
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((modals) => (this.activeModals = modals));

    combineLatest([
      this.modalService.activeInstances.pipe(startWith([] as NgbModalRef[])),
      this.torrentListGridSettingsService.asObservable(),
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([modals, settings]) => {
        const shouldPause = modals.length > 0 && settings.pausePollingOnModal;
        if (shouldPause && this.pauseToken === null) {
          this.pauseToken = this.qbPollingService.pause();
        } else if (!shouldPause && this.pauseToken !== null) {
          this.qbPollingService.resume(this.pauseToken);
          this.pauseToken = null;
        }
      });

    this.destroyRef.onDestroy(() => {
      if (this.pauseToken !== null) {
        this.qbPollingService.resume(this.pauseToken);
        this.pauseToken = null;
      }
    });

    const unsubBbe = window.bitbutler.window.onOpenBbe((bbePath) => {
      this.commandBusService.emit({ type: 'UI_IMPORT_TORRENTS', bbePath });
    });
    this.destroyRef.onDestroy(unsubBbe);

    void window.bitbutler.window.drainOpenBbe().then((paths) => {
      if (paths[0]) this.commandBusService.emit({ type: 'UI_IMPORT_TORRENTS', bbePath: paths[0] });
    });

    this.commandBusService.commands$
      .pipe(
        filter(this.uiCommandGuard),
        filter((command) => !VIEW_COMMANDS.has(command.type)),
        // Processes one command fully - including its `await import(...)` and isModalOpen()
        // check - before starting the next. commands$ is a plain Subject, so without this a
        // burst of same-type commands (e.g. two UI_ADD_TORRENT in quick succession) could
        // interleave: both would read isModalOpen() as false before either opened its modal,
        // opening two. handleCommand() never rejects, so an error here can't kill the
        // subscription and silently stop all future command handling.
        concatMap((command) => this.handleCommand(command)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();

    // Not in the queue above, where a question that is still open would hold them back. One at a
    // time: while a view change asks about unsaved changes, another one is dropped.
    this.commandBusService.commands$
      .pipe(
        filter(this.uiCommandGuard),
        filter((command) => VIEW_COMMANDS.has(command.type)),
        exhaustMap((command) => this.handleCommand(command)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  /** Closes the open dialogs, then navigates; stays if a dialog has to stay. */
  private async openView(path: string[]): Promise<void> {
    if (
      (await this.modalLeaveService.closeAll()) &&
      (await this.router.navigate(['/pages', ...path])) !== false
    )
      return;

    // The clicked View menu item has already checked itself: put the mark back.
    const viewId = this.activeViewId();
    if (viewId) window.bitbutler.view.setActive(viewId);
  }

  private activeViewId(): string | null {
    return activeViewId(this.router.url ?? '');
  }

  private async handleCommand(command: UiCommand): Promise<void> {
    try {
      switch (command.type) {
        case 'UI_TORRENT_DELETE_REQUEST': {
          const deleteHashes = command.hashes ?? this.selectionStoreService.selectedHashes();
          if (deleteHashes.length === 0) return;
          const { DeleteTorrent } = await import('../modals/delete-torrent/delete-torrent');
          if (this.isModalOpen(DeleteTorrent)) break;

          const deleteModalRef = this.modalLauncher.open(DeleteTorrent, { kind: 'confirm' });
          setModalInput(deleteModalRef, 'defaultRemoveFiles', command.defaultRemoveFiles);
          // Pinned now: the selection can change while the dialog is open (a duplicate add
          // selects the existing torrent, a filter drops hidden ones), and the delete must hit
          // exactly the torrents the dialog shows.
          setModalInput(deleteModalRef, 'hashes', deleteHashes);

          deleteModalRef.result
            .then(({ removeFiles }) =>
              this.commandBusService.emit({
                type: 'TORRENT_DELETE_CONFIRM',
                removeFiles,
                hashes: deleteHashes,
              }),
            )
            .catch(() => {});
          break;
        }

        case 'UI_OPEN_SETTINGS':
          await this.openView(command.pane ? ['settings', command.pane] : ['settings']);
          break;

        case 'UI_OPEN_TORRENT_DETAILS': {
          if (!command.hash) return;
          const { TorrentDetails } = await import('../modals/torrent-details/torrent-details');
          if (this.isModalOpen(TorrentDetails)) break;

          const torrentDetailsModalRef: NgbModalRef = this.modalLauncher.open(TorrentDetails, {
            kind: 'page',
            scrollable: true,
            centered: false,
          });
          setModalInput(torrentDetailsModalRef, 'hash', command.hash);
          if (command.focusNote) {
            setModalInput(torrentDetailsModalRef, 'context', { focusNote: true });
          }
          torrentDetailsModalRef.result.catch(() => {});
          break;
        }

        case 'UI_OPEN_TORRENT_PROPERTIES': {
          if (command.hashes.length === 0) return;
          const { TorrentProperties } =
            await import('../modals/torrent-properties/torrent-properties');
          if (this.isModalOpen(TorrentProperties)) break;

          const propertiesModalRef = this.modalLauncher.open(TorrentProperties, {
            kind: 'form',
            scrollable: true,
            centered: false,
          });
          setModalInput(propertiesModalRef, 'hashes', command.hashes);
          propertiesModalRef.result.catch(() => {});
          break;
        }

        case 'UI_ADD_TORRENT': {
          const { AddTorrent } = await import('../modals/add-torrent/add-torrent');
          if (this.isModalOpen(AddTorrent)) break;
          const addTorrentModalRef = this.modalLauncher.open(AddTorrent, {
            kind: 'page',
            scrollable: true,
            centered: false,
            keyboard: false,
          });

          const mode = command.mode ?? 'file';
          setModalInput(addTorrentModalRef, 'inputMode', mode);
          if (mode === 'link') {
            setModalInput(
              addTorrentModalRef,
              'links',
              command.links ?? this.openFilesService.takeLinks(),
            );
          }

          addTorrentModalRef.result
            .catch(() => {})
            .then(() => {
              // What the system opened meanwhile was left waiting: its turn now.
              if (mode !== 'file' && this.openFilesService.pendingDrafts().length > 0) {
                this.commandBusService.emit({ type: 'UI_ADD_TORRENT', mode: 'file' });
              } else if (this.openFilesService.pendingLinks().length > 0) {
                this.commandBusService.emit({ type: 'UI_ADD_TORRENT', mode: 'link' });
              }
            });
          break;
        }

        case 'UI_OPEN_ABOUT': {
          const { About } = await import('../components/about/about');
          if (this.isModalOpen(About)) break;
          const aboutModalRef = this.modalLauncher.open(About, { kind: 'form', size: 'md' });
          aboutModalRef.result.catch(() => {});
          break;
        }

        case 'UI_RENAME_TORRENT': {
          if (!command.torrent) return;
          const { RenameTorrent } = await import('../modals/rename-torrent/rename-torrent');
          if (this.isModalOpen(RenameTorrent)) break;

          const renameModalRef = this.modalLauncher.open(RenameTorrent, {
            kind: 'dialog',
            centered: true,
          });

          setModalInput(renameModalRef, 'torrent', command.torrent);
          renameModalRef.result.catch(() => {});
          break;
        }

        case 'UI_SET_SAVE_PATH': {
          if (!command.torrent) return;
          const { SetPath } = await import('../modals/set-path/set-path');
          if (this.isModalOpen(SetPath)) break;

          const setPathModalRef = this.modalLauncher.open(SetPath, {
            kind: 'dialog',
            size: 'lg',
            centered: true,
          });

          setModalInput(setPathModalRef, 'torrent', command.torrent);
          setModalInput(
            setPathModalRef,
            'hashes',
            command.hashes ?? this.selectionStoreService.selectedHashes(),
          );
          setModalInput(setPathModalRef, 'pathType', 'save');
          setPathModalRef.result.catch(() => {});
          break;
        }

        case 'UI_SET_DOWNLOAD_PATH': {
          const { SetPath } = await import('../modals/set-path/set-path');
          if (this.isModalOpen(SetPath)) break;

          const setPathModalRef = this.modalLauncher.open(SetPath, {
            kind: 'dialog',
            size: 'lg',
            centered: true,
          });

          setModalInput(setPathModalRef, 'torrent', command.torrent);
          setModalInput(setPathModalRef, 'hashes', command.hashes ?? [command.torrent.hash]);
          setModalInput(setPathModalRef, 'pathType', 'download');
          setPathModalRef.result.catch(() => {});
          break;
        }

        case 'UI_LIMIT_TRANSFER': {
          const { TransferLimit } = await import('../modals/transfer-limit/transfer-limit');
          if (this.isModalOpen(TransferLimit)) break;
          const transferHashes =
            command.hashes ??
            (command.target === 'torrent' ? this.selectionStoreService.selectedHashes() : []);
          const limitTransferModalRef: NgbModalRef = this.modalLauncher.open(TransferLimit, {
            kind: 'dialog',
            centered: true,
            beforeDismiss: () =>
              (limitTransferModalRef.componentInstance as GuardableModal).canDeactivate(),
          });
          setModalInput(limitTransferModalRef, 'target', command.target);
          setModalInput(limitTransferModalRef, 'hashes', transferHashes);
          limitTransferModalRef.result.catch(() => {});
          break;
        }

        case 'UI_LIMIT_SHARE': {
          const { ShareLimit } = await import('../modals/share-limit/share-limit');
          if (this.isModalOpen(ShareLimit)) break;
          const shareLimitTarget = command.target ?? 'torrent';
          const shareLimitHashes =
            command.hashes ??
            (shareLimitTarget === 'torrent' ? this.selectionStoreService.selectedHashes() : []);
          const limitTorrentShare: NgbModalRef = this.modalLauncher.open(ShareLimit, {
            kind: 'form',
            beforeDismiss: () =>
              (limitTorrentShare.componentInstance as GuardableModal).canDeactivate(),
          });
          setModalInput(limitTorrentShare, 'target', shareLimitTarget);
          setModalInput(limitTorrentShare, 'hashes', shareLimitHashes);
          limitTorrentShare.result.catch(() => {});
          break;
        }

        case 'UI_SET_TORRENT_TAGS': {
          const { SetTorrentTags } = await import('../modals/set-torrent-tags/set-torrent-tags');
          if (this.isModalOpen(SetTorrentTags)) break;
          const setTagsModalRef = this.modalLauncher.open(SetTorrentTags, { kind: 'dialog' });
          setModalInput(setTagsModalRef, 'torrent', command.torrent);
          setModalInput(
            setTagsModalRef,
            'hashes',
            command.hashes ?? this.selectionStoreService.selectedHashes(),
          );
          setTagsModalRef.result.catch(() => {});
          break;
        }

        case 'UI_SET_TORRENT_CATEGORY': {
          const { SetTorrentCategory } =
            await import('../modals/set-torrent-category/set-torrent-category');
          if (this.isModalOpen(SetTorrentCategory)) break;
          const setCategoryModalRef = this.modalLauncher.open(SetTorrentCategory, {
            kind: 'dialog',
          });
          setModalInput(setCategoryModalRef, 'torrent', command.torrent);
          setModalInput(
            setCategoryModalRef,
            'hashes',
            command.hashes ?? this.selectionStoreService.selectedHashes(),
          );
          setCategoryModalRef.result.catch(() => {});
          break;
        }

        case 'UI_OPEN_DESTINATION':
          if (!command.remotePath) {
            this.toastService.danger(
              this.translateService.instant(
                'services.ui-command-handler.error.remote-path-missing',
              ),
            );
            break;
          }

          Promise.all([
            this.qbService.torrents.files(
              this.serverStoreService.currentServerId() as string,
              command.hash,
            ),
            this.pathService.resolveLocalPath(command.remotePath),
          ])
            .then(([contents, path]: [QbTorrentContent[], string | null]) => {
              const singleFile = contents.length === 1;

              if (!path) {
                this.toastService.danger(
                  this.translateService.instant(
                    'services.ui-command-handler.error.local-path-unresolved',
                  ),
                );
                return;
              }

              if (singleFile) {
                this.electronService.showItemInFolder(path);
                this.toastService.info(
                  `"${path}"`,
                  this.translateService.instant(
                    'services.ui-command-handler.info.showing-file-title',
                  ),
                );
              } else {
                this.electronService.openPath(path);
                this.toastService.info(
                  `"${path}"`,
                  this.translateService.instant(
                    'services.ui-command-handler.info.opening-folder-title',
                  ),
                );
              }
            })
            .catch((error: unknown) => {
              console.error(UiCommandHandlerService.name, 'UI_OPEN_DESTINATION', error);
              this.toastService.danger(error instanceof Error ? error.message : String(error));
            });
          break;

        case 'UI_SERVER_EDITOR_OPEN': {
          const { ServerEditor } = await import('../modals/server-editor/server-editor');
          if (this.isModalOpen(ServerEditor)) break;
          const serverEditorModalRef = this.modalLauncher.open(ServerEditor, { kind: 'form' });
          setModalInput(serverEditorModalRef, 'id', command.id);
          serverEditorModalRef.result
            .then((newId: string) =>
              this.commandBusService.emit({ type: 'SERVER_ADDED', id: newId }),
            )
            .catch(() => {});
          break;
        }

        case 'UI_RENAME_FILES': {
          if (!command.hash) return;
          const { TorrentDetails } = await import('../modals/torrent-details/torrent-details');
          if (this.isModalOpen(TorrentDetails)) break;

          const contentModalRef: NgbModalRef = this.modalLauncher.open(TorrentDetails, {
            kind: 'page',
            scrollable: true,
            centered: false,
          });
          setModalInput(contentModalRef, 'hash', command.hash);
          setModalInput(contentModalRef, 'tabToOpen', 'content');
          contentModalRef.result.catch(() => {});
          break;
        }

        case 'UI_MANAGE_TAGS':
          await this.openView(['settings', 'tags']);
          break;

        case 'UI_MANAGE_CATEGORIES':
          await this.openView(['settings', 'categories']);
          break;

        case 'UI_MANAGE_SERVERS': {
          // Settings need a session; the login page has the dialog instead.
          if (!this.router.url.startsWith('/login')) {
            await this.openView(['settings', 'servers']);
            break;
          }

          const { ManageServers } = await import('../modals/manage-servers/manage-servers');
          if (this.isModalOpen(ManageServers)) break;
          const manageServersModalRef = this.modalLauncher.open(ManageServers, {
            kind: 'form',
            size: 'xl',
            scrollable: true,
          });
          manageServersModalRef.result.catch(() => {});
          break;
        }

        case 'UI_SERVER_SWITCH':
          this.handleServerSwitch(command.id);
          break;

        case 'UI_EXPORT_TORRENTS': {
          if (!this.platformService.can('torrentArchive')) break;
          const { ExportTorrents } = await import('../modals/export-torrents/export-torrents');
          if (this.isModalOpen(ExportTorrents)) break;
          const exportRef = this.modalLauncher.open(ExportTorrents, {
            kind: 'page',
            scrollable: true,
            centered: false,
          });
          if (command.savedFilterId) {
            setModalInput(exportRef, 'savedFilterId', command.savedFilterId);
          }
          exportRef.result.catch(() => {});
          break;
        }

        case 'UI_IMPORT_TORRENTS': {
          if (!this.platformService.can('torrentArchive')) break;
          const { ImportTorrents } = await import('../modals/import-torrents/import-torrents');
          if (this.isModalOpen(ImportTorrents)) break;
          // The dialog shows an archive and has no picker of its own: without one, ask first.
          const bbePath = command.bbePath ?? (await window.bitbutler.export.openBbePicker());
          if (!bbePath) break;
          const importRef = this.modalLauncher.open(ImportTorrents, {
            kind: 'page',
            scrollable: true,
            centered: false,
          });
          setModalInput(importRef, 'initialBbePath', bbePath);
          importRef.result.catch(() => {});
          break;
        }

        case 'UI_EXPORT_CONFIGURATION':
          void this.configurationService.exportToFile();
          break;

        case 'UI_IMPORT_CONFIGURATION': {
          const { ImportConfiguration } =
            await import('../modals/import-configuration/import-configuration');
          if (this.isModalOpen(ImportConfiguration)) break;
          const importConfigRef = this.modalLauncher.open(ImportConfiguration, {
            kind: 'form',
            scrollable: true,
          });
          setModalInput(importConfigRef, 'bbcPath', command.bbcPath);
          if (command.serversOnly) setModalInput(importConfigRef, 'serversOnly', true);
          importConfigRef.result.catch(() => {});
          break;
        }

        case 'UI_SCROLL_TO_TORRENT':
          break;

        case 'UI_DISCONNECT': {
          const server = this.serverStoreService.currentServer();
          const confirmed = await this.confirmService.confirm(
            'services.ui-command-handler.disconnect-confirm.title',
            {
              text: 'services.ui-command-handler.disconnect-confirm.message',
              data: { name: server?.name || server?.host || '' },
            },
            'general.button.disconnect',
            undefined,
            undefined,
            faRightFromBracket,
          );
          if (!confirmed) break;

          if (!(await this.leaveSettingsPage())) break;
          await this.disconnect();
          break;
        }

        case 'UI_OPEN_LOGS_FOLDER':
          window.bitbutler.electron.openLogsFolder();
          break;

        case 'UI_PICK_CONFIGURATION_IMPORT':
          void this.configurationService.pickAndImport();
          break;

        case 'UI_VIEW_SELECT':
          if (command.viewId !== this.activeViewId()) await this.openView([command.viewId]);
          break;

        case 'UI_QUIT': {
          const confirmed = await this.confirmService.confirm(
            'services.ui-command-handler.quit-confirm.title',
            'services.ui-command-handler.quit-confirm.message',
            'general.button.quit',
            undefined,
            undefined,
            faRightFromBracket,
          );
          if (!confirmed) break;

          window.bitbutler.electron.quit();
          break;
        }

        default:
          console.warn(UiCommandHandlerService.name, 'start', 'Unhandled UI command', command);
      }
    } catch (err) {
      console.error(UiCommandHandlerService.name, 'handleCommand', command.type, err);
    }
  }

  private async handleServerSwitch(serverId: string): Promise<void> {
    if (!(await this.leaveSettingsPage())) return;

    const server = this.serverStoreService.servers().find((s) => s.id === serverId);
    const name = server?.name || '';

    if (server) await this.localNetwork.prepare(server.host);

    this.toastService.info(
      this.translateService.instant('services.menu-bar-command-handler.info.switching-server', {
        name,
      }),
    );

    const openLoader = (): NgbModalRef => {
      const modal = this.modalLauncher.open(AppLoader, {
        kind: 'confirm',
        size: 'sm',
        centered: true,
      });
      setModalInput(
        modal,
        'title',
        this.translateService.instant('services.menu-bar-command-handler.app-loader.title'),
      );
      setModalInput(
        modal,
        'message',
        this.translateService.instant('services.menu-bar-command-handler.app-loader.message', {
          name,
        }),
      );
      return modal;
    };

    let appLoaderModal: NgbModalRef | null = openLoader();

    try {
      const hasSession = await this.qbService.auth.hasCookie(serverId);

      if (!hasSession) {
        let runtimeUsername: string | undefined;
        let runtimePassword: string | undefined;

        if (server && this.credentialPromptService.needsPrompt(server)) {
          appLoaderModal.close();
          appLoaderModal = null;

          const resolved = await this.credentialPromptService.resolve(server);
          if (resolved === null) return;
          runtimeUsername = resolved.username;
          runtimePassword = resolved.password;

          appLoaderModal = openLoader();
        }

        const loginRes = await this.qbService.auth.login(
          serverId,
          runtimeUsername,
          runtimePassword,
        );
        if (!loginRes.loggedIn) {
          throw new Error('Login failed');
        }
        // The login also stored what the server supports.
        await this.serverStoreService
          .refresh()
          .catch((err: unknown) =>
            console.error(UiCommandHandlerService.name, 'handleServerSwitch', 'refresh', err),
          );
      }

      this.serverStoreService.select(serverId);
      this.serverStoreService.markSignedIn(serverId);
      await this.waitForInitialLoad();
    } catch (err) {
      console.error(
        UiCommandHandlerService.name,
        'handleServerSwitch',
        'Failed to switch servers',
        err,
      );
      const title = this.translateService.instant(
        'services.menu-bar-command-handler.error.failed-to-connect-title',
      );
      if (!(await this.localNetwork.reportBlocked(err, title))) {
        this.toastService.danger(`"${name}"`, title);
      }
      this.serverService.setActive(this.serverStoreService.currentServerId());
    } finally {
      appLoaderModal?.close();
    }
  }

  // The settings page shows per-server data. Anything that ends or replaces the session leaves it
  // first, for the torrent list; settings save as they are edited, so there is nothing to lose.
  private async leaveSettingsPage(): Promise<boolean> {
    const url = this.router.url ?? '';
    const onSettingsPage = url.startsWith('/pages/settings');
    if (!onSettingsPage) return true;

    return this.router.navigate(['/pages', 'torrent-list']);
  }

  private async disconnect(): Promise<void> {
    const serverId = this.serverStoreService.currentServerId();

    try {
      await window.bitbutler.window.setOpenFilesEnabled(false);

      if (serverId) {
        await this.qbService.auth.logout(serverId);
      }

      this.serverStoreService.suppressAutoLoginUntilManualConnect();
      this.serverStoreService.clearSelection();

      await this.router.navigate(['/login']);
    } catch (err) {
      console.error(UiCommandHandlerService.name, 'disconnect', 'logout failed', err);

      try {
        await window.bitbutler.window.setOpenFilesEnabled(false);
      } catch {}

      try {
        this.serverStoreService.suppressAutoLoginUntilManualConnect();
        this.serverStoreService.clearSelection();
      } catch {}

      this.router.navigate(['/login']);
    }
  }

  // Waits for the next isInitialLoading$ true -> false transition, i.e. the moment the newly
  // selected server's maindata has fully streamed in (all chunks applied to the torrent store),
  // so the loader keeps masking the old server's torrents until they've actually been replaced.
  // Falls back to a timeout so the loader can't hang forever if a caller ever selects a server
  // that was already active (no new polling cycle, so no true -> false transition ever fires).
  private waitForInitialLoad(): Promise<void> {
    return firstValueFrom(
      this.qbPollingService.isInitialLoading$.pipe(
        pairwise(),
        filter(([wasLoading, isLoading]) => wasLoading && !isLoading),
        map(() => undefined),
        timeout(15000),
        catchError(() => of(undefined)),
      ),
    );
  }

  private uiCommandGuard(cmd: AppCommand): cmd is UiCommand {
    return cmd.type.startsWith('UI_');
  }

  private isModalOpen(component: Type<unknown>): boolean {
    return this.activeModals.some((modal) => modal.componentInstance instanceof component);
  }
}
