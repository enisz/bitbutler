import { AG_GRID_LOCALE_EN, AG_GRID_LOCALE_HU } from '@ag-grid-community/locale';
import { TranslateService } from '@ngx-translate/core';
import { GridOptions } from 'ag-grid-community';
import { GRID_SHARED_OPTIONS } from '../app.const';

/** What every grid starts from, with the texts of the grid itself in the language of the app. */
export function sharedGridOptions<T>(translateService: TranslateService): GridOptions<T> {
  return {
    ...(GRID_SHARED_OPTIONS as GridOptions<T>),
    getLocaleText: ({ key, defaultValue }) => {
      const pack = translateService.currentLang() === 'hu' ? AG_GRID_LOCALE_HU : AG_GRID_LOCALE_EN;
      return (pack as Record<string, string>)[key] ?? defaultValue;
    },
  };
}
