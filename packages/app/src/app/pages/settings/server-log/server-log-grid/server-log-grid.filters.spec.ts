import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { AllCommunityModule, GridApi, ModuleRegistry } from 'ag-grid-community';
import { provideTimeago } from 'ngx-timeago';
import { QbLogEntry, QbLogMessageType } from '../../../../models/qbittorrent.model';
import { ContextMenuService } from '../../../../services/context-menu.service';
import { DateFormatService } from '../../../../services/date-format.service';
import { ServerLogGridSettingsService } from '../../../../services/server-log-grid.settings.service';
import { ThemeService } from '../../../../services/theme.service';
import { GridContextMenuService } from '../../../main/grid/context-menu/grid-context-menu.service';
import { ServerLogGrid } from './server-log-grid';

ModuleRegistry.registerModules([AllCommunityModule]);

const now = Math.floor(Date.now() / 1000);
const entry = (id: number, minutesAgo: number, type: QbLogMessageType, message: string) => ({
  id,
  timestamp: now - minutesAgo * 60,
  type,
  message,
});
const ENTRIES: QbLogEntry[] = [
  entry(3, 1, QbLogMessageType.Critical, 'Failed to listen'),
  entry(2, 30, QbLogMessageType.Warning, 'File error'),
  entry(1, 300, QbLogMessageType.Normal, 'Started'),
];

/** The filters in a real grid: the other spec leaves the template out. */
describe('ServerLogGrid column filters', () => {
  let fixture: ComponentFixture<ServerLogGrid>;
  let api: GridApi<QbLogEntry>;
  let ready: boolean;

  const shown = (): number[] => {
    const ids: number[] = [];
    api.forEachNodeAfterFilterAndSort((node) => ids.push(node.data!.id));
    return ids;
  };

  beforeEach(async () => {
    ready = false;
    TestBed.configureTestingModule({
      imports: [ServerLogGrid],
      providers: [
        provideTranslateService(),
        provideTimeago(),
        { provide: ThemeService, useValue: { effectiveMode: signal('dark') } },
        {
          provide: DateFormatService,
          useValue: { resolved: signal({}), format: (v: number) => `date ${v}` },
        },
        {
          provide: ServerLogGridSettingsService,
          useValue: { load: vi.fn().mockResolvedValue({ columnState: [] }), save: vi.fn() },
        },
        { provide: ContextMenuService, useValue: {} },
        { provide: GridContextMenuService, useValue: {} },
      ],
    });
    fixture = TestBed.createComponent(ServerLogGrid);
    // The animation removes a row 400 ms later, when the test environment may be gone already.
    fixture.componentInstance.gridOptions.animateRows = false;
    fixture.componentInstance.onGridReady = (e) => {
      api = e.api;
      ready = true;
    };
    fixture.componentRef.setInput('entries', ENTRIES);
    fixture.detectChanges();
    await vi.waitFor(() => expect(ready && shown()).toHaveLength(3));
    fixture.detectChanges();
  });

  it.each([
    ['age', { operator: 'lt', from: 1, to: null, unit: 'hours' }, [3, 2]],
    ['type', { values: ['warning'] }, [2]],
    ['type_raw', { operator: 'gte', from: 2, to: null }, [3, 2]],
    ['message', { operator: 'contains', value: 'fail' }, [3]],
  ])('filters by %s', async (colId, model, ids) => {
    expect(shown()).toEqual([3, 2, 1]);
    await api.setColumnFilterModel(colId, model);
    api.onFilterChanged();
    await vi.waitFor(() => expect(shown()).toEqual(ids));
  });

  it('keeps the filter when new entries arrive, and deselects what it hides', async () => {
    api.getRowNode('1')!.setSelected(true);
    await api.setColumnFilterModel('type', { values: ['critical'] });
    api.onFilterChanged();
    await vi.waitFor(() => expect(shown()).toEqual([3]));
    // The grid sends its events a moment later.
    await vi.waitFor(() => expect(api.getSelectedNodes()).toEqual([]));

    const added = [
      entry(5, 0, QbLogMessageType.Critical, 'Failed again'),
      entry(4, 0, QbLogMessageType.Info, 'Listening'),
    ];
    fixture.componentRef.setInput('entries', [...added, ...ENTRIES]);
    fixture.detectChanges();
    await vi.waitFor(() => expect(shown()).toEqual([5, 3]));
  });
});
