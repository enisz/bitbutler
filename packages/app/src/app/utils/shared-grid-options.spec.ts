import { signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { sharedGridOptions } from './shared-grid-options';

describe('sharedGridOptions', () => {
  const lang = signal('us');
  const options = sharedGridOptions({ currentLang: lang } as unknown as TranslateService);
  const text = (key: string) => options.getLocaleText!({ key, defaultValue: 'default' } as never);

  it('gives the texts of the grid in the current language, also after it changes', () => {
    lang.set('us');
    expect(text('page')).toBe('Page');
    lang.set('hu');
    expect(text('page')).toBe('Oldal');
    expect(text('no-such-key')).toBe('default');
  });

  it('shows a text only when it is cut off, and no column can become too narrow', () => {
    expect(options.tooltipShowMode).toBe('auto');
    expect(options.defaultColDef?.minWidth).toBe(50);
  });
});
