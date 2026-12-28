import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ToastService } from '../services/toast.service';
import { ToastAnchor } from './toast-anchor';

@Component({
  imports: [ToastAnchor],
  template: `@if (shown()) {
    <footer [bbToastAnchor]="enabled()"></footer>
  }`,
})
class Host {
  readonly shown = signal(true);
  readonly enabled = signal(true);
}

describe('ToastAnchor', () => {
  let release: ReturnType<typeof vi.fn>;
  let toast: {
    registerAnchor: ReturnType<typeof vi.fn>;
    refreshPosition: ReturnType<typeof vi.fn>;
  };

  const create = () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    release = vi.fn();
    toast = { registerAnchor: vi.fn(() => release), refreshPosition: vi.fn() };
    TestBed.configureTestingModule({ providers: [{ provide: ToastService, useValue: toast }] });
  });

  it('puts the toasts above its element while it is there', () => {
    const fixture = create();
    const footer = fixture.nativeElement.querySelector('footer');
    expect(toast.registerAnchor).toHaveBeenCalledWith(footer);
    fixture.componentInstance.shown.set(false);
    fixture.detectChanges();
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('does nothing while it is turned off, and lets go when turned off', () => {
    const fixture = create();
    fixture.componentInstance.enabled.set(false);
    fixture.detectChanges();
    expect(release).toHaveBeenCalledTimes(1);
    toast.registerAnchor.mockClear();
    fixture.componentInstance.enabled.set(true);
    fixture.detectChanges();
    expect(toast.registerAnchor).toHaveBeenCalledTimes(1);
  });

  it('places the toasts again when the window changes size', () => {
    create();
    window.dispatchEvent(new Event('resize'));
    expect(toast.refreshPosition).toHaveBeenCalled();
  });
});
