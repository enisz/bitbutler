import { GridOptions, iconSetQuartzLight, themeQuartz } from 'ag-grid-community';

// eslint-disable-next-line no-control-regex -- intentionally strips OS-illegal control characters from filenames
export const INVALID_FILENAME_CHARS = /^[^<>:"/\\|?*\x00-\x1f]+$/;

const GRID_PARAMS_SHARED = {
  fontFamily: 'inherit',
  accentColor: 'var(--bb-accent)',
  backgroundColor: 'var(--bs-body-bg)',
  chromeBackgroundColor: 'var(--bs-card-bg)',
  foregroundColor: 'var(--bs-body-color)',
  headerBackgroundColor: 'var(--bs-body-bg)',
  headerTextColor: 'var(--bb-control-placeholder)',
  headerFontSize: 10.5,
  headerFontWeight: 700,
  headerVerticalPaddingScale: 1.05,
  borderColor: 'var(--bs-border-color)',
  rowHeight: 44,
  headerHeight: 40,
  oddRowBackgroundColor: 'transparent',
  rowHoverColor: 'var(--bb-grid-row-hover-bg)',
  selectedRowBackgroundColor: 'color-mix(in srgb, var(--bb-accent) 9%, transparent)',
  rangeSelectionBackgroundColor: 'color-mix(in srgb, var(--bb-accent) 14%, transparent)',
  inputBorder: 'var(--bb-control-border)',
  inputFocusBorder: 'var(--bb-control-focus-border)',
  inputFocusShadow: '0 0 0 0.2rem var(--bb-control-focus-ring)',
  spacing: 6,
  tooltipArrowSize: 0,
  borderRadius: 0,
  wrapperBorderRadius: 0,
  pinnedRowBorder: '2px solid var(--bb-accent)',
  pinnedColumnBorder: '2px solid var(--bb-accent)',
} as const;

export const GRID_LIGHT_THEME = themeQuartz.withPart(iconSetQuartzLight).withParams({
  ...GRID_PARAMS_SHARED,
  browserColorScheme: 'light',
});

export const GRID_DARK_THEME = themeQuartz.withPart(iconSetQuartzLight).withParams({
  ...GRID_PARAMS_SHARED,
  browserColorScheme: 'dark',
});

export const GRID_ROW_MUTED_CLASS = 'text-secondary bg-secondary-subtle bb-row-paused';

export const GRID_SHARED_OPTIONS: GridOptions = {
  tooltipShowDelay: 500,
  // A cell and a header show their own text when it is cut off, without any tooltip in the columns.
  // The exception is a cell with its own renderer: that calls setTooltip().
  tooltipShowMode: 'auto',
  suppressCellFocus: true,
  tooltipMouseTrack: true,
  tooltipAnchor: 'pointer',
  tooltipPosition: 'bottom-start',
  tooltipOffset: { vertical: 18, horizontal: 0 },
  tooltipHideDelay: 10_000,
  preventDefaultOnContextMenu: true,
  suppressContextMenu: true,
  defaultColDef: { minWidth: 50 },
};
