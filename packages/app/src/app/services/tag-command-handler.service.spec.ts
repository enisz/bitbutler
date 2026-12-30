import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { AppCommand } from '../models/command.model';
import { CommandBusService } from './command-bus.service';
import { LabelColorsService } from './label-colors.service';
import { TagCommandHandlerService } from './tag-command-handler.service';
import { ToastService } from './toast.service';

const flushPromises = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('TagCommandHandlerService', () => {
  let service: TagCommandHandlerService;
  const setColor = vi.fn();
  let commands$: Subject<AppCommand>;
  let toastSuccess: ReturnType<typeof vi.fn>;
  let toastInfo: ReturnType<typeof vi.fn>;
  let translateService: { instant: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    commands$ = new Subject<AppCommand>();
    toastSuccess = vi.fn();
    toastInfo = vi.fn();
    translateService = { instant: vi.fn((key: string) => key) };

    TestBed.configureTestingModule({
      providers: [
        TagCommandHandlerService,
        { provide: CommandBusService, useValue: { commands$: commands$.asObservable() } },
        { provide: ToastService, useValue: { success: toastSuccess, info: toastInfo } },
        { provide: LabelColorsService, useValue: { set: setColor } },
        { provide: TranslateService, useValue: translateService },
      ],
    });

    service = TestBed.inject(TagCommandHandlerService);
    service.start();
  });

  it('should show success toast after TAG_ADDED', async () => {
    commands$.next({ type: 'TAG_ADDED', names: ['linux', 'ubuntu'] });
    await flushPromises();
    expect(toastSuccess).toHaveBeenCalledWith(
      '"linux, ubuntu"',
      'services.tag-command-handler.success.added-title',
    );
  });

  it('forgets the colors of what was deleted', async () => {
    commands$.next({ type: 'TAG_DELETED', names: ['a', 'b'] });
    await flushPromises();
    expect(setColor).toHaveBeenCalledWith('tag', ['a', 'b'], null);
  });

  it('should show info toast after TAG_DELETED', async () => {
    commands$.next({ type: 'TAG_DELETED', names: ['linux'] });
    await flushPromises();
    expect(toastInfo).toHaveBeenCalledWith(
      '"linux"',
      'services.tag-command-handler.info.deleted-title',
    );
  });

  it('should show one toast with the count when several tags are deleted', async () => {
    commands$.next({ type: 'TAG_DELETED', names: ['a', 'b', 'c'] });
    await flushPromises();
    expect(toastInfo).toHaveBeenCalledTimes(1);
    expect(toastInfo).toHaveBeenCalledWith(
      'services.tag-command-handler.info.deleted-count',
      'services.tag-command-handler.info.deleted-title-plural',
    );
    expect(translateService.instant).toHaveBeenCalledWith(
      'services.tag-command-handler.info.deleted-count',
      { count: 3 },
    );
  });

  it('should show one info toast after TAG_CLEARED, naming one tag or counting several', async () => {
    commands$.next({ type: 'TAG_CLEARED', names: ['linux'] });
    await flushPromises();
    expect(toastInfo).toHaveBeenCalledWith(
      '"linux"',
      'services.tag-command-handler.info.cleared-title',
    );

    commands$.next({ type: 'TAG_CLEARED', names: ['a', 'b'] });
    await flushPromises();
    expect(toastInfo).toHaveBeenLastCalledWith(
      'services.tag-command-handler.info.cleared-count',
      'services.tag-command-handler.info.cleared-title-plural',
    );
  });

  it('should ignore unrelated commands', async () => {
    commands$.next({ type: 'SERVER_DELETED', ids: ['srv-1'] });
    await flushPromises();
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it('should not crash the subscription if a command throws', async () => {
    toastSuccess.mockImplementationOnce(() => {
      throw new Error('toast failed');
    });
    commands$.next({ type: 'TAG_ADDED', names: ['linux'] });
    await flushPromises();

    commands$.next({ type: 'TAG_DELETED', names: ['linux'] });
    await flushPromises();
    expect(toastInfo).toHaveBeenCalled();
  });
});
