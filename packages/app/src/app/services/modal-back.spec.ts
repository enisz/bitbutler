import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbActiveModal, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { TranslateModule } from '@ngx-translate/core';
import { BackService } from './back.service';
import { ModalLauncherService } from './modal-launcher.service';

@Component({ template: '<input class="field" />' })
class TestModal {
  readonly activeModal = inject(NgbActiveModal);
  busy = false;
  isBusy = () => this.busy;
}

const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

describe('back button and dialogs', () => {
  let back: BackService;
  let launcher: ModalLauncherService;
  const open = () => launcher.open(TestModal, { kind: 'dialog', animation: false });
  const count = () => document.querySelectorAll('ngb-modal-window').length;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    back = TestBed.inject(BackService);
    launcher = TestBed.inject(ModalLauncherService);
  });

  afterEach(() => TestBed.inject(NgbModal).dismissAll());

  it('closes the top dialog only', async () => {
    const first = open();
    const second = open();
    first.result.catch(() => undefined);
    second.result.catch(() => undefined);
    await frame();

    expect(back.back()).toBe(true);
    await frame();
    expect(count()).toBe(1);

    back.back();
    await frame();
    expect(count()).toBe(0);
    expect(back.back()).toBe(false);
  });

  it('keeps a dialog that is busy, and the app open', async () => {
    const ref = open();
    ref.result.catch(() => undefined);
    ref.componentInstance.busy = true;
    await frame();
    expect(back.back()).toBe(true);
    await frame();
    expect(count()).toBe(1);
    ref.componentInstance.busy = false;
  });

  it('lets a control inside use the key first, as an open dropdown does', async () => {
    const ref = open();
    ref.result.catch(() => undefined);
    await frame();
    const field = document.querySelector<HTMLInputElement>('.field')!;
    field.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    field.focus();

    back.back();
    await frame();
    expect(count()).toBe(1);
    back.back();
    await frame();
    expect(count()).toBe(0);
  });
});
