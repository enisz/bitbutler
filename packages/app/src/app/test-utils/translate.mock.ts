import { signal } from '@angular/core';
import { EMPTY, Subject, of } from 'rxjs';

export function mockTranslateService() {
  return {
    instant: vi.fn().mockReturnValue(''),
    get: vi.fn().mockReturnValue(EMPTY),
    // What the pipe and the directive read.
    translate: vi.fn((_key: string | (() => string)) => signal('')),
    getParsedResult: vi.fn().mockReturnValue(''),
    onTranslationChange: new Subject(),
    onLangChange: new Subject(),
    onFallbackLangChange: new Subject(),
    getCurrentLang: vi.fn().mockReturnValue('en'),
    getFallbackLang: vi.fn().mockReturnValue(null),
    use: vi.fn().mockReturnValue(of(undefined)),
  };
}
