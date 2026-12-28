import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { CommandBusService } from './command-bus.service';
import { DuplicateTorrentNoticeService } from './duplicate-torrent-notice.service';
import { GeneralSettingsService } from './general-settings.service';
import { ToastService } from './toast.service';
import { TorrentStoreService } from './torrent-store.service';

describe('DuplicateTorrentNoticeService', () => {
  let service: DuplicateTorrentNoticeService;
  const emit = vi.fn();
  const showText = vi.fn();
  const danger = vi.fn();
  const deleteFile = vi.fn();
  let deleteOnDuplicate: boolean;

  beforeEach(() => {
    emit.mockReset();
    showText.mockReset();
    danger.mockReset();
    deleteFile.mockReset().mockResolvedValue({ ok: true });
    deleteOnDuplicate = true;
    (window as any).bitbutler.torrent = { deleteFile };

    TestBed.configureTestingModule({
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        { provide: ToastService, useValue: { showText, danger } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
        {
          provide: TorrentStoreService,
          useValue: { torrentsMap: signal(new Map([['abc', { name: 'From Store' }]])) },
        },
        {
          provide: GeneralSettingsService,
          useValue: {
            load: () =>
              Promise.resolve({ behavior: { deleteTorrentFileOnDuplicate: deleteOnDuplicate } }),
          },
        },
      ],
    });
    service = TestBed.inject(DuplicateTorrentNoticeService);
  });

  const options = () => showText.mock.calls[0][1];

  it('shows a warning toast with the quoted torrent name', () => {
    service.show('abc', 'Movie');
    expect(showText).toHaveBeenCalledWith('"Movie"', expect.anything());
    expect(options().type).toBe('warning');
    expect(options().title).toBe('services.duplicate-torrent.title');
  });

  it('falls back to the name in the torrent list', () => {
    service.show('abc', '');
    expect(showText.mock.calls[0][0]).toBe('"From Store"');
  });

  it('a duplicate without a name says nothing was added', () => {
    service.show(null, '');
    expect(showText.mock.calls[0][0]).toBe('services.duplicate-torrent.nothing-added');
  });

  it('the action opens the torrent details', () => {
    service.show('abc', 'Movie');
    const [action] = options().actions;
    expect(action.label).toBe('general.button.open-details');
    action.onClick();
    expect(emit).toHaveBeenCalledWith({ type: 'UI_OPEN_TORRENT_DETAILS', hash: 'abc' });
  });

  it('has no action without a hash', () => {
    service.show(null, 'Movie');
    expect(options().actions).toEqual([]);
  });

  it('selects the existing torrent in the list as well', () => {
    service.show('abc', 'Movie');
    expect(emit).toHaveBeenCalledWith({ type: 'UI_SCROLL_TO_TORRENT', hash: 'abc' });
  });

  it('selects nothing without a hash', () => {
    service.show(null, 'Movie');
    expect(emit).not.toHaveBeenCalled();
  });

  it('deletes the source file when the setting is on', async () => {
    await service.deleteSourceIfEnabled('/tmp/a.torrent');
    expect(deleteFile).toHaveBeenCalledWith({ path: '/tmp/a.torrent' });
    expect(danger).not.toHaveBeenCalled();
  });

  it('keeps the source file when the setting is off', async () => {
    deleteOnDuplicate = false;
    await service.deleteSourceIfEnabled('/tmp/a.torrent');
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it('does nothing without a path', async () => {
    await service.deleteSourceIfEnabled(null);
    expect(deleteFile).not.toHaveBeenCalled();
  });

  it.each([
    ['a refusal', () => deleteFile.mockResolvedValue({ ok: false, error: 'EPERM' })],
    ['a throw', () => deleteFile.mockRejectedValue(new Error('EPERM'))],
  ])('reports %s from the delete', async (_label, arrange) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    arrange();
    await service.deleteSourceIfEnabled('/tmp/a.torrent');
    expect(danger).toHaveBeenCalledWith('EPERM', 'services.duplicate-torrent.delete-failed-title');
  });
});
