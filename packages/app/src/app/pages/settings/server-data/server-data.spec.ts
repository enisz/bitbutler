import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { ConfirmService } from '../../../services/confirm.service';
import { LabelColorsService } from '../../../services/label-colors.service';
import { SavedFiltersService } from '../../../services/saved-filters.service';
import { ServerDataState, ServerDataSyncService } from '../../../services/server-data-sync.service';
import { ServerStoreService } from '../../../services/server-store.service';
import { ToastService } from '../../../services/toast.service';
import { TorrentNotesService } from '../../../services/torrent-notes.service';
import { ServerData } from './server-data';

const MB = 1024 * 1024;
const usage = (free: number) => ({
  notes: 1000,
  filters: 500,
  colors: 0,
  other: 0,
  total: MB - free,
  free,
});

describe('ServerData', () => {
  let fixture: ComponentFixture<ServerData>;
  let state: ReturnType<typeof signal<ServerDataState | null>>;
  const sync = { enable: vi.fn(), disable: vi.fn(), reload: vi.fn() };
  const confirm = vi.fn();
  const danger = vi.fn();

  const find = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="server-data-${id}"]`);
  const input = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#server-data-enabled')!;

  async function create(initial: ServerDataState | null, url = '/pages/settings/server-data') {
    state = signal(initial);
    TestBed.configureTestingModule({
      imports: [ServerData],
      providers: [
        provideTranslateService(),
        { provide: Router, useValue: { url, events: new Subject() } },
        { provide: ServerDataSyncService, useValue: { ...sync, state } },
        { provide: TorrentNotesService, useValue: { notes: signal(new Map([['a', {}]])) } },
        { provide: SavedFiltersService, useValue: { filters: signal([]) } },
        { provide: LabelColorsService, useValue: { count: signal(2) } },
        {
          provide: ServerStoreService,
          useValue: { currentServer: signal({ qb_version: 'v5.1.4' }) },
        },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { danger } },
      ],
    });
    fixture = TestBed.createComponent(ServerData);
    await fixture.whenStable();
  }

  beforeEach(() => {
    sync.enable.mockReset().mockImplementation(async () => {
      state.set({ kind: 'shared', usage: usage(MB / 2) });
    });
    sync.disable.mockReset().mockImplementation(async () => {
      state.set({ kind: 'local', usage: null });
    });
    sync.reload.mockReset();
    confirm.mockReset().mockResolvedValue(true);
    danger.mockReset();
  });

  it('asks the server when it is opened, not when it is only mounted', async () => {
    await create(null, '/pages/settings/general');
    expect(sync.reload).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    await create(null);
    expect(sync.reload).toHaveBeenCalledOnce();
    expect(input().disabled).toBe(true);
  });

  it('turns on without a question and shows the space', async () => {
    await create({ kind: 'local', usage: null });
    expect(find('local')).not.toBeNull();
    expect(find('free')).toBeNull();

    input().click();
    await fixture.whenStable();

    expect(sync.enable).toHaveBeenCalledOnce();
    expect(confirm).not.toHaveBeenCalled();
    expect(input().checked).toBe(true);
    expect(find('free')!.textContent).toContain('512 KB');
    expect(find('local')).toBeNull();
    expect(find('low')).toBeNull();
  });

  it('goes back to off when it could not be turned on', async () => {
    sync.enable.mockRejectedValue(new Error('full'));
    await create({ kind: 'local', usage: null });
    input().click();
    await fixture.whenStable();
    expect(danger).toHaveBeenCalledWith('full', expect.stringContaining('enable-failed'));
    expect(input().checked).toBe(false);
    expect(input().disabled).toBe(false);
  });

  it('asks before it is turned off', async () => {
    await create({ kind: 'shared', usage: usage(MB / 2) });
    confirm.mockResolvedValueOnce(false);
    input().click();
    await fixture.whenStable();
    await vi.waitFor(() => expect(input().checked).toBe(true));
    expect(sync.disable).not.toHaveBeenCalled();

    input().click();
    await fixture.whenStable();
    await vi.waitFor(() => expect(sync.disable).toHaveBeenCalledOnce());
    await fixture.whenStable();
    expect(input().checked).toBe(false);
  });

  it('warns when little space is left', async () => {
    await create({ kind: 'shared', usage: usage(1000) });
    expect(find('low')).not.toBeNull();
  });

  it.each([
    ['unsupported', 'unsupported-version'],
    ['newer', 'newer'],
    ['failed', 'failed'],
  ] as const)('is locked and says why: %s', async (kind, text) => {
    await create({ kind, usage: null });
    expect(input().disabled).toBe(true);
    expect(find('problem')!.textContent).toContain(`problem.${text}`);
  });
});
