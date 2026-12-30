import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, catchError, concatMap, filter, from } from 'rxjs';
import { AppCommand, TagCommand } from '../models/command.model';
import { deletedToast } from '../utils/deleted-toast';
import { CommandBusService } from './command-bus.service';
import { LabelColorsService } from './label-colors.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class TagCommandHandlerService {
  private readonly commandBusService = inject(CommandBusService);
  private readonly toastService = inject(ToastService);
  private readonly translateService = inject(TranslateService);
  private readonly labelColors = inject(LabelColorsService);
  private readonly destroyRef = inject(DestroyRef);

  public start(): void {
    this.commandBusService.commands$
      .pipe(
        filter((cmd: AppCommand): cmd is TagCommand => cmd.type.startsWith('TAG_')),
        concatMap((command) =>
          from(this.handleCommand(command)).pipe(
            catchError((err) => {
              console.error(TagCommandHandlerService.name, 'start', err);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private async handleCommand(command: TagCommand): Promise<void> {
    switch (command.type) {
      case 'TAG_ADDED':
        this.handleTagAdded(command.names);
        break;
      case 'TAG_DELETED':
        this.handleTagDeleted(command.names);
        await this.labelColors.set('tag', command.names, null);
        break;
      case 'TAG_CLEARED':
        this.handleTagCleared(command.names);
        break;
    }
  }

  private handleTagAdded(names: string[]): void {
    this.toastService.success(
      `"${names.join(', ')}"`,
      this.translateService.instant('services.tag-command-handler.success.added-title'),
    );
  }

  private handleTagCleared(names: string[]): void {
    const { message, title } = deletedToast(
      this.translateService,
      'services.tag-command-handler.info',
      names,
      'cleared',
    );
    this.toastService.info(message, title);
  }

  private handleTagDeleted(names: string[]): void {
    const { message, title } = deletedToast(
      this.translateService,
      'services.tag-command-handler.info',
      names,
    );
    this.toastService.info(message, title);
  }
}
