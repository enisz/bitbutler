import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslatePipe } from '@ngx-translate/core';
import { BbRadio } from '../../components/form-controls/bb-radio-group/bb-radio';
import { BbRadioGroup } from '../../components/form-controls/bb-radio-group/bb-radio-group';
import { CommandBusService } from '../../services/command-bus.service';
import { ServerStoreService } from '../../services/server-store.service';

/** Switches between the saved servers. */
@Component({
  selector: 'app-server-picker',
  imports: [TranslatePipe, BbRadioGroup, BbRadio],
  templateUrl: './server-picker.html',
  styleUrl: './server-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ServerPicker {
  private readonly serverStore = inject(ServerStoreService);
  private readonly commandBus = inject(CommandBusService);
  protected readonly activeModal = inject(NgbActiveModal);

  protected readonly currentServerId = this.serverStore.currentServerId;
  protected readonly servers = computed(() =>
    this.serverStore.servers().map((server) => ({
      id: server.id,
      name: server.name || server.host,
      url: `${server.protocol}://${server.host}:${server.port}`,
    })),
  );

  // Clicks, not value changes: choosing the server that is already selected must close too.
  // Arrow keys and Space on a radio group also fire click, with detail 0; only a pointer chooses.
  protected choose(event: MouseEvent, id: string): void {
    if (!(event.target instanceof HTMLInputElement) || event.detail === 0) return;
    this.confirm(id);
  }

  protected confirm(id: string): void {
    // Re-selecting the active server must not emit: the switch handler reconnects.
    if (id !== this.currentServerId()) this.commandBus.emit({ type: 'UI_SERVER_SWITCH', id });
    this.activeModal.close();
  }

  protected manage(): void {
    this.activeModal.close();
    // Navigation is ignored while a modal is open, so wait for this one to be gone.
    setTimeout(() => this.commandBus.emit({ type: 'UI_MANAGE_SERVERS' }));
  }
}
