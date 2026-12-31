import { TestBed } from '@angular/core/testing';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { footerOrder } from '../../test-utils/footer-order';
import { TrackerChanges } from '../../utils/trackers';
import { TrackerChangesDialog } from './tracker-changes-dialog';

describe('TrackerChangesDialog', () => {
  const modal = { close: vi.fn() };

  const open = (changes: TrackerChanges): HTMLElement => {
    TestBed.configureTestingModule({
      imports: [TrackerChangesDialog],
      providers: [{ provide: NgbActiveModal, useValue: modal }],
    });
    const fixture = TestBed.createComponent(TrackerChangesDialog);
    fixture.componentRef.setInput('changes', changes);
    fixture.detectChanges();
    return fixture.nativeElement;
  };
  const values = (root: HTMLElement) => [...root.querySelectorAll('input')].map((i) => i.value);

  it('shows the old and the new address without the passkeys', () => {
    const root = open({
      replace: [
        {
          from: 'https://a.example/0123456789abcdef4f2a',
          to: 'https://a.example/0123456789abcdef91c7',
        },
      ],
      add: [],
    });
    expect(root.textContent).toContain('tracker-changes.title-replace');
    expect(values(root)).toEqual(['https://a.example/••••4f2a', 'https://a.example/••••91c7']);
  });

  it('asks to add when nothing is replaced, and closes with the answer', () => {
    const root = open({ replace: [], add: ['udp://a.example:1'] });
    expect(root.textContent).toContain('tracker-changes.title-add');
    root.querySelector<HTMLButtonElement>('[data-testid="tracker-changes-ok"]')!.click();
    expect(modal.close).toHaveBeenCalledWith(true);
    expect(footerOrder(root)).toEqual(['cancel', 'action']);
  });
});
