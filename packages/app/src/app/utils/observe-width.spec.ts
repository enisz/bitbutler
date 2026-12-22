import { ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FakeResizeObserver } from '../test-utils/fake-resize-observer';
import { isNarrow, observeWidth } from './observe-width';

describe('observeWidth', () => {
  let restore: () => void;

  beforeEach(() => (restore = FakeResizeObserver.install()));
  afterEach(() => restore());

  function element(width: number): HTMLElement {
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ width }) as DOMRect;
    return el;
  }

  const run = <T>(fn: () => T): T => TestBed.runInInjectionContext(fn);

  it('reports the initial width', () => {
    expect(run(() => observeWidth(element(320)))()).toBe(320);
  });

  it('accepts an ElementRef', () => {
    expect(run(() => observeWidth(new ElementRef(element(200))))()).toBe(200);
  });

  it('updates when the observer fires', () => {
    const width = run(() => observeWidth(element(320)));
    FakeResizeObserver.resizeAll(700);
    expect(width()).toBe(700);
  });

  it('disconnects on destroy', () => {
    const injector = Injector.create({ providers: [], parent: TestBed.inject(Injector) });
    runInInjectionContext(injector, () => observeWidth(element(320)));
    injector.destroy();
    expect(FakeResizeObserver.instances[0].disconnected).toBe(true);
  });

  it('isNarrow is true below the threshold and false for width 0 (not laid out yet)', () => {
    const width = signal(0);
    const narrow = run(() => isNarrow(width, 480));
    expect(narrow()).toBe(false);
    width.set(479);
    expect(narrow()).toBe(true);
    width.set(480);
    expect(narrow()).toBe(false);
  });
});
