import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideTranslateService } from '@ngx-translate/core';
import { BbLimit } from './bb-limit';

@Component({
  imports: [BbLimit, ReactiveFormsModule],
  template:
    '<span id="l">Limit</span><app-bb-limit labelledBy="l" [min]="min()" [suggested]="20" [formControl]="control" />',
})
class Host {
  public readonly min = signal(1);
  public readonly control = new FormControl(500, { nonNullable: true });
}

describe('BbLimit', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  const field = () => fixture.nativeElement.querySelector('input[type=number]') as HTMLInputElement;
  const radios = () => [...fixture.nativeElement.querySelectorAll('input[type=radio]')];
  const choose = (index: number) => {
    radios()[index].click();
    fixture.detectChanges();
  };
  const type = (text: string) => {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const leave = () => {
    field().dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows a limit as a number', () => {
    expect(radios()[1].checked).toBe(true);
    expect(field().value).toBe('500');
  });

  it('shows -1 as no limit, without a number', () => {
    host.control.setValue(-1);
    fixture.detectChanges();

    expect(radios()[0].checked).toBe(true);
    expect(field()).toBeNull();
  });

  it('shows 0 as no limit only where the smallest limit is 1', () => {
    host.control.setValue(0);
    fixture.detectChanges();
    expect(field()).toBeNull();

    host.min.set(0);
    fixture.detectChanges();
    host.control.setValue(0);
    fixture.detectChanges();
    expect(field().value).toBe('0');
  });

  it('remembers the number while there is no limit', () => {
    choose(0);
    expect(host.control.value).toBe(-1);

    choose(1);
    expect(host.control.value).toBe(500);
  });

  it('starts from the suggested number when there was no limit', () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    host.control.setValue(-1);
    fixture.detectChanges();

    choose(1);

    expect(host.control.value).toBe(20);
  });

  it('gives the number on when the field is left', () => {
    type('80');
    expect(host.control.value).toBe(500);

    leave();
    expect(host.control.value).toBe(80);
  });

  it.each(['', '0', '-1', '1.5'])('puts the number back instead of "%s"', (text) => {
    type(text);
    expect(field().classList).toContain('is-invalid');

    leave();
    expect(host.control.value).toBe(500);
    expect(field().value).toBe('500');
    expect(field().classList).not.toContain('is-invalid');
  });

  it('follows the disabled state of the form', () => {
    host.control.disable();
    fixture.detectChanges();

    expect(field().disabled).toBe(true);
    expect(radios().every((radio) => radio.disabled)).toBe(true);
  });
});
