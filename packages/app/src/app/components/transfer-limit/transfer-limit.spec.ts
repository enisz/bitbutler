import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { TransferLimit } from './transfer-limit';

@Component({
  imports: [TransferLimit, ReactiveFormsModule],
  template: '<app-transfer-limit [formControl]="control" />',
})
class Host {
  control = new FormControl();
}

describe('TransferLimit', () => {
  let component: TransferLimit;
  let fixture: ComponentFixture<TransferLimit>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TransferLimit],
    }).compileComponents();

    fixture = TestBed.createComponent(TransferLimit);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('uses the generic card sub-texts unless the context gives its own', () => {
    const subs = () =>
      Array.from(fixture.nativeElement.querySelectorAll('.bb-radio__sub')).map((sub) =>
        (sub as HTMLElement).textContent?.trim(),
      );

    expect(subs()).toEqual([
      'general.limit.sub.no-limit',
      'general.limit.sub.custom',
      'general.limit.sub.no-limit',
      'general.limit.sub.custom',
    ]);

    fixture.componentRef.setInput('noLimitSub', 'Never slows');
    fixture.componentRef.setInput('customSub', 'Slows to this');
    fixture.detectChanges();

    expect(subs()).toEqual(['Never slows', 'Slows to this', 'Never slows', 'Slows to this']);
  });

  describe('writeValue', () => {
    it('should patch form with provided values', () => {
      component.writeValue({ uploadLimit: 500, downloadLimit: 1000 });
      expect(component.form.value.uploadLimit).toBe(500);
      expect(component.form.value.downloadLimit).toBe(1000);
    });

    it('should reset all fields to null when null is passed', () => {
      component.writeValue({ uploadLimit: 100, downloadLimit: 200 });
      component.writeValue(null);
      expect(component.form.value.uploadLimit).toBeNull();
      expect(component.form.value.downloadLimit).toBeNull();
    });

    it('should set custom mode for positive values', () => {
      component.writeValue({ uploadLimit: 512, downloadLimit: 1024 });
      expect(component.uploadMode()).toBe('custom');
      expect(component.downloadMode()).toBe('custom');
    });

    it('should set no-limit mode for null values', () => {
      component.writeValue({ uploadLimit: null, downloadLimit: null });
      expect(component.uploadMode()).toBe('no-limit');
      expect(component.downloadMode()).toBe('no-limit');
    });
  });

  describe('setDisabledState', () => {
    it('should disable the form when true', () => {
      component.setDisabledState(true);
      expect(component.form.disabled).toBe(true);
    });

    it('should lock the mode cards too, and unlock them again', () => {
      const cards = () =>
        Array.from(
          fixture.nativeElement.querySelectorAll('app-bb-radio-group input'),
        ) as HTMLInputElement[];

      component.setDisabledState(true);
      fixture.detectChanges();
      expect(cards().every((card) => card.disabled)).toBe(true);

      component.setDisabledState(false);
      fixture.detectChanges();
      expect(cards().some((card) => card.disabled)).toBe(false);
    });

    it('should re-enable custom-mode controls when false', () => {
      component.setUploadMode('custom');
      component.setDisabledState(true);
      component.setDisabledState(false);
      expect(component.form.controls.uploadLimit.enabled).toBe(true);
    });
  });

  describe('registerOnChange', () => {
    it('should call onChange when form value changes', () => {
      const onChange = vi.fn();
      component.registerOnChange(onChange);
      component.setUploadMode('custom');
      component.form.patchValue({ uploadLimit: 256 });
      expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ uploadLimit: 256 }));
    });

    it('should emit null for no-limit mode', () => {
      const onChange = vi.fn();
      component.registerOnChange(onChange);
      component.setUploadMode('no-limit');
      expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ uploadLimit: null }));
    });
  });

  // Below 1024 KiB/s the converted value would only repeat the number in another unit.
  it('shows the converted limit only when it reaches a bigger unit', () => {
    const converted = () =>
      Array.from(fixture.nativeElement.querySelectorAll('.bb-option__detail .form-text')).map(
        (text) => (text as HTMLElement).textContent?.trim(),
      );

    component.writeValue({ downloadLimit: 10, uploadLimit: 2048 });
    fixture.detectChanges();

    expect(converted()).toHaveLength(1);
    expect(converted()[0]).toContain('2');
  });

  it('marks a typed value touched on blur or Enter, not on every keystroke', () => {
    const touched = vi.fn();
    component.registerOnTouched(touched);
    component.setDownloadMode('custom');
    fixture.detectChanges();
    touched.mockClear();

    component.form.controls.downloadLimit.setValue(15);
    expect(touched).not.toHaveBeenCalled();

    const input = fixture.nativeElement.querySelector('input[type="number"]') as HTMLInputElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    input.dispatchEvent(new Event('blur'));
    expect(touched).toHaveBeenCalledTimes(2);
  });

  it('makes its form control invalid for a negative custom limit', () => {
    const control = new FormControl({ uploadLimit: null, downloadLimit: null });
    const host = TestBed.createComponent(Host);
    host.componentInstance.control = control;
    host.detectChanges();
    const limit = host.debugElement.query(By.directive(TransferLimit))
      .componentInstance as TransferLimit;

    limit.setDownloadMode('custom');
    limit.form.controls.downloadLimit.setValue(-5);
    expect(control.invalid).toBe(true);

    limit.form.controls.downloadLimit.setValue(5);
    expect(control.valid).toBe(true);
  });
});
