import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { Torrent } from '../../models/torrent.model';
import { ConfirmService } from '../../services/confirm.service';
import { QbService } from '../../services/qb.service';
import { ServerStoreService } from '../../services/server-store.service';
import { ToastService } from '../../services/toast.service';
import { TorrentStoreService } from '../../services/torrent-store.service';
import { footerOrder } from '../../test-utils/footer-order';
import { TransferLimit } from './transfer-limit';

const makeTorrent = (overrides: Partial<Torrent> = {}): Torrent =>
  ({ name: 'My Torrent', hash: 'abc123', up_limit: 0, dl_limit: 0, ...overrides }) as Torrent;

const makeStore = (torrents: Torrent[] = []) => signal(new Map(torrents.map((t) => [t.hash, t])));

describe('TransferLimit', () => {
  let component: TransferLimit;
  let fixture: ComponentFixture<TransferLimit>;
  let mockActiveModal: Partial<NgbActiveModal>;
  let mockQbService: any;
  let mockToastService: { danger: ReturnType<typeof vi.fn> };
  let mockConfirmService: { confirm: ReturnType<typeof vi.fn> };
  let torrentsMap: ReturnType<typeof makeStore>;

  beforeEach(async () => {
    mockActiveModal = { close: vi.fn(), dismiss: vi.fn() };
    mockQbService = {
      transfer: {
        uploadLimit: vi.fn().mockResolvedValue(0),
        downloadLimit: vi.fn().mockResolvedValue(0),
        speedLimitsMode: vi.fn().mockResolvedValue(false),
        setUploadLimit: vi.fn().mockResolvedValue(undefined),
        setDownloadLimit: vi.fn().mockResolvedValue(undefined),
      },
      torrents: {
        setUploadLimit: vi.fn().mockResolvedValue(undefined),
        setDownloadLimit: vi.fn().mockResolvedValue(undefined),
      },
    };

    mockToastService = { danger: vi.fn() };
    mockConfirmService = { confirm: vi.fn().mockResolvedValue(true) };

    torrentsMap = makeStore([makeTorrent()]);

    await TestBed.configureTestingModule({
      imports: [TransferLimit],
      providers: [
        { provide: NgbActiveModal, useValue: mockActiveModal },
        { provide: ServerStoreService, useValue: { currentServerId: signal('server-1') } },
        {
          provide: TorrentStoreService,
          useValue: { torrentsMap },
        },
        { provide: QbService, useValue: mockQbService },
        { provide: ToastService, useValue: mockToastService },
        { provide: ConfirmService, useValue: mockConfirmService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TransferLimit);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('target', 'torrent');
    fixture.componentRef.setInput('hashes', ['abc123']);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it.each([
    [false, 'components.modals.transfer-limit.global'],
    [true, 'components.modals.transfer-limit.global-alternative'],
  ])('tells which global limits it edits (alternative: %s)', async (mode, text) => {
    mockQbService.transfer.speedLimitsMode.mockResolvedValue(mode);
    const f = TestBed.createComponent(TransferLimit);
    f.componentRef.setInput('target', 'global');
    await f.whenStable();
    f.detectChanges();
    expect(f.nativeElement.querySelector('.bb-hash-clamp').textContent.trim()).toBe(text);
  });

  describe('torrent target - zero limits', () => {
    it('leaves uploadLimit null when up_limit is 0', async () => {
      await fixture.whenStable();
      expect(component.form.controls.transferRateLimits.value?.uploadLimit).toBeNull();
    });

    it('leaves downloadLimit null when dl_limit is 0', async () => {
      await fixture.whenStable();
      expect(component.form.controls.transferRateLimits.value?.downloadLimit).toBeNull();
    });

    it('does not call getUploadLimit or getDownloadLimit', () => {
      expect(mockQbService.transfer.uploadLimit).not.toHaveBeenCalled();
      expect(mockQbService.transfer.downloadLimit).not.toHaveBeenCalled();
    });
  });

  describe('torrent target - set limits', () => {
    beforeEach(async () => {
      torrentsMap.set(
        new Map([['abc123', makeTorrent({ up_limit: 512 * 1024, dl_limit: 1024 * 1024 })]]),
      );
      const f = TestBed.createComponent(TransferLimit);
      component = f.componentInstance;
      f.componentRef.setInput('target', 'torrent');
      f.componentRef.setInput('hashes', ['abc123']);
      f.detectChanges();
      await f.whenStable();
    });

    it('converts up_limit bytes to KiB for uploadLimit', () => {
      expect(component.form.controls.transferRateLimits.value?.uploadLimit).toBe(512);
    });

    it('converts dl_limit bytes to KiB for downloadLimit', () => {
      expect(component.form.controls.transferRateLimits.value?.downloadLimit).toBe(1024);
    });
  });

  describe('canSave', () => {
    it('returns true when form is valid and not saving', () => {
      expect(component.canSave()).toBe(true);
    });

    it('returns false while saving', () => {
      component.saving.set(true);
      expect(component.canSave()).toBe(false);
    });
  });

  describe('hasClearableValues', () => {
    it('returns false when both limits are null', () => {
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: null,
        downloadLimit: null,
      });
      expect(component.hasClearableValues()).toBe(false);
    });

    it('returns true when uploadLimit is set', () => {
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: 512,
        downloadLimit: null,
      });
      expect(component.hasClearableValues()).toBe(true);
    });

    it('returns true when downloadLimit is set', () => {
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: null,
        downloadLimit: 1024,
      });
      expect(component.hasClearableValues()).toBe(true);
    });
  });

  describe('tooltipText', () => {
    it('returns null for global target', () => {
      const f = TestBed.createComponent(TransferLimit);
      const c = f.componentInstance;
      f.componentRef.setInput('target', 'global');
      f.componentRef.setInput('hashes', []);
      f.detectChanges();
      expect(c.tooltipText()).toBeNull();
    });

    it('returns non-null for torrent target with hashes', () => {
      expect(component.tooltipText()).toBeDefined();
    });
  });

  describe('handleSubmit - torrent target', () => {
    it('calls setUploadLimit and setDownloadLimit with component hashes', async () => {
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: 512,
        downloadLimit: 1024,
      });
      await component.handleSubmit();
      expect(mockQbService.torrents.setUploadLimit).toHaveBeenCalledWith('server-1', 512 * 1024, [
        'abc123',
      ]);
      expect(mockQbService.torrents.setDownloadLimit).toHaveBeenCalledWith(
        'server-1',
        1024 * 1024,
        ['abc123'],
      );
    });

    it('shows a danger toast with the raw error when setUploadLimit fails', async () => {
      mockQbService.torrents.setUploadLimit.mockRejectedValueOnce(new Error('disk full'));
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: 512,
        downloadLimit: 1024,
      });

      await component.handleSubmit();

      expect(mockToastService.danger).toHaveBeenCalledWith(
        'disk full',
        'components.modals.transfer-limit.toast.set-failed-title',
      );
    });

    it('does not close the modal when saving fails', async () => {
      mockQbService.torrents.setUploadLimit.mockRejectedValueOnce(new Error('disk full'));
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: 512,
        downloadLimit: 1024,
      });

      await component.handleSubmit();

      expect(mockActiveModal.close).not.toHaveBeenCalled();
      expect(component.saving()).toBe(false);
    });
  });

  describe('clearAll', () => {
    it('resets upload and download limits to null', () => {
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: 512,
        downloadLimit: 1024,
      });
      component.clearAll();
      expect(component.form.controls.transferRateLimits.value).toEqual({
        uploadLimit: null,
        downloadLimit: null,
      });
    });

    it('does not close the modal', () => {
      component.clearAll();
      expect(mockActiveModal.close).not.toHaveBeenCalled();
    });

    it('marks the form dirty', () => {
      component.clearAll();
      expect(component.form.controls.transferRateLimits.dirty).toBe(true);
    });

    it('is a button under the limits, not a third one in the footer', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      component.form.controls.transferRateLimits.setValue({
        uploadLimit: null,
        downloadLimit: 2048,
      });
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const button = root.querySelector('.modal-body [data-testid="transfer-limit-clear"]');
      expect(button).not.toBeNull();
      expect(root.querySelectorAll('.modal-footer button')).toHaveLength(2);
      (button as HTMLButtonElement).click();
      expect(component.form.controls.transferRateLimits.value?.downloadLimit).toBeNull();
    });

    it('is not there when no limit is set', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      component.clearAll();
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('[data-testid="transfer-limit-clear"]'),
      ).toBeNull();
    });
  });

  describe('canDeactivate', () => {
    it('returns true without prompting when the form is not dirty', async () => {
      expect(await component.canDeactivate()).toBe(true);
      expect(mockConfirmService.confirm).not.toHaveBeenCalled();
    });

    it('prompts when the form is dirty', async () => {
      component.form.controls.transferRateLimits.markAsDirty();
      await component.canDeactivate();
      expect(mockConfirmService.confirm).toHaveBeenCalled();
    });

    it('asks only once: leaving runs the check again when the dialog closes', async () => {
      mockConfirmService.confirm.mockResolvedValue(true);
      component.form.controls.transferRateLimits.markAsDirty();
      expect(await component.canDeactivate()).toBe(true);
      expect(await component.canDeactivate()).toBe(true);
      expect(mockConfirmService.confirm).toHaveBeenCalledTimes(1);
    });

    it('returns the confirm result when prompted', async () => {
      mockConfirmService.confirm.mockResolvedValue(false);
      component.form.controls.transferRateLimits.markAsDirty();
      expect(await component.canDeactivate()).toBe(false);
    });
  });

  it('puts Cancel first and the main action last in the footer', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
