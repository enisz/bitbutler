import { Clipboard } from '@angular/cdk/clipboard';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgbActiveModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { TimeagoIntl, provideTimeago } from 'ngx-timeago';
import { Subject } from 'rxjs';
import { Torrent } from '../../models/torrent.model';
import { CommandBusService } from '../../services/command-bus.service';
import { PlatformService } from '../../services/platform.service';
import { ToastService } from '../../services/toast.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { TorrentDetails } from './torrent-details';
import { TorrentDetailsActionsService } from './torrent-details-actions.service';
import { TorrentDetailsDataService } from './torrent-details-data.service';

describe('TorrentDetails', () => {
  const isPhone = signal(false);
  let component: TorrentDetails;
  let fixture: ComponentFixture<TorrentDetails>;
  let mockActiveModal: Partial<NgbActiveModal>;
  let commands$: Subject<any>;
  let mockDataService: {
    activeTabId: ReturnType<typeof signal<any>>;
    localPath: ReturnType<typeof signal<string | null>>;
    singleFile: ReturnType<typeof signal<boolean>>;
    torrent: ReturnType<typeof signal<any>>;
    trackers: ReturnType<typeof signal<any[]>>;
    trackersLoading: ReturnType<typeof signal<boolean>>;
    webSeeds: ReturnType<typeof signal<any[]>>;
    webSeedsEditable: ReturnType<typeof signal<boolean>>;
    webSeedsStatus: ReturnType<typeof signal<any>>;
    webSeedsError: ReturnType<typeof signal<string>>;
    peers: ReturnType<typeof signal<any[]>>;
    peersLoading: ReturnType<typeof signal<boolean>>;
    content: ReturnType<typeof signal<any[]>>;
    contentLoading: ReturnType<typeof signal<boolean>>;
    properties: ReturnType<typeof signal<any>>;
    errorLog: ReturnType<typeof signal<any>>;
    localTorrentData: ReturnType<typeof signal<any>>;
    selectTab: ReturnType<typeof vi.fn>;
    init: ReturnType<typeof vi.fn>;
    stopAll: ReturnType<typeof vi.fn>;
    context: ReturnType<typeof vi.fn>;
  };
  let mockActionsService: Record<string, ReturnType<typeof vi.fn>>;
  let torrentsMap: ReturnType<typeof signal<Map<string, Torrent>>>;
  let toast: Record<'info' | 'danger' | 'copied', ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    torrentsMap = signal(new Map<string, Torrent>());
    toast = { info: vi.fn(), danger: vi.fn(), copied: vi.fn() };
    isPhone.set(false);
    mockActiveModal = { close: vi.fn(), dismiss: vi.fn() };
    commands$ = new Subject();
    const activeTabIdSignal = signal<any>('general');
    mockDataService = {
      activeTabId: activeTabIdSignal,
      localPath: signal<string | null>(null),
      singleFile: signal(false),
      torrent: signal<any>(null),
      trackers: signal<any[]>([]),
      trackersLoading: signal(false),
      webSeeds: signal<any[]>([]),
      webSeedsEditable: signal(false),
      webSeedsStatus: signal<any>('loading'),
      webSeedsError: signal(''),
      peers: signal<any[]>([]),
      peersLoading: signal(false),
      content: signal<any[]>([]),
      contentLoading: signal(false),
      properties: signal<any>(null),
      errorLog: signal<any>(null),
      localTorrentData: signal<any>(null),
      selectTab: vi.fn((id: any) => activeTabIdSignal.set(id)),
      init: vi.fn(),
      stopAll: vi.fn(),
      context: vi.fn().mockReturnValue({}),
    };
    mockActionsService = {
      deleteTorrent: vi.fn(),
      resume: vi.fn(),
      pause: vi.fn(),
      forceResume: vi.fn(),
      openTransferLimitsModal: vi.fn(),
      openShareLimitsModal: vi.fn(),
      rename: vi.fn(),
      setSavePath: vi.fn(),
      openPath: vi.fn(),
      changeCategory: vi.fn(),
      removeCategory: vi.fn(),
      changeTags: vi.fn(),
      removeAllTags: vi.fn(),
      forceReannounce: vi.fn(),
      exportTorrentFile: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [TorrentDetails],
      providers: [
        { provide: NgbActiveModal, useValue: mockActiveModal },
        {
          provide: PlatformService,
          useValue: { isPhone, isTouch: signal(false), can: () => true },
        },
        { provide: TorrentStoreService, useValue: { torrentsMap } },
        {
          provide: CommandBusService,
          useValue: { commands$: commands$.asObservable(), emit: vi.fn() },
        },
        { provide: Clipboard, useValue: { copy: vi.fn() } },
        { provide: ToastService, useValue: toast },
        provideTimeago({ intl: { provide: TimeagoIntl, useClass: TimeagoIntl } }),
      ],
    })
      .overrideComponent(TorrentDetails, {
        set: {
          providers: [
            { provide: TorrentDetailsDataService, useValue: mockDataService },
            { provide: TorrentDetailsActionsService, useValue: mockActionsService },
          ],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(TorrentDetails);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have 5 tabs defined', () => {
    expect(component.tabs).toHaveLength(5);
  });

  it('takes the tab labels from the language files', () => {
    expect(component.tabs.map((tab) => tab.labelKey)).toEqual([
      'components.modals.torrent-details.tab.general',
      'components.modals.torrent-details.tab.trackers',
      'components.modals.torrent-details.tab.peers',
      'components.modals.torrent-details.tab.http-sources',
      'components.modals.torrent-details.tab.content',
    ]);
  });

  it('should default to the general tab', () => {
    expect(component.activeTabId()).toBe('general');
  });

  describe('selectTab', () => {
    it('delegates to the data service and reflects the change', () => {
      component.selectTab('trackers');
      expect(mockDataService.selectTab).toHaveBeenCalledWith('trackers');
      expect(component.activeTabId()).toBe('trackers');
    });
  });

  describe('copyHash', () => {
    it('copies the hash and shows it in the copied toast', () => {
      torrentsMap.set(new Map([['abc123', { hash: 'abc123' } as Torrent]]));
      fixture.componentRef.setInput('hash', 'abc123');
      component.copyHash();
      expect(TestBed.inject(Clipboard).copy).toHaveBeenCalledWith('abc123');
      expect(toast.copied).toHaveBeenCalledWith('abc123', 'components.modals.torrent-details.hash');
    });
  });

  describe('torrent computed', () => {
    it('should return null when no hash is set', () => {
      fixture.componentRef.setInput('hash', null);
      expect(component.torrent()).toBeNull();
    });
  });

  describe('ngOnInit', () => {
    it('initializes the data service with the hash and context inputs', async () => {
      fixture.componentRef.setInput('hash', 'abc123');
      fixture.componentRef.setInput('context', { editMode: true });
      await component.ngOnInit();
      expect(mockDataService.init).toHaveBeenCalledWith('abc123', { editMode: true });
    });

    it('selects the tabToOpen input on the data service', async () => {
      fixture.componentRef.setInput('tabToOpen', 'content');
      await component.ngOnInit();
      expect(mockDataService.selectTab).toHaveBeenCalledWith('content');
    });
  });

  describe('TORRENT_DELETED handling', () => {
    it('stops the data service and closes the modal when this torrent is deleted', async () => {
      fixture.componentRef.setInput('hash', 'abc123');
      await component.ngOnInit();

      commands$.next({ type: 'TORRENT_DELETED', hash: 'abc123' });

      expect(mockDataService.stopAll).toHaveBeenCalled();
      expect(mockActiveModal.close).toHaveBeenCalled();
    });

    it('ignores TORRENT_DELETED events for a different hash', async () => {
      fixture.componentRef.setInput('hash', 'abc123');
      await component.ngOnInit();

      commands$.next({ type: 'TORRENT_DELETED', hash: 'other-hash' });

      expect(mockDataService.stopAll).not.toHaveBeenCalled();
      expect(mockActiveModal.close).not.toHaveBeenCalled();
    });
  });

  describe('header', () => {
    const q = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;

    it('desktop keeps hash, size and added', () => {
      expect(q('.bb-header-meta')).not.toBeNull();
      expect(q('.bb-header-status-dot')).not.toBeNull();
    });

    it('phone shows only the name and a back button before it, not beside the tabs', () => {
      isPhone.set(true);
      fixture.detectChanges();
      expect(q('.bb-header-meta')).toBeNull();
      expect(q('.bb-header-status-dot')).toBeNull();
      const back = q('.bb-btn-back');
      expect(back.getAttribute('aria-label')).toBe('general.button.back');
      expect(back.nextElementSibling?.classList).toContain('modal-title');
      expect(q('.modal-header > .btn-close')).toBeNull();
    });

    it('desktop keeps the X at the end of the header', () => {
      expect(q('.bb-btn-back')).toBeNull();
      expect(q('.modal-header > .btn-close').getAttribute('aria-label')).toBe(
        'general.button.close',
      );
    });
  });

  describe('tabs', () => {
    const scrolled: string[] = [];
    let original: typeof Element.prototype.scrollIntoView;

    beforeEach(() => {
      original = Element.prototype.scrollIntoView;
      scrolled.length = 0;
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.textContent!.trim());
      };
    });
    afterEach(() => (Element.prototype.scrollIntoView = original));

    it('selecting a tab scrolls it into view', async () => {
      component.selectTab('content');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(scrolled.at(-1)).toBe('components.modals.torrent-details.tab.content');
    });
  });

  describe('footer actions', () => {
    const q = <T extends HTMLElement = HTMLButtonElement>(selector: string) =>
      fixture.nativeElement.querySelector(selector) as T;
    const item = (id: string) => q(`[data-menu-action-id="${id}"]`);
    const barIds = () =>
      Array.from(fixture.nativeElement.querySelectorAll('[data-action-id]')).map(
        (el) => (el as HTMLElement).dataset['actionId'],
      );
    const phone = () => {
      isPhone.set(true);
      fixture.detectChanges();
    };

    it('opens with the header focused, so the hash chip is not highlighted', () => {
      const header = q('.modal-header');
      expect(header.hasAttribute('ngbAutofocus')).toBe(true);
      expect(header.getAttribute('tabindex')).toBe('-1');
    });

    it('desktop footer shows five groups, Delete and Close', () => {
      expect(barIds()).toEqual([
        'control',
        'files',
        'manage',
        'transfer',
        'maintenance',
        'delete',
        'close',
      ]);
      expect(q('.modal-footer .bb-action-bar--spread')).not.toBeNull();
      q('[data-action-id="close"]').click();
      expect(mockActiveModal.dismiss).toHaveBeenCalled();
    });

    it('phone footer shows Start, Stop, Delete, More and no Close', () => {
      phone();
      expect(barIds()).toEqual(['resume', 'pause', 'delete', 'more']);
    });

    it('phone footer uses the short labels, the More sheet the full ones', () => {
      phone();
      const label = (id: string) => q(`[data-action-id="${id}"]`).textContent!.trim();

      expect([label('resume'), label('pause'), label('delete')]).toEqual([
        'pages.main.selection.start',
        'pages.main.selection.stop',
        'general.button.delete',
      ]);

      q('[data-action-id="more"]').click();
      fixture.detectChanges();
      const sheetLabel = (id: string) =>
        document.querySelector(`[data-menu-action-id="${id}"]`)!.textContent;
      expect(sheetLabel('resume')).toContain('components.modals.torrent-details.general.resume');
      expect(sheetLabel('pause')).toContain('components.modals.torrent-details.general.pause');
    });

    it('delete button calls actionsService.deleteTorrent', () => {
      q('[data-action-id="delete"]').click();
      expect(mockActionsService['deleteTorrent']).toHaveBeenCalled();
    });

    it.each([
      ['force-reannounce', 'forceReannounce'],
      ['export-torrent-file', 'exportTorrentFile'],
      ['rename', 'rename'],
    ])('the %s item calls actionsService.%s', (id, method) => {
      item(id).click();
      expect(mockActionsService[method]).toHaveBeenCalled();
    });

    describe('open destination item', () => {
      it('is disabled and does not call openPath when there is no localPath', () => {
        expect(item('open-path').disabled).toBe(true);
        expect(item('open-path').hasAttribute('title')).toBe(false);
        const tooltip = fixture.debugElement
          .query(By.css('[data-menu-action-id="open-path"]'))
          .injector.get(NgbTooltip);
        expect(tooltip.ngbTooltip).toContain('open-destination-unresolved');
        item('open-path').click();
        expect(mockActionsService['openPath']).not.toHaveBeenCalled();
      });

      it('is enabled and calls openPath when there is a localPath', () => {
        mockDataService.localPath.set('/mnt/x');
        fixture.detectChanges();
        expect(item('open-path').disabled).toBe(false);
        item('open-path').click();
        expect(mockActionsService['openPath']).toHaveBeenCalled();
      });
    });

    it('the back button dismisses the dialog', () => {
      phone();
      q('.bb-btn-back').click();
      expect(mockActiveModal.dismiss).toHaveBeenCalled();
    });
  });
});
