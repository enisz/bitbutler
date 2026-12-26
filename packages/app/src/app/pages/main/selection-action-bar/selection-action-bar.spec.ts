import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { BbActionBar } from '../../../components/bb-action-bar/bb-action-bar';
import { CommandBusService } from '../../../services/command-bus.service';
import { PlatformService } from '../../../services/platform.service';
import { SelectionStoreService } from '../../../services/selection-store.service';
import { ContextMenuEntry } from '../grid/context-menu/context-menu.types';
import { GridContextMenuService } from '../grid/context-menu/grid-context-menu.service';
import { SelectionActionBar } from './selection-action-bar';

describe('SelectionActionBar', () => {
  const isPhone = signal(true);
  let fixture: ComponentFixture<SelectionActionBar>;
  const emit = vi.fn();
  const fn = vi.fn();
  const buildTorrentMenu = vi.fn();
  const menu: ContextMenuEntry[] = [
    { kind: 'item', id: 'control.start', label: 'start' },
    {
      kind: 'submenu',
      id: 'files',
      label: 'files',
      children: [{ kind: 'item', id: 'files.setSavePath', label: 'setpath', action: fn }],
    },
    {
      kind: 'item',
      id: 'maintenance.forceRecheck',
      label: 'recheck',
      action: { type: 'TORRENT_RECHECK' },
    },
  ];

  const button = (id: string) =>
    fixture.nativeElement.querySelector(`[data-action-id="${id}"]`) as HTMLButtonElement;
  const entry = (id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="more-entry-${id}"]`) as HTMLButtonElement;

  const openMore = async () => {
    button('more').click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    isPhone.set(true);
    emit.mockReset();
    fn.mockReset();
    buildTorrentMenu.mockReset();
    buildTorrentMenu.mockResolvedValue(menu);
    TestBed.configureTestingModule({
      imports: [SelectionActionBar, TranslateModule.forRoot()],
      providers: [
        { provide: CommandBusService, useValue: { emit } },
        { provide: PlatformService, useValue: { isPhone } },
        {
          provide: SelectionStoreService,
          useValue: { selected: signal([{ hash: 'a' }]) },
        },
        { provide: GridContextMenuService, useValue: { buildTorrentMenu } },
      ],
    });
    fixture = TestBed.createComponent(SelectionActionBar);
    fixture.detectChanges();
  });

  it('emits resume, pause and a selection based delete request', () => {
    button('start').click();
    button('stop').click();
    button('delete').click();
    expect(emit.mock.calls).toEqual([
      [{ type: 'TORRENT_RESUME' }],
      [{ type: 'TORRENT_PAUSE' }],
      [{ type: 'UI_TORRENT_DELETE_REQUEST' }],
    ]);
  });

  it('More lists the remaining entries with set save path first', async () => {
    await openMore();
    const ids = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid^="more-entry-"]'),
    ).map((el) => (el as HTMLElement).dataset['testid']);
    expect(ids).toEqual(['more-entry-files.setSavePath', 'more-entry-maintenance.forceRecheck']);
    expect(buildTorrentMenu).toHaveBeenCalledWith({
      row: { hash: 'a' },
      selected: [{ hash: 'a' }],
      rowPinned: null,
    });
  });

  it('runs a function entry and closes the sheet', async () => {
    await openMore();
    entry('files.setSavePath').click();
    fixture.detectChanges();
    expect(fn).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.bb-sheet')).toBeNull();
  });

  it('translates the entries', async () => {
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { setpath: 'Set save path', recheck: 'Force recheck' });
    translate.use('en');
    await openMore();
    expect(entry('files.setSavePath').textContent?.trim()).toBe('Set save path');
    expect(entry('maintenance.forceRecheck').textContent?.trim()).toBe('Force recheck');
  });

  it('asks the bar to center its actions (a tablet is wider than four actions)', () => {
    const bar = fixture.debugElement.query(By.directive(BbActionBar))
      .componentInstance as BbActionBar;
    expect(bar.centered()).toBe(true);
  });

  it('emits a command entry', async () => {
    await openMore();
    entry('maintenance.forceRecheck').click();
    expect(emit).toHaveBeenCalledWith({ type: 'TORRENT_RECHECK' });
  });

  describe('on a tablet', () => {
    const ids = () =>
      Array.from(fixture.nativeElement.querySelectorAll('[data-action-id]')).map(
        (el) => (el as HTMLElement).dataset['actionId'],
      );

    it('shows Start, Stop, the menu groups and Delete, and no More', async () => {
      isPhone.set(false);
      fixture = TestBed.createComponent(SelectionActionBar);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(ids()).toEqual(['start', 'stop', 'files', 'delete']);
    });
  });
});
