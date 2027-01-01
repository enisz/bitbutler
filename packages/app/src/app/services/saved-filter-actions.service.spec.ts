import { TestBed } from '@angular/core/testing';
import { SavedFilter } from '../models/saved-filter.model';
import { CommandBusService } from './command-bus.service';
import { ConfirmService } from './confirm.service';
import { ModalLauncherService } from './modal-launcher.service';
import { SavedFilterActionsService } from './saved-filter-actions.service';
import { SavedFiltersService } from './saved-filters.service';
import { ServerStoreService } from './server-store.service';
import { ToastService } from './toast.service';

describe('SavedFilterActionsService', () => {
  const filter = { id: 'a', name: 'Films' } as SavedFilter;
  const savedFilters = { remove: vi.fn(), update: vi.fn(), move: vi.fn() };
  const confirm = vi.fn();
  const danger = vi.fn();
  const setInput = vi.fn();
  const open = vi.fn(() => ({
    result: Promise.reject(new Error('dismissed')),
    _contentRef: { componentRef: { setInput } },
  }));
  let service: SavedFilterActionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    for (const change of Object.values(savedFilters)) change.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: SavedFiltersService, useValue: savedFilters },
        { provide: ServerStoreService, useValue: { currentServerId: () => 's1' } },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ModalLauncherService, useValue: { open } },
        { provide: ToastService, useValue: { danger } },
      ],
    });
    service = TestBed.inject(SavedFilterActionsService);
  });

  it('deletes only after the user confirmed it', async () => {
    confirm.mockResolvedValue(false);
    await service.remove([filter]);
    expect(savedFilters.remove).not.toHaveBeenCalled();
    confirm.mockResolvedValue(true);
    await service.remove([filter]);
    expect(savedFilters.remove).toHaveBeenCalledWith(['a'], 's1');
  });

  it('shows a name with markup as it is', async () => {
    await service.remove([{ ...filter, name: '<img src=x>' }]);
    expect(confirm.mock.lastCall![1].data.name).toBe('&lt;img src=x&gt;');
  });

  it('asks nothing about nothing', async () => {
    await service.remove([]);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('opens the export with the filter chosen', () => {
    const emit = vi.spyOn(TestBed.inject(CommandBusService), 'emit');
    service.exportTorrents(filter);
    expect(emit).toHaveBeenCalledWith({ type: 'UI_EXPORT_TORRENTS', savedFilterId: 'a' });
  });

  it('opens the editor empty to save, with the filter to rename', async () => {
    await service.saveCurrent();
    expect(open).toHaveBeenCalledTimes(1);
    expect(setInput).not.toHaveBeenCalled();
    await service.rename(filter);
    expect(setInput).toHaveBeenCalledWith('filter', filter);
  });

  it('tells when a change could not be saved', async () => {
    savedFilters.move.mockRejectedValue(new Error('disk full'));
    await service.move(filter, 2);
    expect(danger).toHaveBeenCalledWith('disk full', 'components.saved-filter.toast.save-failed');
  });
});
