import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import type { ColDef, GridApi } from 'ag-grid-community';
import { provideTimeago } from 'ngx-timeago';
import { DatepickerRangeFilter } from '../../../../components/column-filters/datepicker-range-filter/datepicker-range-filter';
import { DurationColumnFilter } from '../../../../components/column-filters/duration-column-filter/duration-column-filter';
import { NumberColumnFilter } from '../../../../components/column-filters/number-column-filter/number-column-filter';
import {
  SetColumnFilter,
  SetColumnFilterParams,
} from '../../../../components/column-filters/set-column-filter/set-column-filter';
import { TextColumnFilter } from '../../../../components/column-filters/text-column-filter/text-column-filter';
import { QbLogEntry, QbLogMessageType } from '../../../../models/qbittorrent.model';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { DateFormatService } from '../../../../services/date-format.service';
import { ServerLogGridSettingsService } from '../../../../services/server-log-grid.settings.service';
import { ThemeService } from '../../../../services/theme.service';
import { GridContextMenuService } from '../../../main/grid/context-menu/grid-context-menu.service';
import { ServerLogGrid } from './server-log-grid';

const ENTRY: QbLogEntry = {
  id: 5,
  message: 'hello',
  timestamp: Math.floor(Date.now() / 1000) - 1200,
  type: QbLogMessageType.Warning,
};

