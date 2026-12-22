import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ServersManager } from '../../components/managers/servers-manager/servers-manager';
import { ManageServers } from './manage-servers';

@Component({
  selector: 'app-servers-manager',
  template: '<div class="bar"><ng-content select="[barEnd]" /></div>',
})
class FakeServersManager {
  public readonly hideConnect = input(false);
}

describe('ManageServers', () => {
  let fixture: ComponentFixture<ManageServers>;
  let activeModal: { dismiss: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> };

  const root = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    activeModal = { dismiss: vi.fn(), close: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ManageServers],
      providers: [{ provide: NgbActiveModal, useValue: activeModal }],
    });
    TestBed.overrideComponent(ManageServers, {
      remove: { imports: [ServersManager] },
      add: { imports: [FakeServersManager] },
    });
    fixture = TestBed.createComponent(ManageServers);
    fixture.detectChanges();
  });

  it('projects Close into the action bar', () => {
    const close = root().querySelector<HTMLButtonElement>('app-servers-manager .bar button')!;

    close.click();

    expect(activeModal.close).toHaveBeenCalled();
  });

  it('dismisses from the header', () => {
    root().querySelector<HTMLButtonElement>('.btn-close')!.click();

    expect(activeModal.dismiss).toHaveBeenCalled();
  });

  it('passes hideConnect on to the manager', () => {
    fixture.componentRef.setInput('hideConnect', true);
    fixture.detectChanges();

    const fake = fixture.debugElement.query(By.directive(FakeServersManager));
    expect((fake.componentInstance as FakeServersManager).hideConnect()).toBe(true);
  });
});
