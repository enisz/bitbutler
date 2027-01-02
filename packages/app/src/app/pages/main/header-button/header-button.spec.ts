import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { faGear } from '@fortawesome/free-solid-svg-icons';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { PlatformService } from '../../../services/platform.service';
import { HeaderButton } from './header-button';

@Component({
  imports: [HeaderButton],
  template: `<button type="button" app-header-button label="Settings" [icon]="icon"></button>`,
})
class Host {
  readonly icon = faGear;
}

describe('HeaderButton', () => {
  const isPhone = signal(false);
  const compactToolbar = signal(false);
  let fixture: ComponentFixture<Host>;
  const button = () => fixture.debugElement.query(By.directive(HeaderButton));

  beforeEach(async () => {
    isPhone.set(false);
    compactToolbar.set(false);
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [{ provide: PlatformService, useValue: { isPhone, compactToolbar } }],
    });
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('has the look of the toolbar buttons, with the icon after the label', () => {
    const el = button().nativeElement as HTMLButtonElement;
    expect(el.classList).toContain('bb-tool');
    expect([...el.children].map((child) => child.className)).toEqual([
      'bb-tool__label',
      'bb-tool__icon',
    ]);
    expect(el.getAttribute('aria-label')).toBe('Settings');
  });

  it('has a tooltip only without room for the label', async () => {
    const tooltip = button().injector.get(NgbTooltip);
    expect(tooltip.ngbTooltip).toBe('Settings');
    expect(tooltip.disableTooltip).toBe(true);

    compactToolbar.set(true);
    await fixture.whenStable();
    expect(tooltip.disableTooltip).toBe(false);
  });

  it('closes the tooltip on a click', () => {
    const close = vi.spyOn(button().injector.get(NgbTooltip), 'close');
    button().nativeElement.click();
    expect(close).toHaveBeenCalled();
  });

  it('is larger on a phone', async () => {
    isPhone.set(true);
    await fixture.whenStable();
    expect(button().nativeElement.classList).toContain('bb-tool--phone');
  });
});
