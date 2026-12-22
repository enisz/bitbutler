import { Injectable, inject } from '@angular/core';
import type { ServerRecord } from '@bitbutler/shared';
import { setModalInput } from '../utils/modal-input';
import { CommandBusService } from './command-bus.service';
import { ModalLauncherService } from './modal-launcher.service';
import { ServerService } from './server.service';

export interface ResolvedCredentials {
  username?: string;
  password?: string;
}

type PromptableServer = Pick<
  ServerRecord,
  'id' | 'name' | 'username' | 'protocol' | 'host' | 'port'
>;

@Injectable({ providedIn: 'root' })
export class CredentialPromptService {
  private readonly modalLauncher = inject(ModalLauncherService);
  private readonly serverService = inject(ServerService);
  private readonly commandBusService = inject(CommandBusService);

  public needsPrompt(server: Pick<ServerRecord, 'username' | 'has_password'>): boolean {
    return !server.username || !server.has_password;
  }

  // null return means the user cancelled - callers must abort silently.
  // A resolved value of {} (both fields undefined) means credentials were
  // saved to the server record - the caller should log in with no runtime
  // args and let the saved credentials be used instead.
  public async resolve(server: PromptableServer): Promise<ResolvedCredentials | null> {
    const { CredentialPrompt } = await import('../modals/credential-prompt/credential-prompt');
    const credModalRef = this.modalLauncher.open(CredentialPrompt, { kind: 'form', size: 'md' });
    setModalInput(credModalRef, 'serverName', server.name);
    setModalInput(credModalRef, 'serverUrl', `${server.protocol}://${server.host}:${server.port}`);
    setModalInput(credModalRef, 'prefillUsername', server.username);

    let result: { username: string; password: string; save: boolean };
    try {
      result = await credModalRef.result;
    } catch {
      return null;
    }

    if (result.save && (result.username || result.password)) {
      await this.serverService.update(server.id, {
        username: result.username,
        password: result.password,
      });
      this.commandBusService.emit({ type: 'SERVER_UPDATED', id: server.id });
      return {};
    }

    return { username: result.username, password: result.password };
  }
}
