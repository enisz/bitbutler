import { Clipboard } from '@angular/cdk/clipboard';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { TimeagoIntl, provideTimeago } from 'ngx-timeago';
import { Subject } from 'rxjs';
import { CommandBusService } from '../../services/command-bus.service';
import { ConfirmService } from '../../services/confirm.service';
import { ModalGuardService } from '../../services/modal-guard.service';
import { ToastService } from '../../services/toast.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { ViewportService } from '../../services/viewport.service';
import { TorrentDetails } from './torrent-details';
import { TorrentDetailsActionsService } from './torrent-details-actions.service';
import { TorrentDetailsDataService } from './torrent-details-data.service';

describe('TorrentDetails', () => {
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
  let torrentsMap: ReturnType<typeof signal<Map<string, any>>>;
  let isPhone: ReturnType<typeof signal<boolean>>;

  beforeEach(async () => {
    isPhone = signal(false);
    torrentsMap = signal(new Map<string, any>());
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
        { provide: ViewportService, useValue: { isPhone } },
        { provide: TorrentStoreService, useValue: { torrentsMap } },
        {
          provide: CommandBusService,
          useValue: { commands$: commands$.asObservable(), emit: vi.fn() },
        },
        { provide: ConfirmService, useValue: { confirm: vi.fn().mockResolvedValue(true) } },
        { provide: Clipboard, useValue: { copy: vi.fn() } },
        { provide: ToastService, useValue: { info: vi.fn(), danger: vi.fn() } },
        provideTimeago({ intl: { provide: TimeagoIntl, useClass: TimeagoIntl } }),
      ],
    })
      .overrideComponent(TorrentDetails, {
        set: {
          providers: [
            ModalGuardService,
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

  it('should have 4 tabs defined', () => {
    expect(component.tabs).toHaveLength(4);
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

  describe('phone layout', () => {
    const el = () => fixture.nativeElement as HTMLElement;

    let original: typeof Element.prototype.scrollIntoView | undefined;

    beforeEach(() => {
      // jsdom does not implement scrollIntoView
      original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = () => {};
    });

    afterEach(() => {
      if (original) Element.prototype.scrollIntoView = original;
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    });

    it('shows only the name and close button in the header on phone', () => {
      isPhone.set(true);
      fixture.detectChanges();
      expect(el().querySelector('.bb-header-status-dot')).toBeNull();
      expect(el().querySelector('.bb-hash-chip')).toBeNull();
      expect(el().querySelector('.bb-header-meta')).toBeNull();
      expect(el().querySelector('h5.modal-title')).not.toBeNull();
      expect(el().querySelector('.btn-close')).not.toBeNull();
    });

    it('keeps the full header on desktop', () => {
      expect(el().querySelector('.bb-header-status-dot')).not.toBeNull();
      expect(el().querySelector('.bb-hash-chip')).not.toBeNull();
      expect(el().querySelector('.bb-header-meta')).not.toBeNull();
    });

    it('keeps the close button visible next to a very long name on phone', () => {
      isPhone.set(true);
      torrentsMap.set(new Map([['h', { hash: 'h', name: 'x'.repeat(300), state: 'pausedUP' }]]));
      fixture.componentRef.setInput('hash', 'h');
      fixture.detectChanges();
      const title = el().querySelector('h5.modal-title')!;
      expect(title.classList.contains('bb-title-clamp')).toBe(true);
      const close = el().querySelector('.btn-close');
      expect(close).not.toBeNull();
      expect(title.contains(close)).toBe(false);
    });

    it('marks the tab bar scrollable on phone', () => {
      isPhone.set(true);
      fixture.detectChanges();
      expect(el().querySelector('ul.bb-modal-tabs')!.classList).toContain('bb-modal-tabs--scroll');
    });

    it('does not mark the tab bar scrollable on desktop', () => {
      expect(el().querySelector('ul.bb-modal-tabs')!.classList).not.toContain(
        'bb-modal-tabs--scroll',
      );
    });

    it('scrolls the initially requested tab into view on phone', async () => {
      const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
      isPhone.set(true);
      mockDataService.activeTabId.set('content');
      fixture.detectChanges();
      await fixture.whenStable();
      const links = el().querySelectorAll('ul.bb-modal-tabs .nav-link');
      const contentIndex = component.tabs.findIndex((t) => t.id === 'content');
      const idx = spy.mock.contexts.indexOf(links[contentIndex]);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(spy.mock.calls[idx][0]).toEqual({ inline: 'nearest', block: 'nearest' });
      spy.mockRestore();
    });

    it('scrolls the selected tab into view when a tab is clicked on phone', async () => {
      const spy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
      isPhone.set(true);
      fixture.detectChanges();
      await fixture.whenStable();
      spy.mockClear();
      const links = el().querySelectorAll<HTMLElement>('ul.bb-modal-tabs .nav-link');
      links[1].click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(spy.mock.contexts).toContain(links[1]);
      spy.mockRestore();
    });
  });

  describe('footer groups', () => {
    const el = () => fixture.nativeElement as HTMLElement;

    let original: typeof Element.prototype.scrollIntoView | undefined;

    beforeEach(() => {
      // jsdom does not implement scrollIntoView
      original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = () => {};
    });

    afterEach(() => {
      if (original) Element.prototype.scrollIntoView = original;
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    });

    it('renders the desktop dropdowns from the shared groups', () => {
      expect(el().querySelectorAll('.modal-footer [ngbDropdown]')).toHaveLength(5);
      expect(el().querySelectorAll('.modal-footer [ngbDropdownItem]')).toHaveLength(14);
      expect(el().querySelector('.modal-footer .ms-auto')).not.toBeNull();
    });

    it('shows one Actions button and Delete on phone, no dropdowns and no Close', () => {
      isPhone.set(true);
      fixture.detectChanges();
      expect(el().querySelectorAll('.modal-footer [ngbDropdown]')).toHaveLength(0);
      expect(el().querySelector('.modal-footer .ms-auto')).toBeNull();
      expect(el().querySelector('[data-testid="details-actions-button"]')).not.toBeNull();
      expect(el().querySelector('.modal-footer .btn-danger')).not.toBeNull();
    });

    it('exposes the Actions button as a dialog trigger with its expanded state', () => {
      isPhone.set(true);
      fixture.detectChanges();
      const btn = el().querySelector<HTMLElement>('[data-testid="details-actions-button"]')!;
      expect(btn.getAttribute('aria-haspopup')).toBe('dialog');
      expect(btn.getAttribute('aria-expanded')).toBe('false');
      btn.click();
      fixture.detectChanges();
      expect(btn.getAttribute('aria-expanded')).toBe('true');
    });

    it('opens the Actions sheet with every group as a section on phone', () => {
      isPhone.set(true);
      fixture.detectChanges();
      expect(el().querySelector('app-bb-bottom-sheet .bb-sheet')).toBeNull();
      el().querySelector<HTMLElement>('[data-testid="details-actions-button"]')!.click();
      fixture.detectChanges();
      expect(el().querySelector('app-bb-bottom-sheet .bb-sheet')).not.toBeNull();
      expect(el().querySelectorAll('.bb-more__label')).toHaveLength(5);
      expect(el().querySelectorAll('.bb-more__item')).toHaveLength(14);
    });

    it('runs the action and closes the sheet when an action is tapped', () => {
      isPhone.set(true);
      fixture.detectChanges();
      el().querySelector<HTMLElement>('[data-testid="details-actions-button"]')!.click();
      fixture.detectChanges();
      el().querySelector<HTMLElement>('[data-testid="details-action-pause"]')!.click();
      fixture.detectChanges();
      expect(mockActionsService['pause']).toHaveBeenCalled();
      expect(el().querySelector('app-bb-bottom-sheet .bb-sheet')).toBeNull();
    });

    it('does not run a disabled action on phone', () => {
      isPhone.set(true);
      fixture.detectChanges();
      el().querySelector<HTMLElement>('[data-testid="details-actions-button"]')!.click();
      fixture.detectChanges();
      const open = el().querySelector<HTMLButtonElement>(
        '[data-testid="details-action-open-path"]',
      )!;
      expect(open.disabled).toBe(true);
    });
  });

  describe('canDeactivate', () => {
    it('should return true without confirmation when guard is not dirty', async () => {
      component.guardService.isDirty.set(false);
      const result = await component.canDeactivate();
      expect(result).toBe(true);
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

  describe('footer actions', () => {
    it('delete button calls actionsService.deleteTorrent', () => {
      const button: HTMLButtonElement = fixture.nativeElement.querySelector(
        '.modal-footer .btn-danger',
      );
      button.click();
      expect(mockActionsService['deleteTorrent']).toHaveBeenCalled();
    });

    it('reannounce button calls actionsService.forceReannounce', () => {
      const items: HTMLButtonElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('[ngbDropdownItem]'),
      );
      const reannounceButton = items.find((b) => b.textContent?.includes('force-reannounce'));
      reannounceButton?.click();
      expect(mockActionsService['forceReannounce']).toHaveBeenCalled();
    });

    it('export torrent file button calls actionsService.exportTorrentFile', () => {
      const items: HTMLButtonElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('[ngbDropdownItem]'),
      );
      const exportButton = items.find((b) => b.textContent?.includes('export-torrent-file'));
      exportButton?.click();
      expect(mockActionsService['exportTorrentFile']).toHaveBeenCalled();
    });

    it('rename torrent button in the Manage dropdown calls actionsService.rename', () => {
      const items: HTMLButtonElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('[ngbDropdownItem]'),
      );
      const renameButton = items.find(
        (b) => b.textContent?.trim() === 'components.modals.torrent-details.general.rename',
      );
      renameButton?.click();
      expect(mockActionsService['rename']).toHaveBeenCalled();
    });

    describe('files dropdown open-destination item', () => {
      it('is always present, even when there is no localPath', () => {
        mockDataService.localPath.set(null);
        fixture.detectChanges();
        const items: HTMLButtonElement[] = Array.from(
          fixture.nativeElement.querySelectorAll('[ngbDropdownItem]'),
        );
        expect(items.some((i) => i.textContent?.includes('open-destination'))).toBe(true);
      });

      it('is visually disabled and does not call openPath when there is no localPath', () => {
        mockDataService.localPath.set(null);
        fixture.detectChanges();
        const items: HTMLButtonElement[] = Array.from(
          fixture.nativeElement.querySelectorAll('[ngbDropdownItem]'),
        );
        const openDestinationItem = items.find((i) => i.textContent?.includes('open-destination'));
        expect(openDestinationItem).toBeDefined();
        expect(openDestinationItem?.classList.contains('bb-dropdown-item--disabled')).toBe(true);
        expect(openDestinationItem?.getAttribute('aria-disabled')).toBe('true');
        openDestinationItem?.click();
        expect(mockActionsService['openPath']).not.toHaveBeenCalled();
      });

      it('is enabled and calls openPath when there is a localPath', () => {
        mockDataService.localPath.set('/local/path');
        fixture.detectChanges();
        const items: HTMLButtonElement[] = Array.from(
          fixture.nativeElement.querySelectorAll('[ngbDropdownItem]'),
        );
        const openDestinationItem = items.find((i) => i.textContent?.includes('open-destination'));
        expect(openDestinationItem).toBeDefined();
        expect(openDestinationItem?.classList.contains('bb-dropdown-item--disabled')).toBe(false);
        expect(openDestinationItem?.getAttribute('aria-disabled')).toBeNull();
        openDestinationItem?.click();
        expect(mockActionsService['openPath']).toHaveBeenCalled();
      });
    });
  });
});
