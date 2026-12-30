import { TestBed } from '@angular/core/testing';
import { ColumnState, GridApi } from 'ag-grid-community';
import { GridContextMenuService } from '../pages/main/grid/context-menu/grid-context-menu.service';
import { ContextMenuService } from '../services/context-menu.service';
import { GridColumns } from './grid-columns';

describe('GridColumns', () => {
  const saved: ColumnState[] = [{ colId: 'name', width: 300 }];
  const current: ColumnState[] = [{ colId: 'name', width: 400 }];
  const store = { load: vi.fn(), save: vi.fn() };
  const open = vi.fn();
  const items = [{ kind: 'divider' }];
  const api = { applyColumnState: vi.fn(), getColumnState: vi.fn(() => current) };
  const gridApi = api as unknown as GridApi;
  const create = (toSaved?: (state: ColumnState[]) => ColumnState[]) =>
    TestBed.runInInjectionContext(() => new GridColumns(store, toSaved));
  const fire = (columns: GridColumns<unknown>, name: string, event: object = {}) =>
    (columns.options as Record<string, (event: object) => void>)[name](event);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    store.load.mockResolvedValue({ columnState: saved });
    store.save.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        { provide: ContextMenuService, useValue: { open } },
        { provide: GridContextMenuService, useValue: { buildHeaderMenu: () => items } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  it('applies the saved columns and returns them', async () => {
    expect(await create().restore(gridApi)).toBe(saved);
    expect(api.applyColumnState).toHaveBeenCalledExactlyOnceWith({
      state: saved,
      applyOrder: true,
    });
  });

  it('leaves the columns alone when nothing was saved', async () => {
    store.load.mockResolvedValue({ columnState: [] });
    await create().restore(gridApi);
    expect(api.applyColumnState).not.toHaveBeenCalled();
  });

  it('does not touch a grid that was closed while the columns were loading', async () => {
    const restored = create().restore(gridApi);
    TestBed.resetTestingModule();
    await restored;
    expect(api.applyColumnState).not.toHaveBeenCalled();
  });

  it.each(['onColumnMoved', 'onColumnPinned', 'onColumnVisible', 'onSortChanged'])(
    'saves the columns once after %s',
    async (name) => {
      const columns = create();
      await columns.restore(gridApi);
      fire(columns, name);
      fire(columns, name);
      expect(store.save).not.toHaveBeenCalled();
      vi.advanceTimersByTime(500);
      expect(store.save).toHaveBeenCalledExactlyOnceWith({ columnState: current });
    },
  );

  it('saves a new width only when the resizing ended', async () => {
    const columns = create();
    await columns.restore(gridApi);
    fire(columns, 'onColumnResized', { finished: false });
    vi.advanceTimersByTime(500);
    expect(store.save).not.toHaveBeenCalled();
    fire(columns, 'onColumnResized', { finished: true });
    vi.advanceTimersByTime(500);
    expect(store.save).toHaveBeenCalledOnce();
  });

  it('does not save what the app changed, also when that fails', async () => {
    const columns = create();
    api.applyColumnState.mockImplementationOnce(() => fire(columns, 'onColumnMoved'));
    await columns.restore(gridApi);
    columns.withoutSaving(() => fire(columns, 'onColumnVisible'));
    vi.advanceTimersByTime(500);
    expect(store.save).not.toHaveBeenCalled();

    expect(() =>
      columns.withoutSaving(() => {
        throw new Error('boom');
      }),
    ).toThrow('boom');
    fire(columns, 'onColumnVisible');
    vi.advanceTimersByTime(500);
    expect(store.save).toHaveBeenCalledOnce();
  });

  it('can change the state before it is saved', async () => {
    const columns = create((state) => state.map((column) => ({ ...column, hide: true })));
    await columns.restore(gridApi);
    fire(columns, 'onColumnMoved');
    vi.advanceTimersByTime(500);
    expect(store.save).toHaveBeenCalledWith({
      columnState: [{ colId: 'name', width: 400, hide: true }],
    });
  });

  it('opens the menu of the header that was right-clicked', () => {
    const columns = create();
    fire(columns, 'onColumnHeaderContextMenu', {
      column: { getId: () => 'name' },
      api: { getDisplayNameForColumn: () => 'Name' },
    });
    expect(open).toHaveBeenCalledExactlyOnceWith({
      items,
      payload: { colId: 'name', displayName: 'Name' },
    });
    fire(columns, 'onColumnHeaderContextMenu', { column: null });
    expect(open).toHaveBeenCalledOnce();
  });
});
