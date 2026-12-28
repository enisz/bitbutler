import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BackService } from './back.service';

describe('BackService', () => {
  let service: BackService;

  beforeEach(() => (service = TestBed.inject(BackService)));

  it('has nothing to close at first', () => {
    expect(service.back()).toBe(false);
  });

  it('closes only what opened last, until its owner removes it', () => {
    const [first, second] = [vi.fn(), vi.fn()];
    service.push(first);
    const remove = service.push(second);

    expect(service.back()).toBe(true);
    expect(service.back()).toBe(true);
    expect(second).toHaveBeenCalledTimes(2);
    expect(first).not.toHaveBeenCalled();

    remove();
    remove();
    service.back();
    expect(first).toHaveBeenCalledOnce();
  });

  it('keeps the order when something below is removed', () => {
    const [first, last] = [vi.fn(), vi.fn()];
    service.push(first);
    const remove = service.push(vi.fn());
    service.push(last);
    remove();
    service.back();
    expect(last).toHaveBeenCalledOnce();
  });

  it('follows a signal', () => {
    const open = signal(false);
    const close = vi.fn(() => open.set(false));
    TestBed.runInInjectionContext(() => service.closeWhile(open, close));
    TestBed.tick();
    expect(service.back()).toBe(false);

    open.set(true);
    TestBed.tick();
    expect(service.back()).toBe(true);
    TestBed.tick();
    expect(service.back()).toBe(false);
  });

  it('answers the back button', () => {
    let handler!: () => boolean;
    vi.spyOn(window.bitbutler.window, 'onBack').mockImplementation((h) => {
      handler = h;
      return () => undefined;
    });
    service.start();
    expect(handler()).toBe(false);
    service.push(vi.fn());
    expect(handler()).toBe(true);
  });
});
