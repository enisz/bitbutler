import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { CommandBusService } from '../../../services/command-bus.service';
import { PlatformService } from '../../../services/platform.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { mockTranslateService } from '../../../test-utils/translate.mock';
import { Backup } from './backup';

describe('Backup', () => {
  let fixture: ComponentFixture<Backup>;
  let emit: ReturnType<typeof vi.fn>;
  let archive: boolean;
  const currentServer = signal<{ name: string } | null>({ name: 'localhost' });

  const signedIn = signal(true);

  const el = (): HTMLElement => fixture.nativeElement;
  const button = (id: string) =>
    el().querySelector<HTMLButtonElement>(`[data-testid="backup-${id}"]`)!;

  const create = () => {
    fixture = TestBed.createComponent(Backup);
    fixture.detectChanges();
  };

  beforeEach(() => {
    emit = vi.fn();
    archive = true;
    currentServer.set({ name: 'localhost' });
    signedIn.set(true);
    TestBed.configureTestingModule({
      imports: [Backup],
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        {
          provide: PlatformService,
          useValue: { can: () => archive, formFactor: signal('desktop') },
        },
        {
          provide: ServerStoreService,
          useValue: { currentServer, signedIn, servers: signal([{}, {}]) },
        },
        { provide: TranslateService, useFactory: mockTranslateService },
      ],
    });
  });

  it('exports and imports the torrents through the commands', () => {
    create();

    button('export-torrents').click();
    button('import-torrents').click();

    expect(emit).toHaveBeenCalledWith({ type: 'UI_EXPORT_TORRENTS' });
    expect(emit).toHaveBeenCalledWith({ type: 'UI_IMPORT_TORRENTS' });
  });

  it('exports and imports the configuration through the commands', () => {
    create();

    button('export-configuration').click();
    button('import-configuration').click();

    expect(emit).toHaveBeenCalledWith({ type: 'UI_EXPORT_CONFIGURATION' });
    expect(emit).toHaveBeenCalledWith({ type: 'UI_PICK_CONFIGURATION_IMPORT' });
  });

  it('leaves the torrents card out where the platform has no archives', () => {
    archive = false;
    create();

    expect(el().querySelector('[data-testid="backup-export-torrents"]')).toBeNull();
    expect(button('export-configuration').disabled).toBe(false);
  });

  it('disables the torrent buttons without a connected server', () => {
    currentServer.set(null);
    create();

    expect(button('export-torrents').disabled).toBe(true);
    expect(button('import-torrents').disabled).toBe(true);
    expect(el().querySelector('[data-testid="backup-no-server"]')).not.toBeNull();
  });

  it('treats a selected but not signed-in server as no server', () => {
    signedIn.set(false);
    create();

    expect(el().querySelector('[data-testid="backup-no-server"]')).not.toBeNull();
    expect(button('export-torrents').disabled).toBe(true);
  });
});