describe('ServerLogGrid', () => {
  let fixture: ComponentFixture<ServerLogGrid>;
  let grid: ServerLogGrid;
  const copied = vi.fn();
  const load = vi.fn();
  const resolved = signal({});

  const col = (id: string) => grid.colDefs().find((def) => def.colId === id)!;
  const format = (id: string, value: unknown) =>
    (col(id).valueFormatter as (params: unknown) => string)({ value });

  beforeEach(() => {
    vi.clearAllMocks();
    load.mockResolvedValue({ columnState: [] });
    TestBed.configureTestingModule({
      imports: [ServerLogGrid],
      providers: [
        provideTranslateService(),
        provideTimeago(),
        { provide: ThemeService, useValue: { effectiveMode: signal('dark') } },
        { provide: DateFormatService, useValue: { resolved, format: (v: number) => `date ${v}` } },
        { provide: ServerLogGridSettingsService, useValue: { load, save: vi.fn() } },
        { provide: ContextMenuService, useValue: { open: vi.fn() } },
        { provide: GridContextMenuService, useValue: { buildHeaderMenu: vi.fn(() => []) } },
      ],
    });
    TestBed.overrideComponent(ServerLogGrid, { set: { template: '', imports: [] } });
    fixture = TestBed.createComponent(ServerLogGrid);
    grid = fixture.componentInstance;
    grid.copyMessage.subscribe(copied);
    fixture.componentRef.setInput('entries', [ENTRY]);
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  it('has the raw level in a hidden column, next to the readable one', () => {
    expect(grid.colDefs().map((def) => def.colId)).toEqual([
      'timestamp',
      'age',
      'type',
      'type_raw',
      'message',
    ]);
    expect(grid.colDefs().filter((def) => def.initialHide)).toEqual([col('type_raw')]);
    expect(col('type_raw').valueFormatter).toBeUndefined();
    expect(format('type', QbLogMessageType.Warning)).toContain('level.warning');
  });

  it('formats the full date and the time ago', () => {
    expect(format('timestamp', ENTRY.timestamp)).toBe(`date ${ENTRY.timestamp}`);
    expect(format('age', ENTRY.timestamp)).toBe('20 minutes ago');
  });

  it('filters each column with the filter of its kind', () => {
    expect(grid.colDefs().map((def) => def.filter)).toEqual([
      DatepickerRangeFilter,
      DurationColumnFilter,
      SetColumnFilter,
      NumberColumnFilter,
      TextColumnFilter,
    ]);
  });

  it('filters the time ago by the age in seconds, and the level by its id', () => {
    const value = (id: string) =>
      (col(id).filterValueGetter as (params: unknown) => unknown)({ data: ENTRY });
    expect(value('age')).toBeGreaterThanOrEqual(1200);
    expect(value('age')).toBeLessThan(1260);
    expect(value('type')).toBe('warning');
  });

  it('offers the levels of the log with their counts, by severity', () => {
    const entries = [
      ENTRY,
      { ...ENTRY, id: 4, type: QbLogMessageType.Normal },
      { ...ENTRY, id: 3 },
    ];
    fixture.componentRef.setInput('entries', entries);
    const items = (col('type').filterParams as SetColumnFilterParams).getItems();
    expect(items.map(({ key, count }) => [key, count])).toEqual([
      ['normal', 1],
      ['warning', 2],
    ]);
  });

  it('drops the rows a filter hides from the selection', () => {
    const hidden = { rowIndex: null };
    const api = { getSelectedNodes: () => [{ rowIndex: 0 }, hidden], setNodesSelected: vi.fn() };
    grid.gridOptions.onModelUpdated!({ api } as never);
    expect(api.setNodesSelected).toHaveBeenCalledExactlyOnceWith({
      nodes: [hidden],
      newValue: false,
    });
  });

  it('sorts entries of the same second by id', () => {
    const compare = col('timestamp').comparator as Exclude<
      ColDef<QbLogEntry>['comparator'],
      object | undefined
    >;
    const node = (id: number) => ({ data: { ...ENTRY, id } }) as never;
    expect((compare as (...args: unknown[]) => number)(1, 1, node(5), node(4))).toBeGreaterThan(0);
  });

  it('colors the rows by level, leaving the normal ones alone', () => {
    const rules = grid.gridOptions.rowClassRules!;
    const classes = (type: QbLogMessageType) =>
      Object.keys(rules).filter((name) =>
        (rules[name] as (params: unknown) => boolean)({ data: { ...ENTRY, type } }),
      );
    expect(classes(QbLogMessageType.Normal)).toEqual([]);
    expect(classes(QbLogMessageType.Info)[0]).toContain('bg-info-subtle');
    expect(classes(QbLogMessageType.Warning)[0]).toContain('bg-warning-subtle');
    expect(classes(QbLogMessageType.Critical)).toEqual(['text-danger bg-danger-subtle']);
  });

  it('copies on a plain click; with a modifier the click only selects', () => {
    const click = (init: MouseEventInit) =>
      grid.gridOptions.onRowClicked!({
        data: ENTRY,
        event: new MouseEvent('click', init),
      } as never);
    click({ ctrlKey: true });
    click({ shiftKey: true });
    expect(copied).not.toHaveBeenCalled();
    click({});
    expect(copied).toHaveBeenCalledExactlyOnceWith('hello');
  });

  it('copies the selected messages in the order of the list', () => {
    const node = (rowIndex: number, message: string) => ({ rowIndex, data: { message } });
    const getSelectedNodes = vi.fn(() => [node(4, 'second'), node(1, 'first')]);
    grid.onGridReady({ api: { getSelectedNodes } } as never);
    (grid as unknown as { copySelected: () => void }).copySelected();
    expect(copied).toHaveBeenCalledExactlyOnceWith('first\nsecond');
  });

  it.each([
    ['puts the topmost visible row back when scrolled down', 300, '3'],
    ['shows the new entries when at the top', 0, null],
  ])('%s', (_name, top, kept) => {
    // Rows 5 and 4 are rendered ahead, above the visible area.
    const nodes = ['5', '4', '3'].map((id, i) => ({ id, rowTop: 200 + i * 50, rowHeight: 50 }));
    const api = {
      getVerticalPixelRange: () => ({ top, bottom: top + 500 }),
      getFirstDisplayedRowIndex: () => 0,
      getDisplayedRowAtIndex: (index: number) => nodes[index],
      getRowNode: (id: string) => nodes.find((node) => node.id === id),
      ensureNodeVisible: vi.fn(),
    };
    grid.onGridReady({ api: api as unknown as GridApi<QbLogEntry> } as never);
    fixture.componentRef.setInput('entries', [{ ...ENTRY, id: 6 }, ENTRY]);
    fixture.detectChanges();
    grid.gridOptions.onRowDataUpdated!({ api } as never);
    if (kept) expect(api.ensureNodeVisible).toHaveBeenCalledExactlyOnceWith(nodes[2], 'top');
    else expect(api.ensureNodeVisible).not.toHaveBeenCalled();
  });

  it('restores the stored columns', async () => {
    const columnState = [{ colId: 'type_raw', hide: false }];
    load.mockResolvedValue({ columnState });
    const applyColumnState = vi.fn();
    grid.onGridReady({ api: { applyColumnState } } as never);
    await vi.waitFor(() =>
      expect(applyColumnState).toHaveBeenCalledWith({ state: columnState, applyOrder: true }),
    );
  });
});
