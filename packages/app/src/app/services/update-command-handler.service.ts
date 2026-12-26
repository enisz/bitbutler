import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, catchError, filter, from, mergeMap } from 'rxjs';
import { AppCommand, UpdateCommand } from '../models/command.model';
import { CommandBusService } from './command-bus.service';
import { PlatformService } from './platform.service';
import { ToastService } from './toast.service';
import { UpdateCheckService } from './update-check.service';

@Injectable({ providedIn: 'root' })
export class UpdateCommandHandlerService {
  private readonly commandBusService = inject(CommandBusService);
  private readonly platformService = inject(PlatformService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  private readonly updateCheckService = inject(UpdateCheckService);
  private readonly destroyRef = inject(DestroyRef);

  public start(): void {
    this.commandBusService.commands$
      .pipe(
        filter((cmd: AppCommand): cmd is UpdateCommand => cmd.type === 'UPDATE_CHECK_FOR_UPDATE'),
        // Not exhaustMap: the menu must open the pane even while the startup check runs, and the
        // check service already refuses a second search.
        mergeMap((cmd) =>
          from(this.handleCheckForUpdate(cmd.trigger)).pipe(
            catchError((err) => {
              console.error(UpdateCommandHandlerService.name, 'start', err);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private async handleCheckForUpdate(trigger: 'automatic' | 'manual'): Promise<void> {
    if (!this.platformService.can('autoUpdate')) return;

    // The pane shows the outcome of a search the user asked for.
    if (trigger === 'manual') {
      this.openUpdatesPane();
      await this.updateCheckService.check();
      return;
    }

    const response = await this.updateCheckService.check();
    if (!response) return;

    if (response.error) {
      this.toastService.danger(
        String(response.error),
        this.translateService.instant('services.update-command-handler.error.check-failed-title'),
      );
      return;
    }

    if (!response.updateAvailable || this.updateCheckService.latestSkipped()) return;

    this.toastService.showText(response.releases?.[0]?.tag_name ?? '', {
      title: this.translateService.instant(
        'services.update-command-handler.info.update-available-title',
      ),
      type: 'info',
      category: 'updates',
      actions: [
        {
          label: this.translateService.instant('services.update-command-handler.button.details'),
          kind: 'primary',
          onClick: () => this.openUpdatesPane(),
        },
      ],
    });
  }

  private openUpdatesPane(): void {
    this.commandBusService.emit({ type: 'UI_OPEN_SETTINGS', pane: 'updates' });
  }
}
