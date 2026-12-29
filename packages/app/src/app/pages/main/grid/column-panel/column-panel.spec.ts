import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { AllCommunityModule, GridApi, ModuleRegistry, createGrid } from 'ag-grid-community';
import { Torrent } from '../../../../models/torrent.model';
import { ConfirmService } from '../../../../services/confirm.service';
import { PlatformService } from '../../../../services/platform.service';
import { mockTranslateService } from '../../../../test-utils/translate.mock';
import { ColumnPanel } from './column-panel';

ModuleRegistry.registerModules([AllCommunityModule]);

// A real grid, so what the panel asks of it is what it does.
describe('ColumnPanel', () => {
  let api: GridApi<Torrent>;
  let fixture: ComponentFixture<ColumnPanel>;
  const confirm = vi.fn();

  const element = () => fixture.nativeElement as HTMLElement;
  const names = (list: 'visible' | 'hidden') =>
    Array.from(element().querySelectorAll(`[data-testid="${list}"] .bb-column__name`)).map((e) =>
      e.textContent?.trim(),
    );
  const box = (id: string) => element().querySelector<HTMLInputElement>(`[data-id="${id}"]`)!;
  const shownInGrid = () => api.getAllDisplayedColumns().map((c) => c.getColId());
  const type = (text: string) => {
    const input = element().querySelector<HTMLInputElement>('input[type="text"]')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const drop = (previousIndex: number, currentIndex: number) => {
    (fixture.componentInstance as any).drop({ previousIndex, currentIndex });
    fixture.detectChanges();
  };

  beforeEach(() => {
    confirm.mockReset().mockResolvedValue(true);
    api = createGrid<Torrent>(document.createElement('div'), {
      columnDefs: [
        { colId: 'name', field: 'name', headerName: 'Name', width: 321, lockVisible: true },
        { colId: 'size', field: 'size', headerName: 'Size' },
        { colId: 'ratio', field: 'ratio', headerName: 'Ratio' },
        { colId: 'tracker', field: 'tracker', headerName: 'Tracker', hide: true },
        { colId: 'eta', field: 'eta', headerName: 'ETA', hide: true },
      ],
    });
    TestBed.configureTestingModule({
      imports: [ColumnPanel],
      providers: [
        { provide: ConfirmService, useValue: { confirm } },
        { provide: PlatformService, useValue: { isTouch: signal(false) } },
        { provide: TranslateService, useValue: mockTranslateService() },
      ],
    });
    fixture = TestBed.createComponent(ColumnPanel);
    fixture.componentRef.setInput('api', api);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    if (!api.isDestroyed()) api.destroy();
  });

  it('lists the visible columns in their order and the hidden ones by name', () => {
    expect(names('visible')).toEqual(['Name', 'Size', 'Ratio']);
    expect(names('hidden')).toEqual(['ETA', 'Tracker']);
  });

  it('hides and shows a column', () => {
    box('size').click();
    fixture.detectChanges();
    expect(shownInGrid()).toEqual(['name', 'ratio']);
    expect(names('hidden')).toEqual(['ETA', 'Size', 'Tracker']);

    box('eta').click();
    fixture.detectChanges();
    expect(shownInGrid()).toEqual(['name', 'ratio', 'eta']);
  });

  it('does not let a locked column be hidden, but it can be moved', () => {
    expect(box('name').disabled).toBe(true);
    expect(box('size').disabled).toBe(false);

    drop(0, 1);
    expect(shownInGrid()).toEqual(['size', 'name', 'ratio']);
  });

  it('moves a dropped column and leaves the widths alone', () => {
    drop(2, 0);
    expect(shownInGrid()).toEqual(['ratio', 'name', 'size']);
    expect(names('visible')).toEqual(['Ratio', 'Name', 'Size']);
    expect(api.getColumn('name')?.getActualWidth()).toBe(321);
  });

  it('moves a column with Alt and the arrow keys, and keeps the focus on it', async () => {
    const press = (id: string, key: string) =>
      box(id).dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true }));
    document.body.append(element());

    press('size', 'ArrowDown');
    await fixture.whenStable();
    expect(shownInGrid()).toEqual(['name', 'ratio', 'size']);
    expect((document.activeElement as HTMLElement).dataset['id']).toBe('size');

    press('size', 'ArrowDown');
    press('name', 'ArrowUp');
    expect(shownInGrid()).toEqual(['name', 'ratio', 'size']);
  });

  it('searches both lists, with no reordering meanwhile', () => {
    type(' ra');
    expect(names('visible')).toEqual(['Ratio']);
    expect(names('hidden')).toEqual(['Tracker']);
    expect(element().querySelector('.bb-column__handle')).toBeNull();

    type('nothing like this');
    expect(element().querySelector('[data-testid="empty"]')).not.toBeNull();
  });

  it('follows a change made in the grid', async () => {
    api.setColumnsVisible(['size'], false);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(names('visible')).toEqual(['Name', 'Ratio']);
    });
  });

  it('restores the default columns once confirmed', async () => {
    const restore = () =>
      element().querySelector<HTMLButtonElement>('[data-testid="restore"]')!.click();
    drop(2, 0);
    api.setColumnsPinned(['ratio'], 'left');

    confirm.mockResolvedValue(false);
    restore();
    await fixture.whenStable();
    expect(shownInGrid()).toEqual(['ratio', 'name', 'size']);

    confirm.mockResolvedValue(true);
    restore();
    await vi.waitFor(() => expect(shownInGrid()).toEqual(['name', 'size', 'eta', 'ratio']));
    expect(api.getColumn('ratio')!.isPinned()).toBe(false);
  });

  it('closes with its button and with Escape', () => {
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    element().querySelector<HTMLButtonElement>('[data-testid="close"]')!.click();
    element()
      .querySelector('input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toHaveBeenCalledTimes(2);
  });
});
