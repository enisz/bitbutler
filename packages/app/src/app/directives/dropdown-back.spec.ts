import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgbDropdown, NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { BackService } from '../services/back.service';
import { DropdownBack } from './dropdown-back';

@Component({
  template: `<div ngbDropdown>
    <button ngbDropdownToggle></button>
    <div ngbDropdownMenu><button ngbDropdownItem></button></div>
  </div>`,
  imports: [NgbDropdownModule, DropdownBack],
})
class Host {
  readonly dropdown = viewChild.required(NgbDropdown);
}

describe('DropdownBack', () => {
  const setup = () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return {
      fixture,
      dropdown: fixture.componentInstance.dropdown(),
      back: TestBed.inject(BackService),
    };
  };

  it('closes the open menu on the back button, once', () => {
    const { dropdown, back } = setup();
    expect(back.back()).toBe(false);
    dropdown.open();
    expect(back.back()).toBe(true);
    expect(dropdown.isOpen()).toBe(false);
    expect(back.back()).toBe(false);
  });

  it('leaves nothing behind when it is removed while open', () => {
    const { fixture, dropdown, back } = setup();
    dropdown.open();
    fixture.destroy();
    expect(back.back()).toBe(false);
  });
});
