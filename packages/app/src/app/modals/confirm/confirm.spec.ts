import { ComponentFixture, TestBed } from '@angular/core/testing';
import { faCheck, faTrashCan, faXmark } from '@fortawesome/free-solid-svg-icons';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { footerOrder } from '../../test-utils/footer-order';
import { Confirm } from './confirm';

describe('Confirm', () => {
  let component: Confirm;
  let fixture: ComponentFixture<Confirm>;
  let mockActiveModal: Partial<NgbActiveModal>;

  beforeEach(async () => {
    mockActiveModal = { close: vi.fn(), dismiss: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [Confirm],
      providers: [{ provide: NgbActiveModal, useValue: mockActiveModal }],
    }).compileComponents();

    fixture = TestBed.createComponent(Confirm);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have default title translation key', () => {
    expect(component.title()).toBe('components.modals.confirm.title');
  });

  it('should have default message translation key', () => {
    expect(component.message()).toBe('components.modals.confirm.message');
  });

  it('should have default ok button translation key', () => {
    expect(component.btnOkText()).toBe('general.button.ok');
  });

  it('should have default cancel button translation key', () => {
    expect(component.btnCancelText()).toBe('general.button.cancel');
  });

  it('should accept custom title input', () => {
    fixture.componentRef.setInput('title', 'custom.title');
    expect(component.title()).toBe('custom.title');
  });

  it('should accept custom title params', () => {
    fixture.componentRef.setInput('titleParams', { name: 'test' });
    expect(component.titleParams()).toEqual({ name: 'test' });
  });

  it('should have default ok icon', () => {
    expect(component.okIcon()).toBe(faCheck);
  });

  it('should have default cancel icon', () => {
    expect(component.cancelIcon()).toBe(faXmark);
  });

  it('should accept custom okIcon input', () => {
    fixture.componentRef.setInput('okIcon', faTrashCan);
    expect(component.okIcon()).toBe(faTrashCan);
  });

  it('has a red ok button unless told otherwise', () => {
    const ok = () => fixture.nativeElement.querySelector('.modal-footer button:last-child');
    expect(ok().classList).toContain('btn-danger');
    fixture.componentRef.setInput('okVariant', 'primary');
    fixture.detectChanges();
    expect(ok().classList).toContain('btn-primary');
    expect(ok().classList).not.toContain('btn-danger');
    expect(ok().classList).toContain('btn-split');
  });

  it('shows no callout by default', () => {
    expect(fixture.nativeElement.querySelector('bb-callout')).toBeNull();
  });

  it('renders the callout under the message when one is given', () => {
    fixture.componentRef.setInput('callout', {
      variant: 'info',
      title: 'Automatic Torrent Management',
      message: '2 torrents will move.',
    });
    fixture.detectChanges();

    const callout = fixture.nativeElement.querySelector('bb-callout');
    expect(callout).not.toBeNull();
    expect(callout.textContent).toContain('Automatic Torrent Management');
    expect(callout.textContent).toContain('2 torrents will move.');
  });

  it('focuses Cancel, not the confirming button', () => {
    fixture.detectChanges();
    const focused = fixture.nativeElement.querySelectorAll('.modal-footer [autofocus]');
    expect(focused).toHaveLength(1);
    expect(focused[0].classList).toContain('btn-outline-secondary');
  });

  it('puts Cancel first and the main action last in the footer', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(footerOrder(fixture.nativeElement)).toEqual(['cancel', 'action']);
  });
});
