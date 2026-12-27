import { TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Subject } from 'rxjs';
import { ClosableModal } from '../models/guardable-modal.interface';
import { ConfirmService } from './confirm.service';
import { ModalLeaveService } from './modal-leave.service';
import { ToastService } from './toast.service';

describe('ModalLeaveService', () => {
  const activeInstances = new Subject<unknown[]>();
  const confirm = vi.fn();
  const warning = vi.fn();
  let closed: string[];
  let service: ModalLeaveService;

  const modal = (name: string, componentInstance: ClosableModal = {}) => {
    let reject!: (reason?: unknown) => void;
    const result = new Promise((_, r) => (reject = r));
    return {
      componentInstance,
      result,
      dismiss: () => {
        closed.push(name);
        reject();
      },
    };
  };

  beforeEach(() => {
    closed = [];
    confirm.mockReset().mockResolvedValue(true);
    warning.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: NgbModal, useValue: { activeInstances } },
        { provide: ConfirmService, useValue: { confirm } },
        { provide: ToastService, useValue: { warning } },
      ],
    });
    service = TestBed.inject(ModalLeaveService);
  });

  it('has nothing to do without open dialogs', async () => {
    expect(await service.closeAll()).toBe(true);
  });

  it('closes every dialog, the topmost first, without a question', async () => {
    activeInstances.next([modal('details'), modal('rename')]);

    expect(await service.closeAll()).toBe(true);
    expect(closed).toEqual(['rename', 'details']);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks about unsaved changes, then closes the dialog', async () => {
    const onLeave = vi.fn();
    activeInstances.next([modal('add', { hasUnsavedChanges: () => true, onLeave })]);

    expect(await service.closeAll()).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(closed).toEqual(['add']);
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog and those under it when the user stays', async () => {
    confirm.mockResolvedValue(false);
    const onLeave = vi.fn();
    activeInstances.next([
      modal('details'),
      modal('rename', { hasUnsavedChanges: () => true, onLeave }),
    ]);

    expect(await service.closeAll()).toBe(false);
    expect(closed).toEqual([]);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('leaves the question to a dialog that has its own', async () => {
    const canDeactivate = vi.fn().mockResolvedValue(false);
    activeInstances.next([modal('limits', { canDeactivate })]);

    expect(await service.closeAll()).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    expect(closed).toEqual([]);
  });

  it('closes nothing while an operation runs in any of them, and says why', async () => {
    activeInstances.next([modal('export', { isBusy: () => true }), modal('top')]);

    expect(await service.closeAll()).toBe(false);
    expect(closed).toEqual([]);
    expect(warning).toHaveBeenCalledWith(
      'services.modal-leave.toast.busy',
      'services.modal-leave.toast.busy-title',
    );
  });
});
