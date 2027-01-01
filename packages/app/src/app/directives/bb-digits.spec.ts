import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BbDigits } from './bb-digits';

@Component({
  imports: [BbDigits],
  template: '<input type="number" bbDigits /><input type="number" bbDigits="decimal" />',
})
class Host {}

describe('BbDigits', () => {
  const allowed = (index: number, data: string | null) => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const event = new InputEvent('beforeinput', { data, cancelable: true });
    fixture.nativeElement.querySelectorAll('input')[index].dispatchEvent(event);
    return !event.defaultPrevented;
  };

  it.each([
    ['5', true],
    ['120', true],
    [null, true],
    ['-', false],
    ['-1', false],
    ['e', false],
    ['.', false],
  ])('whole numbers: %s -> %s', (data, expected) => {
    expect(allowed(0, data)).toBe(expected);
  });

  it.each([
    ['.', true],
    [',', true],
    ['1.5', true],
    ['-', false],
  ])('decimals: %s -> %s', (data, expected) => {
    expect(allowed(1, data)).toBe(expected);
  });
});
