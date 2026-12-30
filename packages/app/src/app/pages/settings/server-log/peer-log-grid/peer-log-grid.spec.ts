import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { AllCommunityModule, GridApi, ModuleRegistry } from 'ag-grid-community';
import { provideTimeago } from 'ngx-timeago';
import { QbLogPeerEntry } from '../../../../models/qbittorrent.model';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { DateFormatService } from '../../../../services/date-format.service';
import { PeerLogGridSettingsService } from '../../../../services/peer-log-grid.settings.service';
import { ThemeService } from '../../../../services/theme.service';
import { GridContextMenuService } from '../../../main/grid/context-menu/grid-context-menu.service';
import { PeerLogGrid } from './peer-log-grid';

ModuleRegistry.registerModules([AllCommunityModule]);

const now = Math.floor(Date.now() / 1000);
const ENTRIES: QbLogPeerEntry[] = [
  { id: 3, ip: '192.0.2.3', timestamp: now - 60, blocked: false, reason: '' },
  { id: 2, ip: '192.0.2.2', timestamp: now - 1800, blocked: true, reason: 'IP filter' },
  { id: 1, ip: '198.51.100.1', timestamp: now - 18000, blocked: true, reason: 'privileged port' },
];

/** What it shares with the grid of the general log is tested there. */
describe('PeerLogGrid', () => {
  let fixture: ComponentFixture<PeerLogGrid>;
  let api: GridApi<QbLogPeerEntry> | undefined;

  const shown = (): number[] => {
    const ids: number[] = [];
    api?.forEachNodeAfterFilterAndSort((node) => ids.push(node.data!.id));
    return ids;
  };

  beforeEach(async () => {
    api = undefined;
    TestBed.configureTestingModule({
      imports: [PeerLogGrid],
      providers: [
        provideTranslateService(),
        provideTimeago(),
        { provide: ThemeService, useValue: { effectiveMode: signal('dark') } },
        {
          provide: DateFormatService,
          useValue: { resolved: signal({}), format: (v: number) => `date ${v}` },
        },
        {
          provide: PeerLogGridSettingsService,
          useValue: { load: vi.fn().mockResolvedValue({ columnState: [] }), save: vi.fn() },
        },
        { provide: ContextMenuService, useValue: {} },
        { provide: GridContextMenuService, useValue: {} },
      ],
    });
    fixture = TestBed.createComponent(PeerLogGrid);
    // The animation removes a row 400 ms later, when the test environment may be gone already.
    fixture.componentInstance.gridOptions.animateRows = false;
    fixture.componentInstance.onGridReady = (e) => (api = e.api);
    fixture.componentRef.setInput('entries', ENTRIES);
    fixture.detectChanges();
    await vi.waitFor(() => expect(shown()).toEqual([3, 2, 1]));
    fixture.detectChanges();
  });

  it('shows the event as a word', () => {
    const cell = (id: string) =>
      api!.getCellValue({ rowNode: api!.getRowNode(id)!, colKey: 'event', useFormatter: true });
    expect(cell('3')).toContain('event.banned');
    expect(cell('2')).toContain('event.blocked');
  });

  it.each([
    ['age', { operator: 'lt', from: 1, to: null, unit: 'hours' }, [3, 2]],
    ['ip', { operator: 'contains', value: '192.0' }, [3, 2]],
    ['event', { values: ['banned'] }, [3]],
    ['reason', { operator: 'contains', value: 'port' }, [1]],
  ])('filters by %s', async (colId, model, ids) => {
    await api!.setColumnFilterModel(colId, model);
    api!.onFilterChanged();
    await vi.waitFor(() => expect(shown()).toEqual(ids));
  });

  it('colors a blocked peer as a warning and a banned one as critical', () => {
    const rules = fixture.componentInstance.gridOptions.rowClassRules!;
    const classes = (data: QbLogPeerEntry) =>
      Object.keys(rules).filter((name) => (rules[name] as (params: unknown) => boolean)({ data }));
    expect(classes(ENTRIES[1])).toEqual(['text-warning-emphasis bg-warning-subtle']);
    expect(classes(ENTRIES[0])).toEqual(['text-danger bg-danger-subtle']);
  });

  it('copies the address of the clicked entry', () => {
    const copied = vi.fn();
    fixture.componentInstance.copyText.subscribe(copied);
    fixture.componentInstance.gridOptions.onRowClicked!({
      data: ENTRIES[1],
      event: new MouseEvent('click'),
    } as never);
    expect(copied).toHaveBeenCalledExactlyOnceWith('192.0.2.2');
  });
});
