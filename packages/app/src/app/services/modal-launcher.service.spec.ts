import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { Subject } from 'rxjs';
import { ModalKind, ModalLauncherService } from './modal-launcher.service';
import { PlatformService } from './platform.service';
import { ToastService } from './toast.service';

class Dummy {}

describe('ModalLauncherService', () => {
  const isPhone = signal(false);
  const open = vi.fn();
  const release = vi.fn();
  const toast = { registerAnchor: vi.fn(() => release) };
  let service: ModalLauncherService;

  beforeEach(() => {
    isPhone.set(false);
    open.mockReset();
    open.mockReturnValue({ result: new Promise(() => undefined) });
    toast.registerAnchor.mockClear();
    release.mockReset();
    document.body.innerHTML = '';
    TestBed.configureTestingModule({
      providers: [
        { provide: NgbModal, useValue: { open } },
        { provide: PlatformService, useValue: { isPhone } },
        { provide: ToastService, useValue: toast },
      ],
    });
    service = TestBed.inject(ModalLauncherService);
  });

  it('confirm is md and centered on every form factor', () => {
    for (const phone of [false, true]) {
      isPhone.set(phone);
      expect(service.optionsFor({ kind: 'confirm' })).toMatchObject({
        size: 'md',
        centered: true,
        fullscreen: false,
      });
    }
  });

  it('dialog is md on desktop and a small centered dialog on phone', () => {
    expect(service.optionsFor({ kind: 'dialog' })).toMatchObject({
      size: 'md',
      fullscreen: false,
    });
    expect(service.optionsFor({ kind: 'dialog' }).centered).toBeUndefined();

    isPhone.set(true);
    expect(service.optionsFor({ kind: 'dialog' })).toMatchObject({
      centered: true,
      fullscreen: false,
    });
  });

  it('dialog gets a window class that hides the header X, keeping a given one', () => {
    expect(service.optionsFor({ kind: 'dialog' }).windowClass).toBe('bb-modal-dialog');
    expect(service.optionsFor({ kind: 'dialog', windowClass: 'x' }).windowClass).toBe(
      'x bb-modal-dialog',
    );
    expect(service.optionsFor({ kind: 'form' }).windowClass).toBeUndefined();
  });

  it('confirm hides the header X too: its footer has the cancel button', () => {
    expect(service.optionsFor({ kind: 'confirm' }).windowClass).toBe('bb-modal-dialog');
  });

  it('form is lg and not fullscreen on desktop', () => {
    expect(service.optionsFor({ kind: 'form' })).toMatchObject({ size: 'lg', fullscreen: false });
  });

  it('form is fullscreen on phone', () => {
    isPhone.set(true);
    expect(service.optionsFor({ kind: 'form' }).fullscreen).toBe(true);
  });

  it('page is xl and fullscreen on phone', () => {
    expect(service.optionsFor({ kind: 'page' })).toMatchObject({ size: 'xl', fullscreen: false });
    isPhone.set(true);
    expect(service.optionsFor({ kind: 'page' }).fullscreen).toBe(true);
  });

  it('size overrides the default desktop size', () => {
    for (const kind of ['confirm', 'dialog', 'form', 'page'] as ModalKind[]) {
      expect(service.optionsFor({ kind, size: 'sm' }).size).toBe('sm');
    }
  });

  it('extra options pass through', () => {
    const beforeDismiss = () => false;
    const options = service.optionsFor({
      kind: 'form',
      beforeDismiss,
      keyboard: false,
      backdrop: 'static',
      centered: true,
    });
    expect(options).toMatchObject({
      beforeDismiss,
      keyboard: false,
      backdrop: 'static',
      centered: true,
    });
    expect(options).not.toHaveProperty('kind');
  });

  it('opens the component with the mapped options', () => {
    service.open(Dummy, { kind: 'page' });
    expect(open).toHaveBeenCalledWith(Dummy, expect.objectContaining({ size: 'xl' }));
  });

  describe('toasts over a full screen modal', () => {
    let close: () => void;

    beforeEach(() => {
      open.mockImplementation(() => {
        document.body.insertAdjacentHTML(
          'beforeend',
          '<ngb-modal-window><div class="modal-footer"></div></ngb-modal-window>',
        );
        return { result: new Promise<void>((resolve) => (close = resolve)) };
      });
    });

    it('sit above its footer until it closes', async () => {
      isPhone.set(true);
      service.open(Dummy, { kind: 'page' });
      const [anchor] = toast.registerAnchor.mock.calls[0] as unknown as [() => Element | null];
      expect(anchor()).toBe(document.querySelector('.modal-footer'));
      expect(release).not.toHaveBeenCalled();
      close();
      await Promise.resolve();
      expect(release).toHaveBeenCalledTimes(1);
    });

    it('stay where they are over a modal that is not full screen', () => {
      service.open(Dummy, { kind: 'page' });
      service.open(Dummy, { kind: 'confirm' });
      expect(toast.registerAnchor).not.toHaveBeenCalled();
    });
  });

  // The X is hidden in these, but Bootstrap's focus trap still takes it as the first stop: Tab
  // from the last button would go nowhere.
  describe('the hidden header X', () => {
    let shown: Subject<void>;

    beforeEach(() => {
      shown = new Subject<void>();
      open.mockImplementation(() => {
        document.body.insertAdjacentHTML(
          'beforeend',
          '<ngb-modal-window><div class="modal-header"><button class="btn-close"></button></div></ngb-modal-window>',
        );
        return { result: new Promise(() => undefined), shown };
      });
    });

    const closeButton = () => document.querySelector('.btn-close') as HTMLButtonElement;

    it.each(['dialog', 'confirm'] as ModalKind[])('is out of the Tab order in a %s', (kind) => {
      service.open(Dummy, { kind });
      shown.next();
      expect(closeButton().tabIndex).toBe(-1);
    });

    it('stays in the Tab order in a form, where it shows', () => {
      service.open(Dummy, { kind: 'form' });
      shown.next();
      expect(closeButton().hasAttribute('tabindex')).toBe(false);
    });
  });

  describe('dismissing', () => {
    const beforeDismiss = (componentInstance: object, own?: () => boolean) => {
      open.mockReturnValue({ componentInstance, result: new Promise(() => undefined) });
      service.open(Dummy, { kind: 'form', beforeDismiss: own });
      return open.mock.calls[0][1].beforeDismiss() as boolean;
    };

    it('is refused while an operation runs in the dialog', () => {
      const own = vi.fn(() => true);
      expect(beforeDismiss({ isBusy: () => true }, own)).toBe(false);
      expect(own).not.toHaveBeenCalled();
    });

    it('is up to the own check of the dialog otherwise', () => {
      expect(beforeDismiss({ isBusy: () => false }, () => false)).toBe(false);
    });

    it('is allowed for a dialog without any check', () => {
      expect(beforeDismiss({})).toBe(true);
    });
  });
});
